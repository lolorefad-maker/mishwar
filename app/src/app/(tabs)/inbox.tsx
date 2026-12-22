import React, { useCallback, useState } from 'react';
import { Pressable } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../lib/api';
import { useTheme, radius } from '../../lib/theme';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Screen, Txt, Row, Empty, Button, H1 } from '../../components/ui';

export default function Inbox() {
  const c = useTheme();
  const { t } = useI18n();
  const { me, reload } = useAuth();
  const [items, setItems] = useState<any[] | null>(null);
  useFocusEffect(useCallback(() => {
    if (!me) return;
    api('/v1/users/me/notifications').then((r) => { setItems(r.items); if (me.unread) reload(); });
  }, [me?.user.id]));

  const [answered, setAnswered] = useState<Record<string, string>>({});
  const answer = async (n: any, accept: boolean) => {
    try { await api(`/v1/bookings/${n.data.driverInvite}/drivers/respond`, { body: { accept } }); setAnswered((a) => ({ ...a, [n.id]: '✓' })); }
    catch (e: any) { setAnswered((a) => ({ ...a, [n.id]: e.message })); }
  };

  if (!me) return <Screen><H1>{t('notifications')}</H1><Empty text={t('signInNeeded')} icon="notifications-outline" /><Button title={t('signIn')} onPress={() => router.push('/auth')} /></Screen>;
  return (
    <Screen>
      <H1>{t('notifications')}</H1>
      {items && !items.length ? <Empty text={t('nothingHere')} icon="notifications-off-outline" /> : null}
      {items?.map((n) => (
        <Pressable key={n.id} onPress={() => n.data?.bookingId && router.push(`/trip/${n.data.bookingId}`)}
          style={{ backgroundColor: c.card, borderRadius: radius.lg, padding: 14, gap: 4, borderWidth: 1, borderColor: n.read_at ? c.line : c.primary }}>
          <Row><Ionicons name="notifications" size={16} color={c.primary} /><Txt weight="700" style={{ flex: 1 }}>{n.title}</Txt></Row>
          <Txt size={14} muted>{n.body}</Txt>
          {n.data?.driverInvite ? (answered[n.id] ? <Txt size={13} color={c.primary}>{answered[n.id]}</Txt> : (
            <Row><Button small title={t('accept')} onPress={() => answer(n, true)} /><Button small variant="ghost" title={t('decline')} onPress={() => answer(n, false)} /></Row>
          )) : null}
          <Txt size={11} muted>{n.created_at}</Txt>
        </Pressable>
      ))}
    </Screen>
  );
}
