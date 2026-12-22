import React, { useEffect, useState } from 'react';
import { Alert, Platform, Switch } from 'react-native';
import { Stack } from 'expo-router';
import * as LocalAuthentication from 'expo-local-authentication';
import { api, prefs } from '../../lib/api';
import { useTheme } from '../../lib/theme';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Screen, Txt, Row, Card, Button, Field, ErrorBox, H2, Divider } from '../../components/ui';

export default function Security() {
  const c = useTheme();
  const { t, lang } = useI18n();
  const { me, reload, signOut } = useAuth();
  const [lock, setLock] = useState(false);
  const [setup, setSetup] = useState<{ secret: string; otpauth: string } | null>(null);
  const [code, setCode] = useState('');
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { prefs.get('mishwar.applock').then((v) => setLock(v === '1')); }, []);

  const toggleLock = async (v: boolean) => {
    if (v && Platform.OS !== 'web') {
      const ok = await LocalAuthentication.authenticateAsync({ promptMessage: t('appLock') });
      if (!ok.success) return;
    }
    setLock(v); await prefs.set('mishwar.applock', v ? '1' : '0');
  };

  const run = async (fn: () => Promise<any>, done?: string) => {
    setErr(null); setMsg(null);
    try { await fn(); if (done) setMsg(done); await reload(); } catch (e: any) { setErr(e.message); }
  };

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('security') }} />
      <Card>
        <Row style={{ justifyContent: 'space-between' }}><Txt weight="600" style={{ flex: 1 }}>{t('appLock')}</Txt><Switch value={lock} onValueChange={toggleLock} trackColor={{ true: c.primary }} /></Row>
      </Card>

      <Card>
        <H2>🔐 {t('twoFactor')}</H2>
        <Txt size={13} muted>{lang === 'ar' ? 'حتى لو حدا عرف كلمة السر، ما بيقدر يدخل بدون الرمز من جوالك.' : 'Even if someone learns your password, they cannot sign in without the code on your phone.'}</Txt>
        {me?.user.mfaEnabled ? (
          <>
            <Txt color={c.primary} weight="700">✓ {lang === 'ar' ? 'مفعّل' : 'Enabled'}</Txt>
            <Field label={t('mfaCode')} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} />
            <Button variant="ghost" title={lang === 'ar' ? 'إيقاف' : 'Turn off'} onPress={() => run(() => api('/v1/auth/mfa/disable', { body: { code } }), t('done'))} />
          </>
        ) : setup ? (
          <>
            <Txt size={13}>{lang === 'ar' ? 'أضف هالمفتاح بتطبيق المصادقة (Google Authenticator أو كلمات سر آبل):' : 'Add this key to your authenticator app (Google Authenticator or Apple Passwords):'}</Txt>
            <Txt selectable weight="700" style={{ letterSpacing: 1 }}>{setup.secret}</Txt>
            <Field label={t('mfaCode')} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} />
            <Button title={t('verify')} onPress={() => run(async () => { await api('/v1/auth/mfa/enable', { body: { code } }); setSetup(null); setCode(''); }, t('done'))} />
          </>
        ) : <Button title={lang === 'ar' ? 'تفعيل' : 'Turn on'} icon="key" onPress={() => run(async () => setSetup(await api('/v1/auth/mfa/setup', { method: 'POST' })))} />}
      </Card>

      {me?.user.hasPassword !== false ? (
        <Card>
          <H2>{t('changePassword')}</H2>
          <Field label={lang === 'ar' ? 'كلمة السر الحالية' : 'Current password'} value={cur} onChangeText={setCur} secureTextEntry />
          <Field label={lang === 'ar' ? 'كلمة السر الجديدة' : 'New password'} value={next} onChangeText={setNext} secureTextEntry hint={t('passwordHint')} textContentType="newPassword" />
          <Button title={t('save')} disabled={!next} onPress={() => run(async () => { await api('/v1/auth/password', { body: { current: cur, next } }); setCur(''); setNext(''); }, t('done'))} />
        </Card>
      ) : null}

      <ErrorBox text={err} />
      {msg ? <Txt color={c.primary} weight="700">{msg}</Txt> : null}
      <Divider />
      <Button title={t('logoutAll')} variant="danger" icon="log-out" onPress={() => Alert.alert(t('logoutAll'), '', [{ text: t('cancel'), style: 'cancel' }, { text: 'OK', style: 'destructive', onPress: () => signOut(true) }])} />
    </Screen>
  );
}
