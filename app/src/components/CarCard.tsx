import React from 'react';
import { Image, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTheme, typeGradient, radius, night } from '../lib/theme';
import { useI18n, money, cityName, Key } from '../lib/i18n';
import { Txt, Row } from './ui';
import { CarArt } from './CarArt';
import { PressScale } from './motion';

export type Car = {
  id: string; make: string; model: string; year: number; type: string; transmission: string; fuel: string; seats: number;
  city: string; area?: string; lat?: number | null; lng?: number | null; priceDay: number; deposit: number; instantBook: boolean; deliveryAvailable: boolean; deliveryFee: number;
  rating: number; reviews: number; trips: number; photos: string[]; status: string;
  host: { id: string; name: string; verified: boolean; badges: string[] };
  quote?: { total: number; days: number } | null;
};

/** An owner's photo that fades in over the car's own backdrop, so a slow network never shows a blank box. */
function CarPhoto({ uri, height, label, onError }: { uri: string; height: number; label: string; onError: () => void }) {
  const [ready, setReady] = React.useState(false);
  return (
    <LinearGradient colors={['#1A212C', '#2B3340']} style={{ height, overflow: 'hidden' }}>
      <Image source={{ uri }} onLoad={() => setReady(true)} onError={onError} resizeMode="cover" accessibilityLabel={label}
        style={[{ width: '100%', height, opacity: ready ? 1 : 0 }, { transitionProperty: 'opacity', transitionDuration: '350ms' } as object]} />
      <LinearGradient pointerEvents="none" colors={['rgba(7,11,18,0.28)', 'rgba(7,11,18,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: Math.min(80, height * 0.4) }} />
    </LinearGradient>
  );
}

/** Photo when the owner added one; otherwise the drawn car in front of its own name in giant letters. */
export function CarHero({ car, height = 190, width }: { car: Pick<Car, 'make' | 'model' | 'type' | 'photos' | 'year'>; height?: number; width?: number }) {
  const { isRTL } = useI18n();
  const { width: screen } = useWindowDimensions();
  const [w, setW] = React.useState(width ?? Math.min(screen, 680) - 32); // close first guess; onLayout corrects it
  const [broken, setBroken] = React.useState<string | null>(null);
  const photo = car.photos?.[0];
  if (photo && photo !== broken) return <CarPhoto key={photo} uri={photo} height={height} label={`${car.make} ${car.model}`} onError={() => setBroken(photo)} />;
  const g = typeGradient[car.type] || typeGradient.sedan;
  const word = car.make.toUpperCase();
  const letter = Math.min(height * 0.5, (w * 1.12) / Math.max(4, word.length));
  const art = Math.min(w * 0.88, height * 1.9);
  return (
    <LinearGradient colors={g} locations={[0, 0.62, 1]} style={{ height, overflow: 'hidden', direction: 'ltr' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w ? <>
        <Txt aria-hidden accessible={false} numberOfLines={1} size={letter} weight="800" center color="rgba(255,255,255,0.16)"
          style={{ position: 'absolute', left: 0, right: 0, top: height * 0.44 - letter * 0.78, lineHeight: letter * 1.3 }}>{word}</Txt>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: height * 0.17, backgroundColor: 'rgba(8,10,14,0.55)' }} />
        <View style={{ position: 'absolute', bottom: height * 0.07, left: (w - art) / 2 }}><CarArt type={car.type} width={art} flip={isRTL} lights={height > 130} /></View>
      </> : null}
    </LinearGradient>
  );
}

function Tag({ icon, label, gold }: { icon: keyof typeof Ionicons.glyphMap; label: string; gold?: boolean }) {
  return (
    <Row style={{ backgroundColor: gold ? '#F5D27A' : 'rgba(7,11,18,0.78)', paddingHorizontal: 11, height: 28, borderRadius: 999, gap: 5 }}>
      <Ionicons name={icon} size={12} color={gold ? '#2B2005' : night.amber} /><Txt size={12} weight="700" color={gold ? '#2B2005' : '#fff'}>{label}</Txt>
    </Row>
  );
}

function Rating({ car, color }: { car: Car; color?: string }) {
  const c = useTheme();
  const { t } = useI18n();
  if (!car.reviews) return <Txt size={13} weight="700" color={color || c.primary}>{t('newListing')}</Txt>;
  return <Row style={{ gap: 4 }}><Ionicons name="star" size={14} color={c.star} /><Txt size={14} weight="700" color={color}>{car.rating.toFixed(1)}</Txt><Txt size={13} color={color || c.muted}>({car.reviews})</Txt></Row>;
}

const open = (car: Car) => router.push(`/car/${car.id}`);

/** Result card: the photo leads, then name, trust (rating, trips, host) and the full price for the chosen dates. */
export function CarCard({ car, compact, wide }: { car: Car; compact?: boolean; wide?: boolean }) {
  const c = useTheme();
  const { t, lang } = useI18n();
  const ar = lang === 'ar';
  const total = car.quote?.total;
  const star = car.host?.badges?.includes('superhost');
  return (
    <PressScale onPress={() => open(car)} accessibilityLabel={`${car.make} ${car.model}, ${total ? `${total} JOD total` : `${car.priceDay} JOD a day`}`}
      style={{ width: compact && !wide ? 272 : undefined, gap: 12 }}>
      <View style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: c.chip }}>
        <CarHero car={car} height={wide ? 120 : compact ? 160 : 224} />
        <Row style={{ position: 'absolute', top: 12, start: 12, gap: 6 }}>
          {car.instantBook ? <Tag icon="flash" label={t('instant')} /> : null}
          {car.deliveryAvailable ? <Tag icon="navigate" label={ar ? 'توصيل' : 'Delivery'} /> : null}
        </Row>
      </View>
      <Row style={{ alignItems: 'flex-start', gap: 12, paddingHorizontal: 2 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt size={compact ? 16 : 18} weight="800" numberOfLines={1}>{car.make} {car.model} {car.year}</Txt>
          <Row style={{ gap: 6, flexWrap: 'wrap' }}>
            <Rating car={car} />
            {car.trips ? <Txt size={13} muted>· {car.trips} {t('trips_n')}</Txt> : null}
            {star ? <Row style={{ gap: 3 }}><Ionicons name="trophy" size={12} color={c.gold} /><Txt size={13} weight="600" color={c.gold}>{t('superhost')}</Txt></Row> : null}
          </Row>
          <Row style={{ gap: 4 }}>
            <Ionicons name="location-outline" size={14} color={c.muted} />
            <Txt size={13} muted numberOfLines={1} style={{ flexShrink: 1 }}>{cityName(car.city, lang)}{car.area ? ` · ${car.area}` : ''}</Txt>
          </Row>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          {total ? <>
            <Txt size={19} weight="800">{money(total, lang)}</Txt>
            <Txt size={12} muted>{ar ? `المجموع · ${money(car.priceDay, lang)}${t('perDay')}` : `total · ${money(car.priceDay, lang)}${t('perDay')}`}</Txt>
          </> : <Txt size={19} weight="800">{money(car.priceDay, lang)}<Txt size={13} muted>{t('perDay')}</Txt></Txt>}
        </View>
      </Row>
    </PressScale>
  );
}

/** Tall poster card for the featured rail. */
export function FeatureCard({ car, width }: { car: Car; width: number }) {
  const { t, lang } = useI18n();
  const { fontScale } = useWindowDimensions();
  const height = Math.round(Math.max(216, width / 1.45)) + 96 + (fontScale > 1.2 ? 40 : 0);
  return (
    <PressScale onPress={() => open(car)} accessibilityLabel={`${car.make} ${car.model}, ${car.priceDay} JOD`} style={{ width, height, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: night.base }}>
      <CarHero car={car} height={height - 96} width={width} />
      <LinearGradient colors={['rgba(7,11,18,0)', night.base]} style={{ position: 'absolute', left: 0, right: 0, bottom: 96, height: 40 }} pointerEvents="none" />
      <Row style={{ position: 'absolute', top: 14, start: 14 }}>
        {car.host?.badges?.includes('superhost') ? <Tag gold icon="trophy" label={t('superhost')} /> : car.instantBook ? <Tag icon="flash" label={t('instant')} /> : null}
      </Row>
      <Row style={{ position: 'absolute', bottom: 0, start: 0, end: 0, height: 100, paddingHorizontal: 18, justifyContent: 'space-between' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt size={19} weight="800" color="#fff" numberOfLines={1}>{car.make} {car.model}</Txt>
          <Row style={{ gap: 8 }}><Rating car={car} color="#fff" /><Txt size={13} color={night.muted} numberOfLines={1} style={{ flexShrink: 1 }}>{cityName(car.city, lang)}</Txt></Row>
        </View>
        <View style={{ backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 14, height: 40, justifyContent: 'center' }}><Txt size={15} weight="800" color={night.base}>{money(car.priceDay, lang)}</Txt></View>
      </Row>
    </PressScale>
  );
}
