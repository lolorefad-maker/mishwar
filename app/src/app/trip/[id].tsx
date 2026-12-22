import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Image, Linking, Platform, ScrollView, View } from 'react-native';
import { Stack, router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { api, newIdempotencyKey } from '../../lib/api';
import { useTheme } from '../../lib/theme';
import { useI18n, money, fmtDate, Key } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Screen, Txt, Row, Card, Button, Field, ErrorBox, H2, PriceRow, Divider, StatusPill, Loading, Badges, Chip } from '../../components/ui';
import { CarHero } from '../../components/CarCard';
import { ChangePanel, ChargesPanel, DriversPanel, PickupCard } from '../../components/TripPanels';
import { KeyPanel, SharePanel, DamagePanel } from '../../components/LivePanels';

export default function Trip() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  const { t, lang } = useI18n();
  const { me } = useAuth();
  const [b, setB] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [contract, setContract] = useState<{ text: string; hash: string } | null>(null);
  const [signature, setSignature] = useState('');
  const [sos, setSos] = useState(false);

  const load = useCallback(() => api(`/v1/bookings/${id}`).then((r) => setB(r.booking)).catch((e) => setErr(e.message)), [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { if (b?.status === 'approved' && b.role === 'guest') api(`/v1/bookings/${id}/contract`).then(setContract); }, [b?.status, b?.role, id]);

  const act = async (name: string, fn: () => Promise<any>) => {
    setBusy(name); setErr(null);
    try { const r = await fn(); if (r?.booking) setB(r.booking); else await load(); } catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  };

  const pay = () => act('pay', async () => {
    if (Platform.OS !== 'web' && (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync())) {
      const ok = await LocalAuthentication.authenticateAsync({ promptMessage: `${t('pay')} ${money(b.price.total, lang)}` });
      if (!ok.success) throw new Error(lang === 'ar' ? 'لم يتم التأكيد' : 'Not confirmed');
    }
    return api(`/v1/bookings/${id}/pay`, { headers: { 'Idempotency-Key': newIdempotencyKey() }, body: { signature, contractHash: contract!.hash, acceptTerms: true } });
  });

  const report = async (kind: string) => {
    let coords: { lat?: number; lng?: number } = {};
    try {
      const p = await Location.requestForegroundPermissionsAsync();
      if (p.granted) { const l = await Location.getCurrentPositionAsync({}); coords = { lat: l.coords.latitude, lng: l.coords.longitude }; }
    } catch { /* location is optional */ }
    await act('sos', () => api(`/v1/bookings/${id}/incident`, { body: { kind, ...coords } }));
    setSos(false);
    Alert.alert('🚨', t('emergency'), [{ text: '911', onPress: () => Linking.openURL('tel:911') }, { text: 'OK' }]);
  };

  if (!b) return err ? <Screen><ErrorBox text={err} /></Screen> : <Loading />;
  const isHost = b.role === 'host';
  const upcoming = ['confirmed', 'active'].includes(b.status);

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: `${b.car.make} ${b.car.model}` }} />
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <CarHero car={b.car} height={150} />
        <View style={{ padding: 14, gap: 8 }}>
          <Row style={{ justifyContent: 'space-between' }}><StatusPill status={b.status} /><Txt size={12} muted>#{b.id.slice(0, 8)}</Txt></Row>
          <Row><Ionicons name="log-in-outline" size={16} color={c.primary} /><Txt weight="600">{fmtDate(b.startAt, lang)}</Txt></Row>
          <Row><Ionicons name="log-out-outline" size={16} color={c.danger} /><Txt weight="600">{fmtDate(b.endAt, lang)}</Txt></Row>
          {b.deliveryAddress ? <Row><Ionicons name="bicycle" size={16} color={c.muted} /><Txt>{b.deliveryAddress}</Txt></Row> : null}
        </View>
      </Card>

      <Card>
        <Txt size={12} muted>{isHost ? t('asRenter') : t('hostedBy')}</Txt>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt size={17} weight="700" onPress={() => router.push(`/user/${b.other.id}`)}>{b.other.name}</Txt>
          {b.other.phone ? <Button small variant="ghost" icon="call" title={`\u200E${b.other.phone}`} onPress={() => Linking.openURL(`tel:${b.other.phone}`)} /> : null}
        </Row>
        {b.other.verified ? <Badges list={['verified']} /> : null}
        <Button title={t('chat')} icon="chatbubbles" variant="dark" onPress={() => router.push(`/chat/${b.id}`)} />
      </Card>

      {isHost && b.risk && b.status === 'pending' ? (
        <Card style={{ backgroundColor: b.risk.score >= 50 ? c.goldSoft : c.primarySoft }}>
          <Txt weight="700">{lang === 'ar' ? 'مؤشر الثقة' : 'Trust check'}: {100 - b.risk.score}/100</Txt>
          {b.risk.flags.length ? <Txt size={13} muted>{b.risk.flags.join(' · ')}</Txt> : null}
        </Card>
      ) : null}

      <ErrorBox text={err} />

      {isHost && b.status === 'pending' ? (
        <Row>
          <Button title={t('accept')} icon="checkmark" style={{ flex: 1 }} loading={busy === 'accept'} onPress={() => act('accept', () => api(`/v1/bookings/${id}/respond`, { body: { accept: true } }))} />
          <Button title={t('decline')} variant="ghost" style={{ flex: 1 }} loading={busy === 'decline'} onPress={() => act('decline', () => api(`/v1/bookings/${id}/respond`, { body: { accept: false } }))} />
        </Row>
      ) : null}

      {!isHost && b.status === 'pending' ? <Card><Txt>{lang === 'ar' ? '⏳ أرسلنا طلبك للمالك. عادة بيرد خلال ساعات. ما رح ينخصم إشي هلأ.' : '⏳ Request sent. Owners usually reply within hours. You have not been charged.'}</Txt></Card> : null}

      {!isHost && b.status === 'approved' && contract ? (
        <Card>
          <H2>{t('contract')}</H2>
          <ScrollView style={{ maxHeight: 220, backgroundColor: c.chip, borderRadius: 12, padding: 10 }} nestedScrollEnabled>
            <Txt size={12} style={{ fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', writingDirection: 'ltr', textAlign: 'left' }}>{contract.text.replaceAll(': ', ':\u200E ')}</Txt>
          </ScrollView>
          <Txt size={11} muted>SHA-256: {contract.hash.slice(0, 24)}…</Txt>
          <Field label={t('signature')} value={signature} onChangeText={setSignature} placeholder={me?.user.name} hint={t('signHint')} autoCapitalize="words" />
          <PriceRow label={t('total')} value={money(b.price.total, lang)} bold />
          <Txt size={12} muted>+ {t('deposit')} {money(b.price.deposit, lang)} ({t('depositHint')})</Txt>
          <Button title={`${t('pay')} · ${money(b.price.total, lang)}`} icon="lock-closed" loading={busy === 'pay'} disabled={signature.trim().length < 2} onPress={pay} />
        </Card>
      ) : null}

      <KeyPanel b={b} onUpdate={setB} />
      {upcoming ? <PickupCard b={b} /> : null}
      {b.status === 'confirmed' ? <Button title={t('checkin')} icon="camera" onPress={() => router.push(`/inspection/${b.id}?phase=checkin`)} /> : null}
      {b.status === 'active' ? <Button title={t('checkout')} icon="flag" onPress={() => router.push(`/inspection/${b.id}?phase=checkout`)} /> : null}
      {upcoming ? <Button title={t('sos')} icon="warning" variant="danger" onPress={() => setSos(!sos)} /> : null}
      {sos ? (
        <Card style={{ backgroundColor: c.dangerSoft }}>
          <Txt weight="700">{t('emergency')}</Txt>
          <Row style={{ flexWrap: 'wrap' }}>
            {(['sos', 'accident', 'breakdown', 'theft'] as const).map((k) => <Chip key={k} label={k === 'sos' ? 'SOS' : t(k as Key)} onPress={() => report(k)} />)}
          </Row>
          <Button title="911" icon="call" variant="danger" onPress={() => Linking.openURL('tel:911')} />
        </Card>
      ) : null}

      <SharePanel b={b} onUpdate={setB} />
      <DamagePanel b={b} onUpdate={setB} />
      <ChangePanel b={b} onUpdate={setB} />
      <DriversPanel b={b} onUpdate={setB} />
      <ChargesPanel b={b} onUpdate={setB} />

      {b.canReview ? <Button title={t('leaveReview')} icon="star" variant="gold" onPress={() => router.push(`/review/${b.id}`)} /> : null}

      <Card>
        <PriceRow label={`${money(b.price.subtotal / b.days, lang)} × ${b.days}`} value={money(b.price.subtotal, lang)} />
        {b.price.discount ? <PriceRow label={t('discount')} value={`-${money(b.price.discount, lang)}`} /> : null}
        <PriceRow label={t('serviceFee')} value={money(b.price.serviceFee, lang)} />
        <PriceRow label={`${t('insuranceFee')} (${t(b.price.insurancePlan as Key)})`} value={money(b.price.insuranceFee, lang)} />
        {b.price.deliveryFee ? <PriceRow label={t('deliveryFee')} value={money(b.price.deliveryFee, lang)} /> : null}
        {b.price.extras.map((x: any) => <PriceRow key={x.key} label={x.label[lang]} value={money(x.amount, lang)} />)}
        {b.price.promoDiscount ? <PriceRow label={b.price.promoCode} value={`-${money(b.price.promoDiscount, lang)}`} /> : null}
        {b.price.creditUsed ? <PriceRow label={lang === 'ar' ? 'رصيد' : 'Credit'} value={`-${money(b.price.creditUsed, lang)}`} /> : null}
        <Divider />
        <PriceRow label={t('total')} value={money(b.price.total, lang)} bold />
        {isHost ? <PriceRow label={lang === 'ar' ? 'أرباحك الصافية' : 'You earn'} value={money(b.hostEarns, lang)} bold /> : null}
        {b.refundAmount != null ? <PriceRow label={t('refund')} value={money(b.refundAmount, lang)} /> : null}
        {b.contractSigned ? <Txt size={11} muted>✍️ {t('contract')} · {b.contractHash?.slice(0, 16)}…</Txt> : null}
      </Card>

      {b.inspections.map((i: any, idx: number) => (
        <Card key={idx}>
          <Row style={{ justifyContent: 'space-between' }}><Txt weight="700">{i.phase === 'checkin' ? t('checkin') : t('checkout')}</Txt><Txt size={12} muted>{fmtDate(i.created_at, lang)}</Txt></Row>
          <Txt size={13} muted>{t('odometer')}: {i.odometer} · {t('fuelLevel')}: {i.fuel_level}%</Txt>
          <ScrollView horizontal contentContainerStyle={{ gap: 6 }}>{i.photos.map((p: any) => <Image key={p.url} source={{ uri: p.url }} style={{ width: 90, height: 70, borderRadius: 8 }} />)}</ScrollView>
          <Txt size={11} muted>🔐 {i.chain_hash.slice(0, 20)}…</Txt>
        </Card>
      ))}

      {['pending', 'approved', 'confirmed'].includes(b.status) ? (
        <Button title={t('cancelTrip')} variant="ghost" icon="close-circle-outline" loading={busy === 'cancel'}
          onPress={() => Alert.alert(t('cancelTrip'), lang === 'ar' ? 'متأكد؟ المبلغ المسترد حسب سياسة الإلغاء.' : 'Are you sure? Refund follows the cancellation policy.', [
            { text: t('back'), style: 'cancel' },
            { text: t('cancelTrip'), style: 'destructive', onPress: () => act('cancel', () => api(`/v1/bookings/${id}/cancel`, { body: {} })) },
          ])} />
      ) : null}
    </Screen>
  );
}
