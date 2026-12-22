import React, { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Stack, router, useFocusEffect } from 'expo-router';
import { api } from '../../lib/api';
import { useTheme } from '../../lib/theme';
import { useI18n, useL, money } from '../../lib/i18n';
import { Screen, Txt, Row, Card, Button, Field, ErrorBox, H2, Chip, Divider, Loading } from '../../components/ui';

export default function Earnings() {
  const c = useTheme();
  const { lang } = useI18n();
  const L = useL();
  const [stats, setStats] = useState<any>(null);
  const [pay, setPay] = useState<any>(null);
  const [edit, setEdit] = useState(false);
  const [type, setType] = useState<'cliq' | 'iban'>('cliq');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => Promise.all([api('/v1/cars/mine/stats'), api('/v1/users/me/payouts')]).then(([s, p]) => { setStats(s); setPay(p); }).catch((e) => setErr(e.message)), []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  if (!stats || !pay) return err ? <Screen><ErrorBox text={err} /></Screen> : <Loading />;

  const save = async () => {
    setBusy(true); setErr(null);
    try { await api('/v1/users/me/payout-method', { method: 'PUT', body: { type, value } }); setEdit(false); setValue(''); await load(); }
    catch (e: any) { setErr(e.fields?.[0]?.message || e.message); } finally { setBusy(false); }
  };
  const top = Math.max(1, ...stats.months.map((m: any) => m.net));
  const loc = lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB';
  const kind: Record<string, string> = { trip: L('رحلة', 'Trip'), cancellation: L('إلغاء متأخر', 'Late cancellation'), charge: L('رسوم بعد الرحلة', 'After-trip charge'), claim: L('تعويض أضرار', 'Damage claim') };

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: L('الأرباح والأداء', 'Earnings and performance') }} />
      <Card>
        <H2>{L('صافي آخر 6 أشهر', 'Net, last 6 months')}</H2>
        <Row style={{ alignItems: 'flex-end', height: 150, gap: 10 }}>
          {stats.months.map((m: any) => (
            <View key={m.month} style={{ flex: 1, alignItems: 'center', gap: 4 }} accessible accessibilityLabel={`${m.month}: ${m.net} JOD`}>
              <Txt size={11} weight="700">{Math.round(m.net)}</Txt>
              <View style={{ width: '100%', maxWidth: 40, height: Math.max(3, (m.net / top) * 95), borderRadius: 6, backgroundColor: m.net ? c.primary : c.line }} />
              <Txt size={11} muted>{new Date(`${m.month}-01T00:00:00Z`).toLocaleDateString(loc, { month: 'short', timeZone: 'UTC' })}</Txt>
            </View>
          ))}
        </Row>
        <Divider />
        <Row style={{ justifyContent: 'space-between' }}><Txt muted>{L('نسبة الإشغال (90 يوم)', 'Occupancy (90 days)')}</Txt><Txt weight="800">{Math.round(stats.occupancy90 * 100)}%</Txt></Row>
        <Row style={{ justifyContent: 'space-between' }}><Txt muted>{L('نسبة قبول الطلبات', 'Requests accepted')}</Txt><Txt weight="800">{Math.round(stats.acceptance * 100)}%</Txt></Row>
      </Card>

      <Card>
        <H2>{L('أداء كل سيارة', 'Each car')}</H2>
        {stats.cars.map((x: any) => (
          <Pressable key={x.id} accessibilityRole="button" onPress={() => router.push(`/car/${x.id}`)}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View><Txt weight="600">{x.name}</Txt><Txt size={12} muted>{x.trips} {L('رحلة', 'trips')} · {Math.round(x.occupancy90 * 100)}% · ★ {x.rating || '—'}</Txt></View>
              <Txt weight="800">{money(x.net, lang)}</Txt>
            </Row>
          </Pressable>
        ))}
      </Card>

      <Card>
        <H2>{L('استلام الأرباح', 'Payouts')}</H2>
        <Row style={{ justifyContent: 'space-between' }}><Txt muted>{L('على الطريق', 'On the way')}</Txt><Txt weight="800">{money(pay.scheduled, lang)}</Txt></Row>
        <Row style={{ justifyContent: 'space-between' }}><Txt muted>{L('تم تحويلها', 'Paid')}</Txt><Txt weight="800" color={c.primary}>{money(pay.paid, lang)}</Txt></Row>
        <Divider />
        {!edit ? (
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt>{pay.method ? pay.method : L('ضيف حسابك عشان توصلك الأرباح.', 'Add an account to receive your earnings.')}</Txt>
            <Button small variant={pay.method ? 'ghost' : 'primary'} title={pay.method ? L('تغيير', 'Change') : L('إضافة', 'Add')} onPress={() => setEdit(true)} />
          </Row>
        ) : (
          <>
            <Row><Chip label="CliQ" active={type === 'cliq'} onPress={() => setType('cliq')} /><Chip label="IBAN" active={type === 'iban'} onPress={() => setType('iban')} /></Row>
            <Field label={type === 'cliq' ? L('اسم كليك المستعار', 'CliQ alias') : 'IBAN'} value={value} onChangeText={setValue} autoCapitalize="characters" autoCorrect={false} placeholder={type === 'iban' ? 'JO00 ABCD …' : 'MYALIAS'} hint={L('بينحفظ مشفّر، وبيظهر آخر أرقام منه بس.', 'Stored encrypted. Only the last characters are shown.')} />
            <Row><Button small title={L('حفظ', 'Save')} loading={busy} disabled={value.length < 3} onPress={save} /><Button small variant="ghost" title={L('إلغاء', 'Cancel')} onPress={() => { setEdit(false); setErr(null); }} /></Row>
          </>
        )}
        <ErrorBox text={err} />
        {pay.items.slice(0, 20).map((p: any) => (
          <Row key={p.id} style={{ justifyContent: 'space-between' }}>
            <View><Txt size={14}>{kind[p.kind] || p.kind}</Txt><Txt size={12} muted>{(p.paidAt || p.dueAt).slice(0, 10)} · {p.status === 'paid' ? L('تم', 'Paid') : L('مجدولة', 'Scheduled')}</Txt></View>
            <Txt weight="700">{money(p.amount, lang)}</Txt>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}
