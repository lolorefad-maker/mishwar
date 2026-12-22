import React, { useEffect, useState } from 'react';
import { Image, Platform, ScrollView, Share, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { api } from '../lib/api';
import { useTheme } from '../lib/theme';
import { useI18n, useL, fmtTime } from '../lib/i18n';
import { Button, Card, ErrorBox, H2, Row, Txt } from './ui';

type Props = { b: any; onUpdate: (booking: any) => void };

async function here(): Promise<{ lat?: number; lng?: number }> {
  try {
    const p = await Location.requestForegroundPermissionsAsync();
    if (!p.granted) return {};
    const l = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { lat: l.coords.latitude, lng: l.coords.longitude };
  } catch { return {}; }
}

/** Share the live trip with family: a link that shows where the trip is, until it ends. */
export function SharePanel({ b, onUpdate }: Props) {
  const c = useTheme();
  const L = useL();
  const { lang } = useI18n();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const on = Boolean(b.sharing);

  // While sharing and the trip screen is open, send the phone's place every minute (never in the background).
  useEffect(() => {
    if (!on || b.status !== 'active' || Platform.OS === 'web') return;
    let stop = false;
    const tick = async () => { const p = await here(); if (!stop && p.lat != null) api(`/v1/bookings/${b.id}/location`, { body: p }).catch(() => {}); };
    tick();
    const t = setInterval(tick, 60_000);
    return () => { stop = true; clearInterval(t); };
  }, [on, b.status, b.id]);

  if (b.role !== 'guest' || !['confirmed', 'active'].includes(b.status)) return null;

  const start = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await api(`/v1/bookings/${b.id}/share`, { body: {} });
      const url: string = r.url;
      setLink(url); onUpdate(r.booking);
      await Share.share({ message: L(`تابع مشواري مباشرة 🚗 ${url}`, `Follow my trip live 🚗 ${url}`) }).catch(() => {});
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const stop = async () => {
    setBusy(true); setErr(null);
    try { const r = await api(`/v1/bookings/${b.id}/share`, { method: 'DELETE' }); setLink(null); onUpdate(r.booking); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <Card style={{ backgroundColor: on ? c.primarySoft : c.card }}>
      <Row style={{ gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: on ? c.primary : c.chip, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="radio" size={20} color={on ? c.onPrimary : c.text} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt weight="700">{on ? L('أهلك بتابعوا رحلتك', 'Family can follow your trip') : L('شارك رحلتك مباشرة', 'Share your trip live')}</Txt>
          <Txt size={13} muted>{on ? L(`الرابط بيوقف لحاله ${fmtTime(b.sharing.until, lang)} بعد نهاية الرحلة`, `The link stops by itself at ${fmtTime(b.sharing.until, lang)} after the trip`) : L('رابط بيوري مكانك وقت الرحلة بس، بدون رقمك أو لوحة السيارة.', 'A link that shows where you are during the trip only — no phone number, no plate.')}</Txt>
        </View>
      </Row>
      {link ? <Txt size={12} selectable style={{ writingDirection: 'ltr' }}>{link}</Txt> : null}
      <ErrorBox text={err} />
      {on
        ? <Row><Button small variant="dark" title={L('ابعت الرابط مرة ثانية', 'Send a new link')} icon="share-social" loading={busy} onPress={start} style={{ flex: 1 }} /><Button small variant="ghost" title={L('وقّف', 'Stop')} onPress={stop} /></Row>
        : <Button small variant="ghost" title={L('ابدأ المشاركة', 'Start sharing')} icon="share-social" loading={busy} onPress={start} />}
    </Card>
  );
}

const SEV = { minor: ['خفيف', 'Minor'], moderate: ['متوسط', 'Moderate'], major: ['كبير', 'Major'] } as const;

/** After return: AI compares the pick-up and return photos. Advice only; charges still go through the usual request. */
export function DamagePanel({ b, onUpdate }: Props) {
  const c = useTheme();
  const L = useL();
  const { lang } = useI18n();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const d = b.damageCheck;
  if (!b.canDamageCheck && !d) return null;
  const pick = b.inspections.find((i: any) => i.phase === 'checkin');
  const ret = [...b.inspections].reverse().find((i: any) => i.phase === 'checkout');

  const run = async () => {
    setBusy(true); setErr(null);
    try { onUpdate((await api(`/v1/bookings/${b.id}/damage-check`, { body: {} })).booking); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const tone = !d ? c.card : d.verdict === 'clear' ? c.primarySoft : d.verdict === 'damage' ? c.dangerSoft : c.goldSoft;
  const title = !d ? L('فحص الأضرار بالذكاء الاصطناعي', 'AI damage check')
    : d.verdict === 'clear' ? L('ما في أضرار جديدة ✓', 'No new damage ✓') : d.verdict === 'damage' ? L('في علامات جديدة محتملة', 'Possible new marks')
      : d.verdict === 'unclear' ? L('الصور مش واضحة كفاية', 'Photos not clear enough') : L('قارن الصور بنفسك', 'Compare the photos yourself');

  return (
    <Card style={{ backgroundColor: tone }}>
      <Row style={{ gap: 10 }}>
        <Ionicons name="scan" size={22} color={c.text} />
        <View style={{ flex: 1 }}><H2>{title}</H2></View>
      </Row>
      {d ? <Txt>{lang === 'ar' ? d.summary_ar : d.summary_en}</Txt> : <Txt muted>{L('بيقارن صور الاستلام والتسليم وبيحكيلك إذا في خدش أو ضربة جديدة. نصيحة بس، وما بينخصم إشي منه.', 'Compares pick-up and return photos and points out new scratches or dents. Advice only; nothing is charged from it.')}</Txt>}
      {d?.new_damage?.map((x: any, i: number) => (
        <Row key={i} style={{ alignItems: 'flex-start', gap: 10 }}>
          <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: x.severity === 'major' ? c.danger : x.severity === 'moderate' ? c.gold : c.chip }}>
            <Txt size={12} weight="700" color={x.severity === 'minor' ? c.text : c.card}>{SEV[x.severity as keyof typeof SEV][lang === 'ar' ? 0 : 1]}</Txt>
          </View>
          <View style={{ flex: 1 }}><Txt weight="700">{x.area}</Txt><Txt size={13} muted>{lang === 'ar' ? x.description_ar : x.description_en}</Txt></View>
        </Row>
      ))}
      {pick && ret ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {pick.photos.slice(0, 4).map((p: any, i: number) => (
            <View key={p.url} style={{ gap: 4 }}>
              <Row style={{ gap: 4 }}>
                <Image source={{ uri: p.url }} style={{ width: 84, height: 64, borderRadius: 10 }} accessibilityLabel={L('صورة الاستلام', 'Pick-up photo')} />
                {ret.photos[i] ? <Image source={{ uri: ret.photos[i].url }} style={{ width: 84, height: 64, borderRadius: 10 }} accessibilityLabel={L('صورة التسليم', 'Return photo')} /> : null}
              </Row>
              <Txt size={11} muted center>{L('قبل · بعد', 'Before · After')}</Txt>
            </View>
          ))}
        </ScrollView>
      ) : null}
      <ErrorBox text={err} />
      {b.canDamageCheck ? <Button small variant={d ? 'ghost' : 'primary'} icon="sparkles" title={d ? L('افحص مرة ثانية', 'Check again') : L('افحص الآن', 'Check now')} loading={busy} onPress={run} /> : null}
    </Card>
  );
}
