import React, { useEffect, useState } from 'react';
import { Platform, Pressable, Switch, View } from 'react-native';
import { router } from 'expo-router';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { api } from '../lib/api';
import { useTheme, night } from '../lib/theme';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { Screen, Txt, Row, Button, Field, ErrorBox, H1, LangSwitch } from '../components/ui';
import { DuskScene } from '../components/DuskScene';

export default function Auth() {
  const c = useTheme();
  const { t, lang } = useI18n();
  const { signIn } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referral, setReferral] = useState('');
  const [terms, setTerms] = useState(false);
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [appleOk, setAppleOk] = useState(false);

  useEffect(() => { if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setAppleOk); }, []);

  const done = async (s: any) => { await signIn(s); if (router.canGoBack()) router.back(); else router.replace('/'); };

  const submit = async () => {
    setBusy(true); setErr(null);
    try {
      if (mfaToken) return await done(await api('/v1/auth/mfa', { body: { mfaToken, code }, auth: false }));
      if (mode === 'register') return await done(await api('/v1/auth/register', { body: { name, email, password, lang, acceptTerms: terms, referralCode: referral.trim() || undefined }, auth: false }));
      const r = await api('/v1/auth/login', { body: { email, password }, auth: false });
      if (r.mfaRequired) setMfaToken(r.mfaToken); else await done(r);
    } catch (e: any) {
      setErr(e.fields?.length ? e.fields.map((f: any) => `${f.path}: ${f.message}`).join('\n') : e.message);
    } finally { setBusy(false); }
  };

  const apple = async () => {
    try {
      const nonce = Crypto.randomUUID();
      const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
      const cred = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL], nonce: hashed });
      const fullName = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(' ') || undefined;
      await done(await api('/v1/auth/apple', { body: { identityToken: cred.identityToken, nonce, fullName }, auth: false }));
    } catch (e: any) { if (e?.code !== 'ERR_REQUEST_CANCELED') setErr(e.message); }
  };

  if (mfaToken) {
    return (
      <Screen edges={['bottom']}>
        <H1>{t('twoFactor')}</H1>
        <Field label={t('mfaCode')} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoFocus textContentType="oneTimeCode" />
        <ErrorBox text={err} />
        <Button title={t('verify')} loading={busy} disabled={code.length !== 6} onPress={submit} />
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']}>
      <View style={{ height: 200, borderRadius: 32, overflow: 'hidden', backgroundColor: night.base, padding: 22, gap: 14 }}>
        <DuskScene type="suv" flip={lang === 'ar'} road={36} car={0.5} />
        <LangSwitch onDark />
        <Txt size={28} weight="800" color="#fff" accessibilityRole="header">{mode === 'login' ? t('signIn') : t('signUp')}</Txt>
      </View>
      {appleOk ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={mode === 'login' ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN : AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK} cornerRadius={27} style={{ height: 54 }} onPress={apple} />
      ) : null}
      {mode === 'register' ? <Field label={t('name')} value={name} onChangeText={setName} autoComplete="name" textContentType="name" /> : null}
      <Field label={t('email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="username" />
      <Field label={t('password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        textContentType={mode === 'login' ? 'password' : 'newPassword'} hint={mode === 'register' ? t('passwordHint') : undefined} />
      {mode === 'register' ? <Field label={lang === 'ar' ? 'كود دعوة (اختياري)' : 'Invite code (optional)'} value={referral} onChangeText={setReferral} autoCapitalize="characters" maxLength={12} /> : null}
      {mode === 'register' ? (
        <Row>
          <Switch value={terms} onValueChange={setTerms} trackColor={{ true: c.primary }} />
          <Pressable onPress={() => router.push('/legal')} style={{ flex: 1 }}><Txt size={14}>{t('acceptTerms')} <Txt size={14} color={c.primary}>↗</Txt></Txt></Pressable>
        </Row>
      ) : null}
      <ErrorBox text={err} />
      <Button title={mode === 'login' ? t('signIn') : t('signUp')} loading={busy} disabled={!email || !password || (mode === 'register' && (!terms || name.length < 2))} onPress={submit} />
      <View style={{ alignItems: 'center' }}>
        <Pressable onPress={() => { setMode(mode === 'login' ? 'register' : 'login'); setErr(null); }}>
          <Txt>{mode === 'login' ? t('noAccount') : t('haveAccount')} <Txt weight="700" color={c.primary}>{mode === 'login' ? t('signUp') : t('signIn')}</Txt></Txt>
        </Pressable>
      </View>
    </Screen>
  );
}
