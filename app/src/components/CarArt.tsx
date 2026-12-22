import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

/*
 * Mishwar's own drawn cars, side view, for listings without a photo and for the hero scene.
 * One neutral pearl body on purpose: the drawing shows the class of car, never its real colour.
 */
type Shape = { body: string; glass: string[]; wheels: [number, number]; r: number; line: string; lamp: number; tail: number; lampY: number };
const arches = (a: number, b: number, front: number, rear: number) =>
  `L${front} 112 L${b + 29} 112 A30 30 0 0 0 ${b - 29} 112 L${a + 29} 112 A30 30 0 0 0 ${a - 29} 112 L${rear} 112`;

const SHAPES: Record<string, Shape> = {
  sedan: {
    body: `M20 92 C19 78 26 72 44 69 L94 62 C122 41 152 30 198 30 C240 30 264 43 294 63 L346 71 C372 75 384 84 384 98 C384 108 381 112 374 112 ${arches(90, 306, 374, 32)} C22 112 21 104 20 92 Z`,
    glass: ['M116 62 C136 47 160 39 192 38 L192 63 L118 64 Z', 'M200 38 C232 38 252 48 274 63 L200 63 Z'],
    wheels: [90, 306], r: 25, line: 'M44 82 C130 76 250 76 360 86', lamp: 366, tail: 22, lampY: 84,
  },
  economy: {
    body: `M34 90 C32 72 38 60 56 54 C78 38 118 28 176 28 C222 28 246 42 276 64 L328 73 C354 78 364 87 364 100 C364 109 361 112 354 112 ${arches(94, 292, 354, 46)} C36 112 35 104 34 90 Z`,
    glass: ['M80 60 C100 44 130 37 168 36 L168 62 L82 64 Z', 'M177 36 C212 36 232 46 256 63 L177 62 Z'],
    wheels: [94, 292], r: 24, line: 'M52 80 C130 75 240 76 342 88', lamp: 346, tail: 36, lampY: 86,
  },
  suv: {
    body: `M54 84 C52 54 58 26 74 14 C96 6 140 4 186 5 C216 6 230 16 256 48 L324 57 C346 61 354 70 354 90 C354 107 352 112 346 112 ${arches(112, 292, 346, 62)} C54 112 55 102 54 84 Z`,
    glass: ['M76 46 C78 28 84 18 100 16 L118 15 L118 47 Z', 'M126 15 L182 14 L182 48 L126 47 Z', 'M190 14 C212 15 220 22 240 49 L190 48 Z'],
    wheels: [112, 292], r: 28, line: 'M62 68 C140 63 250 63 344 74', lamp: 334, tail: 54, lampY: 70,
  },
  van: {
    body: `M44 86 C42 40 46 14 62 8 C110 0 214 0 258 6 C288 12 306 36 320 60 L346 70 C362 75 368 84 368 98 C368 109 365 112 358 112 ${arches(100, 306, 358, 54)} C45 112 45 102 44 86 Z`,
    glass: ['M62 48 L64 24 C66 18 72 17 122 15 L122 49 Z', 'M131 15 L196 14 L196 50 L131 49 Z', 'M205 14 C252 14 264 22 292 57 L205 50 Z'],
    wheels: [100, 306], r: 26, line: 'M54 74 C140 69 260 69 356 84', lamp: 350, tail: 45, lampY: 80,
  },
  pickup: {
    body: `M30 82 L32 56 L162 54 L170 20 C188 10 214 8 242 10 C264 12 274 26 292 50 L342 57 C364 61 374 70 374 90 C374 107 371 112 364 112 ${arches(98, 308, 364, 40)} C32 112 30 102 30 82 Z`,
    glass: ['M180 48 L185 26 C196 19 208 18 218 18 L218 49 Z', 'M226 18 C248 18 256 27 272 50 L226 49 Z'],
    wheels: [98, 308], r: 29, line: 'M34 70 C140 66 270 66 362 76', lamp: 354, tail: 31, lampY: 71,
  },
  sports: {
    body: `M18 92 C18 76 28 70 52 68 C86 64 104 58 128 48 C156 36 190 34 214 38 C244 43 264 56 290 68 C330 72 366 80 384 96 C390 104 388 112 378 112 ${arches(88, 314, 378, 30)} C20 112 18 104 18 92 Z`,
    glass: ['M128 63 C150 48 176 43 200 44 L204 65 L132 67 Z', 'M210 45 C234 48 250 57 268 68 L213 66 Z'],
    wheels: [88, 314], r: 27, line: 'M40 84 C130 74 240 80 368 94', lamp: 360, tail: 20, lampY: 88,
  },
};
SHAPES.luxury = SHAPES.sedan;
SHAPES.electric = { ...SHAPES.sedan, line: 'M30 92 C130 84 260 84 372 94' };

let seq = 0;
export function CarArt({ type, width, flip, lights = true }: { type: string; width: number; flip?: boolean; lights?: boolean }) {
  const s = SHAPES[type] || SHAPES.sedan;
  const [id] = React.useState(() => `car${seq++}`); // gradient ids are global on the web
  return (
    <View accessible={false} style={{ width, height: width * 0.35, transform: [{ scaleX: flip ? -1 : 1 }] }}>
      <Svg width={width} height={width * 0.35} viewBox="0 0 400 140">
        <Defs>
          <LinearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" /><Stop offset="0.45" stopColor="#D5DAE1" /><Stop offset="0.62" stopColor="#8D96A5" /><Stop offset="1" stopColor="#2C333F" />
          </LinearGradient>
          <LinearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#3C4B60" /><Stop offset="0.5" stopColor="#111823" /><Stop offset="1" stopColor="#0A0E15" />
          </LinearGradient>
          <RadialGradient id={`${id}s`} cx="0.5" cy="0.5" r="0.5"><Stop offset="0" stopColor="#000" stopOpacity="0.6" /><Stop offset="1" stopColor="#000" stopOpacity="0" /></RadialGradient>
          <RadialGradient id={`${id}l`} cx="0.5" cy="0.5" r="0.5"><Stop offset="0" stopColor="#FFF3D0" stopOpacity="0.95" /><Stop offset="1" stopColor="#FFD089" stopOpacity="0" /></RadialGradient>
        </Defs>
        <Ellipse cx="200" cy="130" rx="190" ry="9" fill={`url(#${id}s)`} />
        <Path d={s.body} fill={`url(#${id}b)`} />
        {s.glass.map((d) => <Path key={d} d={d} fill={`url(#${id}g)`} />)}
        <Path d={s.line} stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.6" fill="none" />
        <Rect x="196" y="78" width="16" height="3" rx="1.5" fill="#4A5260" />
        {s.wheels.map((x) => (
          <G key={x}>
            <Circle cx={x} cy="105" r={s.r} fill="#0B0E13" />
            <Circle cx={x} cy="105" r={s.r * 0.68} fill="#C3C9D2" />
            <Circle cx={x} cy="105" r={s.r * 0.58} fill="#252B35" />
            {[0, 72, 144, 216, 288].map((a) => <Rect key={a} x={x - 1.8} y={105 - s.r * 0.62} width="3.6" height={s.r * 0.62} rx="1.6" fill="#D7DCE3" transform={`rotate(${a} ${x} 105)`} />)}
            <Circle cx={x} cy="105" r="3.6" fill="#EEF1F5" />
          </G>
        ))}
        <Rect x={s.tail} y={s.lampY - 6} width="10" height="7" rx="3" fill="#E5402F" />
        <Rect x={s.lamp} y={s.lampY} width="14" height="6" rx="3" fill="#FFF6DF" />
        {lights ? <Ellipse cx={s.lamp + 12} cy={s.lampY + 3} rx="26" ry="15" fill={`url(#${id}l)`} /> : null}
      </Svg>
    </View>
  );
}
