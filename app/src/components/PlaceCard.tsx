import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { LinearGradient as Fade } from 'expo-linear-gradient';
import { radius } from '../lib/theme';
import { Txt } from './ui';
import { PressScale } from './motion';

/** Sky colours (top, middle, horizon) and the drawn foreground for each place. */
const SCENES: Record<string, { sky: [string, string, string]; sun: [number, number, number]; art: React.ReactNode }> = {
  // White houses stepping up the hills
  Amman: { sky: ['#1B2A4A', '#8A5A6B', '#F2B27C'], sun: [150, 96, 20], art: <>
    <Path d="M0 150 C40 118 90 124 130 142 C160 154 182 140 200 132 V260 H0 Z" fill="#7C5A55" />
    {[[14, 150, 26, 24], [44, 138, 22, 34], [70, 146, 28, 28], [102, 152, 24, 26], [130, 148, 30, 30], [164, 140, 26, 36], [4, 178, 32, 30], [40, 176, 30, 34], [74, 180, 26, 30], [104, 182, 34, 30], [142, 184, 26, 28], [170, 180, 30, 34]].map(([x, y, w, h], i) => (
      <React.Fragment key={i}><Rect x={x} y={y} width={w} height={h} fill={i % 3 ? '#E9D3B8' : '#D8B998'} /><Rect x={x + 6} y={y + 8} width={5} height={7} fill={i % 2 ? '#FFD98A' : '#6E5550'} /><Rect x={x + 15} y={y + 8} width={5} height={7} fill="#6E5550" /></React.Fragment>))}
  </> },
  // Red mountains over a blue gulf
  Aqaba: { sky: ['#0E4C73', '#3FA0B8', '#FFD9A0'], sun: [52, 104, 18], art: <>
    <Path d="M0 140 L30 112 L58 128 L92 98 L126 126 L160 104 L200 132 V170 H0 Z" fill="#A9583F" />
    <Path d="M0 150 L40 134 L84 148 L130 132 L200 150 V170 H0 Z" fill="#84402F" />
    <Rect y="164" width="200" height="96" fill="#0F7C93" />
    {[176, 190, 206].map((y, i) => <Path key={y} d={`M${10 + i * 30} ${y} h${54 - i * 8}`} stroke="#BFEDEF" strokeWidth="2" strokeLinecap="round" opacity={0.5} />)}
    <Path d="M136 182 L136 150 L160 178 Z" fill="#FFF6E6" /><Path d="M122 184 H166 L158 194 H130 Z" fill="#23343D" />
  </> },
  // Still, pale water under far mountains
  'Dead Sea': { sky: ['#3E4F7A', '#C98F8C', '#FBD9B0'], sun: [100, 112, 24], art: <>
    <Path d="M0 142 C34 122 70 134 100 128 C140 120 168 132 200 124 V166 H0 Z" fill="#8D6F84" />
    <Rect y="156" width="200" height="104" fill="#9DB7C4" />
    <Path d="M84 164 H116 M78 176 H122 M88 188 H112" stroke="#FFE8C6" strokeWidth="3" strokeLinecap="round" opacity={0.8} />
    <Path d="M0 206 C40 190 74 204 110 198 C150 192 176 204 200 196 V260 H0 Z" fill="#F4EEE4" />
  </> },
  // Roman columns
  Jerash: { sky: ['#2E3F63', '#B9776A', '#F7C68C'], sun: [44, 100, 18], art: <>
    <Path d="M0 158 C60 140 130 148 200 136 V260 H0 Z" fill="#8B7A4E" />
    <Rect x="22" y="104" width="156" height="10" fill="#E8CFA6" />
    {[28, 60, 92, 124, 156].map((x) => <React.Fragment key={x}><Rect x={x} y="114" width="14" height="82" fill="#DDBE92" /><Rect x={x + 9} y="114" width="5" height="82" fill="#B8946A" /><Rect x={x - 3} y="194" width="20" height="7" fill="#C9A87C" /></React.Fragment>)}
  </> },
};
/** Cities without their own drawing share the rolling hills. */
const HILLS: (typeof SCENES)[string] = { sky: ['#24466B', '#7FA39A', '#F6D79C'], sun: [146, 100, 20], art: <>
  <Path d="M0 150 C50 118 100 130 200 140 V260 H0 Z" fill="#55755A" /><Path d="M0 184 C60 156 130 178 200 160 V260 H0 Z" fill="#3B5A46" />
</> };

/** A drawn postcard for one city; tapping it searches there. */
export function PlaceCard({ city, title, subtitle, onPress, width = 168 }: { city: string; title: string; subtitle: string; onPress: () => void; width?: number }) {
  const s = SCENES[city] || HILLS;
  const gid = `place-${city.replace(/\W/g, '')}`; // ids are shared by the whole page on web
  const height = Math.round(width * 1.3);
  return (
    <PressScale onPress={onPress} accessibilityLabel={`${title}, ${subtitle}`} style={{ width, height, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: s.sky[0] }}>
      <View aria-hidden pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width, height }}>
        <Svg width={width} height={height} viewBox="0 0 200 260" preserveAspectRatio="xMidYMid slice">
          <Defs><LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={s.sky[0]} /><Stop offset="0.4" stopColor={s.sky[1]} /><Stop offset="0.62" stopColor={s.sky[2]} /></LinearGradient></Defs>
          <Rect width="200" height="260" fill={`url(#${gid})`} />
          <Circle cx={s.sun[0]} cy={s.sun[1]} r={s.sun[2] * 2} fill="#FFE9C2" opacity={0.22} /><Circle cx={s.sun[0]} cy={s.sun[1]} r={s.sun[2]} fill="#FFF1D6" />
          {s.art}
        </Svg>
      </View>
      <Fade pointerEvents="none" colors={['rgba(7,11,18,0)', 'rgba(7,11,18,0.86)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: height * 0.52 }} />
      <View style={{ position: 'absolute', bottom: 14, start: 16, end: 12 }}>
        <Txt size={19} weight="800" color="#fff" numberOfLines={1}>{title}</Txt>
        <Txt size={13} weight="500" color="rgba(255,255,255,0.86)" numberOfLines={1}>{subtitle}</Txt>
      </View>
    </PressScale>
  );
}
