// Policy answers the assistant can quote. Kept in one place so the app's help screen and the agent agree.
export const POLICIES = {
  cancellation: {
    ar: 'الإلغاء حسب سياسة كل سيارة: مرن (استرداد كامل حتى 24 ساعة قبل)، متوسط (كامل حتى 5 أيام قبل ثم 50%)، صارم (50% حتى 7 أيام قبل ثم لا استرداد). رسوم الخدمة لا تُسترد عند إلغاء المستأجر. إذا ألغى المالك ترجع كل المبالغ.',
    en: 'Each car has a policy: Flexible (full refund up to 24h before), Moderate (full up to 5 days before, then 50%), Strict (50% up to 7 days before, then none). The service fee is not refunded when the renter cancels. If the owner cancels you get everything back.',
  },
  insurance: {
    ar: 'ثلاث خطط حماية: أساسي (مجاني، ضد الغير، تحمّل 500 د.أ)، قياسي (6 د.أ/يوم، تحمّل 200 د.أ)، شامل (12 د.أ/يوم، بدون تحمّل). التحمّل هو أقصى مبلغ تدفعه إذا صار ضرر.',
    en: 'Three protection plans: Basic (free, third party, 500 JOD deductible), Standard (6 JOD/day, 200 JOD deductible), Premium (12 JOD/day, zero deductible). The deductible is the most you pay if there is damage.',
  },
  deposit: {
    ar: 'التأمين المسترد (Deposit) مبلغ يُحجز على بطاقتك ولا يُخصم. يرجع تلقائياً بعد 48 ساعة من تسليم السيارة إذا ما في مطالبة أضرار.',
    en: 'The security deposit is a hold on your card, not a charge. It is released automatically 48 hours after return if no damage claim is opened.',
  },
  late_return: {
    ar: 'التأخير: أول 30 دقيقة سماح. بعدها يُحسب ثلث سعر اليوم لكل ساعة حتى يوم كامل، وإذا أثّر التأخير على حجز بعدك ممكن تتحمل تعويض المستأجر التالي. بلّغ المالك من الرسائل قبل ما تتأخر.',
    en: 'Late return: 30 minutes grace. After that, one third of the daily price per hour up to a full day, plus compensation if the next renter is affected. Tell the owner in chat before you are late.',
  },
  fuel: {
    ar: 'سياسة الوقود مكتوبة بكل سيارة: "نفس المستوى" (ترجعها بنفس كمية البنزين)، "فل لفل"، أو "مدفوع مسبقاً". يتم تسجيل مستوى الوقود بالصور عند الاستلام والتسليم.',
    en: 'Fuel policy is on each listing: same level, full-to-full, or prepaid. Fuel level is recorded with photos at pick-up and return.',
  },
  mileage: {
    ar: 'لكل سيارة حد كيلومترات يومي (غالباً 250 كم/يوم). سعر الكيلو الزايد مكتوب بصفحة السيارة (غالباً 0.15 د.أ)، وفي سيارات فيها إضافة "كيلومترات مفتوحة".',
    en: 'Each car has a daily mileage limit (usually 250 km/day). The price per extra km is on the car page (usually 0.15 JOD), and some cars offer an unlimited kilometres add-on.',
  },
  trip_changes: {
    ar: 'بتقدر تطلب تمديد أو تغيير تواريخ رحلتك من صفحة الرحلة. بتشوف فرق السعر قبل ما ترسل، والمالك بيوافق أو يرفض. الفرق بينخصم أو برجعلك عند الموافقة. إذا رجّعت السيارة بدري خلال الرحلة ما في استرداد للأيام الباقية.',
    en: 'You can ask to extend or move your trip from the trip page. You see the price difference first, and the owner approves or declines. The difference is charged or refunded on approval. Returning early during a trip is not refunded.',
  },
  extra_driver: {
    ar: 'بتقدر تضيف لحد 3 سائقين مجاناً من صفحة الرحلة. كل سائق لازم يكون عنده حساب موثّق على مشوار ويقبل الدعوة قبل ما يسوق.',
    en: 'You can add up to 3 drivers for free from the trip page. Each one needs a verified Mishwar account and must accept the invite before driving.',
  },
  extras: {
    ar: 'كل مالك بيعرض إضافات بسعرها: كرسي أطفال، حامل موبايل، صندوق تبريد، عدة تخييم، كيلومترات مفتوحة وغيرها. بتختارها قبل الحجز وبتبين بالسعر.',
    en: 'Owners offer priced extras such as a child seat, phone mount, cooler, camping kit or unlimited kilometres. Pick them before booking; they show in the price.',
  },
  rewards: {
    ar: 'ادعُ صاحبك بكودك: هو بياخذ 5 د.أ رصيد عند التسجيل وأنت 5 د.أ بعد أول رحلة إله. وكل دينار بتدفعه = نقطة، وكل 20 نقطة = 1 د.أ رصيد. الرصيد بيغطي لحد نص سعر الرحلة.',
    en: 'Invite a friend with your code: they get 5 JOD credit at sign-up and you get 5 JOD after their first trip. Every JOD paid is a point, and 20 points = 1 JOD credit. Credit covers up to half of a trip.',
  },
  after_trip_charges: {
    ar: 'بعد الرحلة ممكن المالك يطلب رسوم كيلومترات زايدة أو وقود أو تأخير أو تنظيف خلال 7 أيام (المخالفات 90 يوم). ما بينخصم إشي بدون موافقتك: بتدفع أو بتعترض، وفريقنا بيقرر حسب صور وقراءات الاستلام والتسليم.',
    en: 'After a trip the owner can ask for extra km, fuel, lateness or cleaning within 7 days (fines: 90 days). Nothing is charged without you: pay or dispute, and our team decides from the pick-up and return records.',
  },
  payouts: {
    ar: 'أرباح المالك بتتحوّل بعد 3 أيام من نهاية الرحلة على IBAN أو CliQ. عمولة مشوار 15%. الأرقام مشفّرة وما بتظهر كاملة لحدا.',
    en: 'Owners are paid 3 days after the trip ends, to an IBAN or CliQ alias. Mishwar keeps 15%. Account details are encrypted and never shown in full.',
  },
  documents: {
    ar: 'لازم: هوية أو جواز سفر ساري، رخصة سواقة سارية مضى عليها سنة على الأقل، وسيلفي للتحقق. العمر 21 سنة فأكثر. التوثيق مرة وحدة، والصور تنحذف بعد التحقق.',
    en: 'You need a valid ID or passport, a driving licence held for at least 1 year, and a selfie. Minimum age 21. You verify once, and the images are deleted after the check.',
  },
  damage: {
    ar: 'إذا صار ضرر: صوّر فوراً وبلّغ من زر الطوارئ بالرحلة. المالك عنده 48 ساعة بعد التسليم لفتح مطالبة، ونقارن صور الاستلام والتسليم (الصور موقّعة رقمياً وما بتنعدل). أقصى مبلغ عليك هو التحمّل حسب خطتك.',
    en: 'If there is damage: take photos and report it from the trip\'s emergency button. Owners have 48 hours after return to open a claim; we compare the signed pick-up and return photos. The most you pay is your plan\'s deductible.',
  },
  traffic_fines: {
    ar: 'المخالفات المرورية خلال فترة الرحلة على المستأجر، وبنرسلها إلك مع إثبات الوقت.',
    en: 'Traffic fines during the trip are the renter\'s responsibility; we forward them with the timestamp.',
  },
  travel: {
    ar: 'مسموح تتنقل بأي مكان داخل الأردن (العقبة، البحر الميت، وادي رم) إلا إذا المالك كاتب غير هيك. ممنوع تطلع بالسيارة برا الأردن. الطرق الوعرة (أوف رود) ممنوعة إلا لسيارات مذكور فيها.',
    en: 'You can drive anywhere inside Jordan (Aqaba, Dead Sea, Wadi Rum) unless the owner says otherwise. Leaving Jordan is not allowed. Off-road only where the listing allows it.',
  },
  delivery: {
    ar: 'بعض المالكين بيوصلوا السيارة لبيتك أو للمطار مقابل رسوم مكتوبة بالإعلان. اختار "توصيل" عند الحجز واكتب العنوان.',
    en: 'Some owners deliver to your home or the airport for the fee shown on the listing. Choose delivery when booking and add the address.',
  },
  payment: {
    ar: 'الدفع ببطاقة عبر بوابة دفع آمنة، وما بنخزن رقم بطاقتك. الدفع بصير داخل التطبيق فقط — لا تدفع للمالك برا التطبيق أبداً، لأنك بتخسر الحماية والتأمين.',
    en: 'Pay by card through a secure gateway; we never store your card number. Pay only inside the app — paying an owner outside the app removes your protection.',
  },
  reviews: {
    ar: 'التقييم بالاتجاهين: المستأجر بيقيّم المالك والسيارة، والمالك بيقيّم المستأجر. التقييم مخفي لحد ما الطرفين يقيّموا أو تمر 14 يوم، عشان يكون صادق.',
    en: 'Reviews go both ways and stay hidden until both sides review or 14 days pass, so they stay honest.',
  },
  hosting: {
    ar: 'أي مستخدم موثّق بقدر يعرض سيارته: صور السيارة، الاستمارة، والتأمين. بعد المراجعة بتنشر. عمولة المنصة 15% من أرباح الرحلة، وبتحدد السعر والتقويم وسياسة الإلغاء بنفسك.',
    en: 'Any verified user can list a car: photos, registration and insurance. It goes live after review. Platform commission is 15% of trip earnings; you set price, calendar and cancellation policy.',
  },
  safety: {
    ar: 'بالطوارئ: 911 (شرطة، إسعاف، دفاع مدني). داخل الرحلة في زر SOS بيبلغ فريق مشوار والمالك فوراً.',
    en: 'Emergency: 911 (police, ambulance, civil defence). Inside a trip, the SOS button alerts Mishwar support and the owner at once.',
  },
};

export const TOPICS = Object.keys(POLICIES);
