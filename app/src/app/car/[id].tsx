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

type Full = Car & { mileageLimit: number; fuelPolicy: string; cancelPolicy: string; cancelPolicyText: { ar: string; en: string }; features: string[]; description?: string; rules?: string; weekendPrice: number | null; minDays: number; extraKmPrice: number; extras: { key: string; price: number; per: 'day' | 'trip'; label: { ar: string; en: string } }[] };
type Review = { rating: number; comment: string | null; created_at: string; author: string; reply: string | null };

const HERO = 360;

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
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(0)).current;

  useEffect(() => { api(`/v1/cars/${id}`).then(setData).catch((e) => setError(e.message)); }, [id]);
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
    router.push(`/book/${car.id}`);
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
            <H2>{t('reviews')} ({data.reviews.length})</H2>
            {data.reviews.map((r, i) => (
              <Card key={i} style={{ gap: 6 }}>
                <Row style={{ justifyContent: 'space-between' }}><Txt weight="700">{r.author}</Txt><Stars value={r.rating} /></Row>
                {r.comment ? <Txt size={14}>{r.comment}</Txt> : null}
                {r.reply ? <View style={{ backgroundColor: c.chip, borderRadius: 12, padding: 10 }}><Txt size={12} weight="700">{L('رد المالك', 'Owner reply')}</Txt><Txt size={14}>{r.reply}</Txt></View> : null}
                <Txt size={12} muted>{r.created_at.slice(0, 10)}</Txt>
              </Card>
            ))}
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
          <Txt size={22} weight="800" color="#fff">{money(car.priceDay, lang)}<Txt color={night.muted} size={14}>{t('perDay')}</Txt></Txt>
          <Pressable accessibilityRole="button" onPress={mine ? () => router.push('/host') : book} style={({ pressed }) => ({ minHeight: 54, borderRadius: 27, paddingHorizontal: 26, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: night.mint, opacity: pressed ? 0.8 : 1 })}>
            <Txt size={16} weight="700" color="#04150E">{mine ? t('hostMode') : car.instantBook ? t('bookNow') : t('requestBook')}</Txt>
          </Pressable>
        </Row>
      </View>
      <ReportSheet visible={reporting} onClose={() => setReporting(false)} targetType="car" targetId={car.id} onDone={() => Alert.alert('✓', t('reportSent'))} />
    </View>
  );
}
