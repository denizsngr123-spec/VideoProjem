# AGS Ajanda: telefon uygulaması

`../index.html` dosyasını iOS ve Android uygulamasına çevirir (Capacitor). İnternetsiz çalışır, oturumlardan önce bildirim gönderir.

| | |
|---|---|
| Kimlik | `com.agsajanda.app` (mağazaya ilk yüklemeden sonra değiştirilemez) |
| `src/native.js` | Bildirim, titreşim, paylaşım ve kalıcı kayıt köprüsü |
| `assets/icon.svg` | Simge; değişirse `node assets/uret.mjs` |
| `www/` | Üretilen dosyalar, depoya girmez |

## Hazırlık

Node 24 veya üstü gerekir: `npm install && npm run sync`

`../index.html` her değiştiğinde `npm run sync` yeniden çalıştırılır.

## iPhone ana ekranı (Mac ve Apple hesabı gerekmez)

`npm run site` depo kökündeki `docs/` klasörünü üretir. GitHub'da *Settings > Pages* bölümünde bu dal ve `/docs` klasörü seçilince site yayınlanır. iPhone'da Safari ile açılıp ana ekrana eklenir; internetsiz çalışır.

Bu sürüm kendisi bildirim gönderemez, hatırlatmalar `ags-program.ics` ile takvime eklenir (program değişirse `node assets/takvim.mjs`).

## Android

- **Elden kurulum:** JDK 21 ve Android SDK ile `npm run apk`. Dosya `android/app/build/outputs/apk/debug/app-debug.apk`.
- **Google Play:** Google Play geliştirici hesabı gerekir. Android Studio ile `android/` klasörünü aç, *Build > Generate Signed App Bundle*. Kendi anahtarını oluştur ve depoya koyma; kaybedersen güncelleme zorlaşır.
- `android/app/debug.keystore` herkese açık bir deneme anahtarıdır, yalnız elden kurulan APK'nın üzerine güncelleme kurulabilsin diye duruyor.

## iPhone / App Store

Mac, Xcode ve ücretli Apple Developer Program üyeliği gerekir.

1. `npx cap open ios`
2. *App > Signing & Capabilities* bölümünde kendi takımını (Team) seç.
3. iPhone'u bağlayıp Çalıştır'a bas; bildirimleri ve sayacı dene.
4. [App Store Connect](https://appstoreconnect.apple.com)'te `com.agsajanda.app` kimliğiyle yeni uygulama aç.
5. Xcode'da *Product > Archive > Distribute App*. Önce TestFlight ile dene, sonra incelemeye gönder.

Apple ayrıca ekran görüntüleri ve bir gizlilik politikası adresi ister. Uygulama hiçbir veri toplamaz; App Privacy bölümünde "Data Not Collected" seçilir.

### Mağaza metni

- **Ad:** AGS Ajanda
- **Alt başlık:** Sınava kadar günlük çalışma
- **Kategori:** Eğitim
- **Anahtar kelimeler:** `ags,öğretmenlik,çalışma programı,deneme,yanlış defteri,ajanda,sınav,sayaç,eğitim bilimleri`
- **Açıklama:** AGS'ye 20 haftada hazırlanmak için günlük çalışma ajandası. Her günün iki oturumunu gör, süre tut, bitirince işaretle. Kaçırdığın oturumu başka güne taşı. 21 denemenin puanını ve en zayıf dersini izle, yanlış defterini yanında taşı. Oturumlardan önce haber verir, internetsiz çalışır, hesap istemez. MEB veya ÖSYM ile bağlantısı yoktur.
