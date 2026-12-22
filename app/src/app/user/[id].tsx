import React, { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { api } from '../../lib/api';
import { useTheme } from '../../lib/theme';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Screen, Txt, Row, Card, Button, Field, Stars, Badges, Loading, H2 } from '../../components/ui';
import { ReportSheet } from '../../components/ReportSheet';

export default function UserProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  const { t, lang } = useI18n();
  const { me } = useAuth();
  const [d, setD] = useState<any>(null);
  const [reporting, setReporting] = useState(false);
  const [replying, setReplying] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const load = () => api(`/v1/users/${id}`).then(setD);
  useEffect(() => { load(); }, [id]);
  const sendReply = (rid: string) => api(`/v1/bookings/reviews/${rid}/reply`, { body: { reply } }).then(() => { setReplying(null); setReply(''); return load(); }).catch((e) => Alert.alert(t('error'), e.message));
  if (!d) return <Loading />;
  const block = () => Alert.alert(t('block'), lang === 'ar' ? 'ما رح يقدر يحجز منك أو يراسلك.' : 'They will not be able to book with you or message you.', [
    { text: t('cancel'), style: 'cancel' },
    { text: t('block'), style: 'destructive', onPress: () => api(`/v1/safety/blocks/${id}`, { method: 'PUT' }).then(() => Alert.alert('✓')) },
  ]);
  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: d.user.name }} />
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 10 }}>
        <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}><Txt size={34} weight="800" color={c.primary}>{d.user.name[0]}</Txt></View>
        <Txt size={22} weight="800">{d.user.name}</Txt>
        <Txt muted>{t('member')} {d.user.memberSince}</Txt>
        <Badges list={d.badges} />
      </View>
      <Row>
        <Card style={{ flex: 1, alignItems: 'center' }}><Txt size={12} muted>{t('asHost')}</Txt><Stars value={d.asHost.avg} count={d.asHost.count} /></Card>
        <Card style={{ flex: 1, alignItems: 'center' }}><Txt size={12} muted>{t('asRenter')}</Txt><Stars value={d.asGuest.avg} count={d.asGuest.count} /></Card>
        <Card style={{ flex: 1, alignItems: 'center' }}><Txt size={12} muted>{t('trips')}</Txt><Txt weight="800">{d.trips}</Txt></Card>
      </Row>
      {d.user.bio ? <Txt>{d.user.bio}</Txt> : null}
      <H2>{t('reviews')}</H2>
      {d.reviews.map((r: any, i: number) => (
        <Card key={i} style={{ gap: 4 }}>
          <Row style={{ justifyContent: 'space-between' }}><Txt weight="700">{r.author}</Txt><Stars value={r.rating} /></Row>
          <Txt size={12} muted>{r.direction === 'guest_to_host' ? t('asHost') : t('asRenter')}</Txt>
          {r.comment ? <Txt size={14}>{r.comment}</Txt> : null}
          {r.reply ? <View style={{ backgroundColor: c.chip, borderRadius: 12, padding: 10 }}><Txt size={12} weight="700">{lang === 'ar' ? 'الرد' : 'Reply'}</Txt><Txt size={14}>{r.reply}</Txt></View> : null}
          {me?.user.id === id && !r.reply ? (replying === r.id
            ? <><Field label={lang === 'ar' ? 'ردّك العلني' : 'Your public reply'} value={reply} onChangeText={setReply} multiline maxLength={600} /><Button small title={t('send')} disabled={reply.trim().length < 2} onPress={() => sendReply(r.id)} /></>
            : <Button small variant="ghost" title={lang === 'ar' ? 'ردّ' : 'Reply'} onPress={() => setReplying(r.id)} style={{ alignSelf: 'flex-start' }} />) : null}
        </Card>
      ))}
      {me && me.user.id !== id ? (
        <Row>
          <Button small variant="ghost" icon="flag-outline" title={t('report')} onPress={() => setReporting(true)} />
          <Button small variant="ghost" icon="ban-outline" title={t('block')} onPress={block} />
        </Row>
      ) : null}
      <ReportSheet visible={reporting} onClose={() => setReporting(false)} targetType="user" targetId={String(id)} onDone={() => Alert.alert('✓', t('reportSent'))} />
    </Screen>
  );
}
