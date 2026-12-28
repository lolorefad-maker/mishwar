import React, { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { api } from '../../lib/api';
import { useTheme, radius, night } from '../../lib/theme';
import { useI18n, useL, money, cityName, Key } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Txt, Row, Card, Button, Stars, Badges, Loading, ErrorBox, H2, Divider, Section, Info, Avatar } from '../../components/ui';
import { PressScale, Rise, nativeDriver } from '../../components/motion';
import { CarHero, Car } from '../../components/CarCard';
import { ReportSheet } from '../../components/ReportSheet';
import { Sheet } from '../../components/Sheet';
import { TripDates, defaultTrip, tripEnd, TripWindow } from '../../components/TripDates';
import { fmtShort, fmtTime, dayCount } from '../../lib/i18n';

type Full = Car & { mileageLimit: number; fuelPolicy: string; cancelPolicy: string; cancelPolicyText: { ar: string; en: string }; features: string[]; description?: string; rules?: string; weekendPrice: number | null; minDays: number; extraKmPrice: number; extras: { key: string; price: number; per: 'day' | 'trip'; label: { ar: string; en: string } }[] };
type Review = { rating: number; comment: string | null; created_at: string; author: string; reply: string | null };


export default function CarScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  const { t, lang, isRTL } = useI18n();
  const L = useL();
  const { me } = useAuth();
  const [data, setData] = useState<{ car: Full; reviews: Review[]; favorite: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState(0);
  const [reporting, setReporting] = useState(false);
  const [trip, setTrip] = useState<TripWindow>(defaultTrip());
  const [dates, setDates] = useState(false);
  const [price, setPrice] = useState<{ total: number; available: boolean; problem: string | null } | null>(null);
  const [allReviews, setAllReviews] = useState(false);
  const { width } = useWindowDimensions();
  const HERO = Math.round(Math.min(500, Math.max(270, width / 1.35))); // keeps the whole car in the frame on a phone
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(0)).current;

  useEffect(() => { api(`/v1/cars/${id}`).then(setData).catch((e) => setError(e.message)); }, [id]);
  // The full price for the chosen dates, so the renter sees what they pay before tapping book.
  useEffect(() => {
    let live = true;
    api<{ quote: { total: number }; available: boolean; problem: string | null }>(`/v1/cars/${id}/quote`, { body: { start: trip.start.toISOString(), end: tripEnd(trip).toISOString() } })
      .then((r) => live && setPrice({ total: r.quote.total, available: r.available, problem: r.problem })).catch(() => live && setPrice(null));
    return () => { live = false; };
  }, [id, trip]);
  if (error) return <SafeAreaView style={{ flex: 1, padding: 16, backgroundColor: c.bg }}><ErrorBox text={error} /></SafeAreaView>;
  if (!data) return <Loading />;
  const car = data.car;
  const mine = me?.user.id === car.host.id;

  const toggleFav = async () => {
    if (!me) return router.push('/auth');
    await api(`/v1/users/me/favorites/${car.id}`, { method: data.favorite ? 'DELETE' : 'PUT' });
    setData({ ...data, favorite: !data.favorite });
  };

  const book = () => {
    if (!me) return router.push('/auth');
    if (me.user.kycStatus !== 'verified') return router.push('/verify');
    router.push({ pathname: '/book/[id]', params: { id: car.id, start: trip.start.toISOString(), days: String(trip.days) } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, direction: isRTL ? 'rtl' : 'ltr' }}>
      <Animated.ScrollView scrollEventThrottle={16} onScroll={Animated.event([{ nativeEvent: { contentOffset: { y } } }], { useNativeDriver: nativeDriver })} contentContainerStyle={{ paddingBottom: 130 + insets.bottom }}>
        <Animated.View style={{ transform: [{ translateY: y.interpolate({ inputRange: [-200, 0, HERO], outputRange: [-100, 0, HERO * 0.4] }) }, { scale: y.interpolate({ inputRange: [-200, 0, 1], outputRange: [1.4, 1, 1] }) }] }}>
          {car.photos.length > 1 ? (
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}
              onScroll={(e) => setPhoto(Math.round(Math.abs(e.nativeEvent.contentOffset.x) / Math.max(1, e.nativeEvent.layoutMeasurement.width)))} scrollEventThrottle={32}>
              {car.photos.map((p, i) => <View key={p} style={{ width }}><CarHero car={{ ...car, photos: [car.photos[i]] }} height={HERO} /></View>)}
            </ScrollView>
          ) : <CarHero car={car} height={HERO} />}
          {car.photos.length > 1 ? <View style={{ position: 'absolute', bottom: 46, end: 16, backgroundColor: 'rgba(7,11,18,0.7)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 }}><Txt size={13} weight="600" color="#fff">{photo + 1}/{car.photos.length}</Txt></View> : null}
        </Animated.View>

        <View style={{ marginTop: -32, backgroundColor: c.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl }}>
        <View style={{ padding: 20, paddingTop: 26, gap: 28, width: '100%', maxWidth: 680, alignSelf: 'center' }}>
          <Rise style={{ gap: 8 }}>
            <Txt size={30} weight="800" accessibilityRole="header">{car.make} {car.model}</Txt>
            <Row style={{ gap: 10, flexWrap: 'wrap' }}>
              <Stars value={car.rating} count={car.reviews} size={15} />
              <Txt muted>{car.year}</Txt>
              <Txt muted>{car.trips} {t('trips_n')}</Txt>
              <Txt muted>{cityName(car.city, lang)}{car.area ? `${L('، ', ', ')}${car.area}` : ''}</Txt>
            </Row>
          </Rise>

          <PressScale onPress={() => setDates(true)} accessibilityLabel={L('غيّر مواعيد الرحلة', 'Change trip dates')}>
            <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, overflow: 'hidden' }}>
              <Row style={{ padding: 18, gap: 16 }}>
                {([[L('بداية الرحلة', 'Trip start'), trip.start.toISOString()], [L('نهاية الرحلة', 'Trip end'), tripEnd(trip).toISOString()]] as const).map(([label, at], i) => (
                  <React.Fragment key={label}>
                    {i ? <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: c.line }} /> : null}
                    <View style={{ flex: 1, gap: 2 }}>
                      <Txt size={13} muted>{label}</Txt>
                      <Txt size={17} weight="700" numberOfLines={1} adjustsFontSizeToFit>{fmtShort(at, lang)}</Txt>
                      <Txt size={14} muted>{fmtTime(at, lang)}</Txt>
                    </View>
                  </React.Fragment>
                ))}
              </Row>
              <Row style={{ justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: price && !price.available ? c.dangerSoft : c.primarySoft }}>
                <Txt size={14} weight="600" color={price && !price.available ? c.danger : c.text} style={{ flex: 1 }}>
                  {price && !price.available ? (price.problem || L('محجوزة بهالمواعيد، غيّرها', 'Booked on these dates, change them')) : L('اضغط لتغيير المواعيد', 'Tap to change dates')}
                </Txt>
                <Ionicons name="calendar-outline" size={18} color={c.primary} />
              </Row>
            </View>
          </PressScale>

          <Row style={{ flexWrap: 'wrap', gap: 10 }}>
            {([
              ['people-outline', String(car.seats), t('seats')], ['cog-outline', t(car.transmission as Key), t('transmission')], [car.fuel === 'electric' ? 'flash-outline' : 'water-outline', t(car.fuel as Key), t('fuel')],
              ['speedometer-outline', `${car.mileageLimit}`, t('kmDay')], ...(car.deliveryAvailable ? [['navigate-outline', money(car.deliveryFee, lang), t('delivery')]] : []), ...(car.instantBook ? [['flash', L('فوري', 'Instant'), L('بدون انتظار', 'No waiting')]] : []),
            ] as [any, string, string][]).map(([icon, value, label]) => (
              <View key={label} style={{ flexGrow: 1, flexBasis: '30%', backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 20, padding: 14, gap: 2 }}>
                <Ionicons name={icon} size={20} color={c.primary} />
                <Txt size={16} weight="700" numberOfLines={1} adjustsFontSizeToFit style={{ marginTop: 6 }}>{value}</Txt>
                <Txt size={13} muted numberOfLines={1}>{label}</Txt>
              </View>
            ))}
          </Row>

          <PressScale onPress={() => router.push(`/user/${car.host.id}`)} accessibilityLabel={`${t('hostedBy')} ${car.host.name}`}>
            <Card>
              <Row style={{ gap: 14 }}>
                <Avatar name={car.host.name} size={54} />
                <View style={{ flex: 1 }}><Txt size={13} muted>{t('hostedBy')}</Txt><Txt weight="700" display size={18}>{car.host.name}</Txt></View>
                <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={c.muted} />
              </Row>
              <Badges list={car.host.badges} />
            </Card>
          </PressScale>

          {car.description ? <Section title={t('description')}><Txt size={16}>{car.description}</Txt></Section> : null}
          {car.features?.length ? <Section title={t('features')}>
            <Row style={{ flexWrap: 'wrap', gap: 8 }}>{car.features.map((f) => <Row key={f} style={{ gap: 6, backgroundColor: c.primarySoft, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}><Ionicons name="checkmark" size={15} color={c.primary} /><Txt size={14} weight="600">{f}</Txt></Row>)}</Row>
          </Section> : null}

          <Section title={L('قبل ما تحجز', 'Before you book')}>
            <Card>
              <Info label={t('deposit')} value={money(car.deposit, lang)} />
              <Txt size={13} muted>{t('depositHint')}</Txt>
              <Divider />
              <Info label={t('cancelPolicy')} value={t(car.cancelPolicy as Key)} />
              <Txt size={13} muted>{car.cancelPolicyText[lang]}</Txt>
              <Divider />
              <Info label={t('fuelPolicy')} value={t(car.fuelPolicy as Key)} />
              <Info label={L('الكيلو الزايد', 'Extra kilometre')} value={money(car.extraKmPrice, lang)} />
              {car.weekendPrice ? <Info label={L('الجمعة والسبت', 'Fridays and Saturdays')} value={money(car.weekendPrice, lang)} /> : null}
              {car.minDays > 1 ? <Info label={L('أقل مدة', 'Minimum trip')} value={`${car.minDays} ${t('days')}`} /> : null}
            </Card>
          </Section>

          {car.extras.length ? <Section title={L('إضافات', 'Extras')}>
            <Card>{car.extras.map((x) => <Info key={x.key} label={x.label[lang]} value={`${money(x.price, lang)} ${x.per === 'day' ? L('/يوم', '/day') : L('/رحلة', '/trip')}`} />)}</Card>
          </Section> : null}

          {car.rules ? <Section title={t('rules')}><Txt size={16}>{car.rules}</Txt></Section> : null}

          <View style={{ gap: 10 }}>
            <H2>{t('reviews')}</H2>
            {data.reviews.length ? (
              <Row style={{ gap: 14, paddingVertical: 6 }}>
                <Txt size={44} weight="800" display>{car.rating.toFixed(1)}</Txt>
                <View style={{ gap: 4 }}><Stars value={car.rating} size={16} /><Txt size={13} muted>{L(`من ${data.reviews.length} تقييم · ${car.trips} رحلة`, `${data.reviews.length} ratings · ${car.trips} trips`)}</Txt></View>
              </Row>
            ) : <Txt muted>{L('لسا ما في تقييمات. كون أول واحد!', 'No reviews yet. Be the first!')}</Txt>}
            {(allReviews ? data.reviews : data.reviews.slice(0, 3)).map((r, i) => (
              <Card key={i} style={{ gap: 6 }}>
                <Row style={{ justifyContent: 'space-between' }}><Txt weight="700">{r.author}</Txt><Stars value={r.rating} /></Row>
                {r.comment ? <Txt size={14}>{r.comment}</Txt> : null}
                {r.reply ? <View style={{ backgroundColor: c.chip, borderRadius: 12, padding: 10 }}><Txt size={12} weight="700">{L('رد المالك', 'Owner reply')}</Txt><Txt size={14}>{r.reply}</Txt></View> : null}
                <Txt size={12} muted>{r.created_at.slice(0, 10)}</Txt>
              </Card>
            ))}
            {data.reviews.length > 3 && !allReviews ? <Button variant="ghost" title={L(`اعرض كل التقييمات (${data.reviews.length})`, `Show all ${data.reviews.length} reviews`)} onPress={() => setAllReviews(true)} /> : null}
          </View>

          {me && !mine ? <Button title={t('report')} variant="ghost" icon="flag-outline" onPress={() => setReporting(true)} small style={{ alignSelf: 'flex-start' }} /> : null}
        </View>
        </View>
      </Animated.ScrollView>

      <Row style={{ position: 'absolute', top: insets.top + 10, start: 16, end: 16, justifyContent: 'space-between' }}>
        {([['back', isRTL ? 'arrow-forward' : 'arrow-back', () => (router.canGoBack() ? router.back() : router.replace('/')), '#fff'], ['favorite', data.favorite ? 'heart' : 'heart-outline', toggleFav, data.favorite ? '#FF7A7E' : '#fff']] as const).map(([key, icon, fn, color]) => (
          <Pressable key={key} onPress={fn} accessibilityRole="button" accessibilityLabel={key === 'back' ? t('back') : L('المفضلة', 'Favourite')} accessibilityState={key === 'favorite' ? { selected: data.favorite } : undefined}
            style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(7,11,18,0.72)', borderWidth: 1, borderColor: night.line, opacity: pressed ? 0.7 : 1 })}>
            <Ionicons name={icon} size={22} color={color} />
          </Pressable>
        ))}
      </Row>

      <View pointerEvents="box-none" style={{ position: 'absolute', bottom: Math.max(insets.bottom, 14), start: 0, end: 0, paddingHorizontal: 14, alignItems: 'center' }}>
        <Row style={{ width: '100%', maxWidth: 520, justifyContent: 'space-between', backgroundColor: '#0C1017', borderWidth: 1, borderColor: night.line, borderRadius: 38, padding: 10, paddingStart: 24, boxShadow: '0 14px 34px rgba(0,0,0,0.32)' }}>
          <Pressable onPress={() => setDates(true)} accessibilityRole="button" accessibilityLabel={L('المواعيد والسعر', 'Dates and price')} style={{ flexShrink: 1 }}>
            <Txt size={20} weight="800" color="#fff">{price ? money(price.total, lang) : money(car.priceDay, lang)}{price ? null : <Txt color={night.muted} size={14}>{t('perDay')}</Txt>}</Txt>
            <Txt size={12} color={night.muted} style={{ textDecorationLine: 'underline' }}>{price ? `${L('المجموع', 'Total')} · ${dayCount(trip.days, lang)}` : L('اختار المواعيد', 'Pick dates')}</Txt>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={mine ? () => router.push('/host') : book} style={({ pressed }) => ({ minHeight: 54, borderRadius: 27, paddingHorizontal: 26, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: night.mint, opacity: pressed ? 0.8 : 1 })}>
            <Txt size={16} weight="700" color="#04150E">{mine ? t('hostMode') : car.instantBook ? t('bookNow') : t('requestBook')}</Txt>
          </Pressable>
        </Row>
      </View>
      <Sheet visible={dates} onClose={() => setDates(false)} title={L('مواعيد الرحلة', 'Trip dates')}
        footer={<Button title={price ? (price.available ? L(`تمام · ${money(price.total, lang)}`, `Done · ${money(price.total, lang)}`) : L('محجوزة، جرّب مواعيد ثانية', 'Booked, try other dates')) : L('عم نحسب…', 'Working it out…')} disabled={!price?.available} onPress={() => setDates(false)} />}>
        <TripDates value={trip} onChange={setTrip} />
      </Sheet>
      <ReportSheet visible={reporting} onClose={() => setReporting(false)} targetType="car" targetId={car.id} onDone={() => Alert.alert('✓', t('reportSent'))} />
    </View>
  );
}
