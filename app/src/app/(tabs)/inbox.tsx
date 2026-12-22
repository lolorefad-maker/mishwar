import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../lib/api';
import { useTheme, radius } from '../../lib/theme';
import { useI18n, useL, fmtDate } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Screen, Txt, Row, Empty, Button, H1 } from '../../components/ui';
import { SignedOut } from '../../components/SignedOut';
import { PressScale, Rise } from '../../components/motion';
import { useTabSpace } from '../../components/TabBar';

export default function Inbox() {
  const c = useTheme();
  const { t, lang } = useI18n();
  const L = useL();
  const tabSpace = useTabSpace();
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

  if (!me) return <SignedOut title={t('notifications')} body={L('بنخبرك أول ما يرد المالك أو يقرب موعد الاستلام.', 'We tell you when an owner replies or pick-up is near.')} type="sedan" />;
  return (
    <Screen bottom={tabSpace}>
      <H1>{t('notifications')}</H1>
      {items && !items.length ? <Empty text={t('nothingHere')} icon="notifications-off-outline" /> : null}
      {items?.map((n, i) => (
        <Rise key={n.id} index={i}>
          <PressScale onPress={() => n.data?.bookingId && router.push(`/trip/${n.data.bookingId}`)}
            style={{ flexDirection: 'row', gap: 14, backgroundColor: n.read_at ? c.card : c.primarySoft, borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: c.line }}>
            <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: n.read_at ? c.chip : c.primary, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="notifications" size={18} color={n.read_at ? c.muted : c.onPrimary} /></View>
            <View style={{ flex: 1, gap: 4 }}>
              <Txt weight="700" size={16}>{n.title}</Txt>
              <Txt size={14} muted>{n.body}</Txt>
              {n.data?.driverInvite ? (answered[n.id] ? <Txt size={14} color={c.primary}>{answered[n.id]}</Txt> : (
                <Row style={{ paddingVertical: 6 }}><Button small title={t('accept')} onPress={() => answer(n, true)} /><Button small variant="ghost" title={t('decline')} onPress={() => answer(n, false)} /></Row>
              )) : null}
              <Txt size={12} muted>{fmtDate(/Z$|[+-]\d\d:?\d\d$/.test(n.created_at) ? n.created_at : `${n.created_at.replace(' ', 'T')}Z`, lang)}</Txt>
            </View>
          </PressScale>
        </Rise>
      ))}
    </Screen>
  );
}
