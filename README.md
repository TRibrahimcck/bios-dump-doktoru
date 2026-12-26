# BIOS Dump Doktoru

BIOS çipinden alınan yedekte okuma hatası belirtilerini arayan tarayıcı aracı. Kurulum gerektirmez: `index.html` dosyasını aç. Dosyalar bilgisayardan çıkmaz.

## Ne kontrol eder

- İki okuma arasındaki farklar ve adresleri
- Tamamen FF veya 00 olan dosyalar ve boş bölgeler
- Standart çip boyutu ve kendini tekrar eden içerik
- Intel flash descriptor: ilk 5 bölge, taşma ve çakışma
- UEFI bölüm başlıklarının sağlaması
- Bilinen adreslerde AMD firmware imzası

## Sınırlar

- "Sorun görünmüyor" sonucu yedeğin sağlam olduğunu garanti etmez.
- Sıkıştırılmış bölümlerin içeriği, Intel ME bütünlüğü ve imzalar denetlenmez.
- Yalnızca yapay örneklerle test edildi, gerçek anakart yedekleriyle henüz denenmedi.
- En fazla 128 MB dosya açar.

## Test

`node test.js`

## Lisans

[MIT](LICENSE)
