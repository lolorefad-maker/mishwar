import React from 'react';
import { Stack } from 'expo-router';
import { useI18n } from '../lib/i18n';
import { Screen, Txt, H1, H2, Card } from '../components/ui';

// Draft text — have a Jordanian lawyer review before launch.
const AR = [
  ['من نحن', 'مشوار منصة بتوصل بين أصحاب السيارات والمستأجرين داخل الأردن. مشوار مش شركة تأجير؛ العقد بين المالك والمستأجر، والمنصة بتوفّر التوثيق والدفع والحماية والدعم.'],
  ['الأهلية', 'العمر 21 سنة فأكثر، رخصة سواقة سارية مضى عليها سنة، وتوثيق الهوية. المالك لازم يكون مالك السيارة أو مفوّض قانونياً، مع استمارة وتأمين ساريين.'],
  ['الدفع', 'كل المدفوعات داخل التطبيق عبر بوابة دفع مرخّصة. ممنوع الدفع خارج التطبيق. رسوم الخدمة للمستأجر 10%، وعمولة المالك 15%.'],
  ['الإلغاء والاسترداد', 'حسب سياسة كل سيارة (مرن/متوسط/صارم) كما هي معروضة قبل الحجز. إلغاء المالك = استرداد كامل للمستأجر.'],
  ['الأضرار', 'صور الاستلام والتسليم هي المرجع. المطالبات خلال 48 ساعة من التسليم. مسؤولية المستأجر محدودة بالتحمّل حسب خطة الحماية، إلا بحالات الإهمال الجسيم أو مخالفة الشروط.'],
  ['السلوك', 'ممنوع المحتوى المسيء أو التمييز أو الاحتيال. بنراجع البلاغات خلال 24 ساعة وبنحذف المحتوى ونوقف الحسابات المخالفة.'],
  ['الخصوصية', 'بنجمع بس اللي بنحتاجه: بيانات الحساب، وثائق التحقق (مشفّرة وبتنحذف بعد التحقق)، بيانات الرحلات والدفع (بدون رقم البطاقة)، والموقع وقت صور الاستلام/التسليم والطوارئ فقط. ما منبيع بياناتك. المساعد الذكي بيستخدم Anthropic لمعالجة رسائلك فقط بعد موافقتك. بتقدر تنزّل بياناتك أو تحذف حسابك من الإعدادات.'],
  ['التواصل', 'support@mishwar.jo'],
];
const EN = [
  ['Who we are', 'Mishwar connects car owners and renters inside Jordan. Mishwar is not a rental company: the agreement is between owner and renter; the platform provides verification, payments, protection and support.'],
  ['Eligibility', 'Age 21+, a valid driving licence held for at least one year, and identity verification. Owners must own the car or be legally authorised, with valid registration and insurance.'],
  ['Payments', 'All payments happen in the app through a licensed gateway. Paying outside the app is not allowed. Renter service fee 10%; owner commission 15%.'],
  ['Cancellations & refunds', 'Per each car’s policy (flexible/moderate/strict) shown before booking. Owner cancellations refund the renter in full.'],
  ['Damage', 'Pick-up and return photos are the reference. Claims within 48 hours of return. Renter liability is capped at the protection plan deductible, except gross negligence or breach of rules.'],
  ['Conduct', 'No abusive, discriminatory or fraudulent content. Reports are reviewed within 24 hours; violating content is removed and accounts suspended.'],
  ['Privacy', 'We collect only what we need: account data, verification documents (encrypted, deleted after the check), trip and payment data (never your card number), and location only for pick-up/return photos and emergencies. We never sell your data. The AI assistant uses Anthropic to process your messages only after you allow it. Download your data or delete your account from Settings.'],
  ['Contact', 'support@mishwar.jo'],
];

export default function Legal() {
  const { lang, t } = useI18n();
  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('terms') }} />
      <H1>{t('terms')}</H1>
      {(lang === 'ar' ? AR : EN).map(([h, b]) => <Card key={h}><H2>{h}</H2><Txt>{b}</Txt></Card>)}
    </Screen>
  );
}
