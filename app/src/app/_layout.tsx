import React, { useEffect, useRef, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { Stack } from 'expo-router';
import { Welcome } from '../components/Welcome';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as LocalAuthentication from 'expo-local-authentication';
import { Ionicons } from '@expo/vector-icons';
import { AuthProvider, useAuth } from '../lib/auth';
import { I18nProvider, useI18n } from '../lib/i18n';
import { useTheme, fontFor } from '../lib/theme';
import { useFonts } from 'expo-font';
import { Alexandria_600SemiBold } from '@expo-google-fonts/alexandria/600SemiBold';
import { Alexandria_700Bold } from '@expo-google-fonts/alexandria/700Bold';
import { IBMPlexSansArabic_400Regular } from '@expo-google-fonts/ibm-plex-sans-arabic/400Regular';
import { IBMPlexSansArabic_500Medium } from '@expo-google-fonts/ibm-plex-sans-arabic/500Medium';
import { IBMPlexSansArabic_600SemiBold } from '@expo-google-fonts/ibm-plex-sans-arabic/600SemiBold';
import { IBMPlexSansArabic_700Bold } from '@expo-google-fonts/ibm-plex-sans-arabic/700Bold';
import { prefs } from '../lib/api';
import { Button, Txt } from '../components/ui';
import { LiveUpdate } from '../components/LiveUpdate';

/** Optional Face ID / fingerprint lock, re-armed when the app comes back from the background. */
function AppLock({ children }: { children: React.ReactNode }) {
  const [locked, setLocked] = useState(false);
  const enabled = useRef(false);
  const c = useTheme();
  const { t } = useI18n();

  const unlock = async () => {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Mishwar', disableDeviceFallback: false });
    if (r.success) setLocked(false);
  };

  useEffect(() => {
    if (Platform.OS === 'web') return;
    prefs.get('mishwar.applock').then((v) => { enabled.current = v === '1'; if (enabled.current) { setLocked(true); unlock(); } });
    const sub = AppState.addEventListener('change', (s) => {
      prefs.get('mishwar.applock').then((v) => {
        enabled.current = v === '1';
        if (s === 'background' && enabled.current) setLocked(true);
        if (s === 'active' && enabled.current) unlock();
      });
    });
    return () => sub.remove();
  }, []);

  return (
    <View style={{ flex: 1 }}>
      {children}
      {locked ? (
        <View style={{ position: 'absolute', inset: 0, backgroundColor: c.hero1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
          <Ionicons name="lock-closed" size={48} color="#fff" />
          <Txt size={22} weight="800" color="#fff">{t('appName')}</Txt>
          <Button title={t('verify')} icon="finger-print" onPress={unlock} />
        </View>
      ) : null}
    </View>
  );
}

function Shell() {
  const c = useTheme();
  const { lang } = useI18n();
  const { loading } = useAuth();
  // Wait for the saved session, so a screen opened from a link or notification does not ask for data signed out.
  const [fonts, fontError] = useFonts({ Alexandria_600SemiBold, Alexandria_700Bold, IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold });
  const [welcomed, setWelcomed] = useState<boolean | null>(null);
  useEffect(() => { prefs.get('mishwar.welcomed').then((v) => setWelcomed(v === '1')).catch(() => setWelcomed(true)); }, []);
  if (loading || welcomed === null || (!fonts && !fontError)) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  if (!welcomed) return <><StatusBar style="light" /><Welcome onDone={() => { prefs.set('mishwar.welcomed', '1'); setWelcomed(true); }} /></>;
  return (
    <AppLock>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          title: '',
          headerStyle: { backgroundColor: c.bg }, headerTintColor: c.text, headerShadowVisible: false,
          contentStyle: { backgroundColor: c.bg }, headerTitleStyle: { fontFamily: fontFor('600', true), fontSize: 17 }, headerBackTitle: lang === 'ar' ? 'رجوع' : 'Back',
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="car/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="auth" options={{ presentation: 'modal', title: '' }} />
        <Stack.Screen name="verify" options={{ presentation: 'modal', title: '' }} />
      </Stack>
      <LiveUpdate />
    </AppLock>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <AuthProvider>
          <Shell />
        </AuthProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
