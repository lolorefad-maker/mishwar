import React, { useCallback, useState } from 'react';
import { Share } from 'react-native';
import { Stack, useFocusEffect } from 'expo-router';
import { api } from '../lib/api';
import { useTheme } from '../lib/theme';
import { useI18n, useL, money } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { Screen, Txt, Row, Card, Button, ErrorBox, H2, Loading } from '../components/ui';

/** Credit, loyalty points and friend invites. */
export default function Rewards() {
  const c = useTheme();
  const { lang } = useI18n();
  const L = useL();
  const { me, reload } = useAuth();
  const [r, setR] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useFocusEffect(useCallback(() => { api('/v1/users/me/referral').then(setR).catch((e) => setErr(e.message)); }, []));
  if (!me || !r) return err ? <Screen><ErrorBox text={err} /></Screen> : <Loading />;
  const usable = Math.floor(me.user.points / 20) * 20;
  const redeem = async () => {
    setBusy(true); setErr(null);
    try { await api('/v1/users/me/points/redeem', { body: { points: usable } }); await reload(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const invite = async () => { try { await Share.share({ message: L(`جرّب مشوار لتأجير السيارات. استخدم كودي ${r.code} وبتاخذ ${r.reward} د.أ رصيد.`, `Try Mishwar car sharing. Use my code ${r.code} for ${r.reward} JOD credit.`) }); } catch { /* closed the share sheet */ } };
  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: L('الرصيد والمكافآت', 'Credit and rewards') }} />
      <Card>
        <Txt muted>{L('رصيدك', 'Your credit')}</Txt>
        <Txt size={32} weight="800" color={c.primary}>{money(me.user.credit, lang)}</Txt>
        <Txt size={13} muted>{L('بيغطي لحد نص سعر أي رحلة.', 'Covers up to half of any trip.')}</Txt>
      </Card>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}><H2>{L('نقاطك', 'Your points')}</H2><Txt size={20} weight="800" color={c.gold}>{me.user.points}</Txt></Row>
        <Txt size={13} muted>{L('كل دينار بتدفعه = نقطة. كل 20 نقطة = 1 د.أ. أقل تحويل 100 نقطة.', 'Every JOD paid is a point. 20 points = 1 JOD. Minimum 100 points.')}</Txt>
        <Button title={usable >= 100 ? L(`حوّل ${usable} نقطة إلى ${money(usable / 20, lang)}`, `Turn ${usable} points into ${money(usable / 20, lang)}`) : L('لسا بدك نقاط أكثر', 'Not enough points yet')} variant="gold" disabled={usable < 100} loading={busy} onPress={redeem} />
        <ErrorBox text={err} />
      </Card>
      <Card>
        <H2>{L('ادعُ أصحابك', 'Invite friends')}</H2>
        <Txt>{L(`صاحبك بياخذ ${r.reward} د.أ عند التسجيل، وأنت ${r.reward} د.أ بعد أول رحلة إله.`, `They get ${r.reward} JOD at sign-up. You get ${r.reward} JOD after their first trip.`)}</Txt>
        <Txt size={24} weight="800" center selectable style={{ letterSpacing: 3 }}>{r.code}</Txt>
        <Button title={L('مشاركة الكود', 'Share code')} icon="share-social" onPress={invite} />
        <Txt size={13} muted center>{L(`سجّلوا ${r.joined} · كملوا رحلة ${r.rewarded}`, `${r.joined} joined · ${r.rewarded} finished a trip`)}</Txt>
      </Card>
    </Screen>
  );
}
