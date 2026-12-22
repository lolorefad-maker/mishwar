import React, { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../../lib/api';
import { useTheme } from '../../../lib/theme';
import { useI18n, useL } from '../../../lib/i18n';
import { Screen, Txt, Row, Card, Button, Field, ErrorBox, Loading } from '../../../components/ui';

type Cal = { priceDay: number; weekendPrice: number | null; trips: { id: string; startAt: string; endAt: string; status: string; guest: string }[]; blocks: { id: string; startAt: string; endAt: string }[]; prices: { date: string; price: number }[] };

const key = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
// Calendar days are Jordan days (UTC+3), whatever the phone's time zone is.
const dayStart = (k: string) => new Date(`${k}T00:00:00+03:00`);
const today = () => new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10);

/** Tap days to select them, then block them, open them, or give them a special price. */
export default function HostCalendar() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  const { lang, isRTL } = useI18n();
  const L = useL();
  const [cal, setCal] = useState<Cal | null>(null);
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => api<Cal>(`/v1/cars/${id}/calendar`).then(setCal).catch((e) => setErr(e.message)), [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  if (!cal) return err ? <Screen><ErrorBox text={err} /></Screen> : <Loading />;

  const [ty, tm] = today().split('-').map(Number);
  const first = new Date(Date.UTC(ty, tm - 1 + offset, 1));
  const y = first.getUTCFullYear(); const m = first.getUTCMonth();
  const count = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array(first.getUTCDay()).fill(null), ...Array.from({ length: count }, (_, i) => key(y, m, i + 1))];
  while (cells.length % 7) cells.push(null);
  const covers = (k: string) => (x: { startAt: string; endAt: string }) => new Date(x.startAt) < new Date(dayStart(k).getTime() + 864e5) && new Date(x.endAt) > dayStart(k);
  const priceOf = (k: string) => cal.prices.find((p) => p.date === k)?.price ?? ([5, 6].includes(new Date(`${k}T00:00:00Z`).getUTCDay()) && cal.weekendPrice ? cal.weekendPrice : cal.priceDay);
  const loc = lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB';

  const act = async (fn: () => Promise<any>) => {
    setBusy(true); setErr(null);
    try { await fn(); setPicked([]); setPrice(''); } catch (e: any) { setErr(e.message); } finally { await load(); setBusy(false); }
  };
  const blockDays = () => act(async () => { for (const k of picked) if (!cal.blocks.some(covers(k))) await api(`/v1/cars/${id}/blocks`, { body: { start: dayStart(k).toISOString(), end: new Date(dayStart(k).getTime() + 864e5).toISOString() } }); });
  const openDays = () => act(async () => { for (const b of cal.blocks.filter((x) => picked.some((k) => covers(k)(x)))) await api(`/v1/cars/${id}/blocks/${b.id}`, { method: 'DELETE' }); });
  const setDays = (p: number | null) => act(() => api(`/v1/cars/${id}/prices`, { method: 'PUT', body: { dates: picked, price: p } }));

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: L('التقويم والأسعار', 'Calendar and prices') }} />
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Pressable accessibilityRole="button" accessibilityLabel={L('الشهر السابق', 'Previous month')} disabled={!offset} onPress={() => setOffset(offset - 1)} style={{ padding: 10, opacity: offset ? 1 : 0.3 }}><Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={20} color={c.text} /></Pressable>
          <Txt weight="800" size={17}>{first.toLocaleDateString(loc, { month: 'long', year: 'numeric', timeZone: 'UTC' })}</Txt>
          <Pressable accessibilityRole="button" accessibilityLabel={L('الشهر التالي', 'Next month')} disabled={offset >= 11} onPress={() => setOffset(offset + 1)} style={{ padding: 10 }}><Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={c.text} /></Pressable>
        </Row>
        <View style={{ flexDirection: 'row' }}>
          {Array.from({ length: 7 }, (_, i) => <View key={i} style={{ flex: 1 }}><Txt size={11} muted center>{new Date(Date.UTC(2024, 8, 1 + i)).toLocaleDateString(loc, { weekday: 'short', timeZone: 'UTC' })}</Txt></View>)}
        </View>
        {Array.from({ length: cells.length / 7 }, (_, r) => (
          <View key={r} style={{ flexDirection: 'row', gap: 4 }}>
            {cells.slice(r * 7, r * 7 + 7).map((k, i) => {
              if (!k) return <View key={i} style={{ flex: 1 }} />;
              const past = k < today(); const trip = cal.trips.find(covers(k)); const blocked = cal.blocks.some(covers(k)); const sel = picked.includes(k);
              const special = cal.prices.some((p) => p.date === k);
              return (
                <Pressable key={k} disabled={past} accessibilityRole="button" accessibilityState={{ selected: sel }}
                  accessibilityLabel={`${k}${trip ? `, ${L('محجوز', 'booked')}` : blocked ? `, ${L('مغلق', 'blocked')}` : `, ${priceOf(k)} JOD`}`}
                  onPress={() => (trip ? router.push(`/trip/${trip.id}`) : setPicked(sel ? picked.filter((x) => x !== k) : [...picked, k]))}
                  style={{ flex: 1, height: 52, borderRadius: 10, alignItems: 'center', justifyContent: 'center', opacity: past ? 0.3 : 1, borderWidth: 2, borderColor: sel ? c.primary : 'transparent', backgroundColor: trip ? c.primary : blocked ? c.line : c.chip }}>
                  <Txt size={13} weight="700" color={trip ? c.onPrimary : undefined} style={blocked ? { textDecorationLine: 'line-through' } : null}>{Number(k.slice(8))}</Txt>
                  <Txt size={10} color={trip ? c.onPrimary : special ? c.gold : c.muted} weight={special ? '800' : '400'}>{trip ? '●' : blocked ? '—' : priceOf(k)}</Txt>
                </Pressable>
              );
            })}
          </View>
        ))}
        <Txt size={12} muted>{L('أخضر = محجوز، مشطوب = مغلق، ذهبي = سعر خاص', 'Green = booked, struck out = blocked, gold = special price')}</Txt>
      </Card>
      <ErrorBox text={err} />
      {picked.length ? (
        <Card>
          <Txt weight="700">{L(`${picked.length} يوم محدد`, `${picked.length} day(s) selected`)}</Txt>
          <Row>
            <Button small variant="dark" title={L('إغلاق الأيام', 'Block days')} icon="lock-closed" loading={busy} onPress={blockDays} />
            <Button small variant="ghost" title={L('فتح الأيام', 'Open days')} icon="lock-open" loading={busy} onPress={openDays} />
          </Row>
          <Field label={L('سعر خاص لهالأيام (د.أ)', 'Special price for these days (JOD)')} value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
          <Row>
            <Button small title={L('حفظ السعر', 'Save price')} disabled={!(Number(price) >= 10)} loading={busy} onPress={() => setDays(Number(price))} />
            <Button small variant="ghost" title={L('السعر العادي', 'Usual price')} loading={busy} onPress={() => setDays(null)} />
          </Row>
        </Card>
      ) : <Txt muted center>{L('اضغط على الأيام عشان تغلقها أو تحطلها سعر خاص.', 'Tap days to block them or set a special price.')}</Txt>}
    </Screen>
  );
}
