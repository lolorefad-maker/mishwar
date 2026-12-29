import React, { useEffect, useRef } from 'react';
import { AppState, View } from 'react-native';
import * as Updates from 'expo-updates';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useL } from '../lib/i18n';
import { night } from '../lib/theme';
import { PressScale } from './motion';
import { Row, Txt } from './ui';

const CHECK_EVERY = 10 * 60e3;
const AWAY = 5 * 60e3;

/**
 * New screens and fixes reach installed phones without a store update.
 * At launch the app waits up to 3 seconds for the newest version (app.json). While it stays open this looks again
 * every 10 minutes and offers the update; it never restarts on its own while someone is booking or taking photos,
 * only after the app was away for 5 minutes. Works only in store and test builds, not in development or on the web.
 */
export function LiveUpdate() {
  const L = useL();
  const insets = useSafeAreaInsets();
  const { isUpdatePending } = Updates.useUpdates();
  const pending = useRef(false);
  pending.current = isUpdatePending;

  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let last = Date.now(); let left = 0;
    const look = async () => {
      if (pending.current || Date.now() - last < CHECK_EVERY) return;
      last = Date.now();
      try { if ((await Updates.checkForUpdateAsync()).isAvailable) await Updates.fetchUpdateAsync(); } catch { /* offline: try again later */ }
    };
    const timer = setInterval(() => { if (AppState.currentState === 'active') look(); }, 60e3);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') left = Date.now();
      if (s !== 'active') return;
      if (pending.current && left && Date.now() - left > AWAY) Updates.reloadAsync().catch(() => {});
      else look();
    });
    return () => { clearInterval(timer); sub.remove(); };
  }, []);

  if (!isUpdatePending) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, top: insets.top + 8, alignItems: 'center' }}>
      <PressScale onPress={() => Updates.reloadAsync().catch(() => {})} accessibilityLabel={L('حدّث التطبيق الآن', 'Update the app now')}
        style={{ backgroundColor: night.base, borderRadius: 999, paddingHorizontal: 18, minHeight: 48, justifyContent: 'center' }}>
        <Row style={{ gap: 10 }}>
          <Ionicons name="sparkles" size={18} color={night.mint} />
          <Txt size={15} weight="600" color="#fff">{L('في إشي جديد بمشوار. اضغط لتشوفه', 'Something new in Mishwar. Tap to see it')}</Txt>
        </Row>
      </PressScale>
    </View>
  );
}
