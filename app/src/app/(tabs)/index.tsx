import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { api } from '../../lib/api';
import { useTheme, radius } from '../../lib/theme';
import { useI18n, cityName, fmtDate, Key } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Txt, Row, Chip, Chips, Empty, ErrorBox, Button } from '../../components/ui';
import { CarMap } from '../../components/CarMap';
import { CarCard, Car } from '../../components/CarCard';
import { TripDates, defaultTrip, tripEnd, TripWindow } from '../../components/TripDates';

const CITIES = ['Amman', 'Aqaba', 'Irbid', 'Dead Sea', 'Zarqa', 'Madaba', 'Salt', 'Jerash'];
const TYPES = ['economy', 'sedan', 'suv', 'luxury', 'van', 'electric', 'pickup', 'sports'];

export default function Explore() {
  const c = useTheme();
  const { t, lang, isRTL } = useI18n();
  const { me } = useAuth();
  const [city, setCity] = useState<string | null>(null);
  const [type, setType] = useState<string | null>(null);
  const [sort, setSort] = useState<'recommended' | 'price_asc' | 'rating'>('recommended');
  const [instant, setInstant] = useState(false);
  const [trip, setTrip] = useState<TripWindow>(defaultTrip());
  const [showDates, setShowDates] = useState(false);
  const [cars, setCars] = useState<Car[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [map, setMap] = useState(false);
  const [pin, setPin] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const q = new URLSearchParams({ start: trip.start.toISOString(), end: tripEnd(trip).toISOString(), sort });
    if (city) q.set('city', city);
    if (type) q.set('type', type);
    if (instant) q.set('instant', 'true');
    try { setCars((await api<{ items: Car[] }>(`/v1/cars?${q}`)).items); } catch (e: any) { setError(e.message); setCars([]); }
  }, [city, type, sort, instant, trip]);

  useEffect(() => { load(); }, [load]);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg, direction: isRTL ? 'rtl' : 'ltr' }}>
      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        contentContainerStyle={{ paddingBottom: 40 }} stickyHeaderIndices={[1]}>
        <LinearGradient colors={[c.hero1, c.hero2]} style={{ padding: 20, paddingTop: 18, gap: 14, borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row style={{ gap: 8 }}>
              <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="car-sport" size={20} color="#fff" /></View>
              <Txt size={22} weight="800" color="#fff">{t('appName')}</Txt>
            </Row>
            {me ? <Txt color="rgba(255,255,255,0.8)">{t('welcome')} {me.user.name.split(' ')[0]} 👋</Txt>
              : <Pressable onPress={() => router.push('/auth')}><Txt weight="700" color="#fff">{t('signIn')}</Txt></Pressable>}
          </Row>
          <Txt size={15} color="rgba(255,255,255,0.85)">{t('tagline')}</Txt>
          <Pressable onPress={() => setShowDates((s) => !s)} accessibilityRole="button"
            style={{ backgroundColor: c.card, borderRadius: radius.lg, padding: 14, gap: 4 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row><Ionicons name="calendar" size={18} color={c.primary} /><Txt weight="700">{fmtDate(trip.start.toISOString(), lang)}</Txt></Row>
              <Txt weight="700" color={c.primary}>{trip.days} {trip.days === 1 ? t('day') : t('days')}</Txt>
            </Row>
            <Txt size={13} muted>{city ? cityName(city, lang) : t('allCities')}</Txt>
          </Pressable>
          {showDates ? <View style={{ backgroundColor: c.card, borderRadius: radius.lg, padding: 14 }}><TripDates value={trip} onChange={setTrip} /></View> : null}
        </LinearGradient>

        <View style={{ backgroundColor: c.bg, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6, gap: 8 }}>
          <Chips>
            <Chip label={t('allCities')} active={!city} onPress={() => setCity(null)} icon="location" />
            {CITIES.map((x) => <Chip key={x} label={cityName(x, lang)} active={city === x} onPress={() => setCity(city === x ? null : x)} />)}
          </Chips>
          <Chips>
            <Chip label={t('instant')} icon="flash" active={instant} onPress={() => setInstant(!instant)} />
            {TYPES.map((x) => <Chip key={x} label={t((x === 'pickup' ? 'pickup_t' : x) as Key)} active={type === x} onPress={() => setType(type === x ? null : x)} />)}
          </Chips>
          <Chips>
            <Chip label={map ? (lang === 'ar' ? 'قائمة' : 'List') : (lang === 'ar' ? 'خريطة' : 'Map')} icon={map ? 'list' : 'map'} active={map} onPress={() => setMap(!map)} />
            {(['recommended', 'price_asc', 'rating'] as const).map((s) => (
              <Chip key={s} icon="swap-vertical" label={t(s === 'recommended' ? 'sortRecommended' : s === 'price_asc' ? 'sortPrice' : 'sortRating')} active={sort === s} onPress={() => setSort(s)} />
            ))}
          </Chips>
        </View>

        <View style={{ padding: 16, gap: 14 }}>
          <ErrorBox text={error} />
          {cars && !cars.length && !error ? <Empty text={t('noCars')} /> : null}
          {map && cars?.length ? (
            <>
              <CarMap cars={cars} selected={pin} onSelect={setPin} />
              {cars.some((x) => x.id === pin) ? <CarCard car={cars.find((x) => x.id === pin)!} /> : <Txt muted center>{lang === 'ar' ? 'اضغط على سعر لتشوف السيارة. المواقع تقريبية لحد ما يتأكد الحجز.' : 'Tap a price to see the car. Spots are approximate until a trip is confirmed.'}</Txt>}
            </>
          ) : cars?.map((car) => <CarCard key={car.id} car={car} />)}

          <LinearGradient colors={[c.gold, '#8A6A12']} style={{ borderRadius: radius.lg, padding: 18, gap: 10 }}>
            <Txt size={18} weight="800" color="#fff">{t('listYourCar')} 💸</Txt>
            <Txt color="rgba(255,255,255,0.9)">{t('becomeHost')}</Txt>
            <Button title={t('newCar')} variant="dark" icon="add-circle" onPress={() => router.push(me ? '/host/new-car' : '/auth')} style={{ alignSelf: 'flex-start' }} small />
          </LinearGradient>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
