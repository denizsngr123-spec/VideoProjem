# AGS çalışma ajandası

24 Aralık 2026 – 8 Mayıs 2027 arasındaki 20 haftalık AGS programının uygulaması. Tek dosya: `index.html`.

- **Bugün:** günün oturumları, işaretleme, süre sayacı, not, başka güne taşıma, alışkanlıklar, telafi listesi
- **Plan:** haftalık ajanda ve altı aylık takvim
- **Deneme:** 21 denemenin puanı, hedef çizgisi, derslere göre doğruluk
- **Çalış:** 43 konunun her birinde 6 bilgi kartı, 6 doğru/yanlış ve 5 mini deneme sorusu; konu anlatılan her oturumun son 45 dakikasında o dersin soru bankasından çözülen konu testi (soru sayısı, doğru, yanlış); karışık 20 soruluk deneme, bilemediklerini yeniden çözme, yanlış defteri. Aynı çalışmalar Bugün sekmesinde o günün konusunun altında da var.
- **İlerleme:** saat, seri, konu listesi, telefon takvimi için `.ics` dosyası, yedek alma ve yükleme

Telefon uygulaması (iOS ve Android): [`mobil/`](mobil/README.md).

Dosya tarayıcıda doğrudan açılırsa kayıtlar o tarayıcıda tutulur. Claude artifact'i olarak açılırsa hesaba kaydedilir ve cihazlar arasında ortaktır. Telefon uygulamasının kayıtları o telefondadır; İlerleme sekmesindeki yedekle taşınır.

Programı değiştirmek için `index.html` içindeki `PLAN` dizisini düzenle: `[tarih,[ders no,konu],[ders no,konu]]`. Ders numaraları `SUB` dizisinin sırasıdır. Tam gün çalışılan günlerin 09.00–16.00 oturumları `EK` içindedir (25 Ocak – 5 Şubat 2027 hafta içi). Program değişince `mobil/` içinde `node assets/takvim.mjs` ve `npm run site` çalıştır.

Soru eklemek için `index.html` içindeki `BANKA` metnini düzenle; biçimi üstündeki notta yazıyor. Mevzuat maddeleri değişebilir, sınavdan önce mevzuat.gov.tr ile karşılaştır.
