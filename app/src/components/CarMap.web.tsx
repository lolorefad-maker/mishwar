import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme, radius } from '../lib/theme';
import { Txt } from './ui';
import type { Car } from './CarCard';

type Props = { cars: Car[]; selected: string | null; onSelect: (id: string) => void; height?: number };

/** Browser preview only: pins on a plain grid, without map tiles. Phones use the real map in CarMap.tsx. */
export function CarMap({ cars, selected, onSelect, height = 420 }: Props) {
  const c = useTheme();
  const [w, setW] = useState(0);
  const pins = cars.filter((x) => x.lat != null && x.lng != null);
  const lats = pins.map((p) => p.lat!); const lngs = pins.map((p) => p.lng!);
  const span = (v: number[]) => Math.max(0.02, Math.max(...v) - Math.min(...v));
  const x = (lng: number) => 30 + ((lng - Math.min(...lngs)) / span(lngs)) * (w - 100);
  const y = (lat: number) => 24 + ((Math.max(...lats) - lat) / span(lats)) * (height - 80);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: c.primarySoft, borderWidth: 1, borderColor: c.line, direction: 'ltr' }}>
      {w ? pins.map((p) => (
        <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.make} ${p.model}, ${p.priceDay} JOD`} onPress={() => onSelect(p.id)}
          style={{ position: 'absolute', left: x(p.lng!), top: y(p.lat!), zIndex: p.id === selected ? 2 : 1, backgroundColor: p.id === selected ? c.primary : c.card, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: c.line }}>
          <Txt size={13} weight="800" color={p.id === selected ? c.onPrimary : c.text}>{p.priceDay}</Txt>
        </Pressable>
      )) : null}
    </View>
  );
}
