import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, ScrollView, Share, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Location from 'expo-location';
import Svg, { Circle } from 'react-native-svg';
import { api } from '../lib/api';
import { useTheme, night, radius } from '../lib/theme';
import { useI18n, useL, fmtTime } from '../lib/i18n';
import { Button, Card, ErrorBox, H2, Row, Txt } from './ui';
import { nativeDriver, useReducedMotion } from './motion';

type Props = { b: any; onUpdate: (booking: any) => void };
const HOLD_MS = 900;

async function here(): Promise<{ lat?: number; lng?: number }> {
  try {
    const p = await Location.requestForegroundPermissionsAsync();
    if (!p.granted) return {};
    const l = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { lat: l.coords.latitude, lng: l.coords.longitude };
  } catch { return {}; }
}

/** Face ID / fingerprint before opening a car, when the phone has it. */
async function confirmWithBiometrics(prompt: string) {
  if (Platform.OS === 'web') return true;
  if (!(await LocalAuthentication.hasHardwareAsync()) || !(await LocalAuthentication.isEnrolledAsync())) return true;
  return (await LocalAuthentication.authenticateAsync({ promptMessage: prompt })).success;
}

/**
 * Mishwar Key: hold the big button to open or close the car. Holding (not tapping) stops pocket presses;
 * the ring fills while you hold, and the phone asks for Face ID before it opens.
 */
export function KeyPanel({ b, onUpdate }: Props) {
  const L = useL();
  const { lang } = useI18n();
  const reduced = useReducedMotion();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const fill = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const hold = useRef<Animated.CompositeAnimation | null>(null);
  // The ring reads the hold progress through state: animated SVG props do not work on every platform.
  const [progress, setProgress] = useState(0);
  useEffect(() => { const id = fill.addListener(({ value }) => setProgress(value)); return () => fill.removeListener(id); }, [fill]);
  const key = b.key;

  useEffect(() => {
    if (reduced || !key?.usable) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: nativeDriver }),
      Animated.timing(glow, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: nativeDriver }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [reduced, key?.usable, glow]);

  if (!key || b.role !== 'guest' || !['confirmed', 'active'].includes(b.status)) return null;
  const locked = key.locked;
  const action = locked ? 'unlock' : 'lock';

  const send = async (a: string) => {
    setBusy(a); setErr(null);
    try {
      if (a === 'unlock' && !(await confirmWithBiometrics(L('افتح السيارة', 'Open the car')))) throw new Error(L('ما تأكدنا إنه إنت', 'Not confirmed'));
      const r = await api(`/v1/bookings/${b.id}/key`, { body: { action: a, ...(a === 'unlock' ? await here() : {}) } });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setFlash(a === 'unlock' ? L('انفتحت 🔓', 'Unlocked 🔓') : a === 'lock' ? L('تسكّرت 🔒', 'Locked 🔒') : a === 'honk' ? L('زمّرت 📢', 'Honked 📢') : L('ضوّت الأضواء 💡', 'Lights flashed 💡'));
      setTimeout(() => setFlash(null), 2200);
      onUpdate(r.booking);
    } catch (e: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setErr(e.message);
    } finally { setBusy(null); fill.setValue(0); }
  };

  const startHold = () => {
    if (!key.usable || busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    hold.current = Animated.timing(fill, { toValue: 1, duration: reduced ? 1 : HOLD_MS, easing: Easing.linear, useNativeDriver: false });
    hold.current.start(({ finished }) => { if (finished) send(action); });
  };
  const endHold = () => { hold.current?.stop(); if (!busy) Animated.timing(fill, { toValue: 0, duration: 180, useNativeDriver: false }).start(); };

  const R = 74; const C = 2 * Math.PI * R;
  const tint = locked ? '#35D19A' : '#F0BE4B';
  return (
    <View style={{ borderRadius: radius.xl, overflow: 'hidden' }}>
      <LinearGradient colors={[night.base, '#0E2A22', night.base]} locations={[0, 0.55, 1]} style={{ padding: 20, gap: 16, alignItems: 'center' }}>
        <Row style={{ alignSelf: 'stretch', justifyContent: 'space-between' }}>
          <View>
            <Txt size={12} weight="700" color="rgba(255,255,255,0.6)" style={{ letterSpacing: 1.5 }}>MISHWAR KEY</Txt>
            <Txt size={20} weight="800" display color="#fff">{locked ? L('السيارة مسكّرة', 'Car is locked') : L('السيارة مفتوحة', 'Car is open')}</Txt>
          </View>
          <View style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}>
            <Txt size={12} weight="600" color="#fff">{key.usable ? L('جاهز', 'Ready') : L('بعد صور الاستلام', 'After pick-up photos')}</Txt>
          </View>
        </Row>

        <Pressable onPressIn={startHold} onPressOut={endHold} disabled={!key.usable || !!busy}
          accessibilityRole="button" accessibilityLabel={locked ? L('اضغط مطولاً لفتح السيارة', 'Press and hold to unlock') : L('اضغط مطولاً لقفل السيارة', 'Press and hold to lock')}
          accessibilityState={{ disabled: !key.usable, busy: !!busy }}
          accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => send(action)}
          style={{ width: 188, height: 188, alignItems: 'center', justifyContent: 'center', opacity: key.usable ? 1 : 0.45 }}>
          <Animated.View style={{ position: 'absolute', width: 188, height: 188, borderRadius: 94, backgroundColor: tint, opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.06, 0.18] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.04] }) }] }} />
          <Svg width={172} height={172} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
            <Circle cx={86} cy={86} r={R} stroke="rgba(255,255,255,0.1)" strokeWidth={6} fill="none" />
            {progress > 0.01 ? <Circle cx={86} cy={86} r={R} stroke={tint} strokeWidth={6} fill="none" strokeLinecap="round" strokeDasharray={`${C} ${C}`} strokeDashoffset={C * (1 - progress)} /> : null}
          </Svg>
          <LinearGradient colors={['#1B2330', '#0B0F15']} style={{ width: 132, height: 132, borderRadius: 66, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }}>
            <Ionicons name={busy ? 'sync' : locked ? 'lock-closed' : 'lock-open'} size={46} color={tint} />
            <Txt size={13} weight="700" color="#fff" style={{ marginTop: 6 }}>{busy ? '…' : locked ? L('اضغط مطولاً لتفتح', 'Hold to unlock') : L('اضغط مطولاً لتسكّر', 'Hold to lock')}</Txt>
          </LinearGradient>
        </Pressable>

        {flash ? <Txt weight="700" color="#fff" accessibilityLiveRegion="polite">{flash}</Txt> : null}
        <Row style={{ gap: 10 }}>
          {([['honk', 'megaphone', L('زمور', 'Honk')], ['locate', 'flashlight', L('أضواء', 'Lights')]] as const).map(([a, icon, label]) => (
            <Pressable key={a} disabled={!key.usable || !!busy} onPress={() => send(a)} accessibilityRole="button" accessibilityLabel={label}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: pressed ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.08)', opacity: key.usable ? 1 : 0.45 })}>
              <Ionicons name={icon} size={16} color="#fff" /><Txt size={14} weight="600" color="#fff">{label}</Txt>
            </Pressable>
          ))}
        </Row>
        {err ? <View style={{ alignSelf: 'stretch' }}><ErrorBox text={err} /></View> : null}
        {key.events.length ? (
          <View style={{ alignSelf: 'stretch', gap: 4 }}>
            {key.events.slice(0, 3).map((e: any) => (
              <Row key={e.hash} style={{ justifyContent: 'space-between' }}>
                <Txt size={12} color="rgba(255,255,255,0.72)">{{ unlock: L('فتح', 'Unlock'), lock: L('قفل', 'Lock'), honk: L('زمور', 'Honk'), locate: L('أضواء', 'Lights') }[e.action as string]} · {fmtTime(e.at, lang)}</Txt>
                <Txt size={11} color="rgba(255,255,255,0.4)">🔐 {e.hash.slice(0, 10)}</Txt>
              </Row>
            ))}
          </View>
        ) : null}
        <Txt size={11} center color="rgba(255,255,255,0.5)">{L('المفتاح بيشتغل بس وقت رحلتك، وكل ضغطة بتنسجل بختم ما بينزوّر.', 'The key only works during your trip; every press is recorded with a tamper-proof stamp.')}</Txt>
      </LinearGradient>
    </View>
  );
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
        ? <Row><Button small title={L('ابعت الرابط مرة ثانية', 'Send a new link')} icon="share-social" loading={busy} onPress={start} style={{ flex: 1 }} /><Button small variant="ghost" title={L('وقّف', 'Stop')} onPress={stop} /></Row>
        : <Button small title={L('ابدأ المشاركة', 'Start sharing')} icon="share-social" loading={busy} onPress={start} />}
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
