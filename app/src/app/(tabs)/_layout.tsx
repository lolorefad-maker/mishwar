import React from 'react';
import { Tabs } from 'expo-router/tabs';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { TabBar } from '../../components/TabBar';

export default function TabsLayout() {
  const { t } = useI18n();
  const { me } = useAuth();
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <TabBar {...p} />}>
      <Tabs.Screen name="index" options={{ title: t('explore') }} />
      <Tabs.Screen name="trips" options={{ title: t('trips') }} />
      <Tabs.Screen name="assistant" options={{ title: t('assistant') }} />
      <Tabs.Screen name="inbox" options={{ title: t('inbox'), tabBarBadge: me?.unread ? me.unread : undefined }} />
      <Tabs.Screen name="profile" options={{ title: t('profile') }} />
    </Tabs>
  );
}
