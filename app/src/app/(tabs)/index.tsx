import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, RefreshControl, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setStatusBarStyle } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { api } from '../../lib/api';
import { useTheme, radius, night } from '../../lib/theme';
import { useI18n, useL, cityName, fmtDay, fmtShort, dayCount, carCount, Key } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Txt, Row, Chip, Chips, Empty, ErrorBox, Button, H2, Section } from '../../components/ui';
import { CarMap } from '../../components/CarMap';
import { CarCard, FeatureCard, Car } from '../../components/CarCard';
import { CarArt } from '../../components/CarArt';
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
  const { width } = useWindowDimensions();
  const tabSpace = useTabSpace();
  const [city, setCity] = useState<string | null>(null);
  const [type, setType] = useState<string | null>(null);
  const [sort, setSort] = useState<'recommended' | 'price_asc' | 'rating'>('recommended');
  const [instant, setInstant] = useState(false);
  const [trip, setTrip] = useState<TripWindow>(defaultTrip());
  const [sheet, setSheet] = useState(false);
  const [cars, setCars] = useState<Car[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [map, setMap] = useState(false);
  const [pin, setPin] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const y = useRef(new Animated.Value(0)).current;
  const scrollRef = useRef<any>(null);
  const resultsY = useRef(0);

  const load = useCallback(async () => {
    setError(null);
    const q = new URLSearchParams({ start: trip.start.toISOString(), end: tripEnd(trip).toISOString(), sort });
    if (city) q.set('city', city);
    if (type) q.set('type', type);
    if (instant) q.set('instant', 'true');
    try { setCars((await api<{ items: Car[] }>(`/v1/cars?${q}`)).items); } catch (e: any) { setError(e.message); setCars([]); }
  }, [city, type, sort, instant, trip]);
  useEffect(() => { load(); }, [load]);

  // The hero is dark in both modes, so the clock and battery must be light until it scrolls away
  useFocusEffect(useCallback(() => { setStatusBarStyle(scrolled ? 'auto' : 'light'); return () => setStatusBarStyle('auto'); }, [scrolled]));

  const filtered = !!(city || type || instant || sort !== 'recommended');
  const filters = [city, type, instant, sort !== 'recommended'].filter(Boolean).length;
  const featured = !filtered && !map ? (cars || []).filter((x) => x.reviews).sort((a, b) => b.rating - a.rating || b.reviews - a.reviews).slice(0, 5) : [];
  const days = dayCount(trip.days, lang);
  const place = city ? cityName(city, lang) : t('allCities');
  const railW = Math.min(300, width * 0.76);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, direction: isRTL ? 'rtl' : 'ltr' }}>
      <Animated.ScrollView ref={scrollRef} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: tabSpace }}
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

          <View style={{ paddingHorizontal: 16, gap: 16 }}>
            {!filtered && !map ? (
              <PressScale onPress={() => router.push('/assistant')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: radius.lg, backgroundColor: c.primarySoft }}>
                <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="sparkles" size={22} color={c.onPrimary} /></View>
                <View style={{ flex: 1 }}><Txt size={17} weight="700" display>{L('احكيلنا ميزانيتك', 'Tell us your budget')}</Txt><Txt size={14} muted>{L('المساعد بلاقيلك السيارة الأنسب إلها', 'The assistant finds the car that fits it')}</Txt></View>
                <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={20} color={c.primary} />
              </PressScale>
            ) : null}

            <Row onLayout={(e) => { resultsY.current = e.nativeEvent.layout.y; }} style={{ justifyContent: 'space-between', marginTop: 8 }}>
              <H2>{cars ? L(`متاح ${carCount(cars.length, 'ar')}`, `${carCount(cars.length, 'en')} available`) : L('عم ندوّر…', 'Searching…')}</H2>
              <Row>
                <Chip label={filters ? `${t('filters')} (${filters})` : t('filters')} icon="options-outline" active={!!filters} onPress={() => setSheet(true)} />
                <Chip label={map ? L('قائمة', 'List') : L('خريطة', 'Map')} icon={map ? 'list' : 'map-outline'} onPress={() => setMap(!map)} />
              </Row>
            </Row>
            <ErrorBox text={error} />
            {!cars ? [0, 1].map((i) => <View key={i} style={{ height: 330, borderRadius: radius.lg, backgroundColor: c.chip }} />) : null}
            {cars && !cars.length && !error ? <><Empty text={t('noCars')} />{filtered ? <Button variant="ghost" title={L('امسح الفلاتر', 'Clear filters')} onPress={() => { setCity(null); setType(null); setInstant(false); setSort('recommended'); }} /> : null}</> : null}
            {map && cars?.length ? (
              <>
                <CarMap cars={cars} selected={pin} onSelect={setPin} />
                {cars.some((x) => x.id === pin) ? <CarCard car={cars.find((x) => x.id === pin)!} /> : <Txt muted center>{L('اضغط على سعر لتشوف السيارة. المواقع تقريبية لحد ما يتأكد الحجز.', 'Tap a price to see the car. Spots are approximate until a trip is confirmed.')}</Txt>}
              </>
            ) : cars?.map((car, i) => <Rise key={car.id} index={i}><CarCard car={car} /></Rise>)}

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

      {scrolled ? (
        <Rise style={{ position: 'absolute', top: 0, start: 0, end: 0, paddingTop: top + 8, paddingBottom: 10, paddingHorizontal: 16, backgroundColor: c.bg, borderBottomWidth: 1, borderColor: c.line }}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('search')} onPress={() => setSheet(true)} style={{ minHeight: 48, borderRadius: 24, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18 }}>
            <Ionicons name="search" size={18} color={c.primary} /><Txt weight="700" numberOfLines={1} style={{ flex: 1 }}>{place} · {fmtDay(trip.start.toISOString(), lang)}</Txt><Txt size={14} muted>{days}</Txt>
          </Pressable>
        </Rise>
      ) : null}

      {/* Map / list switch that stays in reach while scrolling, like the big rental apps */}
      {cars?.length ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: tabSpace + 4, alignItems: 'center' }}>
          <PressScale accessibilityLabel={map ? L('اعرض كقائمة', 'Show as list') : L('اعرض على الخريطة', 'Show on map')}
            onPress={() => { const next = !map; setMap(next); setPin(null); requestAnimationFrame(() => scrollRef.current?.scrollTo?.({ y: HERO + top + resultsY.current - 70, animated: true })); }}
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
