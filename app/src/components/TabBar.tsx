import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, View } from 'react-native';
import { Tabs } from 'expo-router/tabs';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { night } from '../lib/theme';
import { useI18n } from '../lib/i18n';
import { Txt } from './ui';

type Props = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];
const ICONS: Record<string, [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]> = {
  index: ['compass', 'compass-outline'], trips: ['car-sport', 'car-sport-outline'], assistant: ['sparkles', 'sparkles-outline'],
  inbox: ['notifications', 'notifications-outline'], profile: ['person', 'person-outline'],
};
const HEIGHT = 66;

/** Space a tab screen leaves at its end so nothing hides behind the floating bar. */
export const useTabSpace = () => HEIGHT + Math.max(useSafeAreaInsets().bottom, 12) + 16;

export function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const a = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true));
    const b = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  return open;
}

export function TabBar({ state, descriptors, emitter, navigateToTab }: Props) {
  const { bottom } = useSafeAreaInsets();
  const { isRTL } = useI18n();
  if (useKeyboardOpen()) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', bottom: Math.max(bottom, 12), start: 0, end: 0, paddingHorizontal: 14, alignItems: 'center', direction: isRTL ? 'rtl' : 'ltr' }}>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', width: '100%', maxWidth: 460, height: HEIGHT, borderRadius: 33, padding: 6, backgroundColor: '#0C1017', borderWidth: 1, borderColor: night.line, boxShadow: '0 14px 34px rgba(0,0,0,0.32)' }}>
        {state.routes.map((route, i) => {
          const o = descriptors[route.key].options;
          const on = state.index === i;
          const [full, outline] = ICONS[route.name] || ICONS.index;
          return (
            <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on}
              accessibilityLabel={`${o.title}${o.tabBarBadge ? `, ${o.tabBarBadge}` : ''}`}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!on && !e.defaultPrevented) navigateToTab(route.key);
              }}
              style={({ pressed }) => ({ flex: 1, borderRadius: 27, alignItems: 'center', justifyContent: 'center', gap: 1, opacity: pressed ? 0.7 : 1, backgroundColor: on ? '#FFFFFF' : 'transparent' })}>
              <View>
                <Ionicons name={on ? full : outline} size={21} color={on ? night.base : night.muted} />
                {o.tabBarBadge ? <View style={{ position: 'absolute', top: -3, end: -7, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, backgroundColor: '#C4281C', alignItems: 'center', justifyContent: 'center' }}><Txt size={10} weight="700" color="#fff" style={{ lineHeight: 14 }}>{o.tabBarBadge}</Txt></View> : null}
              </View>
              <Txt size={11} weight="600" numberOfLines={1} color={on ? night.base : night.muted} style={{ lineHeight: 16 }}>{o.title}</Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
