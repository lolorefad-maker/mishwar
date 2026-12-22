import React, { useCallback, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../lib/api';
import { useTheme, radius } from '../../lib/theme';
import { useI18n, useL, money, fmtShort, fmtTime, Key } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Screen, Txt, Row, Chip, Empty, StatusPill, Button, H1, ErrorBox } from '../../components/ui';
import { CarHero } from '../../components/CarCard';
import { SignedOut } from '../../components/SignedOut';
import { PressScale, Rise } from '../../components/motion';
import { useTabSpace } from '../../components/TabBar';

export default function Trips() {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const { t, lang, isRTL } = useI18n();
  const L = useL();
  const tabSpace = useTabSpace();
  const { me } = useAuth();
  const [as, setAs] = useState<'guest' | 'host'>('guest');
  const [items, setItems] = useState<any[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    if (!me) return;
    api(`/v1/bookings?as=${as}`).then((r) => setItems(r.items)).catch((e) => setErr(e.message));
  }, [as, me]));

  if (!me) return <SignedOut title={t('trips')} body={L('حجوزاتك ومواعيد الاستلام والعقود كلها بمكان واحد.', 'Your bookings, pick-up times and agreements in one place.')} type="van" />;

  return (
    <Screen bottom={tabSpace}>
      <H1>{t('trips')}</H1>
      <Row><Chip label={t('asRenter')} active={as === 'guest'} onPress={() => setAs('guest')} /><Chip label={t('asHost')} active={as === 'host'} onPress={() => setAs('host')} /></Row>
      <ErrorBox text={err} />
      {items && !items.length ? <><Empty text={t('noTrips')} /><Button title={t('explore')} onPress={() => router.push('/')} /></> : null}
      {items?.map((b, i) => (
        <Rise key={b.id} index={i}>
          <PressScale onPress={() => router.push(`/trip/${b.id}`)} accessibilityLabel={`${b.car.make} ${b.car.model}, ${t(`status_${b.status}` as Key)}`}
            style={{ backgroundColor: c.card, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: c.line }}>
            <CarHero car={b.car} height={128} width={Math.min(width, 680) - 40} />
            <View style={{ position: 'absolute', top: 12, start: 12, backgroundColor: c.card, borderRadius: 999 }}><StatusPill status={b.status} /></View>
            <Row style={{ justifyContent: 'space-between', padding: 18, paddingBottom: 14 }}>
              <View style={{ flex: 1 }}><Txt size={18} weight="700" display numberOfLines={1}>{b.car.make} {b.car.model}</Txt><Txt size={14} muted>{b.other.name}</Txt></View>
              <Txt size={20} weight="800">{money(b.price.total, lang)}</Txt>
            </Row>
            <View style={{ height: 22, justifyContent: 'center' }}>
              <View style={{ borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: c.line, marginHorizontal: 18 }} />
              {(['start', 'end'] as const).map((side) => <View key={side} style={{ position: 'absolute', [side]: -12, width: 22, height: 22, borderRadius: 11, backgroundColor: c.bg, borderWidth: 1, borderColor: c.line }} />)}
            </View>
            <Row style={{ padding: 18, paddingTop: 10, gap: 12 }}>
              <View style={{ flex: 1 }}><Txt size={13} muted>{t('pickup')}</Txt><Txt weight="700">{fmtShort(b.startAt, lang)}</Txt><Txt size={14} muted>{fmtTime(b.startAt, lang)}</Txt></View>
              <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={18} color={c.primary} />
              <View style={{ flex: 1, alignItems: 'flex-end' }}><Txt size={13} muted>{L('التسليم', 'Return')}</Txt><Txt weight="700">{fmtShort(b.endAt, lang)}</Txt><Txt size={14} muted>{fmtTime(b.endAt, lang)}</Txt></View>
            </Row>
          </PressScale>
        </Rise>
      ))}
    </Screen>
  );
}
