import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { prefs } from './api';

export type Lang = 'ar' | 'en';

const S = {
  appName: ['مشوار', 'Mishwar'],
  tagline: ['استأجر سيارة من ناس موثوقين… أو أجّر سيارتك واربح', 'Rent from trusted locals… or share your car and earn'],
  explore: ['استكشف', 'Explore'], trips: ['رحلاتي', 'Trips'], assistant: ['المساعد', 'Assistant'], inbox: ['الإشعارات', 'Inbox'], profile: ['حسابي', 'Profile'],
  whereTo: ['وين بدك تستلم؟', 'Where do you want to pick up?'], allCities: ['كل المدن', 'All cities'],
  pickup: ['الاستلام', 'Pick-up'], days: ['أيام', 'days'], day: ['يوم', 'day'], perDay: ['/يوم', '/day'], total: ['المجموع', 'Total'],
  jod: ['د.أ', 'JOD'], search: ['بحث', 'Search'], filters: ['فلاتر', 'Filters'], instant: ['حجز فوري', 'Instant book'], delivery: ['توصيل', 'Delivery'],
  sortRecommended: ['الأنسب', 'Recommended'], sortPrice: ['الأرخص', 'Lowest price'], sortRating: ['الأعلى تقييماً', 'Top rated'],
  noCars: ['ما في سيارات متاحة بهالخيارات. جرّب تغيّر التاريخ أو المدينة.', 'No cars match. Try other dates or another city.'],
  trips_n: ['رحلة', 'trips'], reviews: ['تقييمات', 'reviews'], newListing: ['جديد', 'New'], seats: ['مقاعد', 'seats'],
  automatic: ['أوتوماتيك', 'Automatic'], manual: ['عادي', 'Manual'],
  petrol: ['بنزين', 'Petrol'], diesel: ['ديزل', 'Diesel'], hybrid: ['هايبرد', 'Hybrid'], electric: ['كهرباء', 'Electric'],
  hostedBy: ['المالك', 'Hosted by'], features: ['المميزات', 'Features'], rules: ['شروط المالك', 'Owner rules'], description: ['عن السيارة', 'About this car'],
  mileage: ['حد الكيلومترات', 'Mileage limit'], kmDay: ['كم/يوم', 'km/day'], fuelPolicy: ['سياسة الوقود', 'Fuel policy'], cancelPolicy: ['سياسة الإلغاء', 'Cancellation'],
  deposit: ['التأمين المسترد', 'Refundable deposit'], depositHint: ['حجز مؤقت على البطاقة ويرجع خلال 48 ساعة بعد التسليم', 'A temporary card hold, released 48h after return'],
  bookNow: ['احجز الآن', 'Book now'], requestBook: ['اطلب الحجز', 'Request to book'], report: ['إبلاغ', 'Report'], block: ['حظر', 'Block'],
  protection: ['خطة الحماية', 'Protection plan'], basic: ['أساسي', 'Basic'], standard: ['قياسي', 'Standard'], premium: ['شامل', 'Premium'],
  deductible: ['التحمّل', 'Deductible'], subtotal: ['الإيجار', 'Rental'], discount: ['خصم', 'Discount'], serviceFee: ['رسوم الخدمة', 'Service fee'],
  insuranceFee: ['الحماية', 'Protection'], deliveryFee: ['التوصيل', 'Delivery'], address: ['عنوان التوصيل', 'Delivery address'],
  messageHost: ['رسالة للمالك (اختياري)', 'Message to the owner (optional)'], confirmBooking: ['تأكيد الطلب', 'Confirm request'],
  signIn: ['تسجيل الدخول', 'Sign in'], signUp: ['إنشاء حساب', 'Create account'], signOut: ['تسجيل الخروج', 'Sign out'],
  email: ['البريد الإلكتروني', 'Email'], password: ['كلمة السر', 'Password'], name: ['الاسم الكامل', 'Full name'], phone: ['رقم الهاتف', 'Phone'],
  noAccount: ['ما عندك حساب؟', "Don't have an account?"], haveAccount: ['عندك حساب؟', 'Already have an account?'],
  acceptTerms: ['أوافق على الشروط وسياسة الخصوصية', 'I agree to the Terms and Privacy Policy'], passwordHint: ['10 أحرف على الأقل، حروف وأرقام', 'At least 10 characters, letters and numbers'],
  mfaCode: ['رمز التحقق من تطبيق المصادقة', 'Code from your authenticator app'], verify: ['تحقق', 'Verify'],
  signInNeeded: ['سجّل دخولك عشان تكمل', 'Sign in to continue'], continue: ['متابعة', 'Continue'], cancel: ['إلغاء', 'Cancel'], save: ['حفظ', 'Save'], send: ['إرسال', 'Send'], back: ['رجوع', 'Back'],
  verifyTitle: ['وثّق حسابك', 'Verify your identity'],
  verifyWhy: ['لحماية الجميع، كل سائق ومالك على مشوار موثّق. بنطلب منك مرة وحدة:', 'To keep everyone safe, every driver and owner on Mishwar is verified. Once only:'],
  verifyId: ['صورة الهوية (الوجهين) — للتأكد إنك أنت', 'ID card, both sides — to confirm it is you'],
  verifyLicense: ['رخصة السواقة — لازم يكون مضى عليها سنة', 'Driving licence — held for at least 1 year'],
  verifySelfie: ['سيلفي — بنطابقه مع صورة الهوية', 'A selfie — matched to your ID photo'],
  verifyPrivacy: ['🔒 الصور مشفّرة وما حدا بشوفها غير فريق التحقق، وبتنحذف بعد ما نخلص.', '🔒 Photos are encrypted, seen only by the verification team, and deleted once checked.'],
  dob: ['تاريخ الميلاد (YYYY-MM-DD)', 'Date of birth (YYYY-MM-DD)'], licenseIssued: ['تاريخ إصدار الرخصة (YYYY-MM-DD)', 'Licence issue date (YYYY-MM-DD)'],
  idFront: ['الهوية - أمام', 'ID front'], idBack: ['الهوية - خلف', 'ID back'], license: ['الرخصة', 'Licence'], selfie: ['سيلفي', 'Selfie'],
  takePhoto: ['صوّر', 'Take photo'], retake: ['إعادة', 'Retake'], consentDocs: ['أوافق على معالجة وثائقي لغرض التحقق فقط', 'I agree to my documents being processed for verification only'],
  submit: ['إرسال', 'Submit'], verified: ['موثّق', 'Verified'], pending: ['قيد المراجعة', 'Under review'], notVerified: ['غير موثّق', 'Not verified'],
  superhost: ['مالك مميز', 'Superhost'], fast_responder: ['رد سريع', 'Fast responder'], top_guest: ['مستأجر مميز', 'Top guest'],
  hostMode: ['وضع المالك', 'Host mode'], guestMode: ['وضع المستأجر', 'Renter mode'], listYourCar: ['اعرض سيارتك واربح', 'List your car and earn'],
  myCars: ['سياراتي', 'My cars'], earnings: ['الأرباح', 'Earnings'], requests: ['الطلبات', 'Requests'], upcoming: ['قادمة', 'Upcoming'],
  accept: ['قبول', 'Accept'], decline: ['رفض', 'Decline'], pay: ['ادفع وأكّد', 'Pay & confirm'], contract: ['العقد', 'Agreement'],
  signHint: ['اكتب اسمك الكامل كما في حسابك للتوقيع', 'Type your full name as on your profile to sign'], signature: ['التوقيع', 'Signature'],
  checkin: ['استلام السيارة', 'Pick-up check-in'], checkout: ['تسليم السيارة', 'Return check-out'], inspectionHint: ['صوّر السيارة من 4 جهات على الأقل: أمام، خلف، الجانبين، والعداد. الصور موقعة رقمياً وما بتنعدل.', 'Photograph at least 4 sides: front, back, both sides and the dashboard. Photos are signed and cannot be changed later.'],
  odometer: ['قراءة العداد (كم)', 'Odometer (km)'], fuelLevel: ['مستوى الوقود %', 'Fuel level %'], notes: ['ملاحظات', 'Notes'],
  chat: ['المحادثة', 'Chat'], chatLocked: ['🔒 أرقام التواصل بتظهر بعد تأكيد الحجز. ادفع دايماً داخل التطبيق.', '🔒 Contact details unlock after the trip is confirmed. Always pay in the app.'],
  typeMessage: ['اكتب رسالة…', 'Write a message…'], sos: ['طوارئ SOS', 'SOS'], cancelTrip: ['إلغاء الرحلة', 'Cancel trip'],
  leaveReview: ['قيّم الرحلة', 'Leave a review'], reviewHidden: ['تقييمك مخفي لحد ما الطرف الثاني يقيّم أو تمر 14 يوم.', 'Your review stays hidden until the other side reviews or 14 days pass.'],
  cleanliness: ['النظافة', 'Cleanliness'], accuracy: ['مطابقة الإعلان', 'Accuracy'], communication: ['التواصل', 'Communication'], punctuality: ['الالتزام بالوقت', 'Punctuality'],
  care: ['المحافظة على السيارة', 'Care of the car'], rulesScore: ['الالتزام بالشروط', 'Followed the rules'], comment: ['تعليق', 'Comment'],
  status_pending: ['بانتظار المالك', 'Waiting for owner'], status_approved: ['بانتظار الدفع', 'Awaiting payment'], status_confirmed: ['مؤكدة', 'Confirmed'],
  status_active: ['جارية', 'In progress'], status_completed: ['منتهية', 'Completed'], status_cancelled: ['ملغاة', 'Cancelled'], status_declined: ['مرفوضة', 'Declined'], status_expired: ['منتهية الصلاحية', 'Expired'],
  asRenter: ['كمستأجر', 'As renter'], asHost: ['كمالك', 'As owner'], noTrips: ['ما عندك رحلات لسا. يلا نلاقيلك سيارة!', 'No trips yet. Let’s find you a car!'],
  assistantTitle: ['مساعد مشوار', 'Mishwar Assistant'], assistantHello: ['أهلاً! احكيلي ميزانيتك ووين رايح وكم يوم، وأنا بلاقيلك أنسب سيارة. وبجاوبك على أي سؤال عن الشروط.', 'Hi! Tell me your budget, where you’re going and for how many days — I’ll find the best car and answer any question about the rules.'],
  aiConsentTitle: ['قبل ما نبلش', 'Before we start'],
  aiConsentBody: ['المساعد بيستخدم خدمة ذكاء اصطناعي خارجية (Anthropic Claude). رسائلك ومعلومات رحلاتك بتنرسل لها لتجهيز الرد فقط، وما بتنستخدم لتدريب النماذج. بتقدر توقف الإذن من الإعدادات بأي وقت.', 'The assistant uses an external AI service (Anthropic Claude). Your messages and trip info are sent to it only to answer you, not to train models. You can turn this off in Settings any time.'],
  allow: ['موافق', 'Allow'], notNow: ['مش هلأ', 'Not now'],
  suggestions: ['معي 100 دينار ل 3 أيام بعمان|رحلة لوادي رم 3 أيام 6 أشخاص|قارن سيارات بعمان ليومين|نبهني إذا نزلت سيارة فان بأقل من 40 دينار لليوم|تذكر إحنا 5 أشخاص', '100 JOD for 3 days in Amman|Road trip to Wadi Rum, 3 days, 6 people|Compare cars in Amman for 2 days|Alert me when a van under 40 JOD/day shows up|Remember we are 5 people'],
  settings: ['الإعدادات', 'Settings'], security: ['الأمان', 'Security'], privacy: ['الخصوصية والبيانات', 'Privacy & data'], language: ['English', 'العربية'],
  twoFactor: ['التحقق بخطوتين', 'Two-factor authentication'], appLock: ['قفل التطبيق بـ Face ID / البصمة', 'Lock app with Face ID / fingerprint'],
  logoutAll: ['تسجيل الخروج من كل الأجهزة', 'Sign out of all devices'], changePassword: ['تغيير كلمة السر', 'Change password'],
  exportData: ['تنزيل نسخة من بياناتي', 'Download my data'], deleteAccount: ['حذف الحساب نهائياً', 'Delete account permanently'],
  deleteWarn: ['رح تنحذف بياناتك الشخصية وسياراتك وما بنقدر نرجعها. السجلات المالية بتضل محفوظة بدون اسمك حسب القانون. اكتب DELETE للتأكيد.', 'Your personal data and listings will be erased and cannot be recovered. Financial records are kept anonymised as required by law. Type DELETE to confirm.'],
  aiPermission: ['إذن المساعد الذكي', 'AI assistant permission'], blockedUsers: ['المستخدمين المحظورين', 'Blocked users'],
  terms: ['الشروط والأحكام', 'Terms of service'], points: ['نقاط', 'points'], support: ['الدعم', 'Support'],
  newCar: ['إضافة سيارة', 'Add a car'], make: ['الشركة', 'Make'], model: ['الموديل', 'Model'], year: ['سنة الصنع', 'Year'], type: ['النوع', 'Type'],
  transmission: ['ناقل الحركة', 'Transmission'], fuel: ['الوقود', 'Fuel'], plate: ['رقم اللوحة (مشفّر، ما بيظهر)', 'Plate number (encrypted, never shown)'], city: ['المدينة', 'City'], area: ['المنطقة', 'Area'],
  price: ['السعر اليومي', 'Daily price'], suggestPrice: ['اقترح سعر', 'Suggest a price'], photos: ['الصور', 'Photos'], addPhotos: ['أضف صور', 'Add photos'],
  registration: ['الاستمارة', 'Registration'], insuranceDoc: ['بوليصة التأمين', 'Insurance policy'], publish: ['إرسال للمراجعة', 'Submit for review'],
  underReview: ['قيد المراجعة', 'Under review'], live: ['منشورة', 'Live'], paused: ['موقوفة', 'Paused'],
  economy: ['اقتصادية', 'Economy'], sedan: ['سيدان', 'Sedan'], suv: ['SUV', 'SUV'], luxury: ['فخمة', 'Luxury'], van: ['فان', 'Van'], pickup_t: ['بيك أب', 'Pickup'], sports: ['رياضية', 'Sports'],
  flexible: ['مرن', 'Flexible'], moderate: ['متوسط', 'Moderate'], strict: ['صارم', 'Strict'],
  same_level: ['نفس المستوى', 'Same level'], full_to_full: ['فل لفل', 'Full to full'], prepaid: ['مدفوع مسبقاً', 'Prepaid'],
  error: ['صار خطأ', 'Something went wrong'], tryAgain: ['حاول مرة ثانية', 'Try again'], done: ['تم ✓', 'Done ✓'],
  emergency: ['بالطوارئ اتصل على 911. بلّغنا كمان عشان نساعدك ونبلغ المالك.', 'In an emergency call 911. Tell us too so we can help and alert the owner.'],
  accident: ['حادث', 'Accident'], breakdown: ['عطل', 'Breakdown'], theft: ['سرقة', 'Theft'],
  reason_fraud: ['احتيال', 'Fraud'], reason_harassment: ['مضايقة', 'Harassment'], reason_offensive: ['محتوى مسيء', 'Offensive'], reason_fake_listing: ['إعلان وهمي', 'Fake listing'], reason_unsafe_car: ['سيارة غير آمنة', 'Unsafe car'], reason_spam: ['سبام', 'Spam'],
  reportSent: ['وصلنا البلاغ وبنراجعه خلال 24 ساعة. شكراً إنك بتحمي المجتمع.', 'Report received. We review within 24 hours. Thanks for keeping the community safe.'],
  member: ['عضو منذ', 'Member since'], payInApp: ['ادفع داخل التطبيق فقط', 'Pay in the app only'],
  welcome: ['أهلاً', 'Welcome'], becomeHost: ['صار عندك سيارة واقفة؟ خليها تشتغل عنك.', 'Car parked most days? Let it earn for you.'],
  refund: ['المبلغ المسترد', 'Refund'], tripsAsHost: ['رحلات كمالك', 'Trips as owner'], notifications: ['الإشعارات', 'Notifications'], nothingHere: ['ما في إشي هون لسا', 'Nothing here yet'],
} as const;

export type Key = keyof typeof S;

type Ctx = { lang: Lang; t: (k: Key) => string; setLang: (l: Lang) => void; isRTL: boolean };
const I18n = createContext<Ctx>({ lang: 'ar', t: (k) => S[k][0], setLang: () => {}, isRTL: true });

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('ar');
  useEffect(() => { prefs.get('mishwar.lang').then((l) => { if (l === 'en' || l === 'ar') setLangState(l); }); }, []);
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') { document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; document.documentElement.lang = lang; }
  }, [lang]);
  const value = useMemo<Ctx>(() => ({
    lang, isRTL: lang === 'ar',
    t: (k) => S[k]?.[lang === 'ar' ? 0 : 1] ?? String(k),
    setLang: (l) => { setLangState(l); prefs.set('mishwar.lang', l); },
  }), [lang]);
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}

export const useI18n = () => useContext(I18n);
/** Inline text for one-off strings: L('عربي', 'English'). */
export function useL() {
  const { lang } = useI18n();
  return (ar: string, en: string) => (lang === 'ar' ? ar : en);
}

export function money(n: number, lang: Lang) {
  const v = Number.isInteger(n) ? String(n) : n.toFixed(2);
  return lang === 'ar' ? `${v} د.أ` : `${v} JOD`;
}

export function fmtDate(iso: string, lang: Lang) {
  const d = new Date(iso);
  return d.toLocaleDateString(lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' +
    d.toLocaleTimeString(lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
}

/** Arabic counts days differently for 1, 2, 3-10 and 11+. */
export function dayCount(n: number, lang: Lang) {
  if (lang === 'en') return `${n} ${n === 1 ? 'day' : 'days'}`;
  return n === 1 ? 'يوم' : n === 2 ? 'يومين' : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? 'أيام' : 'يوم'}`;
}
export function carCount(n: number, lang: Lang) {
  if (lang === 'en') return `${n} ${n === 1 ? 'car' : 'cars'}`;
  return n === 1 ? 'سيارة وحدة' : n === 2 ? 'سيارتين' : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? 'سيارات' : 'سيارة'}`;
}
/** Day and month only, for tight spots. */
export function fmtShort(iso: string, lang: Lang) {
  return new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long' });
}
export function fmtDay(iso: string, lang: Lang) {
  return new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
export function fmtTime(iso: string, lang: Lang) {
  return new Date(iso).toLocaleTimeString(lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
}

export const CITY_AR: Record<string, string> = {
  Amman: 'عمّان', Irbid: 'إربد', Zarqa: 'الزرقاء', Aqaba: 'العقبة', Salt: 'السلط', Madaba: 'مادبا', Jerash: 'جرش', Karak: 'الكرك', Mafraq: 'المفرق', 'Dead Sea': 'البحر الميت',
};
export const cityName = (c: string, lang: Lang) => (lang === 'ar' ? CITY_AR[c] || c : c);
