# نشر مشوار على App Store و Google Play

النسخة اللي بتنزل على المتجرين هي `app/` (Expo): بتنبني للآيفون على سيرفرات Expo، فما بتحتاج ماك. نسخ `native/` بديل، مش لازم تنشر الثنتين (نفس رقم الحزمة `jo.mishwar.app`).

## 1. لازم يخلص قبل ما نرفع
- **السيرفر شغال أونلاين** بـ HTTPS مع `NODE_ENV=production` و`DEMO=false`. العنوان المتوقع `https://api.mishwar.jo`؛ إذا غيرته عدّله بـ `app/eas.json`.
- **بوابة دفع حقيقية** ومزوّد تحقق هويات (هلأ تجريبيين).
- **موافقات قانونية** لتأجير السيارات بين الأفراد بالأردن + شركة تأمين.
- صفحات ويب عامة: سياسة الخصوصية، الدعم، وطلب حذف الحساب (قوقل بتطلب رابط).
- أرقام طوارئ ودعم حقيقية بدل الوهمية.

## 2. الحسابات (بتعملها إنت)
| | Apple Developer | Google Play Console |
|---|---|---|
| الرسوم | 99$ بالسنة | 25$ مرة وحدة |
| حساب شركة | رقم D-U-N-S (مجاني) وموقع للشركة | رقم D-U-N-S |
| حساب شخصي | أسرع، واسمك بيظهر كبائع | لازم فحص مغلق: 12 شخص لمدة 14 يوم متواصلة قبل النشر |

الأنسب لمشوار **حساب شركة** بالجهتين: فيه دفع وهويات، وبتتجنب شرط الـ12 مختبر.

## 3. البناء والرفع (من مجلد `app`)
```
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest update:configure                        # بيربط التحديث التلقائي، لازم قبل أول بناء
npx eas-cli@latest env:set --name EXPO_PUBLIC_API_URL --value https://api.mishwar.jo --environment production --visibility plaintext
npx eas-cli@latest env:set --name EXPO_PUBLIC_API_URL --value https://api.mishwar.jo --environment preview --visibility plaintext
npx eas-cli@latest build -p android --profile preview      # نسخة APK تجربها على تلفونك
npx eas-cli@latest build -p all --profile production
npx eas-cli@latest submit -p ios --profile production
npx eas-cli@latest submit -p android --profile production
```
قبل رفع أندرويد أنشئ التطبيق بـ Play Console، وممكن أول ملف AAB ينطلب رفعه يدوي. خرائط أندرويد بدها مفتاح Google Maps.

### تحديث بدون المتجر
أي شاشة أو تصميم أو نص أو تصليح جديد بيوصل للي منزّلين التطبيق لحاله (من مجلد `app`، بعد `npm i -g eas-cli`):
```
npm run release:test -- --message "شو تغيّر"   # لنسخة التجربة أول
npm run release -- --message "شو تغيّر"        # لكل الناس
```
- بتوصل أول ما يفتحوا التطبيق وعندهم نت. إذا كان مفتوح، بيطلع إلهم زر «في إشي جديد».
- إذا النت بطيء (أكثر من 3 ثواني) بيفتح القديم، والجديد بيوصل بالفتحة اللي بعدها أو من الزر.
- **لازم المتجر:** مكتبة أصلية أو إذن جديد، أيقونة أو اسم التطبيق، أو ترقية Expo. التحديث ما بينزل على نسخة ما بتناسبه، فما بيخرب إشي.
- أبل وقوقل بيسمحوا بهيك تحديثات طول ما التطبيق ضل نفس فكرته. ممنوع تغيّر هدفه أو تخبّي ميزة عن المراجعة.
- السيرفر لحاله: أي تعديل عليه بيبين فوراً للكل.
- إذا طلع تحديث غلط: `npx eas-cli@latest update:rollback`.
- نسخ `native/` (Kotlin وSwift) ما بتدعم هالإشي، كل تغيير فيها بده تحديث من المتجر.

## 4. App Store Connect
1. My Apps ← New App، الحزمة `jo.mishwar.app`، اللغة العربية.
2. جرّب النسخة على TestFlight.
3. عبّي: الوصف، الصور، App Privacy (هوية، موقع، صور، دفع)، والعمر.
4. بـ App Review Information: حساب مستأجر وحساب مالك شغالين وموثقين، وشرح إن الدفع لخدمة حقيقية (إيجار سيارة) فما بيمر بدفع أبل.
5. Submit for Review.

## 5. Play Console
1. Create app، ثم App content: الخصوصية، Data safety، التقييم العمري، وحساب للمراجعين.
2. Internal testing ← Closed testing (الشرط فوق للحساب الشخصي) ← Production.

المراجع: [رسوم أبل](https://developer.apple.com/support/enrollment/) · [رسوم قوقل](https://support.google.com/googleplay/android-developer/answer/6112435) · [شرط المختبرين](https://support.google.com/googleplay/android-developer/answer/14151465) · [Android 16 / API 36](https://developer.android.com/google/play/requirements/target-sdk) · [Xcode 26](https://developer.apple.com/news/upcoming-requirements/)
