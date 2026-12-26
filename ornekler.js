// Yapay örnekler. Gerçek bir anakarttan alınmış veri içermez.
(function (root) {
  'use strict';
  const MB = 1048576;
  function doldur(d, bas, son, tohum) {
    let x = tohum;
    for (let i = bas; i < son; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; d[i] = x; }
  }
  function uefiYaz(d, bas, uzunluk) {
    const v = new DataView(d.buffer);
    d.fill(0, bas, bas + 72);
    v.setUint32(bas + 32, uzunluk, true);
    d.set([0x5F, 0x46, 0x56, 0x48], bas + 40);
    v.setUint16(bas + 48, 72, true);
    d[bas + 55] = 2;
    let t = 0;
    for (let i = 0; i < 72; i += 2) t += v.getUint16(bas + i, true);
    v.setUint16(bas + 50, -t & 0xFFFF, true);
  }
  function saglam() {
    const d = new Uint8Array(4 * MB).fill(0xFF), v = new DataView(d.buffer);
    v.setUint32(0x10, 0x0FF0A55A, true);
    v.setUint32(0x14, 0x00040003, true);
    [[0, 0], [0x180, 0x3FF], [3, 0x17F], [1, 2]].forEach(([b, s], i) => v.setUint32(0x40 + i * 4, (s << 16 | b) >>> 0, true));
    v.setUint32(0x50, 0x00007FFF, true);
    doldur(d, 0x1000, 0x1100, 7);
    doldur(d, 0x3000, 0x120000, 11);
    doldur(d, 0x180000, 0x1F0000, 13);
    uefiYaz(d, 0x180000, 0x80000);
    d.fill(0, 0x240000, 0x260000);
    doldur(d, 0x300000, 0x400000, 17);
    uefiYaz(d, 0x300000, 0x100000);
    d.set([0x90, 0x90, 0xE9, 0x3B, 0xFC, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 4 * MB - 16);
    return d;
  }
  function hatali() {
    const d = saglam();
    for (const [bas, n] of [[0x5A210, 40], [0x1A4000, 900], [0x35C7F0, 12]]) for (let i = 0; i < n; i += 3) d[bas + i] ^= 0x10;
    return d;
  }
  function tekrarli() { const s = saglam(), d = new Uint8Array(8 * MB); d.set(s); d.set(s, 4 * MB); return d; }
  const liste = {
    saglam: { ad: 'Aynı iki okuma', uret: () => [saglam(), saglam()] },
    hatali: { ad: 'Farklı iki okuma', uret: () => [saglam(), hatali()] },
    bos: { ad: 'Temassız klips', uret: () => [new Uint8Array(4 * MB).fill(0xFF)] },
    tekrarli: { ad: 'Yanlış çip boyutu', uret: () => [tekrarli()] },
    yarim: { ad: 'Yarım okuma', uret: () => [saglam().slice(0, 2 * MB)] },
  };
  if (typeof module !== 'undefined') module.exports = { liste, saglam, hatali }; else root.Ornekler = liste;
})(this);
