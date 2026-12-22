import React from 'react';
import { View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useTheme, radius } from '../lib/theme';
import { Txt } from './ui';
import type { Car } from './CarCard';

type Props = { cars: Car[]; selected: string | null; onSelect: (id: string) => void; height?: number; flat?: boolean };

/** Apple Maps on iOS, Google Maps on Android. Spots are approximate until a trip is confirmed. */
export function CarMap({ cars, selected, onSelect, height = 420, flat }: Props) {
  const c = useTheme();
  const pins = cars.filter((x) => x.lat != null && x.lng != null);
  const lats = pins.map((p) => p.lat!); const lngs = pins.map((p) => p.lng!);
  const box = pins.length
    ? { latitude: (Math.min(...lats) + Math.max(...lats)) / 2, longitude: (Math.min(...lngs) + Math.max(...lngs)) / 2, latitudeDelta: Math.max(0.08, (Math.max(...lats) - Math.min(...lats)) * 1.3), longitudeDelta: Math.max(0.08, (Math.max(...lngs) - Math.min(...lngs)) * 1.3) }
    : { latitude: 31.95, longitude: 35.91, latitudeDelta: 0.5, longitudeDelta: 0.5 };
  return (
    <View style={{ height, borderRadius: flat ? 0 : radius.lg, overflow: 'hidden' }}>
      <MapView key={pins.map((p) => p.id).join()} style={{ flex: 1 }} initialRegion={box} showsUserLocation={false}>
        {pins.map((p) => (
          <Marker key={`${p.id}${p.id === selected}`} coordinate={{ latitude: p.lat!, longitude: p.lng! }} onPress={() => onSelect(p.id)} accessibilityLabel={`${p.make} ${p.model}`}>
            <View style={{ backgroundColor: p.id === selected ? c.primary : c.card, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: c.line }}>
              <Txt size={13} weight="800" color={p.id === selected ? c.onPrimary : c.text}>{p.priceDay}</Txt>
            </View>
          </Marker>
        ))}
      </MapView>
    </View>
  );
}
