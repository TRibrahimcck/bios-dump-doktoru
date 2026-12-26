'use strict';
const $ = (id) => document.getElementById(id), { analizEt, hex, boyutYaz, BLOK } = Analiz;
const SINIR = 128 * 1048576, okumalar = [null, null], BOS_AD = [$('ad0').textContent, $('ad1').textContent];
const ETIKET = { iyi: 'Tamam', bilgi: 'Bilgi', uyari: 'Şüpheli', kotu: 'Sorun' };
let sonRapor = null, islem = 0, hucre = null;

function el(ad, metin, sinif) { const e = document.createElement(ad); if (metin !== undefined) e.textContent = metin; if (sinif) e.className = sinif; return e; }
function satir(hucreler) { const tr = el('tr'); hucreler.forEach(([m, adres]) => tr.append(el('td', m, adres ? 'adres' : ''))); return tr; }
function hataGoster(m) { $('hata').textContent = m || ''; $('hata').hidden = !m; }

function yuvalariYaz() {
  okumalar.forEach((o, i) => { $('ad' + i).textContent = o ? `${o.ad} (${boyutYaz(o.veri.length)})` : BOS_AD[i]; $('yuva' + i).classList.toggle('dolu', !!o); });
  $('temizle').hidden = !okumalar.some(Boolean);
}

async function dosyaAl(i, f) {
  if (!f) return;
  hataGoster('');
  if (!f.size) return hataGoster('Seçtiğin dosya boş (0 bayt).');
  if (f.size > SINIR) return hataGoster(`Dosya çok büyük (${boyutYaz(f.size)}). En fazla ${boyutYaz(SINIR)} açılabilir.`);
  const diger = okumalar[1 - i], kimlik = [f.name, f.size, f.lastModified].join('|');
  if (diger && diger.kimlik === kimlik) return hataGoster('İki alana da aynı dosyayı seçtin. Çipi yeniden okuyup yeni dosyayı ekle.');
  const no = ++islem;
  try {
    const veri = new Uint8Array(await f.arrayBuffer());
    if (no !== islem) return;
    okumalar[i] = { ad: f.name, veri, kimlik };
    calistir();
  } catch { hataGoster('Dosya okunamadı. Başka bir programda açıksa kapatıp yeniden dene.'); }
}

function ornekAc(k) {
  islem++; hataGoster('');
  const v = Ornekler[k].uret();
  [0, 1].forEach((i) => { okumalar[i] = v[i] ? { ad: `ornek-${k}-${i + 1}.bin`, veri: v[i] } : null; });
  calistir();
}

function calistir() {
  yuvalariYaz();
  // Yalnızca 2. alan doluysa onu tek okuma olarak incele
  const [a, b] = okumalar[0] ? okumalar : [okumalar[1], null];
  $('rapor').hidden = !a;
  if (!a) { sonRapor = null; return; }
  const r = sonRapor = analizEt(a.veri, b && b.veri);
  hucre = null;
  $('sonuc').className = r.sonuc;
  $('sonucAd').textContent = { temiz: 'Sorun görünmüyor', supheli: 'Şüpheli', tekrar: 'Tekrar oku' }[r.sonuc];
  $('sonucAciklama').textContent = r.sonuc === 'temiz'
    ? (b ? 'İki okuma aynı ve yapıda hata belirtisi yok. Bu, yedeğin kesin sağlam olduğu anlamına gelmez.' : 'Tek okumada hata belirtisi yok, ancak ikinci okumayla doğrulanmadı.')
    : r.sonuc === 'supheli' ? 'Çipe yazmadan önce aşağıdaki şüpheli bulguları kontrol et.' : 'Bu yedeğe güvenme. Bağlantıyı kontrol edip çipi yeniden oku.';
  $('bulgular').replaceChildren(...r.bulgular.map((x) => { const li = el('li', undefined, x.seviye), d = el('div'); d.append(el('b', x.baslik), el('p', x.aciklama)); li.append(el('span', ETIKET[x.seviye], 'etiket'), d); return li; }));

  const f = r.fark;
  $('farkBolumu').hidden = !(f && f.fark);
  if (f && f.fark) {
    const h2 = (n) => n.toString(16).toUpperCase().padStart(2, '0');
    $('farklar').replaceChildren(...f.araliklar.map((x) => satir([[hex(x.bas), 1], [hex(x.son - 1), 1], [x.adet.toLocaleString('tr-TR')], [`${h2(x.a)} / ${h2(x.b)}`, 1]])));
    $('farkNot').textContent = f.aralikSayisi > f.araliklar.length ? `${f.aralikSayisi.toLocaleString('tr-TR')} aralığın ilk ${f.araliklar.length} tanesi gösteriliyor.` : '';
  }
  const DURUM = { ff: 'Boş (FF)', '00': 'Boş (00)', veri: 'Dolu', 'dışarıda': 'Dosyanın dışında' };
  const yapi = [...(r.desc ? r.desc.bolgeler.map((x) => ({ ...x, d: x.son > r.boyut && x.durum !== 'dışarıda' ? 'Dosyadan taşıyor' : DURUM[x.durum] })) : []),
    ...r.uefi.map((x) => ({ ad: 'UEFI bölümü', bas: x.bas, son: x.son, d: x.tasiyor ? 'Dosyadan taşıyor' : x.saglama ? 'Başlık doğru' : 'Başlık bozuk' }))];
  $('yapiBolumu').hidden = !yapi.length;
  $('yapi').replaceChildren(...yapi.map((x) => satir([[x.ad], [hex(x.bas), 1], [hex(x.son - 1), 1], [boyutYaz(x.son - x.bas)], [x.d]])));

  bilgiYaz(a, b, r);
  haritaCiz();
}

async function bilgiYaz(a, b, r) {
  const yuzde = (x) => '%' + (x * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
  const s = [['Boyut', `${r.boyut.toLocaleString('tr-TR')} bayt`], ['Boş bloklar', `FF ${yuzde(r.oran.ff)}, 00 ${yuzde(r.oran.sifir)}`]];
  const yaz = () => $('bilgi').replaceChildren(...s.flatMap(([k, v, h]) => [el('dt', k), el('dd', v, h ? 'adres' : '')]));
  yaz();
  if (!window.crypto || !crypto.subtle) return;
  for (const [ad, o] of [['SHA-256, 1. okuma', a], ['SHA-256, 2. okuma', b]]) {
    if (!o) continue;
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', o.veri));
    if (r !== sonRapor) return;
    s.push([ad, [...h].map((x) => x.toString(16).padStart(2, '0')).join(''), 1]);
  }
  yaz();
}

function haritaCiz() {
  const r = sonRapor; if (!r) return;
  const c = $('harita'), g = c.clientWidth || 480, sutun = 64, blokBasi = Math.max(1, Math.ceil(r.harita.length / 2048));
  const n = Math.ceil(r.harita.length / blokBasi), sat = Math.ceil(n / sutun), k = g / sutun, o = window.devicePixelRatio || 1;
  c.style.height = sat * k + 'px'; c.width = g * o; c.height = sat * k * o;
  const x = c.getContext('2d'), st = getComputedStyle(document.documentElement), renk = (a) => st.getPropertyValue(a).trim();
  const R = { veri: renk('--h-veri'), ff: renk('--h-ff'), '00': renk('--h-00'), fark: renk('--h-fark') };
  x.scale(o, o);
  const turler = [];
  for (let i = 0; i < n; i++) {
    const p = r.harita.slice(i * blokBasi, (i + 1) * blokBasi);
    let t = p.every((y) => y === p[0]) ? p[0] : 'veri';
    if (r.fark) for (let j = 0; j < p.length; j++) if (r.fark.farkliBloklar.has(i * blokBasi + j)) t = 'fark';
    turler.push(t); x.fillStyle = R[t];
    x.fillRect((i % sutun) * k, Math.floor(i / sutun) * k, k - 0.5, k - 0.5);
  }
  hucre = { k, sutun, turler, bayt: blokBasi * BLOK };
  $('haritaBilgi').textContent = `Her kare ${boyutYaz(hucre.bayt)}. Adres için üzerine gel.`;
}

$('harita').addEventListener('mousemove', (e) => {
  if (!hucre) return;
  const i = Math.floor(e.offsetY / hucre.k) * hucre.sutun + Math.min(hucre.sutun - 1, Math.floor(e.offsetX / hucre.k)), t = hucre.turler[i];
  if (t) $('haritaBilgi').textContent = `${hex(i * hucre.bayt)} – ${hex(Math.min((i + 1) * hucre.bayt, sonRapor.boyut) - 1)}: ${{ veri: 'veri', ff: 'boş (FF)', '00': '00', fark: 'iki okuma farklı' }[t]}`;
});
$('harita').addEventListener('mouseleave', () => { if (hucre) $('haritaBilgi').textContent = `Her kare ${boyutYaz(hucre.bayt)}. Adres için üzerine gel.`; });
[0, 1].forEach((i) => {
  $('dosya' + i).addEventListener('change', (e) => { dosyaAl(i, e.target.files[0]); e.target.value = ''; });
  const y = $('yuva' + i);
  y.addEventListener('dragover', () => y.classList.add('ustunde'));
  y.addEventListener('dragleave', () => y.classList.remove('ustunde'));
  y.addEventListener('drop', (e) => { y.classList.remove('ustunde'); dosyaAl(i, e.dataTransfer.files[0]); });
});
['dragover', 'drop'].forEach((t) => window.addEventListener(t, (e) => e.preventDefault()));
$('temizle').addEventListener('click', () => { islem++; okumalar.fill(null); hataGoster(''); calistir(); });
for (const [k, o] of Object.entries(Ornekler)) { const b = el('button', o.ad); b.addEventListener('click', () => ornekAc(k)); $('ornekler').append(b); }
window.addEventListener('resize', haritaCiz);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', haritaCiz);
const istek = location.hash.replace('#ornek=', '');
if (Object.hasOwn(Ornekler, istek)) ornekAc(istek);
