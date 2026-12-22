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

/** Photo when the owner added one; otherwise the drawn car in front of its own name in giant letters. */
export function CarHero({ car, height = 190, width }: { car: Pick<Car, 'make' | 'model' | 'type' | 'photos' | 'year'>; height?: number; width?: number }) {
  const { isRTL } = useI18n();
  const [w, setW] = React.useState(width ?? 0);
  if (car.photos?.length) return <Image source={{ uri: car.photos[0] }} style={{ width: '100%', height }} resizeMode="cover" accessibilityLabel={`${car.make} ${car.model}`} />;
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

export function CarCard({ car, compact }: { car: Car; compact?: boolean }) {
  const c = useTheme();
  const { t, lang } = useI18n();
  const facts: [keyof typeof Ionicons.glyphMap, string][] = [
    ['people-outline', String(car.seats)], ['cog-outline', t(car.transmission as Key)], [car.fuel === 'electric' ? 'flash-outline' : 'water-outline', t(car.fuel as Key)],
  ];
  return (
    <PressScale onPress={() => open(car)} accessibilityLabel={`${car.make} ${car.model}, ${car.priceDay} JOD`}
      style={{ backgroundColor: c.card, borderRadius: radius.lg, padding: 8, borderWidth: 1, borderColor: c.line, width: compact ? 272 : undefined }}>
      <View style={{ borderRadius: radius.lg - 7, overflow: 'hidden' }}>
        <CarHero car={car} height={compact ? 136 : 200} />
        <Row style={{ position: 'absolute', top: 10, start: 10, gap: 6 }}>
          {car.instantBook ? <Tag icon="flash" label={t('instant')} /> : null}
          {car.host?.badges?.includes('superhost') ? <Tag gold icon="trophy" label={t('superhost')} /> : null}
        </Row>
      </View>
      <View style={{ padding: 10, paddingTop: 14, gap: 8 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt size={compact ? 16 : 18} weight="700" display numberOfLines={1} style={{ flex: 1 }}>{car.make} {car.model}</Txt>
          <Rating car={car} />
        </Row>
        <Txt size={14} muted numberOfLines={1}>{car.year} · {cityName(car.city, lang)}{car.area ? ` · ${car.area}` : ''}</Txt>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 2 }}>
          {compact ? null : <Row style={{ gap: 12, flexShrink: 1 }}>
            {facts.map(([icon, label]) => <Row key={icon} style={{ gap: 4 }}><Ionicons name={icon} size={15} color={c.muted} /><Txt size={13} muted>{label}</Txt></Row>)}
          </Row>}
          <View style={{ alignItems: 'flex-end' }}>
            <Txt size={20} weight="800">{money(car.priceDay, lang)}<Txt size={13} muted>{t('perDay')}</Txt></Txt>
            {car.quote ? <Txt size={12} muted>{t('total')} {money(car.quote.total, lang)}</Txt> : null}
          </View>
        </Row>
      </View>
    </PressScale>
  );
}

/** Tall poster card for the featured rail. */
export function FeatureCard({ car, width }: { car: Car; width: number }) {
  const { t, lang } = useI18n();
  const { fontScale } = useWindowDimensions();
  const height = 330 + (fontScale > 1.2 ? 40 : 0);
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
