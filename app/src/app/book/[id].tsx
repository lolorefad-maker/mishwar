import React, { useEffect, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../lib/api';
import { useTheme } from '../../lib/theme';
import { useI18n, useL, money, fmtDate, dayCount, Key } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Screen, Txt, Row, Card, Button, Field, ErrorBox, H2, PriceRow, Divider, Loading, Info } from '../../components/ui';
import { CarHero } from '../../components/CarCard';
import { TripDates, defaultTrip, tripEnd, TripWindow } from '../../components/TripDates';

type Quote = { days: number; subtotal: number; discount: number; serviceFee: number; insuranceFee: number; deductible: number; deliveryFee: number; extrasFee: number; promoDiscount: number; promoCode: string | null; creditUsed: number; averageDay: number; total: number; deposit: number };
const PLANS = [['basic', 0, 500], ['standard', 6, 200], ['premium', 12, 0]] as const;

export default function Book() {
  const { id, start: startParam, days: daysParam, plan: planParam } = useLocalSearchParams<{ id: string; start?: string; days?: string; plan?: string }>();
  const c = useTheme();
  const { t, lang } = useI18n();
  const [car, setCar] = useState<any>(null);
  // An offer from the assistant opens this screen with its dates and plan already chosen.
  const [trip, setTrip] = useState<TripWindow>(() => {
    const s = startParam ? new Date(startParam) : null; const d = Number(daysParam);
    return s && !Number.isNaN(s.getTime()) && s.getTime() > Date.now() && d >= 1 && d <= 60 ? { start: s, days: d } : defaultTrip();
  });
  const [plan, setPlan] = useState<'basic' | 'standard' | 'premium'>(planParam === 'basic' || planParam === 'premium' ? planParam : 'standard');
  const [delivery, setDelivery] = useState(false);
  const [address, setAddress] = useState('');
  const [message, setMessage] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const L = useL();
  const { me, reload } = useAuth();
  const [extras, setExtras] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [promo, setPromo] = useState<string | undefined>();
  const [credit, setCredit] = useState(false);
  const [available, setAvailable] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { api(`/v1/cars/${id}`).then((d) => setCar(d.car)); }, [id]);
  useEffect(() => {
    let current = true; // a slow answer for old choices must not replace a newer price
    api<{ quote: Quote; available: boolean; problem: string | null }>(`/v1/cars/${id}/quote`, { body: { start: trip.start.toISOString(), end: tripEnd(trip).toISOString(), insurancePlan: plan, delivery, extras, promoCode: promo, useCredit: credit } })
      .then((r) => { if (!current) return; setQuote(r.quote); setAvailable(r.available); setProblem(r.problem); })
      .catch((e) => { if (!current) return; setErr(e.message); if (promo) setPromo(undefined); });
    return () => { current = false; };
  }, [id, trip, plan, delivery, extras, promo, credit]);

  const submit = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await api('/v1/bookings', { body: { carId: id, start: trip.start.toISOString(), end: tripEnd(trip).toISOString(), insurancePlan: plan, delivery, deliveryAddress: delivery ? address : undefined, extras, promoCode: promo, useCredit: credit, message: message || undefined } });
      if (credit) reload();
      router.replace(`/trip/${r.booking.id}`);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  if (!car) return <Loading />;
  const footer = (
    <Row style={{ padding: 14, paddingHorizontal: 20, gap: 16, borderTopWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
      <View style={{ flexShrink: 0 }}><Txt size={13} muted>{t('total')} · {dayCount(trip.days, lang)}</Txt><Txt size={22} weight="800">{quote ? money(quote.total, lang) : '…'}</Txt></View>
      <Button title={car.instantBook ? t('bookNow') : t('requestBook')} loading={busy} disabled={!available || (delivery && address.length < 5)} onPress={submit} style={{ flex: 1 }} />
    </Row>
  );
  return (
    <Screen edges={['bottom']} bottom={24} footer={footer}>
      <Stack.Screen options={{ title: `${car.make} ${car.model}` }} />
      <Card style={{ padding: 0, overflow: 'hidden', gap: 0 }}><CarHero car={car} height={150} /></Card>
      <TripDates value={trip} onChange={setTrip} />
      <Card style={{ gap: 6 }}>
        <Info label={L('التسليم', 'Return')} value={fmtDate(tripEnd(trip).toISOString(), lang)} />
        {!available ? <Txt color={c.danger} weight="600">{problem || L('السيارة محجوزة بهالفترة، جرّب تواريخ ثانية.', 'Booked for these dates — try other dates.')}</Txt> : null}
      </Card>

      <H2>{t('protection')}</H2>
      {PLANS.map(([p, perDay, ded]) => (
        <Pressable key={p} onPress={() => setPlan(p)} accessibilityRole="radio" accessibilityState={{ checked: plan === p }}
          style={{ borderRadius: 20, borderWidth: 2, borderColor: plan === p ? c.primary : c.line, backgroundColor: plan === p ? c.primarySoft : c.card, padding: 16, gap: 4 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row><Ionicons name={plan === p ? 'radio-button-on' : 'radio-button-off'} size={20} color={plan === p ? c.primary : c.muted} /><Txt weight="700">{t(p as Key)}</Txt></Row>
            <Txt weight="700">{perDay ? `${money(perDay, lang)}${t('perDay')}` : (lang === 'ar' ? 'مجاني' : 'Free')}</Txt>
          </Row>
          <Txt size={14}>{ded ? (lang === 'ar' ? `إذا صار إشي، أقصى إشي بتدفعه من جيبك ${money(ded, lang)}` : `If something happens, the most you pay is ${money(ded, lang)}`) : (lang === 'ar' ? 'إذا صار إشي، ما بتدفع إشي من جيبك' : 'If something happens, you pay nothing out of pocket')}</Txt>
          {p === 'standard' ? <View style={{ alignSelf: 'flex-start', backgroundColor: c.primary, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}><Txt size={11} weight="700" color={c.onPrimary}>{lang === 'ar' ? 'الأكثر اختياراً' : 'Most chosen'}</Txt></View> : null}
        </Pressable>
      ))}

      {car.deliveryAvailable ? (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt weight="700">{t('delivery')} (+{money(car.deliveryFee, lang)})</Txt>
            <Switch value={delivery} onValueChange={setDelivery} trackColor={{ true: c.primary }} />
          </Row>
          {delivery ? <Field label={t('address')} value={address} onChangeText={setAddress} maxLength={200} /> : null}
        </Card>
      ) : null}

      {car.extras.length ? (
        <Card>
          <H2>{L('إضافات', 'Extras')}</H2>
          {car.extras.map((x: any) => (
            <Row key={x.key} style={{ justifyContent: 'space-between' }}>
              <View><Txt weight="600">{x.label[lang]}</Txt><Txt size={12} muted>{money(x.price, lang)} {x.per === 'day' ? L('/يوم', '/day') : L('/رحلة', '/trip')}</Txt></View>
              <Switch accessibilityLabel={x.label[lang]} value={extras.includes(x.key)} onValueChange={(on) => setExtras(on ? [...extras, x.key] : extras.filter((k) => k !== x.key))} trackColor={{ true: c.primary }} />
            </Row>
          ))}
        </Card>
      ) : null}

      <Card>
        <Row style={{ alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}><Field label={L('كود خصم', 'Promo code')} value={code} onChangeText={(v) => { setCode(v); setErr(null); }} autoCapitalize="characters" autoCorrect={false} maxLength={20} /></View>
          <Button small variant="ghost" title={promo ? L('حذف', 'Remove') : L('تطبيق', 'Apply')} disabled={!promo && code.trim().length < 3} onPress={() => { setErr(null); if (promo) { setPromo(undefined); setCode(''); } else setPromo(code.trim()); }} />
        </Row>
        {me && me.user.credit > 0 ? (
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt weight="600">{L('استخدم رصيدي', 'Use my credit')} ({money(me.user.credit, lang)})</Txt>
            <Switch accessibilityLabel={L('استخدم رصيدي', 'Use my credit')} value={credit} onValueChange={setCredit} trackColor={{ true: c.primary }} />
          </Row>
        ) : null}
      </Card>

      <Field label={t('messageHost')} value={message} onChangeText={setMessage} multiline maxLength={600} hint={t('payInApp')} />

      {quote ? (
        <Card>
          <PriceRow label={`${money(quote.averageDay, lang)} × ${quote.days}`} value={money(quote.subtotal, lang)} />
          {quote.discount ? <PriceRow label={t('discount')} value={`-${money(quote.discount, lang)}`} /> : null}
          <PriceRow label={t('serviceFee')} value={money(quote.serviceFee, lang)} />
          <PriceRow label={t('insuranceFee')} value={money(quote.insuranceFee, lang)} />
          {quote.deliveryFee ? <PriceRow label={t('deliveryFee')} value={money(quote.deliveryFee, lang)} /> : null}
          {quote.extrasFee ? <PriceRow label={L('إضافات', 'Extras')} value={money(quote.extrasFee, lang)} /> : null}
          {quote.promoDiscount ? <PriceRow label={`${L('كود', 'Code')} ${quote.promoCode}`} value={`-${money(quote.promoDiscount, lang)}`} /> : null}
          {quote.creditUsed ? <PriceRow label={L('رصيدك', 'Your credit')} value={`-${money(quote.creditUsed, lang)}`} /> : null}
          <Divider />
          <PriceRow label={t('total')} value={money(quote.total, lang)} bold />
          <Txt size={12} muted>+ {t('deposit')} {money(quote.deposit, lang)} — {t('depositHint')}</Txt>
        </Card>
      ) : null}

      <ErrorBox text={err} />
      <Txt size={12} muted center>{lang === 'ar' ? 'ما رح ينخصم إشي قبل ما توقّع العقد وتأكد الدفع.' : "You won't be charged until you sign the agreement and confirm payment."}</Txt>
    </Screen>
  );
}
