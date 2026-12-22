import React, { useEffect, useRef } from 'react';
import { Animated, Easing, ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTheme, radius, night } from '../lib/theme';
import { useI18n, useL, money, dayCount, fmtShort, cityName } from '../lib/i18n';
import { Row, Txt } from './ui';
import { CarHero, Car } from './CarCard';
import { PressScale, nativeDriver, useReducedMotion } from './motion';

export type Offer = { carId: string; start: string; end: string; days: number; plan: string; total: number; why: string; car: Car };
export type Compare = { dates: { start: string; end: string }; rows: { car_id: string; name: string; total: number; per_day: number; deposit: number; seats: number; fuel: string; transmission: string; km_per_day: number; cancel_policy: string; rating: number; reviews: number; available: boolean }[] };
export type Plan = { to: string; toAr: string; km: number; hours: number; fuel: Record<string, number>; types: string[]; tip?: { ar: string; en: string } };

const TYPE = { economy: ['اقتصادية', 'Economy'], sedan: ['سيدان', 'Sedan'], suv: ['SUV', 'SUV'], luxury: ['فخمة', 'Luxury'], van: ['فان', 'Van'], pickup: ['بيك أب', 'Pickup'], electric: ['كهرباء', 'Electric'], sports: ['رياضية', 'Sports'] } as const;
const typeName = (t: string, lang: string) => (TYPE as any)[t]?.[lang === 'ar' ? 0 : 1] ?? t;

/** A ready-made booking: dates and plan chosen. One tap opens the booking screen; paying still needs the person. */
export function OfferCard({ o }: { o: Offer }) {
  const c = useTheme();
  const { lang } = useI18n();
  const L = useL();
  const open = () => router.push({ pathname: '/book/[id]', params: { id: o.carId, start: o.start, days: String(o.days), plan: o.plan } });
  return (
    <PressScale onPress={open} accessibilityLabel={`${o.car.make} ${o.car.model}, ${money(o.total, lang)}. ${L('احجز', 'Book')}`}
      style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: c.card, borderWidth: 1, borderColor: c.primary, width: 290 }}>
      <View>
        <CarHero car={o.car} height={120} />
        <View style={{ position: 'absolute', top: 10, start: 10, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: c.primary }}>
          <Ionicons name="sparkles" size={12} color={c.onPrimary} /><Txt size={12} weight="700" color={c.onPrimary}>{L('اختيار المساعد', "Assistant's pick")}</Txt>
        </View>
      </View>
      <View style={{ padding: 14, gap: 6 }}>
        <Txt size={17} weight="800" display numberOfLines={1}>{o.car.make} {o.car.model} {o.car.year}</Txt>
        <Txt size={13} muted numberOfLines={2}>{o.why}</Txt>
        <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
          <View>
            <Txt size={12} muted>{fmtShort(o.start, lang)} · {dayCount(o.days, lang)}</Txt>
            <Txt size={20} weight="800">{money(o.total, lang)}</Txt>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: c.primary }}>
            <Txt size={15} weight="700" color={c.onPrimary}>{L('احجزها', 'Book it')}</Txt>
            <Ionicons name={lang === 'ar' ? 'arrow-back' : 'arrow-forward'} size={16} color={c.onPrimary} />
          </View>
        </Row>
      </View>
    </PressScale>
  );
}

/** Two or three cars side by side; the cheapest total and the best rating are marked. */
export function CompareCard({ cmp }: { cmp: Compare }) {
  const c = useTheme();
  const { lang } = useI18n();
  const L = useL();
  const cheapest = Math.min(...cmp.rows.map((r) => r.total));
  const best = Math.max(...cmp.rows.map((r) => r.rating || 0));
  const lines: [string, (r: Compare['rows'][number]) => string, ((r: Compare['rows'][number]) => boolean)?][] = [
    [L('المجموع', 'Total'), (r) => money(r.total, lang), (r) => r.total === cheapest],
    [L('التقييم', 'Rating'), (r) => (r.rating ? `★ ${r.rating} (${r.reviews})` : '—'), (r) => !!r.rating && r.rating === best],
    [L('ركاب', 'Seats'), (r) => String(r.seats)],
    [L('كم باليوم', 'km/day'), (r) => String(r.km_per_day)],
    [L('التأمين المسترد', 'Deposit'), (r) => money(r.deposit, lang)],
    [L('الإلغاء', 'Cancellation'), (r) => ({ flexible: L('مرن', 'Flexible'), moderate: L('متوسط', 'Moderate'), strict: L('صارم', 'Strict') } as any)[r.cancel_policy] ?? r.cancel_policy],
  ];
  return (
    <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, overflow: 'hidden' }}>
      <Row style={{ padding: 12, gap: 8, backgroundColor: c.chip }}>
        <Ionicons name="git-compare" size={16} color={c.text} /><Txt weight="700">{L('مقارنة', 'Comparison')} · {fmtShort(cmp.dates.start, lang)}</Txt>
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View>
          <Row style={{ gap: 0 }}>
            <View style={{ width: 104 }} />
            {cmp.rows.map((r) => (
              <PressScale key={r.car_id} onPress={() => router.push(`/car/${r.car_id}`)} style={{ width: 128, padding: 10 }} accessibilityLabel={r.name}>
                <Txt size={13} weight="800" numberOfLines={2}>{r.name}</Txt>
              </PressScale>
            ))}
          </Row>
          {lines.map(([label, val, win]) => (
            <Row key={label} style={{ gap: 0, borderTopWidth: 1, borderColor: c.line }}>
              <Txt size={12} muted style={{ width: 104, padding: 10 }}>{label}</Txt>
              {cmp.rows.map((r) => {
                const w = win?.(r) && cmp.rows.length > 1;
                return <Txt key={r.car_id} size={13} weight={w ? '800' : '500'} color={w ? c.primary : undefined} style={{ width: 128, padding: 10 }}>{val(r)}{w ? ' ✓' : ''}</Txt>;
              })}
            </Row>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

/** Road-trip plan: distance, time, fuel by car type and a local road tip. */
export function PlanCard({ p }: { p: Plan }) {
  const { lang } = useI18n();
  const L = useL();
  const fuels = Object.entries(p.fuel).filter(([t]) => p.types.includes(t));
  return (
    <View style={{ borderRadius: radius.lg, overflow: 'hidden' }}>
      <LinearGradient colors={[night.base, '#3A3152', '#A65A4E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 16, gap: 12 }}>
        <Row style={{ gap: 8 }}><Ionicons name="map" size={18} color="#fff" /><Txt size={12} weight="700" color="rgba(255,255,255,0.7)" style={{ letterSpacing: 1 }}>{L('خطة الطريق', 'ROAD PLAN')}</Txt></Row>
        <Txt size={24} weight="800" display color="#fff">{lang === 'ar' ? p.toAr : p.to}</Txt>
        <Row style={{ gap: 18 }}>
          <View><Txt size={20} weight="800" color="#fff">{p.km}</Txt><Txt size={12} color="rgba(255,255,255,0.7)">{L('كم ذهاب وإياب تقريباً', 'km round trip, approx.')}</Txt></View>
          <View><Txt size={20} weight="800" color="#fff">{p.hours}</Txt><Txt size={12} color="rgba(255,255,255,0.7)">{L('ساعة سواقة بكل اتجاه', 'h driving each way')}</Txt></View>
        </Row>
        {fuels.length ? (
          <Row style={{ flexWrap: 'wrap', gap: 6 }}>
            {fuels.map(([t, v]) => (
              <View key={t} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)' }}>
                <Txt size={12} weight="600" color="#fff">{typeName(t, lang)} · ⛽ {money(v, lang)}</Txt>
              </View>
            ))}
          </Row>
        ) : null}
        {p.tip ? <Txt size={13} color="rgba(255,255,255,0.88)">💡 {lang === 'ar' ? p.tip.ar : p.tip.en}</Txt> : null}
        <Txt size={11} color="rgba(255,255,255,0.55)">{L('المسافة والبنزين تقديرات للتخطيط.', 'Distance and fuel are planning estimates.')}</Txt>
      </LinearGradient>
    </View>
  );
}

export function NoteChip({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const c = useTheme();
  return (
    <Row style={{ alignSelf: 'flex-start', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: c.goldSoft }}>
      <Ionicons name={icon} size={14} color={c.gold} /><Txt size={13} weight="600" color={c.gold}>{text}</Txt>
    </Row>
  );
}

export function alertText(a: { city?: string | null; type?: string | null; maxDay?: number | null; minSeats?: number | null }, lang: 'ar' | 'en') {
  const parts = [a.type && typeName(a.type, lang), a.minSeats && (lang === 'ar' ? `${a.minSeats}+ ركاب` : `${a.minSeats}+ seats`), a.city && cityName(a.city, lang), a.maxDay && (lang === 'ar' ? `≤ ${a.maxDay} د.أ/يوم` : `≤ ${a.maxDay} JOD/day`)].filter(Boolean);
  return parts.join(' · ');
}

/** Three dots that breathe while the assistant thinks. */
export function TypingDots() {
  const c = useTheme();
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: nativeDriver }));
    loop.start();
    return () => loop.stop();
  }, [reduced, v]);
  return (
    <Row style={{ alignSelf: 'flex-start', gap: 6, paddingHorizontal: 16, paddingVertical: 14, borderRadius: radius.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.line }} accessibilityLabel="…">
      {[0, 1, 2].map((i) => (
        <Animated.View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.primary, opacity: reduced ? 0.6 : v.interpolate({ inputRange: [0, (i + 0.5) / 4, (i + 1.5) / 4, 1], outputRange: [0.25, 1, 0.25, 0.25], extrapolate: 'clamp' }) }} />
      ))}
    </Row>
  );
}
