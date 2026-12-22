import React, { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { api } from '../../../lib/api';
import { useTheme } from '../../../lib/theme';
import { useL } from '../../../lib/i18n';
import { Screen, Txt, Row, Card, Button, Field, ErrorBox, H2, Loading } from '../../../components/ui';

type Meta = Record<string, { ar: string; en: string; per: 'day' | 'trip' }>;

/** Prices, discounts, trip rules and paid extras for one car. */
export default function HostPricing() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  const L = useL();
  const [f, setF] = useState<Record<string, string> | null>(null);
  const [extras, setExtras] = useState<Record<string, string>>({});
  const [meta, setMeta] = useState<Meta>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api(`/v1/cars/${id}`), api('/v1/cars/meta')]).then(([{ car }, m]) => {
      setMeta(m.extras);
      setExtras(Object.fromEntries(car.extras.map((x: any) => [x.key, String(x.price)])));
      setF({
        priceDay: String(car.priceDay), weekendPrice: car.weekendPrice ? String(car.weekendPrice) : '', discountWeek: String(Math.round(car.discountWeek * 100)), discountMonth: String(Math.round(car.discountMonth * 100)),
        minDays: String(car.minDays), maxDays: String(car.maxDays), noticeHours: String(car.noticeHours), bufferHours: String(car.bufferHours), mileageLimit: String(car.mileageLimit), extraKmPrice: String(car.extraKmPrice),
      });
    }).catch((e) => setErr(e.message));
  }, [id]);
  if (!f) return err ? <Screen><ErrorBox text={err} /></Screen> : <Loading />;

  const field = (k: string, label: string, hint?: string) => (
    <View style={{ flex: 1 }}><Field label={label} hint={hint} value={f[k]} onChangeText={(v) => setF({ ...f, [k]: v })} keyboardType="decimal-pad" /></View>
  );
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const n = (k: string) => Number(f[k]);
      await api(`/v1/cars/${id}`, { method: 'PATCH', body: {
        priceDay: n('priceDay'), weekendPrice: f.weekendPrice ? n('weekendPrice') : null, discountWeek: n('discountWeek') / 100, discountMonth: n('discountMonth') / 100,
        minDays: n('minDays'), maxDays: n('maxDays'), noticeHours: n('noticeHours'), bufferHours: n('bufferHours'), mileageLimit: n('mileageLimit'), extraKmPrice: n('extraKmPrice'),
        extras: Object.entries(extras).map(([key, price]) => ({ key, price: Number(price) || 0 })),
      } });
      router.back();
    } catch (e: any) { setErr(e.fields?.length ? e.fields.map((x: any) => `${x.path}: ${x.message}`).join('\n') : e.message); } finally { setBusy(false); }
  };

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: L('الأسعار والقواعد', 'Pricing and rules') }} />
      <Card>
        <H2>{L('السعر', 'Price')}</H2>
        <Row style={{ alignItems: 'flex-start' }}>{field('priceDay', L('اليومي (د.أ)', 'Daily (JOD)'))}{field('weekendPrice', L('الجمعة والسبت (د.أ)', 'Fri and Sat (JOD)'), L('اتركه فاضي لنفس السعر', 'Leave empty for the same price'))}</Row>
        <Row>{field('discountWeek', L('خصم 7 أيام+ (%)', '7+ days off (%)'))}{field('discountMonth', L('خصم 28 يوم+ (%)', '28+ days off (%)'))}</Row>
      </Card>
      <Card>
        <H2>{L('قواعد الحجز', 'Booking rules')}</H2>
        <Row>{field('minDays', L('أقل مدة (يوم)', 'Minimum days'))}{field('maxDays', L('أكثر مدة (يوم)', 'Maximum days'))}</Row>
        <Row>{field('noticeHours', L('إشعار مسبق (ساعة)', 'Notice (hours)'))}{field('bufferHours', L('وقت بين الرحلات (ساعة)', 'Gap between trips (h)'))}</Row>
        <Row>{field('mileageLimit', L('كم باليوم', 'Km per day'))}{field('extraKmPrice', L('سعر الكم الزايد', 'Price per extra km'))}</Row>
      </Card>
      <Card>
        <H2>{L('إضافات مدفوعة', 'Paid extras')}</H2>
        {Object.entries(meta).map(([k, m]) => (
          <View key={k} style={{ gap: 6 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Txt weight="600">{L(m.ar, m.en)}</Txt>
              <Switch accessibilityLabel={L(m.ar, m.en)} value={k in extras} onValueChange={(on) => { const n = { ...extras }; if (on) n[k] = '5'; else delete n[k]; setExtras(n); }} trackColor={{ true: c.primary }} />
            </Row>
            {k in extras ? <Field label={m.per === 'day' ? L('د.أ باليوم', 'JOD per day') : L('د.أ للرحلة', 'JOD per trip')} value={extras[k]} onChangeText={(v) => setExtras({ ...extras, [k]: v })} keyboardType="decimal-pad" /> : null}
          </View>
        ))}
      </Card>
      <ErrorBox text={err} />
      <Button title={L('حفظ', 'Save')} icon="checkmark" loading={busy} onPress={save} />
      <Txt size={12} muted center>{L('التغييرات بتنطبق على الحجوزات الجديدة بس.', 'Changes apply to new bookings only.')}</Txt>
    </Screen>
  );
}
