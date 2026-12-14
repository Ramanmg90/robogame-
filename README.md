# RoboGame 🤖♠️

بازی حکم چهار نفره (تو و یارت در برابر دو حریف ربات) به صورت اپلیکیشن اندروید.
کد بازی داخل `www/index.html` است و با Capacitor داخل یک اپ اندروید گذاشته شده.
فونت فارسی (Vazirmatn) داخل برنامه است و بدون اینترنت هم کار می‌کند.

## ساخت APK با GitHub Actions (بدون نصب Android Studio)

1. یک ریپوی جدید در گیت‌هاب بساز (مثلاً `robogame`).
2. محتویات این پوشه را داخلش push کن:
   ```
   git init
   git add .
   git commit -m "RoboGame"
   git branch -M main
   git remote add origin https://github.com/<USERNAME>/robogame.git
   git push -u origin main
   ```
3. به تب **Actions** ریپو برو. ورک‌فلو **Build Android APK** خودکار اجرا می‌شود (حدود ۴ تا ۷ دقیقه).
4. بعد از تمام شدن، روی اجرا کلیک کن و از بخش **Artifacts** فایل `RoboGame-apk` را دانلود کن. داخل زیپ فایل `RoboGame.apk` است.
5. APK را به گوشی بفرست و نصب کن (نصب از منبع ناشناس را مجاز کن). همین فایل را به دوستانت هم بده.

### انتشار نسخه با لینک دانلود ثابت
برای اینکه APK در بخش Releases ریپو بیاید یک تگ بزن:
```
git tag v1.0.0
git push origin v1.0.0
```

## ساخت روی کامپیوتر خودت
نیاز به Node 18+ و Android Studio (JDK 17):
```
npm install
npx cap sync android
npx cap open android
```
بعد در Android Studio از Build > Build APK(s).

## تغییر بازی
فایل `www/index.html` را ویرایش کن و push کن؛ اکشن خودش APK جدید می‌سازد.

## نکته‌ها
- APK خروجی از نوع debug است. برای گذاشتن در Google Play باید نسخه‌ی release امضاشده ساخته شود.
- بازی فعلاً با ربات‌ها و روی یک گوشی است. بازی آنلاین بین دوستان به سرور نیاز دارد و هنوز اضافه نشده.
- نام پکیج: `com.robogame.app` (در `capacitor.config.json`).
