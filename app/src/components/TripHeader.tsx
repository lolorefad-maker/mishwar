import React, { useState } from 'react';
import { LayoutAnimation, Linking, Platform, Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, night, radius } from '../lib/theme';
import { useI18n, useL, fmtDate } from '../lib/i18n';
import { Row, Txt } from './ui';
import { CarHero } from './CarCard';
import { PressScale } from './motion';

/** Where the trip stands, as four steps. Cancelled and declined trips show no steps. */
const STEPS = ['pending', 'confirmed', 'active', 'completed'] as const;
const stepOf = (s: string) => (s === 'approved' ? 0 : STEPS.indexOf(s as any));

export function TripHero({ b }: { b: any }) {
  const { lang } = useI18n();
  const L = useL();
  const at = stepOf(b.status);
  const labels = [L('الطلب', 'Request'), L('مؤكدة', 'Confirmed'), L('عالطريق', 'On the road'), L('رجعت', 'Returned')];
  const off = ['cancelled', 'declined', 'expired'].includes(b.status);
  return (
    <View style={{ borderRadius: radius.xl, overflow: 'hidden', backgroundColor: night.base }}>
      <CarHero car={b.car} height={210} />
      <LinearGradient colors={['transparent', 'rgba(7,11,18,0.92)', night.base]} locations={[0, 0.55, 1]} style={{ position: 'absolute', left: 0, right: 0, top: 90, height: 120 }} />
      <View style={{ padding: 18, paddingTop: 0, marginTop: -54, gap: 14 }}>
        <View style={{ gap: 2 }}>
          <Txt size={26} weight="800" display color="#fff" numberOfLines={1}>{b.car.make} {b.car.model}</Txt>
          <Txt size={13} color={night.muted} numberOfLines={1}>{off ? L('الرحلة ملغاة', 'Trip cancelled') : L(`${b.days} أيام · بترجع ${fmtDate(b.endAt, lang)}`, `${b.days} days · back ${fmtDate(b.endAt, lang)}`)}</Txt>
        </View>
        {off ? null : (
          <View accessible accessibilityLabel={`${L('حالة الرحلة', 'Trip status')}: ${labels[Math.max(0, at)]}`} style={{ gap: 8 }}>
            <Row style={{ gap: 6 }}>
              {STEPS.map((_, i) => (
                <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= at ? night.mint : 'rgba(255,255,255,0.14)' }} />
              ))}
            </Row>
            <Row style={{ justifyContent: 'space-between' }}>
              {labels.map((x, i) => <Txt key={x} size={11} weight={i === at ? '700' : '500'} color={i === at ? '#fff' : 'rgba(255,255,255,0.5)'}>{x}</Txt>)}
            </Row>
          </View>
        )}
      </View>
    </View>
  );
}

type Action = { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; tone?: 'danger' };

/** Round shortcuts under the hero: the things a renter reaches for during a trip. */
export function QuickActions({ items }: { items: Action[] }) {
  const c = useTheme();
  return (
    <Row style={{ justifyContent: 'space-around' }}>
      {items.map((a) => (
        <Pressable key={a.label} onPress={a.onPress} accessibilityRole="button" accessibilityLabel={a.label} style={({ pressed }) => ({ alignItems: 'center', gap: 6, minWidth: 64, opacity: pressed ? 0.6 : 1 })}>
          <View style={{ width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: a.tone === 'danger' ? c.dangerSoft : c.card, borderWidth: 1, borderColor: a.tone === 'danger' ? 'transparent' : c.line }}>
            <Ionicons name={a.icon} size={22} color={a.tone === 'danger' ? c.danger : c.text} />
          </View>
          <Txt size={12} weight="600" color={a.tone === 'danger' ? c.danger : c.text}>{a.label}</Txt>
        </Pressable>
      ))}
    </Row>
  );
}

/** One clear next step for the trip, with its single main button. */
export function NextStep({ icon, title, text, action, onPress, loading }: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string; action?: string; onPress?: () => void; loading?: boolean }) {
  const c = useTheme();
  return (
    <View style={{ borderRadius: radius.lg, padding: 18, gap: 14, backgroundColor: c.primarySoft, borderWidth: 1, borderColor: c.primary + '33' }}>
      <Row style={{ gap: 12, alignItems: 'flex-start' }}>
        <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={20} color={c.onPrimary} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt size={17} weight="800">{title}</Txt>
          <Txt size={14} muted>{text}</Txt>
        </View>
      </Row>
      {action && onPress ? (
        <PressScale onPress={onPress} disabled={loading} accessibilityRole="button" accessibilityLabel={action}>
          <View style={{ minHeight: 52, borderRadius: 26, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', opacity: loading ? 0.6 : 1 }}>
            <Txt size={16} weight="700" color={c.onPrimary}>{loading ? '…' : action}</Txt>
          </View>
        </PressScale>
      ) : null}
    </View>
  );
}

/** A section that stays closed until tapped, so the trip page shows the essentials first. */
export function Fold({ title, icon, children, open: start = false }: { title: string; icon: keyof typeof Ionicons.glyphMap; children: React.ReactNode; open?: boolean }) {
  const c = useTheme();
  const { isRTL } = useI18n();
  const [open, setOpen] = useState(start);
  return (
    <View style={{ backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, overflow: 'hidden' }}>
      <Pressable onPress={() => { if (Platform.OS !== 'web') LayoutAnimation.easeInEaseOut(); setOpen(!open); }} accessibilityRole="button" accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 56, backgroundColor: pressed ? c.chip : 'transparent' })}>
        <Ionicons name={icon} size={20} color={c.primary} />
        <Txt size={16} weight="700" style={{ flex: 1 }}>{title}</Txt>
        <Ionicons name={open ? 'chevron-up' : isRTL ? 'chevron-back' : 'chevron-down'} size={18} color={c.muted} />
      </Pressable>
      {open ? <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 10 }}>{children}</View> : null}
    </View>
  );
}

export const directionsUrl = (lat: number, lng: number) => (Platform.OS === 'ios' ? `http://maps.apple.com/?daddr=${lat},${lng}` : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);
export const openDirections = (lat: number, lng: number) => Linking.openURL(directionsUrl(lat, lng));
