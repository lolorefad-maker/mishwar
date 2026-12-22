import React, { useMemo, useState } from 'react';
import { Image, Linking, Pressable, View } from 'react-native';
import { useColorScheme } from 'react-native';
import { useTheme, radius } from '../lib/theme';
import { useI18n } from '../lib/i18n';
import { Txt } from './ui';
import type { Car } from './CarCard';

type Props = { cars: Car[]; selected: string | null; onSelect: (id: string) => void; height?: number; flat?: boolean };

const TILE = 256;
// Web Mercator: world pixel position at a zoom level
const px = (lng: number, z: number) => ((lng + 180) / 360) * TILE * 2 ** z;
const py = (lat: number, z: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TILE * 2 ** z;
};

/** Browser preview: Esri grey base map without labels with price pins. Phones use Apple / Google maps in CarMap.tsx. */
export function CarMap({ cars, selected, onSelect, height = 420, flat }: Props) {
  const c = useTheme();
  const { lang } = useI18n();
  const style = useColorScheme() === 'dark' ? 'World_Dark_Gray_Base' : 'World_Light_Gray_Base'; // clean base map that follows the app's mode
  const [w, setW] = useState(0);
  const [zoom, setZoom] = useState(0);
  const pins = cars.filter((x) => x.lat != null && x.lng != null);

  const view = useMemo(() => {
    if (!w || !pins.length) return null;
    // Open on the city with the most cars; the rest of Jordan is a +/- away.
    const byCity = new Map<string, Car[]>();
    for (const p of pins) byCity.set(p.city, [...(byCity.get(p.city) || []), p]);
    const focus = [...byCity.values()].sort((a, b) => b.length - a.length)[0];
    const lats = focus.map((p) => p.lat!); const lngs = focus.map((p) => p.lng!);
    // Largest zoom where every pin fits with a margin
    let z = 14;
    for (; z > 7; z--) {
      const dx = px(Math.max(...lngs), z) - px(Math.min(...lngs), z);
      const dy = py(Math.min(...lats), z) - py(Math.max(...lats), z);
      if (dx < w - 120 && dy < height - 110) break;
    }
    z = Math.max(6, Math.min(15, z + zoom));
    const cx = (px(Math.max(...lngs), z) + px(Math.min(...lngs), z)) / 2;
    const cy = (py(Math.min(...lats), z) + py(Math.max(...lats), z)) / 2;
    const x0 = cx - w / 2; const y0 = cy - height / 2;
    const tiles: { key: string; url: string; left: number; top: number }[] = [];
    for (let tx = Math.floor(x0 / TILE); tx <= Math.floor((x0 + w) / TILE); tx++) {
      for (let ty = Math.floor(y0 / TILE); ty <= Math.floor((y0 + height) / TILE); ty++) {
        tiles.push({ key: `${z}/${tx}/${ty}`, url: `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${style}/MapServer/tile/${z}/${ty}/${tx}`, left: tx * TILE - x0, top: ty * TILE - y0 });
      }
    }
    // Keep price pins from sitting on top of each other: push a pin down until it has room.
    const placed: { id: string; left: number; top: number }[] = [];
    for (const p of [...pins].sort((a, b) => b.lat! - a.lat!)) {
      const left = px(p.lng!, z) - x0 - 30; let top = py(p.lat!, z) - y0 - 16;
      while (placed.some((q) => Math.abs(q.left - left) < 62 && Math.abs(q.top - top) < 32)) top += 34;
      placed.push({ id: p.id, left, top });
    }
    return { z, x0, y0, tiles, placed: new Map(placed.map((q) => [q.id, q])) };
  }, [w, height, cars, style, zoom]); // eslint-disable-line react-hooks/exhaustive-deps -- pins come from cars

  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height, borderRadius: flat ? 0 : radius.lg, overflow: 'hidden', backgroundColor: c.primarySoft, borderWidth: flat ? 0 : 1, borderColor: c.line, direction: 'ltr' }}>
      {view?.tiles.map((t) => <Image key={t.key} source={{ uri: t.url }} accessible={false} style={{ position: 'absolute', left: t.left, top: t.top, width: TILE, height: TILE }} />)}
      {view ? pins.map((p) => {
        const on = p.id === selected;
        const at = view.placed.get(p.id)!;
        if (at.left < -70 || at.left > w + 10 || at.top < -40 || at.top > height + 10) return null;
        return (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.make} ${p.model}, ${p.priceDay} JOD`} onPress={() => onSelect(p.id)}
            style={{ position: 'absolute', left: at.left, top: at.top, zIndex: on ? 2 : 1, minWidth: 52, alignItems: 'center',
              backgroundColor: on ? c.ink : '#fff', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }}>
            <Txt size={13} weight="800" color={on ? c.bg : '#0A0E14'}>{lang === 'ar' ? `${p.priceDay} د.أ` : `${p.priceDay} JOD`}</Txt>
          </Pressable>
        );
      }) : null}
      <View style={{ position: 'absolute', top: flat ? '38%' : 10, right: 10, borderRadius: 14, overflow: 'hidden', backgroundColor: c.card, borderWidth: 1, borderColor: c.line }}>
        {([['+', 1], ['−', -1]] as const).map(([label, d]) => (
          <Pressable key={label} onPress={() => setZoom((v) => Math.max(-6, Math.min(4, v + d)))} accessibilityRole="button" accessibilityLabel={d > 0 ? 'Zoom in' : 'Zoom out'}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Txt size={20} weight="700">{label}</Txt></Pressable>
        ))}
      </View>
      <Pressable onPress={() => Linking.openURL('https://www.esri.com/en-us/legal/terms/full-master-agreement')} accessibilityRole="link"
        style={{ position: 'absolute', right: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 6, paddingVertical: 2 }}>
        <Txt size={10} color="#333">Esri, HERE, Garmin, © OpenStreetMap</Txt>
      </Pressable>
    </View>
  );
}
