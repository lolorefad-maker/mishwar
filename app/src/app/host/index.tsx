import React, { useCallback, useState } from 'react';
import { Alert, Pressable, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, router, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '../../lib/api';
import { useTheme, radius, night } from '../../lib/theme';
import { useI18n, money, fmtDate, dayCount } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Screen, Txt, Row, Card, Button, H2, Empty, StatusPill } from '../../components/ui';
import { CarHero } from '../../components/CarCard';

export default function HostDashboard() {
  const c = useTheme();
  const { t, lang } = useI18n();
  const { me } = useAuth();
  const [data, setData] = useState<any>(null);
  const [requests, setRequests] = useState<any[]>([]);

  const load = useCallback(() => {
    api('/v1/cars/mine').then(setData);
    api('/v1/bookings?as=host').then((r) => setRequests(r.items.filter((b: any) => ['pending', 'approved', 'confirmed', 'active'].includes(b.status))));
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggle = async (car: any) => {
    try { await api(`/v1/cars/${car.id}`, { method: 'PATCH', body: { status: car.status === 'active' ? 'paused' : 'active' } }); load(); }
    catch (e: any) { Alert.alert(t('error'), e.message); }
  };

  const e = data?.earnings;
  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('hostMode') }} />
      <LinearGradient colors={[night.base, '#12382D', '#1E7A5C']} locations={[0.1, 0.7, 1.3]} style={{ borderRadius: radius.xl, padding: 22, gap: 18 }}>
        <View><Txt size={14} color={night.muted}>{t('earnings')}</Txt><Txt size={44} weight="800" color="#fff" adjustsFontSizeToFit numberOfLines={1}>{money(e?.net ?? 0, lang)}</Txt></View>
        <Row style={{ gap: 0 }}>
          {([[money(e?.upcoming ?? 0, lang), t('upcoming')], [String(e?.completedTrips ?? 0), t('trips_n')], [me?.asHost.avg ? me.asHost.avg.toFixed(1) : '—', t('reviews')]]).map(([v, l], i) => (
            <View key={l} style={{ flex: 1, paddingStart: i ? 16 : 0, borderStartWidth: i ? 1 : 0, borderColor: night.line }}><Txt size={19} weight="800" color="#fff" numberOfLines={1} adjustsFontSizeToFit>{v}</Txt><Txt size={13} color={night.muted}>{l}</Txt></View>
          ))}
        </Row>
        <Pressable accessibilityRole="button" onPress={() => router.push('/host/earnings')} style={({ pressed }) => ({ minHeight: 50, borderRadius: 25, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}><Txt weight="700" color={night.base}>{lang === 'ar' ? 'الأرباح والأداء والتحويلات' : 'Earnings, performance and payouts'}</Txt></Pressable>
        <Txt size={12} color={night.muted}>{lang === 'ar' ? 'بعد عمولة مشوار' : 'After the Mishwar fee'} ({Math.round((e?.commissionRate ?? 0.15) * 100)}%)</Txt>
      </LinearGradient>

      <H2>{t('requests')}</H2>
      {!requests.length ? <Txt muted>{t('nothingHere')}</Txt> : null}
      {requests.map((b) => (
        <Pressable key={b.id} onPress={() => router.push(`/trip/${b.id}`)}>
          <Card style={{ gap: 4 }}>
            <Row style={{ justifyContent: 'space-between' }}><Txt weight="700">{b.car.make} {b.car.model}</Txt><StatusPill status={b.status} /></Row>
            <Txt size={13} muted>{b.other.name} · {fmtDate(b.startAt, lang)} · {dayCount(b.days, lang)}</Txt>
            <Txt weight="700">{money(b.price.subtotal - b.price.discount, lang)}</Txt>
          </Card>
        </Pressable>
      ))}

      <Row style={{ justifyContent: 'space-between' }}><H2>{t('myCars')}</H2><Button small title={t('newCar')} icon="add" onPress={() => router.push('/host/new-car')} /></Row>
      {data && !data.items.length ? <Empty text={t('becomeHost')} /> : null}
      {data?.items.map((car: any) => (
        <View key={car.id} style={{ backgroundColor: c.card, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: c.line }}>
          <CarHero car={car} height={150} />
          <View style={{ padding: 16, gap: 10 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Txt weight="700">{car.make} {car.model} {car.year}</Txt>
              <Txt size={12} weight="700" color={car.status === 'active' ? c.primary : c.gold}>{car.status === 'active' ? t('live') : car.status === 'paused' ? t('paused') : t('underReview')}</Txt>
            </Row>
            <Txt muted size={13}>{money(car.priceDay, lang)}{t('perDay')} · {car.trips} {t('trips_n')}</Txt>
            <Row style={{ flexWrap: 'wrap' }}>
              <Button small variant="ghost" title={lang === 'ar' ? 'التقويم' : 'Calendar'} icon="calendar" onPress={() => router.push(`/host/calendar/${car.id}`)} />
              <Button small variant="ghost" title={lang === 'ar' ? 'الأسعار' : 'Pricing'} icon="pricetag" onPress={() => router.push(`/host/pricing/${car.id}`)} />
              <Button small variant="ghost" title={t('photos')} icon="images" onPress={() => router.push(`/host/new-car?carId=${car.id}`)} />
              {['active', 'paused'].includes(car.status) ? <Button small variant="ghost" title={car.status === 'active' ? t('paused') : t('live')} icon={car.status === 'active' ? 'pause' : 'play'} onPress={() => toggle(car)} /> : null}
            </Row>
            <Row style={{ gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: car.mishwarKey ? c.primarySoft : c.chip }}>
              <Ionicons name="key" size={18} color={car.mishwarKey ? c.primary : c.muted} />
              <View style={{ flex: 1 }}>
                <Txt size={14} weight="700">{lang === 'ar' ? 'مفتاح مشوار' : 'Mishwar Key'}</Txt>
                <Txt size={12} muted>{lang === 'ar' ? 'المستأجر بيفتح السيارة من تلفونه وقت رحلته بس. بدون تسليم مفاتيح.' : 'The renter opens the car from their phone, only during their trip. No key handover.'}</Txt>
              </View>
              <Switch value={!!car.mishwarKey} accessibilityLabel={lang === 'ar' ? 'مفتاح مشوار' : 'Mishwar Key'} trackColor={{ true: c.primary, false: c.line }}
                onValueChange={async (v) => { try { await api(`/v1/cars/${car.id}/key`, { method: 'PUT', body: { enabled: v } }); load(); } catch (e: any) { Alert.alert(t('error'), e.message); } }} />
            </Row>
          </View>
        </View>
      ))}
    </Screen>
  );
}
