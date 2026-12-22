import React from 'react';
import { Image, Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTheme, typeGradient, radius } from '../lib/theme';
import { useI18n, money, cityName, Key } from '../lib/i18n';
import { Txt, Row, Stars } from './ui';

export type Car = {
  id: string; make: string; model: string; year: number; type: string; transmission: string; fuel: string; seats: number;
  city: string; area?: string; lat?: number | null; lng?: number | null; priceDay: number; deposit: number; instantBook: boolean; deliveryAvailable: boolean; deliveryFee: number;
  rating: number; reviews: number; trips: number; photos: string[]; status: string;
  host: { id: string; name: string; verified: boolean; badges: string[] };
  quote?: { total: number; days: number } | null;
};

export function CarHero({ car, height = 190 }: { car: Pick<Car, 'make' | 'model' | 'type' | 'photos' | 'year'>; height?: number }) {
  if (car.photos?.length) return <Image source={{ uri: car.photos[0] }} style={{ width: '100%', height }} resizeMode="cover" accessibilityLabel={`${car.make} ${car.model}`} />;
  const g = typeGradient[car.type] || typeGradient.sedan;
  return (
    <LinearGradient colors={g} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
      <Ionicons name={car.type === 'electric' ? 'flash' : car.type === 'van' ? 'bus' : 'car-sport'} size={height * 0.36} color="rgba(255,255,255,0.92)" />
      <Txt size={13} weight="700" color="rgba(255,255,255,0.75)" style={{ letterSpacing: 2 }}>{car.make.toUpperCase()}</Txt>
    </LinearGradient>
  );
}

export function CarCard({ car, compact }: { car: Car; compact?: boolean }) {
  const c = useTheme();
  const { t, lang } = useI18n();
  return (
    <Pressable onPress={() => router.push(`/car/${car.id}`)} accessibilityRole="button" accessibilityLabel={`${car.make} ${car.model}, ${car.priceDay} JOD`}
      style={({ pressed }) => ({ backgroundColor: c.card, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: c.line, opacity: pressed ? 0.92 : 1, width: compact ? 260 : undefined })}>
      <View>
        <CarHero car={car} height={compact ? 130 : 190} />
        <Row style={{ position: 'absolute', top: 10, start: 10, gap: 6 }}>
          {car.instantBook ? <Row style={{ backgroundColor: 'rgba(11,18,32,0.75)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, gap: 4 }}><Ionicons name="flash" size={12} color="#FFD25A" /><Txt size={11} weight="700" color="#fff">{t('instant')}</Txt></Row> : null}
          {car.host?.badges?.includes('superhost') ? <Row style={{ backgroundColor: c.gold, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, gap: 4 }}><Ionicons name="trophy" size={11} color="#fff" /><Txt size={11} weight="700" color="#fff">{t('superhost')}</Txt></Row> : null}
        </Row>
      </View>
      <View style={{ padding: 14, gap: 6 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt size={16} weight="700" numberOfLines={1} style={{ flex: 1 }}>{car.make} {car.model} {car.year}</Txt>
          {car.reviews ? <Stars value={car.rating} count={car.reviews} /> : <Txt size={12} weight="700" color={c.primary}>{t('newListing')}</Txt>}
        </Row>
        <Row style={{ gap: 12 }}>
          <Row style={{ gap: 4 }}><Ionicons name="location-outline" size={14} color={c.muted} /><Txt size={13} muted>{cityName(car.city, lang)}{car.area ? ` · ${car.area}` : ''}</Txt></Row>
        </Row>
        <Row style={{ gap: 12 }}>
          <Row style={{ gap: 4 }}><Ionicons name="people-outline" size={14} color={c.muted} /><Txt size={13} muted>{car.seats}</Txt></Row>
          <Row style={{ gap: 4 }}><Ionicons name="cog-outline" size={14} color={c.muted} /><Txt size={13} muted>{t(car.transmission as Key)}</Txt></Row>
          <Row style={{ gap: 4 }}><Ionicons name={car.fuel === 'electric' ? 'flash-outline' : 'water-outline'} size={14} color={c.muted} /><Txt size={13} muted>{t(car.fuel as Key)}</Txt></Row>
        </Row>
        <Row style={{ justifyContent: 'space-between', marginTop: 2 }}>
          <Txt size={17} weight="800">{money(car.priceDay, lang)}<Txt size={13} muted>{t('perDay')}</Txt></Txt>
          {car.quote ? <Txt size={13} muted>{t('total')}: <Txt size={13} weight="700">{money(car.quote.total, lang)}</Txt></Txt> : null}
        </Row>
      </View>
    </Pressable>
  );
}
