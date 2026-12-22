import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { night } from '../lib/theme';
import { useI18n } from '../lib/i18n';
import { Button, Txt } from './ui';
import { DuskScene } from './DuskScene';
import { useTabSpace } from './TabBar';

/** Full-screen invitation for tabs that need an account. */
export function SignedOut({ title, body, type }: { title: string; body: string; type: string }) {
  const { t, isRTL } = useI18n();
  const { top } = useSafeAreaInsets();
  const bottom = useTabSpace();
  return (
    <View style={{ flex: 1, backgroundColor: night.base, direction: isRTL ? 'rtl' : 'ltr', padding: 24, paddingTop: top + 40, paddingBottom: bottom + 8, justifyContent: 'space-between' }}>
      <DuskScene type={type} flip={isRTL} road={bottom + 92} car={0.78} />
      <View style={{ gap: 10 }}>
        <Txt size={36} weight="800" color="#fff" accessibilityRole="header">{title}</Txt>
        <Txt size={17} color={night.muted}>{body}</Txt>
      </View>
      <Button title={t('signIn')} onPress={() => router.push('/auth')} />
    </View>
  );
}
