import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { CarArt } from './CarArt';
import { nativeDriver, useReducedMotion } from './motion';

const STARS = [[24, 40], [70, 92], [118, 30], [160, 70], [212, 24], [262, 84], [300, 44], [344, 98], [372, 34], [40, 140], [320, 150], [188, 118]];

/** The brand scene: a car crossing the desert at dusk. Only decoration, so screen readers skip it. */
export function DuskScene({ type = 'suv', flip, road = 62, car = 0.72, active = true }: { type?: string; flip?: boolean; road?: number; car?: number; active?: boolean }) {
  const { width: screen } = useWindowDimensions();
  const [w, setW] = useState(Math.min(screen, 680)); // a close first guess, so the car is there on the first frame; onLayout corrects it
  const reduced = useReducedMotion();
  const lane = useRef(new Animated.Value(0)).current;
  const arrive = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced || !active) { arrive.setValue(1); return; }
    Animated.timing(arrive, { toValue: 1, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: nativeDriver }).start();
    const loop = Animated.loop(Animated.timing(lane, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: nativeDriver }));
    loop.start();
    const parked = setTimeout(() => arrive.setValue(1), 1600); // the car still shows if the browser is not drawing animation frames
    return () => { clearTimeout(parked); loop.stop(); };
  }, [reduced, active, lane, arrive]);
  const dir = flip ? 1 : -1;
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none"
      onLayout={(e) => setW(e.nativeEvent.layout.width)} style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: '#070B12', direction: 'ltr' }]}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: road - 1 }}>
        <Svg width="100%" height="100%" viewBox="0 0 400 400" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#060A12" /><Stop offset="0.42" stopColor="#0E1A2E" /><Stop offset="0.66" stopColor="#3A3152" /><Stop offset="0.82" stopColor="#A65A4E" /><Stop offset="1" stopColor="#F3A862" />
            </LinearGradient>
            <RadialGradient id="sun" cx="0.5" cy="0.5" r="0.5"><Stop offset="0" stopColor="#FFE2B0" stopOpacity="0.9" /><Stop offset="0.35" stopColor="#FFB46B" stopOpacity="0.4" /><Stop offset="1" stopColor="#FFB46B" stopOpacity="0" /></RadialGradient>
          </Defs>
          <Rect width="400" height="400" fill="url(#sky)" />
          {STARS.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={i % 3 ? 0.8 : 1.3} fill="#fff" opacity={i % 2 ? 0.45 : 0.8} />)}
          <Circle cx={flip ? 110 : 290} cy="352" r="150" fill="url(#sun)" />
          <Path d="M0 366 L26 340 L48 344 L66 306 L96 300 L112 330 L150 346 L190 338 L214 312 L236 308 L250 334 L286 352 L318 330 L338 288 L366 284 L380 318 L400 326 L400 400 L0 400 Z" fill="#4A2F3F" opacity="0.85" />
          <Path d="M0 384 C50 362 92 366 136 380 C190 394 240 376 292 378 C340 380 372 368 400 372 L400 400 L0 400 Z" fill="#1A1521" />
        </Svg>
      </View>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: road, backgroundColor: '#0B0D12' }}>
        <View style={{ height: 1, backgroundColor: 'rgba(255,190,130,0.35)' }} />
        <Animated.View style={{ position: 'absolute', top: road * 0.42, left: -80, flexDirection: 'row', gap: 34, transform: [{ translateX: lane.interpolate({ inputRange: [0, 1], outputRange: [0, 80 * dir] }) }] }}>
          {Array.from({ length: Math.ceil(w / 80) + 3 }, (_, i) => <View key={i} style={{ width: 46, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.34)' }} />)}
        </Animated.View>
      </View>
      {w ? (
        <Animated.View style={{ position: 'absolute', bottom: road - Math.min(w * car, 420) * 0.35 * 0.16, left: (w - Math.min(w * car, 420)) / 2, transform: [{ translateX: arrive.interpolate({ inputRange: [0, 1], outputRange: [w * 0.9 * dir, 0] }) }] }}>
          <CarArt type={type} width={Math.min(w * car, 420)} flip={flip} />
        </Animated.View>
      ) : null}
    </View>
  );
}
