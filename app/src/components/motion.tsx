import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';

export const nativeDriver = Platform.OS !== 'web';

/** True when the person asked their phone for less motion; every animation here respects it. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let on = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (on) setReduced(v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { on = false; sub?.remove?.(); };
  }, []);
  return reduced;
}

/** Content rises into place once; `index` staggers a list (capped so long lists never feel slow). */
export function Rise({ children, index = 0, style }: { children: React.ReactNode; index?: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.timing(v, { toValue: 1, duration: 420, delay: Math.min(index, 5) * 55, easing: Easing.out(Easing.cubic), useNativeDriver: nativeDriver });
    a.start();
    return () => a.stop();
  }, [v, index]);
  return (
    <Animated.View style={[style, { opacity: v, transform: reduced ? [] : [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** A pressable that gives slightly under the finger without moving its neighbours. */
export function PressScale({ children, style, containerStyle, to = 0.975, ...p }: Omit<PressableProps, 'style' | 'children'> & { children: React.ReactNode; style?: StyleProp<ViewStyle>; containerStyle?: StyleProp<ViewStyle>; to?: number }) {
  const v = useRef(new Animated.Value(1)).current;
  const go = (toValue: number) => Animated.spring(v, { toValue, speed: 40, bounciness: 4, useNativeDriver: nativeDriver }).start();
  return (
    <Pressable accessibilityRole="button" {...p} style={containerStyle} onPressIn={() => go(to)} onPressOut={() => go(1)}>
      <Animated.View style={[style, { transform: [{ scale: v }] }]}>{children}</Animated.View>
    </Pressable>
  );
}
