import React from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, TextProps, View, ViewProps, ViewStyle, StyleProp,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme, radius } from '../lib/theme';
import { useI18n, Key } from '../lib/i18n';

export function Screen({ children, scroll = true, padded = true, edges }: { children: React.ReactNode; scroll?: boolean; padded?: boolean; edges?: ('top' | 'bottom')[] }) {
  const c = useTheme();
  const { isRTL } = useI18n();
  const inner = padded ? { padding: 16, gap: 14 } : null;
  return (
    <SafeAreaView edges={edges ?? ['top']} style={{ flex: 1, backgroundColor: c.bg, direction: isRTL ? 'rtl' : 'ltr' }}>
      {scroll
        ? <ScrollView contentContainerStyle={[inner, { paddingBottom: 48 }]} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        : <View style={[{ flex: 1 }, inner]}>{children}</View>}
    </SafeAreaView>
  );
}

type TxtProps = TextProps & { size?: number; weight?: '400' | '500' | '600' | '700' | '800'; color?: string; muted?: boolean; center?: boolean };
export function Txt({ size = 15, weight = '400', color, muted, center, style, ...p }: TxtProps) {
  const c = useTheme();
  return <Text {...p} style={[{ fontSize: size, fontWeight: weight, color: color || (muted ? c.muted : c.text), textAlign: center ? 'center' : 'auto', lineHeight: size * 1.45 }, style]} />;
}

export function H1({ children }: { children: React.ReactNode }) { return <Txt size={26} weight="800">{children}</Txt>; }
export function H2({ children }: { children: React.ReactNode }) { return <Txt size={18} weight="700">{children}</Txt>; }

export function Row({ style, ...p }: ViewProps) { return <View {...p} style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, style]} />; }

export function Card({ style, ...p }: ViewProps) {
  const c = useTheme();
  return <View {...p} style={[{ backgroundColor: c.card, borderRadius: radius.lg, padding: 16, gap: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line }, style]} />;
}

type BtnProps = { title: string; onPress?: () => void | Promise<void>; variant?: 'primary' | 'ghost' | 'danger' | 'dark' | 'gold'; icon?: keyof typeof Ionicons.glyphMap; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; small?: boolean };
export function Button({ title, onPress, variant = 'primary', icon, loading, disabled, style, small }: BtnProps) {
  const c = useTheme();
  const bg = { primary: c.primary, ghost: 'transparent', danger: c.danger, dark: c.ink, gold: c.gold }[variant];
  const fg = variant === 'ghost' ? c.text : variant === 'dark' ? c.bg : '#fff';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={async () => { Haptics.selectionAsync().catch(() => {}); await onPress?.(); }}
      style={({ pressed }) => [{
        backgroundColor: bg, borderRadius: radius.md, paddingVertical: small ? 9 : 14, paddingHorizontal: small ? 14 : 18,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        borderWidth: variant === 'ghost' ? 1 : 0, borderColor: c.line,
      }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : <>
        {icon ? <Ionicons name={icon} size={small ? 16 : 18} color={fg} /> : null}
        <Text style={{ color: fg, fontWeight: '700', fontSize: small ? 14 : 16 }}>{title}</Text>
      </>}
    </Pressable>
  );
}

export function Chip({ label, active, onPress, icon }: { label: string; active?: boolean; onPress?: () => void; icon?: keyof typeof Ionicons.glyphMap }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: active ? c.ink : c.chip }}>
      {icon ? <Ionicons name={icon} size={14} color={active ? c.bg : c.text} /> : null}
      <Text style={{ color: active ? c.bg : c.text, fontWeight: '600', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export function Chips({ children }: { children: React.ReactNode }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>{children}</ScrollView>;
}

export function Field({ label, error, hint, ...p }: TextInputProps & { label: string; error?: string; hint?: string }) {
  const c = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Txt size={13} weight="600" muted>{label}</Txt>
      <TextInput placeholderTextColor={c.muted} {...p}
        style={[{ backgroundColor: c.card, borderWidth: 1, borderColor: error ? c.danger : c.line, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: c.text, textAlign: 'auto' }, p.multiline ? { minHeight: 90, textAlignVertical: 'top' } : null, p.style]} />
      {error ? <Txt size={12} color={c.danger}>{error}</Txt> : hint ? <Txt size={12} muted>{hint}</Txt> : null}
    </View>
  );
}

export function Stars({ value, size = 14, count }: { value: number; size?: number; count?: number }) {
  const c = useTheme();
  if (!value) return <Txt size={size - 1} muted>★ —</Txt>;
  return <Row style={{ gap: 3 }}><Ionicons name="star" size={size} color={c.gold} /><Txt size={size} weight="700">{value.toFixed(1)}</Txt>{count != null ? <Txt size={size - 1} muted>({count})</Txt> : null}</Row>;
}

export function RatingInput({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  const c = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Txt>{label}</Txt>
      <Row style={{ gap: 4 }}>{[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} onPress={() => onChange(n)} accessibilityLabel={`${n}`} hitSlop={6}>
          <Ionicons name={n <= value ? 'star' : 'star-outline'} size={26} color={c.gold} />
        </Pressable>))}
      </Row>
    </Row>
  );
}

const BADGE_ICON: Record<string, keyof typeof Ionicons.glyphMap> = { verified: 'shield-checkmark', superhost: 'trophy', fast_responder: 'flash', top_guest: 'ribbon' };
export function Badges({ list }: { list: string[] }) {
  const c = useTheme();
  const { t } = useI18n();
  if (!list?.length) return null;
  return (
    <Row style={{ flexWrap: 'wrap', gap: 6 }}>
      {list.map((b) => (
        <Row key={b} style={{ gap: 4, backgroundColor: b === 'superhost' ? c.goldSoft : c.primarySoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 }}>
          <Ionicons name={BADGE_ICON[b] || 'checkmark'} size={12} color={b === 'superhost' ? c.gold : c.primary} />
          <Txt size={12} weight="600">{t(b as Key)}</Txt>
        </Row>))}
    </Row>
  );
}

export function StatusPill({ status }: { status: string }) {
  const c = useTheme();
  const { t } = useI18n();
  const color = { pending: c.gold, approved: c.info, confirmed: c.primary, active: c.primary, completed: c.muted, cancelled: c.danger, declined: c.danger, expired: c.muted }[status] || c.muted;
  return <View style={{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: color + '22' }}><Txt size={12} weight="700" color={color}>{t(`status_${status}` as Key)}</Txt></View>;
}

export function Empty({ text, icon = 'car-outline' }: { text: string; icon?: keyof typeof Ionicons.glyphMap }) {
  const c = useTheme();
  return <View style={{ alignItems: 'center', padding: 32, gap: 10 }}><Ionicons name={icon} size={44} color={c.muted} /><Txt muted center>{text}</Txt></View>;
}

export function ErrorBox({ text }: { text?: string | null }) {
  const c = useTheme();
  if (!text) return null;
  return <View style={{ backgroundColor: c.dangerSoft, borderRadius: radius.md, padding: 12 }}><Txt color={c.danger} size={14}>{text}</Txt></View>;
}

export function Loading() {
  const c = useTheme();
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, backgroundColor: c.bg }}><ActivityIndicator color={c.primary} size="large" /></View>;
}

export function ListItem({ icon, title, subtitle, onPress, danger, right }: { icon: keyof typeof Ionicons.glyphMap; title: string; subtitle?: string; onPress?: () => void; danger?: boolean; right?: React.ReactNode }) {
  const c = useTheme();
  const { isRTL } = useI18n();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: danger ? c.dangerSoft : c.chip }}>
        <Ionicons name={icon} size={18} color={danger ? c.danger : c.text} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt weight="600" color={danger ? c.danger : undefined}>{title}</Txt>
        {subtitle ? <Txt size={13} muted>{subtitle}</Txt> : null}
      </View>
      {right ?? (onPress ? <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={c.muted} /> : null)}
    </Pressable>
  );
}

export function Divider() { const c = useTheme(); return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />; }

export function PriceRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return <Row style={{ justifyContent: 'space-between' }}><Txt weight={bold ? '700' : '400'} muted={!bold}>{label}</Txt><Txt weight={bold ? '800' : '600'} size={bold ? 17 : 15}>{value}</Txt></Row>;
}
