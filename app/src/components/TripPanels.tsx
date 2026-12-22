import React, { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../lib/api';
import { useTheme } from '../lib/theme';
import { useI18n, money, fmtDate, useL } from '../lib/i18n';
import { Button, Card, Chip, Divider, ErrorBox, Field, H2, Row, Txt } from './ui';

type Props = { b: any; onUpdate: (booking: any) => void };

/** Runs a request, updates the trip, and keeps the error next to the button that caused it. */
function useAct(onUpdate: (b: any) => void) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const act = async (name: string, fn: () => Promise<any>) => {
    setBusy(name); setErr(null);
    try { const r = await fn(); if (r?.booking) onUpdate(r.booking); return true; } catch (e: any) { setErr(e.message); return false; } finally { setBusy(null); }
  };
  return { busy, err, act };
}

export function PickupCard({ b }: { b: any }) {
  const L = useL();
  if (!b.pickup || b.deliveryAddress) return null;
  const { lat, lng } = b.pickup;
  const url = Platform.OS === 'ios' ? `http://maps.apple.com/?daddr=${lat},${lng}` : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  return <Button title={L('الاتجاهات لمكان الاستلام', 'Directions to pick-up')} icon="navigate" variant="ghost" onPress={() => Linking.openURL(url)} />;
}

export function ChangePanel({ b, onUpdate }: Props) {
  const c = useTheme();
  const { lang } = useI18n();
  const L = useL();
  const { busy, err, act } = useAct(onUpdate);
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState<number>(b.days);
  const [preview, setPreview] = useState<{ newTotal: number; diff: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const pending = b.changes.find((x: any) => x.status === 'pending');
  const live = ['confirmed', 'active'].includes(b.status);
  const end = new Date(new Date(b.startAt).getTime() + days * 864e5).toISOString();

  useEffect(() => { setDays(b.days); }, [b.days, b.endAt]);
  useEffect(() => {
    setPreview(null); setProblem(null);
    if (!open || days === b.days) return;
    let current = true; // ignore answers for a day count the user already moved past
    api(`/v1/bookings/${b.id}/changes/preview`, { body: { end } }).then((r) => current && setPreview(r)).catch((e) => current && setProblem(e.message));
    return () => { current = false; };
  }, [open, days, b.id, b.days, end]);

  const diffText = (d: number) => (d > 0 ? `+${money(d, lang)}` : d < 0 ? L(`يرجعلك ${money(-d, lang)}`, `${money(-d, lang)} back`) : L('بدون فرق', 'No difference'));

  if (pending) {
    return (
      <Card style={{ backgroundColor: c.goldSoft }}>
        <H2>{L('طلب تعديل الرحلة', 'Trip change request')}</H2>
        <Txt>{fmtDate(pending.newStart, lang)} → {fmtDate(pending.newEnd, lang)}</Txt>
        <Txt weight="700">{b.role === 'host' ? money(pending.newTotal, lang) : diffText(pending.diff)}</Txt>
        {b.role === 'host' ? (
          <Row>
            <Button small title={L('موافقة', 'Approve')} icon="checkmark" loading={busy === 'yes'} onPress={() => { act('yes', () => api(`/v1/bookings/${b.id}/changes/${pending.id}/respond`, { body: { accept: true } })); }} />
            <Button small variant="ghost" title={L('رفض', 'Decline')} loading={busy === 'no'} onPress={() => { act('no', () => api(`/v1/bookings/${b.id}/changes/${pending.id}/respond`, { body: { accept: false } })); }} />
          </Row>
        ) : <Txt size={13} muted>{L('بانتظار موافقة المالك. ما بينخصم إشي قبل الموافقة.', 'Waiting for the owner. Nothing is charged until they approve.')}</Txt>}
        <ErrorBox text={err} />
      </Card>
    );
  }
  if (!live || b.role !== 'guest') return null;
  if (!open) return <Button title={L('تمديد أو تقصير الرحلة', 'Extend or shorten the trip')} icon="calendar" variant="ghost" onPress={() => setOpen(true)} />;
  return (
    <Card>
      <H2>{L('تمديد أو تقصير الرحلة', 'Extend or shorten the trip')}</H2>
      <Row style={{ justifyContent: 'space-between', backgroundColor: c.chip, borderRadius: 14, padding: 8 }}>
        <Pressable accessibilityLabel={L('يوم أقل', 'One day less')} accessibilityRole="button" onPress={() => setDays(Math.max(1, days - 1))} style={{ padding: 8 }}><Ionicons name="remove-circle" size={28} color={c.text} /></Pressable>
        <Txt weight="700">{days} {days === 1 ? L('يوم', 'day') : L('أيام', 'days')}</Txt>
        <Pressable accessibilityLabel={L('يوم زيادة', 'One day more')} accessibilityRole="button" onPress={() => setDays(Math.min(60, days + 1))} style={{ padding: 8 }}><Ionicons name="add-circle" size={28} color={c.primary} /></Pressable>
      </Row>
      <Txt size={13} muted>{L('التسليم الجديد', 'New return')}: {fmtDate(end, lang)}</Txt>
      {preview ? <Row style={{ justifyContent: 'space-between' }}><Txt weight="700">{L('الفرق', 'Difference')}</Txt><Txt weight="800" color={preview.diff > 0 ? c.text : c.primary}>{diffText(preview.diff)}</Txt></Row> : null}
      {b.status === 'active' && days < b.days ? <Txt size={13} muted>{L('التسليم بدري خلال الرحلة مسموح بس بدون استرداد.', 'Returning early during a trip is allowed but not refunded.')}</Txt> : null}
      <ErrorBox text={problem || err} />
      <Row>
        <Button small title={L('إرسال للمالك', 'Send to the owner')} icon="paper-plane" loading={busy === 'send'} disabled={!preview} onPress={() => { act('send', () => api(`/v1/bookings/${b.id}/changes`, { body: { end } })).then((ok) => ok && setOpen(false)); }} />
        <Button small variant="ghost" title={L('إغلاق', 'Close')} onPress={() => setOpen(false)} />
      </Row>
    </Card>
  );
}

export function DriversPanel({ b, onUpdate }: Props) {
  const c = useTheme();
  const L = useL();
  const { busy, err, act } = useAct(onUpdate);
  const [email, setEmail] = useState('');
  const [open, setOpen] = useState(false);
  const canEdit = b.role === 'guest' && ['approved', 'confirmed', 'active'].includes(b.status);
  if (!b.drivers.length && !canEdit) return null;
  const label: Record<string, string> = { invited: L('بانتظار موافقته', 'Invited'), accepted: L('موثّق ومسموح', 'Approved to drive'), declined: L('رفض', 'Declined') };
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <H2>{L('سائقين إضافيين', 'Additional drivers')}</H2>
        {canEdit && !open ? <Button small variant="ghost" icon="person-add" title={L('إضافة', 'Add')} onPress={() => setOpen(true)} /> : null}
      </Row>
      {b.drivers.map((d: any) => (
        <Row key={d.id} style={{ justifyContent: 'space-between' }}>
          <View><Txt weight="600">{d.name}</Txt><Txt size={12} color={d.status === 'accepted' ? c.primary : c.muted}>{label[d.status]}</Txt></View>
          {canEdit ? <Pressable accessibilityRole="button" accessibilityLabel={L(`حذف ${d.name}`, `Remove ${d.name}`)} hitSlop={10} onPress={() => { act('del', () => api(`/v1/bookings/${b.id}/drivers/${d.id}`, { method: 'DELETE' })); }}><Ionicons name="close-circle" size={22} color={c.muted} /></Pressable> : null}
        </Row>
      ))}
      {!b.drivers.length ? <Txt size={13} muted>{L('مجاني، لحد 3 سائقين. لازم يكون حسابهم موثّق.', 'Free, up to 3. Each needs a verified account.')}</Txt> : null}
      {open ? (
        <>
          <Field label={L('إيميل السائق على مشوار', "Driver's Mishwar email")} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
          <Button small title={L('إرسال دعوة', 'Send invite')} loading={busy === 'add'} disabled={!email.includes('@')} onPress={() => { act('add', () => api(`/v1/bookings/${b.id}/drivers`, { body: { email } })).then((ok) => { if (ok) { setEmail(''); setOpen(false); } }); }} />
        </>
      ) : null}
      <ErrorBox text={err} />
    </Card>
  );
}

const KINDS = ['extra_km', 'fuel', 'late', 'cleaning', 'fine', 'other'] as const;

export function ChargesPanel({ b, onUpdate }: Props) {
  const c = useTheme();
  const { lang } = useI18n();
  const L = useL();
  const { busy, err, act } = useAct(onUpdate);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [disputing, setDisputing] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [form, setForm] = useState<{ kind: (typeof KINDS)[number]; amount: string; note: string } | null>(null);
  const host = b.role === 'host';
  const count = b.charges.length;
  useEffect(() => {
    if (host && b.status === 'completed') api(`/v1/bookings/${b.id}/charges`).then((r) => setSuggestions(r.suggestions)).catch(() => {});
  }, [host, b.id, b.status, count]);
  if (b.status !== 'completed' || (!host && !count)) return null;

  const kind: Record<string, string> = { extra_km: L('كيلومترات زايدة', 'Extra kilometres'), fuel: L('وقود', 'Fuel'), late: L('تأخير', 'Late return'), cleaning: L('تنظيف', 'Cleaning'), fine: L('مخالفة مرورية', 'Traffic fine'), other: L('غير ذلك', 'Other') };
  const status: Record<string, string> = { pending: L('بانتظار المستأجر', 'Waiting for renter'), paid: L('مدفوعة', 'Paid'), disputed: L('قيد المراجعة', 'Under review'), cancelled: L('ملغاة', 'Cancelled') };
  const post = (path: string, body: any = {}) => api(`/v1/bookings/${b.id}/charges${path}`, { body });

  return (
    <Card>
      <H2>{L('رسوم بعد الرحلة', 'After-trip charges')}</H2>
      {b.charges.map((x: any) => (
        <View key={x.id} style={{ gap: 8 }}>
          <Row style={{ justifyContent: 'space-between' }}><Txt weight="700">{kind[x.kind]}</Txt><Txt weight="800">{money(x.amount, lang)}</Txt></Row>
          <Txt size={13} muted>{x.note} · {status[x.status]}</Txt>
          {x.disputeReason ? <Txt size={13}>{L('الاعتراض', 'Dispute')}: {x.disputeReason}</Txt> : null}
          {!host && x.status === 'pending' ? (
            <Row>
              <Button small title={L('دفع', 'Pay')} loading={busy === `pay${x.id}`} onPress={() => { act(`pay${x.id}`, () => post(`/${x.id}/pay`)); }} />
              <Button small variant="ghost" title={L('اعتراض', 'Dispute')} onPress={() => setDisputing(x.id)} />
            </Row>
          ) : null}
          {disputing === x.id && x.status === 'pending' ? (
            <>
              <Field label={L('ليش بتعترض؟', 'Why do you disagree?')} value={reason} onChangeText={setReason} multiline maxLength={600} />
              <Button small title={L('إرسال الاعتراض', 'Send dispute')} disabled={reason.trim().length < 5} loading={busy === 'dispute'} onPress={() => { act('dispute', () => post(`/${x.id}/dispute`, { reason })).then((ok) => ok && setDisputing(null)); }} />
            </>
          ) : null}
          {host && ['pending', 'disputed'].includes(x.status) ? <Button small variant="ghost" title={L('سحب الطلب', 'Withdraw')} onPress={() => { act('w', () => post(`/${x.id}/withdraw`)); }} style={{ alignSelf: 'flex-start' }} /> : null}
          <Divider />
        </View>
      ))}
      {host ? (
        <>
          {suggestions.map((s) => (
            <Row key={s.kind} style={{ justifyContent: 'space-between', backgroundColor: c.goldSoft, borderRadius: 12, padding: 10 }}>
              <View style={{ flex: 1 }}><Txt weight="700">{kind[s.kind]} · {money(s.amount, lang)}</Txt><Txt size={12} muted>{s.note}</Txt></View>
              <Button small title={L('طلب', 'Request')} loading={busy === s.kind} onPress={() => { act(s.kind, () => post('', s)); }} />
            </Row>
          ))}
          {form ? (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{KINDS.map((k) => <Chip key={k} label={kind[k]} active={form.kind === k} onPress={() => setForm({ ...form, kind: k })} />)}</View>
              <Field label={L('المبلغ (د.أ)', 'Amount (JOD)')} value={form.amount} onChangeText={(v) => setForm({ ...form, amount: v })} keyboardType="decimal-pad" />
              <Field label={L('السبب', 'Reason')} value={form.note} onChangeText={(v) => setForm({ ...form, note: v })} maxLength={400} />
              <Button small title={L('إرسال للمستأجر', 'Send to renter')} disabled={!(Number(form.amount) > 0) || form.note.trim().length < 3} loading={busy === 'add'}
                onPress={() => { act('add', () => post('', { kind: form.kind, amount: Number(form.amount), note: form.note })).then((ok) => ok && setForm(null)); }} />
            </>
          ) : <Button small variant="ghost" icon="add" title={L('إضافة رسوم', 'Add a charge')} onPress={() => setForm({ kind: 'cleaning', amount: '', note: '' })} style={{ alignSelf: 'flex-start' }} />}
        </>
      ) : <Txt size={12} muted>{L('ما بينخصم إشي بدون موافقتك أو قرار فريق المراجعة.', 'Nothing is charged without your approval or a reviewer’s decision.')}</Txt>}
      <ErrorBox text={err} />
    </Card>
  );
}
