import React, { useState } from 'react';
import { Image, Pressable, Switch, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { api, appendImage } from '../lib/api';
import { useTheme, radius } from '../lib/theme';
import { useI18n, Key } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { Screen, Txt, Row, Card, Button, Field, ErrorBox, H1 } from '../components/ui';

const DOCS = ['idFront', 'idBack', 'license', 'selfie'] as const;

/**
 * Identity verification. Explains WHY each document is needed before asking for camera access
 * (App Store 5.1.1), collects only what is necessary, and tells the user the images get deleted.
 */
export default function Verify() {
  const c = useTheme();
  const { t } = useI18n();
  const { reload } = useAuth();
  const [step, setStep] = useState<'intro' | 'docs'>('intro');
  const [docs, setDocs] = useState<Record<string, string>>({});
  const [dob, setDob] = useState('');
  const [lic, setLic] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const shoot = async (k: string) => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    const r = perm.granted
      ? await ImagePicker.launchCameraAsync({ quality: 0.7, cameraType: k === 'selfie' ? ImagePicker.CameraType.front : ImagePicker.CameraType.back })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.7 });
    if (!r.canceled) setDocs((d) => ({ ...d, [k]: r.assets[0].uri }));
  };

  const submit = async () => {
    setBusy(true); setErr(null);
    try {
      const f = new FormData();
      for (const k of DOCS) await appendImage(f, k, docs[k], `${k}.jpg`);
      f.append('dob', dob); f.append('licenseIssued', lic); f.append('consent', 'true');
      await api('/v1/users/me/kyc', { form: f });
      await reload();
      if (router.canGoBack()) router.back(); else router.replace('/');
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  if (step === 'intro') {
    return (
      <Screen edges={['bottom']}>
        <View style={{ alignItems: 'center', paddingVertical: 8 }}><Ionicons name="shield-checkmark" size={56} color={c.primary} /></View>
        <H1>{t('verifyTitle')}</H1>
        <Txt>{t('verifyWhy')}</Txt>
        <Card>
          {[['card', 'verifyId'], ['car', 'verifyLicense'], ['happy', 'verifySelfie']].map(([icon, k]) => (
            <Row key={k} style={{ alignItems: 'flex-start' }}><Ionicons name={icon as any} size={20} color={c.primary} /><Txt style={{ flex: 1 }}>{t(k as Key)}</Txt></Row>
          ))}
        </Card>
        <Card style={{ backgroundColor: c.primarySoft }}><Txt>{t('verifyPrivacy')}</Txt></Card>
        <Button title={t('continue')} icon="camera" onPress={() => setStep('docs')} />
        <Button title={t('notNow')} variant="ghost" onPress={() => router.back()} />
      </Screen>
    );
  }

  const ready = DOCS.every((k) => docs[k]) && /^\d{4}-\d{2}-\d{2}$/.test(dob) && /^\d{4}-\d{2}-\d{2}$/.test(lic) && consent;
  return (
    <Screen edges={['bottom']}>
      <H1>{t('verifyTitle')}</H1>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {DOCS.map((k) => (
          <Pressable key={k} onPress={() => shoot(k)} accessibilityRole="button" accessibilityLabel={t(k)}
            style={{ width: '47%', aspectRatio: 1.4, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 2, borderStyle: docs[k] ? 'solid' : 'dashed', borderColor: docs[k] ? c.primary : c.line, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}>
            {docs[k] ? <Image source={{ uri: docs[k] }} style={{ position: 'absolute', width: '100%', height: '100%' }} /> : null}
            <View style={{ backgroundColor: docs[k] ? 'rgba(0,0,0,0.55)' : 'transparent', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <Ionicons name={docs[k] ? 'checkmark-circle' : k === 'selfie' ? 'happy-outline' : 'camera-outline'} size={18} color={docs[k] ? c.onPrimary : c.primary} />
              <Txt size={13} weight="700" color={docs[k] ? c.onPrimary : c.text}>{t(k)}</Txt>
            </View>
          </Pressable>
        ))}
      </View>
      <Field label={t('dob')} value={dob} onChangeText={setDob} placeholder="1995-04-21" keyboardType="numbers-and-punctuation" maxLength={10} />
      <Field label={t('licenseIssued')} value={lic} onChangeText={setLic} placeholder="2016-09-01" keyboardType="numbers-and-punctuation" maxLength={10} />
      <Row><Switch value={consent} onValueChange={setConsent} trackColor={{ true: c.primary }} /><Txt style={{ flex: 1 }} size={14}>{t('consentDocs')}</Txt></Row>
      <Txt size={12} muted>{t('verifyPrivacy')}</Txt>
      <ErrorBox text={err} />
      <Button title={t('submit')} icon="shield-checkmark" loading={busy} disabled={!ready} onPress={submit} />
    </Screen>
  );
}
