import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, RefreshControl, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setStatusBarStyle } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { api } from '../../lib/api';
import { useTheme, radius, night } from '../../lib/theme';
import { useI18n, useL, money, cityName, fmtDay, fmtShort, dayCount, carCount, Key } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Txt, Row, Chip, Chips, Empty, ErrorBox, Button, H2, Section } from '../../components/ui';
import { CarMap } from '../../components/CarMap';
import { CarCard, FeatureCard, Car } from '../../components/CarCard';
import { CarArt } from '../../components/CarArt';
import { PlaceCard } from '../../components/PlaceCard';
import { DuskScene } from '../../components/DuskScene';
import { Sheet } from '../../components/Sheet';
import { PressScale, Rise, nativeDriver } from '../../components/motion';
import { useTabSpace } from '../../components/TabBar';
import { TripDates, defaultTrip, tripEnd, TripWindow } from '../../components/TripDates';

const CITIES = ['Amman', 'Aqaba', 'Irbid', 'Dead Sea', 'Zarqa', 'Madaba', 'Salt', 'Jerash'];
const TYPES = ['economy', 'sedan', 'suv', 'luxury', 'van', 'electric', 'pickup', 'sports'];
const typeKey = (x: string) => (x === 'pickup' ? 'pickup_t' : x) as Key;
const HERO = 430;

export default function Explore() {
  const c = useTheme();
  const { t, lang, isRTL } = useI18n();
  const L = useL();
  const { me } = useAuth();
  const { top } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const tabSpace = useTabSpace();
  const [city, setCity] = useState<string | null>(null);
  const [type, setType] = useState<string | null>(null);
  const [sort, setSort] = useState<'recommended' | 'price_asc' | 'rating'>('recommended');
  const [instant, setInstant] = useState(false);
  const [delivery, setDelivery] = useState(false);
  const [trip, setTrip] = useState<TripWindow>(defaultTrip());
  const [sheet, setSheet] = useState(false);
  const [cars, setCars] = useState<Car[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [map, setMap] = useState(false);
  const [pin, setPin] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const y = useRef(new Animated.Value(0)).current;

  const load = useCallback(async () => {
    setError(null);
    const q = new URLSearchParams({ start: trip.start.toISOString(), end: tripEnd(trip).toISOString(), sort });
    if (city) q.set('city', city);
    if (type) q.set('type', type);
    if (instant) q.set('instant', 'true');
    if (delivery) q.set('delivery', 'true');
    try { setCars((await api<{ items: Car[] }>(`/v1/cars?${q}`)).items); } catch (e: any) { setError(e.message); setCars([]); }
  }, [city, type, sort, instant, delivery, trip]);
  useEffect(() => { load(); }, [load]);

  // The hero is dark in both modes, so the clock and battery must be light until it scrolls away
  useFocusEffect(useCallback(() => { setStatusBarStyle(scrolled ? 'auto' : 'light'); return () => setStatusBarStyle('auto'); }, [scrolled]));

  const filtered = !!(city || type || instant || delivery || sort !== 'recommended');
  const filters = [city, type, instant, delivery, sort !== 'recommended'].filter(Boolean).length;
  const featured = !filtered ? (cars || []).filter((x) => x.reviews).sort((a, b) => b.rating - a.rating || b.reviews - a.reviews).slice(0, 5) : [];
  // Cities that really have cars for these dates, busiest first, with their lowest daily price
  const places = !filtered ? CITIES.map((x) => { const own = (cars || []).filter((k) => k.city === x); return { city: x, n: own.length, from: Math.min(...own.map((k) => k.priceDay)) }; }).filter((x) => x.n).sort((a, b) => b.n - a.n) : [];
  const days = dayCount(trip.days, lang);
  const place = city ? cityName(city, lang) : t('allCities');
  const railW = Math.min(300, width * 0.76);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, direction: isRTL ? 'rtl' : 'ltr' }}>
      <Animated.ScrollView scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: tabSpace }}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y } } }], { useNativeDriver: nativeDriver, listener: (e: any) => setScrolled(e.nativeEvent.contentOffset.y > HERO - 90) })}
        refreshControl={<RefreshControl tintColor="#fff" progressViewOffset={top} refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <View style={{ height: HERO + top, backgroundColor: night.base, overflow: 'hidden' }}>
          <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, transform: [{ translateY: y.interpolate({ inputRange: [-200, 0, HERO], outputRange: [-60, 0, HERO * 0.35] }) }] }}>
            <DuskScene flip={isRTL} road={84} car={0.7} active={!scrolled} />
          </Animated.View>
          <View style={{ padding: 20, paddingTop: top + 14, gap: 22 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Txt size={22} weight="800" color="#fff">{t('appName')}</Txt>
              <Pressable accessibilityRole="button" onPress={() => router.push(me ? '/profile' : '/auth')} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: night.glass, borderWidth: 1, borderColor: night.line, justifyContent: 'center' }}>
                <Txt size={14} weight="600" color="#fff">{me ? `${t('welcome')} ${me.user.name.split(' ')[0]}` : t('signIn')}</Txt>
              </Pressable>
            </Row>
            <Rise style={{ gap: 8 }}>
              <Txt size={Math.min(42, Math.round(width * 0.108))} weight="800" color="#fff" accessibilityRole="header">{L('وين مشوارك؟', 'Where to next?')}</Txt>
              <Txt size={16} color={night.muted} style={{ maxWidth: 320 }}>{t('tagline')}</Txt>
            </Rise>
          </View>
        </View>

        <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
          <PressScale onPress={() => setSheet(true)} accessibilityLabel={`${t('search')}: ${place}, ${fmtDay(trip.start.toISOString(), lang)}, ${days}`} containerStyle={{ marginHorizontal: 16, marginTop: -40 }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.card, borderRadius: radius.lg, padding: 12, paddingStart: 20, borderWidth: 1, borderColor: c.line, boxShadow: `0 16px 36px ${c.shadow}` }}>
            <View style={{ flex: 1 }}><Txt size={13} muted>{L('من وين', 'Pick up')}</Txt><Txt size={16} weight="700" numberOfLines={1}>{place}</Txt></View>
            <View style={{ width: 1, height: 34, backgroundColor: c.line }} />
            <View style={{ flex: 1.3 }}><Txt size={13} muted>{L('متى', 'When')} · {days}</Txt><Txt size={16} weight="700" numberOfLines={1}>{fmtShort(trip.start.toISOString(), lang)}</Txt></View>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="search" size={22} color={c.onPrimary} /></View>
          </PressScale>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingVertical: 20 }}>
            {TYPES.map((x) => {
              const on = type === x;
              return (
                <PressScale key={x} onPress={() => setType(on ? null : x)} accessibilityLabel={t(typeKey(x))} accessibilityState={{ selected: on }}
                  style={{ width: 104, height: 88, borderRadius: 20, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 10, gap: 8, backgroundColor: on ? c.ink : c.card, borderWidth: 1, borderColor: on ? c.ink : c.line }}>
                  <CarArt type={x} width={78} flip={isRTL} lights={false} />
                  <Txt size={14} weight="600" color={on ? c.bg : c.text}>{t(typeKey(x))}</Txt>
                </PressScale>
              );
            })}
          </ScrollView>

          {featured.length > 1 ? (
            <View style={{ gap: 14, paddingBottom: 28 }}>
              <View style={{ paddingHorizontal: 20 }}><H2>{L('الأعلى تقييماً', 'Loved by renters')}</H2></View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={railW + 12} decelerationRate="fast" contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}>
                {featured.map((car, i) => <Rise key={car.id} index={i}><FeatureCard car={car} width={railW} /></Rise>)}
              </ScrollView>
            </View>
          ) : null}

          {places.length > 1 ? (
            <View style={{ gap: 14, paddingBottom: 28 }}>
              <View style={{ paddingHorizontal: 20 }}><H2>{L('وين رايح؟', 'Pick a place')}</H2></View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={180} decelerationRate="fast" contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}>
                {places.map((p) => <PlaceCard key={p.city} city={p.city} title={cityName(p.city, lang)} onPress={() => setCity(p.city)}
                  subtitle={L(`${carCount(p.n, 'ar')} · من ${money(p.from, lang)}`, `${carCount(p.n, 'en')} · from ${money(p.from, lang)}`)} />)}
              </ScrollView>
            </View>
          ) : null}

          <View style={{ paddingHorizontal: 16, gap: 16 }}>
            {!filtered ? (
              <PressScale onPress={() => router.push('/assistant')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: radius.lg, backgroundColor: c.primarySoft }}>
                <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="sparkles" size={22} color={c.onPrimary} /></View>
                <View style={{ flex: 1 }}><Txt size={17} weight="700" display>{L('احكيلنا ميزانيتك', 'Tell us your budget')}</Txt><Txt size={14} muted>{L('المساعد بلاقيلك السيارة الأنسب إلها', 'The assistant finds the car that fits it')}</Txt></View>
                <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={20} color={c.primary} />
              </PressScale>
            ) : null}

            <Row style={{ justifyContent: 'space-between', marginTop: 8 }}>
              <H2>{cars ? L(`متاح ${carCount(cars.length, 'ar')}`, `${carCount(cars.length, 'en')} available`) : L('عم ندوّر…', 'Searching…')}</H2>
            </Row>
            {/* Quick filters, one tap each, like the big rental apps; the full set stays in the sheet */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
              <Chip label={filters ? `${t('filters')} (${filters})` : t('filters')} icon="options-outline" active={!!filters} onPress={() => setSheet(true)} />
              <Chip label={L('الأرخص', 'Lowest price')} icon="pricetag-outline" active={sort === 'price_asc'} onPress={() => setSort(sort === 'price_asc' ? 'recommended' : 'price_asc')} />
              <Chip label={L('الأعلى تقييماً', 'Top rated')} icon="star-outline" active={sort === 'rating'} onPress={() => setSort(sort === 'rating' ? 'recommended' : 'rating')} />
              <Chip label={t('instant')} icon="flash-outline" active={instant} onPress={() => setInstant(!instant)} />
              <Chip label={L('توصيل لعندك', 'Delivered to you')} icon="navigate-outline" active={delivery} onPress={() => setDelivery(!delivery)} />
            </ScrollView>
            <ErrorBox text={error} />
            {!cars ? [0, 1].map((i) => <View key={i} style={{ height: 330, borderRadius: radius.lg, backgroundColor: c.chip }} />) : null}
            {cars && !cars.length && !error ? <><Empty text={t('noCars')} />{filtered ? <Button variant="ghost" title={L('امسح الفلاتر', 'Clear filters')} onPress={() => { setCity(null); setType(null); setInstant(false); setDelivery(false); setSort('recommended'); }} /> : null}</> : null}
            {cars?.map((car, i) => <Rise key={car.id} index={i} style={{ marginBottom: 12 }}><CarCard car={car} /></Rise>)}

            <View style={{ gap: 20, paddingVertical: 20, paddingHorizontal: 4 }}>
              <H2>{L('ليش مشوار؟', 'Why Mishwar')}</H2>
              {([
                ['shield-checkmark-outline', L('ناس موثّقة', 'Verified people'), L('الكل بيوثّق هويته قبل ما يستأجر أو يأجّر.', 'Everyone verifies their ID before renting or hosting.')],
                ['camera-outline', L('صور قبل وبعد', 'Photos before and after'), L('السيارة بتتصوّر عند الاستلام والتسليم، فبيضل في دليل.', 'The car is photographed at pick-up and return, so there is always a record.')],
                ['receipt-outline', L('السعر واضح من الأول', 'The full price up front'), L('المجموع اللي بتشوفه شامل رسوم الخدمة والحماية.', 'The total you see includes the service fee and protection.')],
              ] as const).map(([icon, title, body]) => (
                <Row key={icon} style={{ gap: 16, alignItems: 'flex-start' }}>
                  <Ionicons name={icon} size={26} color={c.primary} style={{ marginTop: 2 }} />
                  <View style={{ flex: 1, gap: 2 }}><Txt size={17} weight="700">{title}</Txt><Txt size={15} muted>{body}</Txt></View>
                </Row>
              ))}
            </View>

            <View style={{ borderRadius: radius.xl, overflow: 'hidden', backgroundColor: night.base, height: 330, marginTop: 12 }}>
              <DuskScene type="luxury" flip={!isRTL} road={50} car={0.62} active={scrolled} />
              <View style={{ padding: 22, gap: 6, alignItems: 'flex-start' }}>
                <Txt size={26} weight="800" color="#fff">{t('listYourCar')}</Txt>
                <Txt size={15} color={night.muted}>{t('becomeHost')}</Txt>
                <Pressable accessibilityRole="button" onPress={() => router.push(me ? '/host/new-car' : '/auth')} style={({ pressed }) => ({ marginTop: 10, minHeight: 48, borderRadius: 24, paddingHorizontal: 22, backgroundColor: '#fff', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}><Txt weight="700" color={night.base}>{t('newCar')}</Txt></Pressable>
              </View>
            </View>
          </View>
        </View>
      </Animated.ScrollView>

      {scrolled && !map ? (
        <Rise style={{ position: 'absolute', top: 0, start: 0, end: 0, paddingTop: top + 8, paddingBottom: 10, paddingHorizontal: 16, backgroundColor: c.bg, borderBottomWidth: 1, borderColor: c.line }}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('search')} onPress={() => setSheet(true)} style={{ minHeight: 48, borderRadius: 24, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18 }}>
            <Ionicons name="search" size={18} color={c.primary} /><Txt weight="700" numberOfLines={1} style={{ flex: 1 }}>{place} · {fmtDay(trip.start.toISOString(), lang)}</Txt><Txt size={14} muted>{days}</Txt>
          </Pressable>
        </Rise>
      ) : null}

      {map && cars?.length ? (
        <View style={{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, backgroundColor: c.bg }}>
          <CarMap cars={cars} selected={pin} onSelect={setPin} height={height} flat />
          <View style={{ position: 'absolute', top: top + 8, start: 16, end: 16 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('search')} onPress={() => setSheet(true)} style={{ minHeight: 52, borderRadius: 26, backgroundColor: c.card, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, boxShadow: `0 8px 24px ${c.shadow}` }}>
              <Ionicons name="search" size={18} color={c.primary} /><Txt weight="700" numberOfLines={1} style={{ flex: 1 }}>{place} · {fmtDay(trip.start.toISOString(), lang)}</Txt>
              <Txt size={14} muted>{L(`${cars.length} سيارة`, `${cars.length} cars`)}</Txt>
            </Pressable>
          </View>
          {cars.some((x) => x.id === pin) ? (
            <View style={{ position: 'absolute', start: 16, end: 16, bottom: tabSpace + 64, backgroundColor: c.card, borderRadius: radius.lg, padding: 10, boxShadow: `0 12px 32px ${c.shadow}` }}>
              <CarCard car={cars.find((x) => x.id === pin)!} compact wide />
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Map / list switch that stays in reach while scrolling, like the big rental apps */}
      {cars?.length ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: tabSpace + 4, alignItems: 'center' }}>
          <PressScale accessibilityLabel={map ? L('اعرض كقائمة', 'Show as list') : L('اعرض على الخريطة', 'Show on map')}
            onPress={() => { setMap(!map); setPin(null); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 20, borderRadius: 24, backgroundColor: c.ink, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 8 }}>
            <Ionicons name={map ? 'list' : 'map'} size={18} color={c.bg} />
            <Txt weight="700" color={c.bg}>{map ? L('القائمة', 'List') : L('الخريطة', 'Map')}</Txt>
          </PressScale>
        </View>
      ) : null}

      <Sheet visible={sheet} onClose={() => setSheet(false)} title={L('خطّط مشوارك', 'Plan your trip')}
        footer={<Button title={cars ? (cars.length ? L(`اعرض ${carCount(cars.length, 'ar')}`, `Show ${carCount(cars.length, 'en')}`) : L('ما في نتائج', 'No results')) : L('عم ندوّر…', 'Searching…')} disabled={!cars?.length} onPress={() => setSheet(false)} />}>
        <Section title={t('whereTo')}>
          <Row style={{ flexWrap: 'wrap' }}>
            <Chip label={t('allCities')} active={!city} onPress={() => setCity(null)} />
            {CITIES.map((x) => <Chip key={x} label={cityName(x, lang)} active={city === x} onPress={() => setCity(city === x ? null : x)} />)}
          </Row>
        </Section>
        <Section title={L('متى وكم يوم؟', 'When, and for how long?')}><TripDates value={trip} onChange={setTrip} /></Section>
        <Section title={t('type')}><Chips>{TYPES.map((x) => <Chip key={x} label={t(typeKey(x))} active={type === x} onPress={() => setType(type === x ? null : x)} />)}</Chips></Section>
        <Section title={L('الترتيب والحجز', 'Sort and booking')}>
          <Row style={{ flexWrap: 'wrap' }}>
            <Chip label={t('instant')} icon="flash" active={instant} onPress={() => setInstant(!instant)} />
            {(['recommended', 'price_asc', 'rating'] as const).map((s) => <Chip key={s} label={t(s === 'recommended' ? 'sortRecommended' : s === 'price_asc' ? 'sortPrice' : 'sortRating')} active={sort === s} onPress={() => setSort(s)} />)}
          </Row>
        </Section>
      </Sheet>
    </View>
  );
}
