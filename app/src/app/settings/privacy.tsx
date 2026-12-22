import React, { useEffect, useState } from 'react';
import { Share, Switch } from 'react-native';
import { Stack, router } from 'expo-router';
import { api } from '../../lib/api';
import { useTheme } from '../../lib/theme';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Screen, Txt, Row, Card, Button, Field, ErrorBox, H2, ListItem, Divider } from '../../components/ui';

export default function Privacy() {
  const c = useTheme();
  const { t, lang } = useI18n();
  const { me, reload, signOut } = useAuth();
  const [blocked, setBlocked] = useState<{ id: string; name: string }[]>([]);
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api('/v1/safety/blocks').then((r) => setBlocked(r.items)); }, []);

  const exportData = async () => {
    const d = await api('/v1/users/me/export');
    await Share.share({ message: JSON.stringify(d, null, 2), title: 'Mishwar data' });
  };

  const del = async () => {
    setErr(null);
    try { await api('/v1/users/me', { method: 'DELETE', body: { confirm } }); await signOut(); router.replace('/'); }
    catch (e: any) { setErr(e.message); }
  };

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('privacy') }} />
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt weight="600" style={{ flex: 1 }}>{t('aiPermission')}</Txt>
          <Switch value={!!me?.user.aiConsent} trackColor={{ true: c.primary }} onValueChange={async (v) => { await api('/v1/users/me/ai-consent', { body: { accept: v } }); reload(); }} />
        </Row>
        <Txt size={12} muted>{t('aiConsentBody')}</Txt>
      </Card>

      <Card>
        <ListItem icon="download-outline" title={t('exportData')} onPress={exportData} />
        <Divider />
        <ListItem icon="document-text-outline" title={t('terms')} onPress={() => router.push('/legal')} />
      </Card>

      <Card>
        <H2>{t('blockedUsers')}</H2>
        {!blocked.length ? <Txt muted>{t('nothingHere')}</Txt> : null}
        {blocked.map((b) => (
          <Row key={b.id} style={{ justifyContent: 'space-between' }}>
            <Txt>{b.name}</Txt>
            <Button small variant="ghost" title={lang === 'ar' ? 'إلغاء الحظر' : 'Unblock'} onPress={async () => { await api(`/v1/safety/blocks/${b.id}`, { method: 'DELETE' }); setBlocked(blocked.filter((x) => x.id !== b.id)); }} />
          </Row>
        ))}
      </Card>

      <Card style={{ borderColor: c.danger }}>
        <H2>{t('deleteAccount')}</H2>
        <Txt size={13}>{t('deleteWarn')}</Txt>
        <Field label="DELETE" value={confirm} onChangeText={setConfirm} autoCapitalize="characters" />
        <ErrorBox text={err} />
        <Button title={t('deleteAccount')} variant="danger" icon="trash" disabled={confirm !== 'DELETE'} onPress={del} />
      </Card>
    </Screen>
  );
}
