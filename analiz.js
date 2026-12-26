// BIOS yedeği analiz motoru. Tarayıcıda ve Node'da aynı dosya çalışır.
(function (root) {
  'use strict';
  const KB = 1024, MB = KB * KB, BLOK = 4096;
  const hex = (n) => '0x' + n.toString(16).toUpperCase().padStart(6, '0');
  const ondalik = (x) => x.toLocaleString('tr-TR', { maximumFractionDigits: 2 });
  const boyutYaz = (n) => n >= MB ? ondalik(n / MB) + ' MB' : n >= KB ? ondalik(n / KB) + ' KB' : n + ' bayt';
  const BOLGE_ADLARI = ['Descriptor', 'BIOS', 'Intel ME', 'GbE (ağ)', 'Platform verisi'];
  const EFS_ADRESLERI = [0x20000, 0x820000, 0xC20000, 0xE20000, 0xF20000, 0xFA0000];

  // 'ff', '00' veya 'veri'
  function doluluk(d, bas, son) {
    const ilk = d[bas];
    if (ilk !== 0xFF && ilk !== 0) return 'veri';
    for (let i = bas + 1; i < son; i++) if (d[i] !== ilk) return 'veri';
    return ilk ? 'ff' : '00';
  }

  function bloklar(d) {
    const s = [];
    for (let i = 0; i < d.length; i += BLOK) s.push(doluluk(d, i, Math.min(i + BLOK, d.length)));
    return s;
  }

  // Dosya kendini tekrar ediyorsa en küçük parçanın boyutu, yoksa 0
  function tekrarBoyutu(d) {
    let n = d.length, sonuc = 0;
    while (n % 2 === 0 && n > BLOK) {
      const y = n / 2;
      for (let i = 0; i < y; i++) if (d[i] !== d[i + y]) return sonuc;
      n = sonuc = y;
    }
    return sonuc;
  }

  function descriptorOku(d) {
    const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
    const taban = [0x10, 0].find((o) => d.length >= BLOK && v.getUint32(o, true) === 0x0FF0A55A);
    if (taban === undefined) return null;
    const frba = ((v.getUint32(taban + 4, true) >>> 16) & 0xFF) << 4;
    const bolgeler = [];
    for (let i = 0; i < BOLGE_ADLARI.length; i++) {
      const r = v.getUint32(frba + i * 4, true);
      const bas = (r & 0x7FFF) * BLOK, son = ((r >>> 16) & 0x7FFF) * BLOK + BLOK;
      if (son <= bas || r === 0xFFFFFFFF || (r === 0 && i > 0)) continue;
      bolgeler.push({ ad: BOLGE_ADLARI[i], bas, son });
    }
    return { adres: taban, bolgeler };
  }

  function uefiBul(d) {
    const v = new DataView(d.buffer, d.byteOffset, d.byteLength), s = [];
    for (let i = d.indexOf(0x5F, 40); i !== -1; i = d.indexOf(0x5F, i + 1)) {
      if (d[i + 1] !== 0x46 || d[i + 2] !== 0x56 || d[i + 3] !== 0x48 || i + 16 > d.length) continue;
      const bas = i - 40, baslik = v.getUint16(i + 8, true), surum = d[i + 15];
      const uzunluk = v.getUint32(i - 8, true) + v.getUint32(i - 4, true) * 2 ** 32;
      if (baslik < 56 || baslik > BLOK || baslik % 2 || (surum !== 1 && surum !== 2) || uzunluk < baslik || uzunluk > 256 * MB) continue;
      let toplam = 0;
      const tam = bas + baslik <= d.length;
      if (tam) for (let k = 0; k < baslik; k += 2) toplam = (toplam + v.getUint16(bas + k, true)) & 0xFFFF;
      s.push({ bas, son: bas + uzunluk, saglama: tam && toplam === 0, tasiyor: bas + uzunluk > d.length });
    }
    return s;
  }

  function karsilastir(a, b) {
    const n = Math.min(a.length, b.length), araliklar = [];
    let fark = 0, son = null, aralikSayisi = 0;
    const farkliBloklar = new Set();
    for (let i = 0; i < n; i++) {
      if (a[i] === b[i]) continue;
      fark++;
      farkliBloklar.add((i / BLOK) | 0);
      if (son && i - son.son < 16) { son.son = i + 1; son.adet++; continue; }
      son = { bas: i, son: i + 1, adet: 1, a: a[i], b: b[i] };
      aralikSayisi++;
      if (araliklar.length < 200) araliklar.push(son);
    }
    return { fark, araliklar, aralikSayisi, farkliBloklar, boyutFarkli: a.length !== b.length };
  }

  function analizEt(a, b) {
    if (!a.length) throw new Error('Dosya boş.');
    const bulgular = [];
    const ekle = (seviye, baslik, aciklama) => bulgular.push({ seviye, baslik, aciklama });
    const harita = bloklar(a), say = (t) => harita.filter((x) => x === t).length;
    const ff = say('ff'), sifir = say('00'), tumu = harita.length;
    const bos = ff === tumu || sifir === tumu;
    let desc = null, uefi = [], amd = null, fark = null;

    if (b) {
      fark = karsilastir(a, b);
      if (fark.boyutFarkli) ekle('kotu', 'İki okumanın boyutu farklı', `${boyutYaz(a.length)} ve ${boyutYaz(b.length)}. Okumalardan biri yarım kalmış veya farklı çip seçilmiş olabilir.`);
      if (fark.fark) ekle('kotu', `İki okuma ${fark.fark.toLocaleString('tr-TR')} baytta farklı`, 'Aynı çipten yapılan iki okuma birebir aynı olmalı. Klips temasını, kabloyu ve beslemeyi kontrol edip yeniden oku.');
      else if (!fark.boyutFarkli) ekle('iyi', 'İki okuma birebir aynı', 'Okuma tekrarlanabiliyor.');
    } else ekle('bilgi', 'Karşılaştırma yapılmadı', 'Aynı çipi bir kez daha okuyup 2. okuma alanına ekle. Rastgele okuma hataları ancak böyle görünür.');

    if (bos) {
      ekle('kotu', `Dosyanın tamamı ${ff ? 'FF' : '00'}`, 'Çip boş olabilir; daha sık görülen sebep klips temassızlığı, ters takılan çip veya besleme sorunudur.');
    } else {
      const us2 = Number.isInteger(Math.log2(a.length));
      if (us2 && a.length >= 64 * KB && a.length <= 128 * MB) ekle('iyi', 'Boyut standart', `${boyutYaz(a.length)} (${ondalik(a.length * 8 / MB)} Mbit) bir flash çip boyutuna uyuyor.`);
      else ekle('uyari', 'Boyut standart bir BIOS çipine uymuyor', `${boyutYaz(a.length)}. Okuma yarım kalmış olabilir ya da bu dosya üreticinin güncelleme dosyasıdır.`);

      const tekrar = tekrarBoyutu(a);
      if (tekrar) ekle('uyari', `İçerik her ${boyutYaz(tekrar)} aralıkla tekrar ediyor`, 'Programlayıcıda gerçek çipten daha büyük bir model seçilmiş olabilir. Çipin üzerindeki kodu kontrol et.');

      const bosOran = (ff + sifir) / tumu;
      if (bosOran > 0.95) ekle('uyari', `Dosyanın %${Math.floor(bosOran * 100)} kadarı boş`, 'Tam bir BIOS yedeğinde bu kadar boş alan beklenmez.');

      desc = descriptorOku(a);
      if (desc) {
        ekle('iyi', 'Intel flash descriptor bulundu', `${desc.bolgeler.length} bölge tanımlı.`);
        const tasan = desc.bolgeler.filter((r) => r.son > a.length);
        if (tasan.length) ekle('uyari', 'Descriptor, dosyadan daha büyük bir alan tarif ediyor', `${tasan.map((r) => r.ad).join(', ')} dosyanın dışına taşıyor. Dosya eksik olabilir veya kartta ikinci bir BIOS çipi vardır.`);
        const sirali = [...desc.bolgeler].sort((x, y) => x.bas - y.bas);
        if (sirali.some((r, i) => i && r.bas < sirali[i - 1].son)) ekle('uyari', 'Descriptor bölgeleri üst üste biniyor', 'Descriptor bozuk okunmuş olabilir.');
        for (const r of desc.bolgeler) {
          r.durum = r.bas >= a.length ? 'dışarıda' : doluluk(a, r.bas, Math.min(r.son, a.length));
          if (r.ad === 'BIOS' && (r.durum === 'ff' || r.durum === '00')) ekle('kotu', 'BIOS bölgesi tamamen boş', `${hex(r.bas)} adresinden sonrası ${r.durum.toUpperCase()} dolu.`);
          if (r.ad === 'Intel ME' && (r.durum === 'ff' || r.durum === '00')) ekle('uyari', 'Intel ME bölgesi tamamen boş', 'Bilerek temizlenmediyse okuma hatalı olabilir.');
          if (r.ad === 'BIOS' && r.durum === 'veri' && r.son === a.length && doluluk(a, r.son - 16, r.son) !== 'veri')
            ekle('uyari', 'Başlangıç kodu alanı boş', 'İşlemcinin ilk çalıştırdığı son 16 bayt boş görünüyor.');
        }
      }

      const efs = EFS_ADRESLERI.find((o) => o + 4 <= a.length && a[o] === 0xAA && a[o + 1] === 0x55 && a[o + 2] === 0xAA && a[o + 3] === 0x55);
      if (efs !== undefined) { amd = efs; ekle('iyi', 'AMD firmware imzası bulundu', `Adres: ${hex(efs)}.`); }

      uefi = uefiBul(a);
      const bozuk = uefi.filter((f) => !f.saglama), tasan = uefi.filter((f) => f.tasiyor);
      if (uefi.length) {
        if (bozuk.length) ekle('uyari', `${bozuk.length} UEFI bölümünün başlık sağlaması tutmuyor`, `İlk adres: ${hex(bozuk[0].bas)}. Başlık bozuk okunmuş olabilir.`);
        else ekle('iyi', `${uefi.length} UEFI bölümü bulundu`, 'Tüm başlık sağlamaları doğru. Bölümlerin içeriği denetlenmez.');
        if (tasan.length) ekle('uyari', 'UEFI bölümü dosyanın dışına taşıyor', `Adres: ${hex(tasan[0].bas)}. Dosya eksik olabilir.`);
      }
      if (!desc && !uefi.length && amd === null) ekle('uyari', 'Tanınan bir BIOS yapısı bulunamadı', 'Eski tip BIOS, EC veya EEPROM yedeğinde normal olabilir. UEFI kullanan bir karttan geldiyse yeniden oku.');
    }

    const sonuc = bulgular.some((x) => x.seviye === 'kotu') ? 'tekrar' : bulgular.some((x) => x.seviye === 'uyari') ? 'supheli' : 'temiz';
    const sira = { kotu: 0, uyari: 1, bilgi: 2, iyi: 3 };
    bulgular.sort((x, y) => sira[x.seviye] - sira[y.seviye]);
    return { sonuc, bulgular, harita, desc, uefi, amd, fark, boyut: a.length, oran: { ff: ff / tumu, sifir: sifir / tumu } };
  }

  const api = { analizEt, hex, boyutYaz, BLOK };
  if (typeof module !== 'undefined') module.exports = api; else root.Analiz = api;
})(this);
