const assert = require('assert'), { analizEt } = require('./analiz.js'), { liste, saglam, hatali } = require('./ornekler.js');
const MB = 1048576, var_ = (r, s) => r.bulgular.some((b) => b.baslik.includes(s));
const T = {
  'aynı iki okuma temiz çıkar'() { const r = analizEt(...liste.saglam.uret()); assert.equal(r.sonuc, 'temiz'); assert.equal(r.desc.bolgeler.length, 4); assert.equal(r.uefi.length, 2); assert(r.uefi.every((f) => f.saglama && !f.tasiyor)); },
  'bölge adresleri doğru'() { const b = analizEt(saglam()).desc.bolgeler.find((x) => x.ad === 'BIOS'); assert.deepEqual([b.bas, b.son], [0x180000, 0x400000]); },
  'fark sayısı ve adresi doğru'() { const r = analizEt(saglam(), hatali()); assert.equal(r.sonuc, 'tekrar'); assert.equal(r.fark.fark, 14 + 300 + 4); assert.equal(r.fark.aralikSayisi, 3); assert.equal(r.fark.araliklar[0].bas, 0x5A210); },
  'tek bit farkı ve son bayt yakalanır'() { const x = saglam(); x[x.length - 1] ^= 1; const r = analizEt(saglam(), x); assert.equal(r.fark.fark, 1); assert.equal(r.sonuc, 'tekrar'); },
  'FF ve 00 dosyalar'() { for (const v of [0xFF, 0]) { const d = new Uint8Array(MB).fill(v); assert.equal(analizEt(d).sonuc, 'tekrar'); assert.equal(analizEt(d, d.slice()).sonuc, 'tekrar'); } },
  'tekrar eden içerik'() { const r = analizEt(...liste.tekrarli.uret()); assert.equal(r.sonuc, 'supheli'); assert(var_(r, 'her 4 MB')); },
  'yarım dosya'() { const r = analizEt(...liste.yarim.uret()); assert.equal(r.sonuc, 'supheli'); assert(var_(r, 'daha büyük bir alan')); },
  'farklı boyut'() { const r = analizEt(saglam(), saglam().slice(0, MB)); assert.equal(r.sonuc, 'tekrar'); assert(var_(r, 'boyutu farklı')); },
  'bozuk UEFI başlığı'() { const d = saglam(); d[0x300000 + 52] ^= 1; const r = analizEt(d); assert.equal(r.sonuc, 'supheli'); assert(var_(r, 'sağlaması tutmuyor')); },
  'boş BIOS bölgesi'() { const d = saglam(); d.fill(0xFF, 0x180000); assert(var_(analizEt(d), 'BIOS bölgesi tamamen boş')); },
  'boş ME bölgesi'() { const d = saglam(); d.fill(0xFF, 0x3000, 0x180000); assert(var_(analizEt(d), 'ME bölgesi tamamen boş')); },
  'standart olmayan boyut'() { assert(var_(analizEt(saglam().slice(0, 3 * MB + 5)), 'uymuyor')); },
  'AMD imzası'() { const d = new Uint8Array(16 * MB).fill(0x33); d.set([0xAA, 0x55, 0xAA, 0x55], 0x20000); assert.equal(analizEt(d).amd, 0x20000); },
  'küçük ve kesik girdiler çökmez'() { for (let n = 1; n < 130; n++) { const d = new Uint8Array(n).fill(0x5F); if (n > 44) d.set([0x5F, 0x46, 0x56, 0x48], n - 4); analizEt(d, d.slice()); } assert.throws(() => analizEt(new Uint8Array(0))); },
  'rastgele descriptor çökmez'() { for (let k = 0; k < 200; k++) { const d = new Uint8Array(8192).map(() => Math.random() * 256); d.set([0x5A, 0xA5, 0xF0, 0x0F], 0x10); analizEt(d); } },
  '64 MB makul sürede biter'() { const d = new Uint8Array(64 * MB).map((_, i) => i * 31 ^ i >> 9), t = Date.now(); analizEt(d, d.slice()); const s = Date.now() - t; console.log(`     ${s} ms`); assert(s < 5000); },
};
let hata = 0;
for (const [ad, f] of Object.entries(T)) try { f(); console.log('ok   ' + ad); } catch (e) { hata++; console.log('HATA ' + ad + '\n' + e.message); }
console.log(`${Object.keys(T).length - hata}/${Object.keys(T).length} test geçti`);
process.exit(hata ? 1 : 0);
