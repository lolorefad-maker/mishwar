import React, { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api } from '../../lib/api';
import { useTheme, radius } from '../../lib/theme';
import { useI18n, money, fmtDate } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Screen, Txt, Row, Chip, Empty, StatusPill, Button, H1, ErrorBox } from '../../components/ui';
import { CarHero } from '../../components/CarCard';

export default function Trips() {
  const c = useTheme();
  const { t, lang } = useI18n();
  const { me } = useAuth();
  const [as, setAs] = useState<'guest' | 'host'>('guest');
  const [items, setItems] = useState<any[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    if (!me) return;
    api(`/v1/bookings?as=${as}`).then((r) => setItems(r.items)).catch((e) => setErr(e.message));
  }, [as, me]));

  if (!me) return <Screen><H1>{t('trips')}</H1><Empty text={t('signInNeeded')} icon="lock-closed-outline" /><Button title={t('signIn')} onPress={() => router.push('/auth')} /></Screen>;

  return (
    <Screen>
      <H1>{t('trips')}</H1>
      <Row><Chip label={t('asRenter')} active={as === 'guest'} onPress={() => setAs('guest')} /><Chip label={t('asHost')} active={as === 'host'} onPress={() => setAs('host')} /></Row>
      <ErrorBox text={err} />
      {items && !items.length ? <><Empty text={t('noTrips')} /><Button title={t('explore')} onPress={() => router.push('/')} /></> : null}
      {items?.map((b) => (
        <Pressable key={b.id} onPress={() => router.push(`/trip/${b.id}`)} style={{ flexDirection: 'row', gap: 12, backgroundColor: c.card, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: c.line }}>
          <View style={{ width: 110 }}><CarHero car={b.car} height={110} /></View>
          <View style={{ flex: 1, paddingVertical: 10, paddingEnd: 10, gap: 4 }}>
            <Txt weight="700" numberOfLines={1}>{b.car.make} {b.car.model}</Txt>
            <Txt size={12} muted>{fmtDate(b.startAt, lang)}</Txt>
            <Row style={{ justifyContent: 'space-between' }}><StatusPill status={b.status} /><Txt weight="700">{money(b.price.total, lang)}</Txt></Row>
            <Txt size={12} muted>{b.other.name}</Txt>
          </View>
        </Pressable>
      ))}
    </Screen>
  );
}
