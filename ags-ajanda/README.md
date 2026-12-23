# AGS çalışma ajandası

24 Aralık 2026 – 8 Mayıs 2027 arasındaki 20 haftalık AGS programının uygulaması. Tek dosya: `index.html`.

- **Bugün:** günün iki oturumu, işaretleme, süre sayacı, not, başka güne taşıma, alışkanlıklar, telafi listesi
- **Plan:** haftalık ajanda ve altı aylık takvim
- **Deneme:** 21 denemenin puanı, hedef çizgisi, derslere göre doğruluk
- **Yanlışlar:** yanlış defteri
- **İlerleme:** saat, seri, konu listesi, telefon takvimi için `.ics` dosyası, yedek alma ve yükleme

Telefon uygulaması (iOS ve Android): [`mobil/`](mobil/README.md).

Dosya tarayıcıda doğrudan açılırsa kayıtlar o tarayıcıda tutulur. Claude artifact'i olarak açılırsa hesaba kaydedilir ve cihazlar arasında ortaktır. Telefon uygulamasının kayıtları o telefondadır; İlerleme sekmesindeki yedekle taşınır.

Programı değiştirmek için `index.html` içindeki `PLAN` dizisini düzenle: `[tarih,[ders no,konu],[ders no,konu]]`. Ders numaraları `SUB` dizisinin sırasıdır.
