import React from 'react';
import { Tabs } from 'expo-router/tabs';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../lib/theme';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';

export default function TabsLayout() {
  const c = useTheme();
  const { t } = useI18n();
  const { me } = useAuth();
  const icon = (name: keyof typeof Ionicons.glyphMap) => ({ color, size }: { color: any; size: number }) => <Ionicons name={name} size={size} color={color} />;
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: c.primary, tabBarInactiveTintColor: c.muted,
      tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line },
      tabBarLabelStyle: { fontWeight: '600' },
    }}>
      <Tabs.Screen name="index" options={{ title: t('explore'), tabBarIcon: icon('search') }} />
      <Tabs.Screen name="trips" options={{ title: t('trips'), tabBarIcon: icon('car-sport') }} />
      <Tabs.Screen name="assistant" options={{ title: t('assistant'), tabBarIcon: icon('sparkles') }} />
      <Tabs.Screen name="inbox" options={{ title: t('inbox'), tabBarIcon: icon('notifications'), tabBarBadge: me?.unread ? me.unread : undefined }} />
      <Tabs.Screen name="profile" options={{ title: t('profile'), tabBarIcon: icon('person-circle') }} />
    </Tabs>
  );
}
