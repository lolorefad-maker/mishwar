import React, { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { api, appendImage } from '../../lib/api';
import { useTheme, radius } from '../../lib/theme';
import { useI18n } from '../../lib/i18n';
import { Screen, Txt, Row, Card, Button, Field, ErrorBox } from '../../components/ui';

const SHOTS = { ar: ['أمام', 'خلف', 'يمين', 'يسار', 'العداد', 'الداخل'], en: ['Front', 'Back', 'Right', 'Left', 'Dashboard', 'Interior'] };

export default function Inspection() {
  const { id, phase } = useLocalSearchParams<{ id: string; phase: 'checkin' | 'checkout' }>();
  const c = useTheme();
  const { t, lang } = useI18n();
  const [photos, setPhotos] = useState<string[]>([]);
  const [odometer, setOdometer] = useState('');
  const [fuel, setFuel] = useState('100');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const shoot = async () => {
    // Camera only (not the library) so photos are taken now, at the car
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    const r = perm.granted
      ? await ImagePicker.launchCameraAsync({ quality: 0.6, exif: false })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.6 }); // web preview fallback
    if (!r.canceled) setPhotos((p) => [...p, r.assets[0].uri].slice(0, 12));
  };

  const submit = async () => {
    setBusy(true); setErr(null);
    try {
      const f = new FormData();
      f.append('phase', phase); f.append('odometer', odometer); f.append('fuelLevel', fuel);
      if (notes) f.append('notes', notes);
      try {
        const p = await Location.getForegroundPermissionsAsync();
        if (p.granted) { const l = await Location.getCurrentPositionAsync({}); f.append('lat', String(l.coords.latitude)); f.append('lng', String(l.coords.longitude)); }
      } catch { /* optional */ }
      for (const [i, uri] of photos.entries()) await appendImage(f, 'photos', uri, `${i}.jpg`);
      await api(`/v1/bookings/${id}/inspection`, { form: f });
      router.back();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  const shots = SHOTS[lang];
  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: phase === 'checkin' ? t('checkin') : t('checkout') }} />
      <Card style={{ backgroundColor: c.primarySoft }}><Row style={{ alignItems: 'flex-start' }}><Ionicons name="shield-checkmark" size={20} color={c.primary} /><Txt style={{ flex: 1 }}>{t('inspectionHint')}</Txt></Row></Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {photos.map((uri, i) => (
          <Pressable key={uri} onLongPress={() => setPhotos(photos.filter((x) => x !== uri))}>
            <Image source={{ uri }} style={{ width: 104, height: 84, borderRadius: radius.md }} />
            <Txt size={11} muted center>{shots[i] || `#${i + 1}`}</Txt>
          </Pressable>
        ))}
        <Pressable onPress={shoot} accessibilityRole="button" style={{ width: 104, height: 84, borderRadius: radius.md, borderWidth: 2, borderStyle: 'dashed', borderColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="camera" size={26} color={c.primary} />
          <Txt size={11} color={c.primary} weight="600">{shots[photos.length] || t('takePhoto')}</Txt>
        </Pressable>
      </View>
      <Txt size={13} muted>{photos.length}/4+</Txt>
      <Field label={t('odometer')} value={odometer} onChangeText={(v) => setOdometer(v.replace(/\D/g, ''))} keyboardType="number-pad" />
      <Field label={t('fuelLevel')} value={fuel} onChangeText={(v) => setFuel(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" />
      <Field label={t('notes')} value={notes} onChangeText={setNotes} multiline maxLength={600} placeholder={lang === 'ar' ? 'خدش صغير على الباب الخلفي…' : 'Small scratch on rear door…'} />
      <ErrorBox text={err} />
      <Button title={t('submit')} icon="checkmark-done" loading={busy} disabled={photos.length < 4 || !odometer} onPress={submit} />
    </Screen>
  );
}
