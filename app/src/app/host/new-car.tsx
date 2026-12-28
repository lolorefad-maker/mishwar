import React, { useState } from 'react';
import { Image, Pressable, Switch, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { api, appendImage } from '../../lib/api';
import { useTheme, radius } from '../../lib/theme';
import { useI18n, money, cityName, Key } from '../../lib/i18n';
import { Screen, Txt, Row, Card, Button, Field, ErrorBox, H1, H2, Chip } from '../../components/ui';

const TYPES = ['economy', 'sedan', 'suv', 'luxury', 'van', 'pickup', 'electric', 'sports'];
const CITIES = ['Amman', 'Irbid', 'Zarqa', 'Aqaba', 'Salt', 'Madaba', 'Jerash', 'Karak', 'Mafraq', 'Dead Sea'];

function Options<T extends string>({ label, values, value, onChange, render }: { label: string; values: readonly T[]; value: T; onChange: (v: T) => void; render: (v: T) => string }) {
  return (
    <View style={{ gap: 6 }}>
      <Txt size={13} weight="600" muted>{label}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{values.map((v) => <Chip key={v} label={render(v)} active={v === value} onPress={() => onChange(v)} />)}</View>
    </View>
  );
}

export default function NewCar() {
  const params = useLocalSearchParams<{ carId?: string }>();
  const c = useTheme();
  const { t, lang } = useI18n();
  const [carId, setCarId] = useState<string | undefined>(params.carId);
  const [f, setF] = useState({ make: '', model: '', year: String(new Date().getFullYear() - 3), plate: '', area: '', priceDay: '', deposit: '100', features: '', description: '', rules: '', deliveryFee: '5' });
  const [type, setType] = useState('sedan');
  const [transmission, setTransmission] = useState<'automatic' | 'manual'>('automatic');
  const [fuel, setFuel] = useState<'petrol' | 'diesel' | 'hybrid' | 'electric'>('petrol');
  const [city, setCity] = useState('Amman');
  const [seats, setSeats] = useState('5');
  const [cancelPolicy, setCancelPolicy] = useState<'flexible' | 'moderate' | 'strict'>('moderate');
  const [instant, setInstant] = useState(true);
  const [delivery, setDelivery] = useState(false);
  const [suggest, setSuggest] = useState<{ low: number; recommended: number; high: number } | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [docs, setDocs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  const getSuggestion = async () => {
    try {
      const s = await api(`/v1/cars/price-suggestion?${new URLSearchParams({ type, year: f.year, city, make: f.make })}`);
      setSuggest(s); if (!f.priceDay) set('priceDay')(String(s.recommended));
    } catch (e: any) { setErr(e.message); }
  };

  const create = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await api('/v1/cars', { body: {
        make: f.make, model: f.model, year: Number(f.year), type, transmission, fuel, seats: Number(seats), plate: f.plate, city, area: f.area || undefined,
        priceDay: Number(f.priceDay), deposit: Number(f.deposit), instantBook: instant, deliveryAvailable: delivery, deliveryFee: delivery ? Number(f.deliveryFee) : 0,
        cancelPolicy, features: f.features.split(/[,،]/).map((x) => x.trim()).filter(Boolean), description: f.description || undefined, rules: f.rules || undefined,
      } });
      setCarId(r.car.id);
    } catch (e: any) { setErr(e.fields?.length ? e.fields.map((x: any) => `${x.path}: ${x.message}`).join('\n') : e.message); } finally { setBusy(false); }
  };

  const pick = async (multi: boolean) => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: multi, selectionLimit: 10, quality: 0.7 });
    return r.canceled ? [] : r.assets.map((a) => a.uri);
  };

  const upload = async () => {
    setBusy(true); setErr(null);
    try {
      if (photos.length) {
        const fd = new FormData();
        for (const [i, uri] of photos.entries()) await appendImage(fd, 'photos', uri, `${i}.jpg`);
        await api(`/v1/cars/${carId}/photos`, { form: fd });
      }
      if (docs.registration || docs.insurance) {
        const fd = new FormData();
        if (docs.registration) await appendImage(fd, 'registration', docs.registration, 'reg.jpg');
        if (docs.insurance) await appendImage(fd, 'insurance', docs.insurance, 'ins.jpg');
        await api(`/v1/cars/${carId}/documents`, { form: fd });
      }
      router.replace('/host');
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  if (carId) {
    return (
      <Screen edges={['bottom']}>
        <Stack.Screen options={{ title: t('photos') }} />
        <H1>{t('photos')} 📸</H1>
        <Txt muted>{lang === 'ar' ? 'صور واضحة بالنهار من كل الجهات + الداخل. الصور الواضحة بتخلي المستأجر يثق بسيارتك.' : 'Clear daylight photos of every side and the interior. Clear photos help renters trust your car.'}</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {photos.map((u) => <Image key={u} source={{ uri: u }} style={{ width: 100, height: 76, borderRadius: radius.sm }} />)}
          <Pressable onPress={async () => setPhotos([...photos, ...(await pick(true))].slice(0, 15))} style={{ width: 100, height: 76, borderRadius: radius.sm, borderWidth: 2, borderStyle: 'dashed', borderColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="add" size={28} color={c.primary} />
          </Pressable>
        </View>
        <H2>🔒 {lang === 'ar' ? 'وثائق السيارة (خاصة ومشفّرة)' : 'Car documents (private, encrypted)'}</H2>
        <Row>
          {(['registration', 'insurance'] as const).map((k) => (
            <Button key={k} small variant={docs[k] ? 'primary' : 'ghost'} icon={docs[k] ? 'checkmark' : 'document-attach'} title={t(k === 'registration' ? 'registration' : 'insuranceDoc')}
              onPress={async () => { const [u] = await pick(false); if (u) setDocs({ ...docs, [k]: u }); }} />
          ))}
        </Row>
        <ErrorBox text={err} />
        <Button title={t('publish')} icon="cloud-upload" loading={busy} onPress={upload} />
        <Txt size={12} muted center>{lang === 'ar' ? 'فريقنا بيراجع الإعلان خلال 24 ساعة.' : 'Our team reviews listings within 24 hours.'}</Txt>
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('newCar') }} />
      <H1>{t('listYourCar')}</H1>
      <Row><View style={{ flex: 1 }}><Field label={t('make')} value={f.make} onChangeText={set('make')} placeholder="Toyota" /></View><View style={{ flex: 1 }}><Field label={t('model')} value={f.model} onChangeText={set('model')} placeholder="Corolla" /></View></Row>
      <Row><View style={{ flex: 1 }}><Field label={t('year')} value={f.year} onChangeText={set('year')} keyboardType="number-pad" maxLength={4} /></View><View style={{ flex: 1 }}><Field label={t('seats')} value={seats} onChangeText={setSeats} keyboardType="number-pad" maxLength={1} /></View></Row>
      <Options label={t('type')} values={TYPES} value={type} onChange={setType} render={(v) => t((v === 'pickup' ? 'pickup_t' : v) as Key)} />
      <Options label={t('transmission')} values={['automatic', 'manual'] as const} value={transmission} onChange={setTransmission} render={(v) => t(v)} />
      <Options label={t('fuel')} values={['petrol', 'diesel', 'hybrid', 'electric'] as const} value={fuel} onChange={setFuel} render={(v) => t(v)} />
      <Options label={t('city')} values={CITIES} value={city} onChange={setCity} render={(v) => cityName(v, lang)} />
      <Field label={t('area')} value={f.area} onChangeText={set('area')} placeholder={lang === 'ar' ? 'خلدا' : 'Khalda'} />
      <Field label={t('plate')} value={f.plate} onChangeText={set('plate')} autoCapitalize="characters" placeholder="12-34567" />

      <Card>
        <Row style={{ justifyContent: 'space-between' }}><Txt weight="700">{t('price')}</Txt><Button small variant="ghost" icon="sparkles" title={t('suggestPrice')} onPress={getSuggestion} /></Row>
        {suggest ? <Txt size={13} color={c.primary}>{money(suggest.low, lang)} – {money(suggest.high, lang)} · ⭐ {money(suggest.recommended, lang)}</Txt> : null}
        <Field label={`${t('price')} (${t('jod')})`} value={f.priceDay} onChangeText={set('priceDay')} keyboardType="decimal-pad" />
        <Field label={`${t('deposit')} (${t('jod')})`} value={f.deposit} onChangeText={set('deposit')} keyboardType="decimal-pad" />
      </Card>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}><Txt weight="600">{t('instant')}</Txt><Switch value={instant} onValueChange={setInstant} trackColor={{ true: c.primary }} /></Row>
        <Row style={{ justifyContent: 'space-between' }}><Txt weight="600">{t('delivery')}</Txt><Switch value={delivery} onValueChange={setDelivery} trackColor={{ true: c.primary }} /></Row>
        {delivery ? <Field label={`${t('deliveryFee')} (${t('jod')})`} value={f.deliveryFee} onChangeText={set('deliveryFee')} keyboardType="decimal-pad" /> : null}
      </Card>
      <Options label={t('cancelPolicy')} values={['flexible', 'moderate', 'strict'] as const} value={cancelPolicy} onChange={setCancelPolicy} render={(v) => t(v)} />
      <Field label={t('features')} value={f.features} onChangeText={set('features')} placeholder="Bluetooth, Apple CarPlay, Rear camera" />
      <Field label={t('description')} value={f.description} onChangeText={set('description')} multiline maxLength={1500} />
      <Field label={t('rules')} value={f.rules} onChangeText={set('rules')} multiline maxLength={800} placeholder={lang === 'ar' ? 'ممنوع التدخين…' : 'No smoking…'} />
      <ErrorBox text={err} />
      <Button title={t('continue')} icon="arrow-forward" loading={busy} disabled={!f.make || !f.model || !f.plate || !f.priceDay} onPress={create} />
    </Screen>
  );
}
