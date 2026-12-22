import React, { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Stack, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../lib/api';
import { useTheme } from '../lib/theme';
import { useI18n, useL, CITY_AR } from '../lib/i18n';
import { Screen, Card, Txt, Row, Button, Chip, Chips, ErrorBox, Field, H2 } from '../components/ui';
import { alertText } from '../components/AgentCards';

const TYPES = ['economy', 'sedan', 'suv', 'luxury', 'van', 'electric'] as const;
const TYPE_AR: Record<string, string> = { economy: 'اقتصادية', sedan: 'سيدان', suv: 'SUV', luxury: 'فخمة', van: 'فان', electric: 'كهرباء' };

/** Price alerts: watch for a kind of car at a price, and get told when one shows up. */
export default function Alerts() {
  const c = useTheme();
  const { lang } = useI18n();
  const L = useL();
  const [items, setItems] = useState<any[] | null>(null);
  const [city, setCity] = useState<string | undefined>();
  const [type, setType] = useState<string | undefined>();
  const [max, setMax] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api('/v1/alerts').then((r) => setItems(r.items)).catch((e) => setErr(e.message)), []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const add = async () => {
    setBusy(true); setErr(null);
    try {
      await api('/v1/alerts', { body: { city, type, maxDay: Number(max) || undefined } });
      setCity(undefined); setType(undefined); setMax(''); await load();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: L('تنبيهات الأسعار', 'Price alerts') }} />
      <Txt muted>{L('بنخبرك أول ما تنزل سيارة على ذوقك أو ينزل سعرها. أو احكي للمساعد "نبهني…".', 'We tell you as soon as a car you want is listed or gets cheaper. Or tell the assistant "alert me…".')}</Txt>
      {items?.map((a) => (
        <Card key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.goldSoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="notifications" size={18} color={c.gold} /></View>
          <Txt weight="600" style={{ flex: 1 }}>{alertText(a, lang)}</Txt>
          <Pressable accessibilityRole="button" accessibilityLabel={L('احذف التنبيه', 'Delete alert')} onPress={async () => { await api(`/v1/alerts/${a.id}`, { method: 'DELETE' }); load(); }}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="trash-outline" size={20} color={c.muted} /></Pressable>
        </Card>
      ))}
      {items && !items.length ? <Txt muted center>{L('ما في تنبيهات لسا.', 'No alerts yet.')}</Txt> : null}
      <Card>
        <H2>{L('تنبيه جديد', 'New alert')}</H2>
        <Txt size={13} muted>{L('المدينة', 'City')}</Txt>
        <Chips>{Object.keys(CITY_AR).map((k) => <Chip key={k} label={lang === 'ar' ? CITY_AR[k] : k} active={city === k} onPress={() => setCity(city === k ? undefined : k)} />)}</Chips>
        <Txt size={13} muted>{L('النوع', 'Type')}</Txt>
        <Chips>{TYPES.map((k) => <Chip key={k} label={lang === 'ar' ? TYPE_AR[k] : k[0].toUpperCase() + k.slice(1)} active={type === k} onPress={() => setType(type === k ? undefined : k)} />)}</Chips>
        <Field label={L('أعلى سعر لليوم (د.أ)', 'Max price per day (JOD)')} value={max} onChangeText={(v) => setMax(v.replace(/[^\d.]/g, ''))} keyboardType="numeric" placeholder="35" />
        <ErrorBox text={err} />
        <Row><Button title={L('فعّل التنبيه', 'Turn on alert')} icon="notifications" loading={busy} disabled={!city && !type && !max} onPress={add} style={{ flex: 1 }} /></Row>
      </Card>
    </Screen>
  );
}
