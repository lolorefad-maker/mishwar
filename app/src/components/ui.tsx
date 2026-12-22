import React, { useState } from 'react';
import {
  ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, TextProps, View, ViewProps, ViewStyle, StyleProp,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme, radius, fontFor } from '../lib/theme';
import { PressScale } from './motion';
import { useI18n, Key } from '../lib/i18n';

export function Screen({ children, scroll = true, padded = true, edges, bottom = 48, footer }: { children: React.ReactNode; scroll?: boolean; padded?: boolean; bottom?: number; footer?: React.ReactNode; edges?: ('top' | 'bottom')[] }) {
  const c = useTheme();
  const { isRTL } = useI18n();
  const inner = padded ? { padding: 20, gap: 16, width: '100%' as const, maxWidth: 680, alignSelf: 'center' as const } : null;
  return (
    <SafeAreaView edges={edges ?? ['top']} style={{ flex: 1, backgroundColor: c.bg, direction: isRTL ? 'rtl' : 'ltr' }}>
      {scroll
        ? <ScrollView contentContainerStyle={[inner, { paddingBottom: bottom }]} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        : <View style={[{ flex: 1 }, inner]}>{children}</View>}
      {footer}
    </SafeAreaView>
  );
}

type TxtProps = TextProps & { size?: number; weight?: '400' | '500' | '600' | '700' | '800'; color?: string; muted?: boolean; center?: boolean; display?: boolean };
/** Start of the line by app language, not by the words in it: "Toyota" and "250" sit on the right in Arabic. Native 'left' already means start. */
export const startAlign = (isRTL: boolean) => (Platform.OS === 'web' && isRTL ? 'right' : 'left') as 'left' | 'right';
export function Txt({ size = 15, weight = '400', color, muted, center, display, style, ...p }: TxtProps) {
  const c = useTheme();
  const { isRTL } = useI18n();
  return <Text {...p} style={[{ fontSize: size, fontFamily: fontFor(weight, display), color: color || (muted ? c.muted : c.text), textAlign: center ? 'center' : startAlign(isRTL), lineHeight: Math.round(size * (size >= 22 ? 1.35 : 1.5)) }, style]} />;
}

export function H1({ children }: { children: React.ReactNode }) { return <Txt size={34} weight="800" accessibilityRole="header">{children}</Txt>; }
export function H2({ children }: { children: React.ReactNode }) { return <Txt size={21} weight="800" display accessibilityRole="header">{children}</Txt>; }

export function Row({ style, ...p }: ViewProps) { return <View {...p} style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, style]} />; }

export function Card({ style, ...p }: ViewProps) {
  const c = useTheme();
  return <View {...p} style={[{ backgroundColor: c.card, borderRadius: radius.lg, padding: 20, gap: 12, boxShadow: lift(c.shadow) }, style]} />;
}

/** Two-layer shadow: a tight contact edge and a wide soft fall. */
export const lift = (color: string) => `0 1px 2px ${color}, 0 14px 34px ${color}`;

type BtnProps = { title: string; onPress?: () => void | Promise<void>; variant?: 'primary' | 'ghost' | 'danger' | 'dark' | 'gold'; icon?: keyof typeof Ionicons.glyphMap; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; small?: boolean };
export function Button({ title, onPress, variant = 'primary', icon, loading, disabled, style, small }: BtnProps) {
  const c = useTheme();
  const bg = { primary: c.primary, ghost: 'transparent', danger: c.danger, dark: c.ink, gold: c.gold }[variant];
  const fg = variant === 'ghost' ? c.text : variant === 'dark' ? c.bg : variant === 'primary' ? c.onPrimary : c.card;
  return (
    <PressScale
      disabled={disabled || loading} accessibilityLabel={title} accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      onPress={async () => { Haptics.selectionAsync().catch(() => {}); await onPress?.(); }}
      containerStyle={style}
      style={{
        backgroundColor: bg, borderRadius: radius.pill, minHeight: small ? 44 : 54, paddingHorizontal: small ? 16 : 24,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: disabled ? 0.42 : 1,
        borderWidth: variant === 'ghost' ? 1 : 0, borderColor: c.line, overflow: 'hidden',
      }}>
      {variant === 'primary' && !disabled ? <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.20)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.14)']} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} /> : null}
      {loading ? <ActivityIndicator color={fg} /> : <>
        {icon ? <Ionicons name={icon} size={small ? 16 : 18} color={fg} /> : null}
        <Text style={{ color: fg, fontFamily: fontFor('700'), fontSize: small ? 14 : 16, lineHeight: small ? 21 : 24 }}>{title}</Text>
      </>}
    </PressScale>
  );
}

export function Chip({ label, active, onPress, icon }: { label: string; active?: boolean; onPress?: () => void; icon?: keyof typeof Ionicons.glyphMap }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: active ? c.ink : c.line, backgroundColor: active ? c.ink : c.card }}>
      {icon ? <Ionicons name={icon} size={14} color={active ? c.bg : c.text} /> : null}
      <Text style={{ color: active ? c.bg : c.text, fontFamily: fontFor('600'), fontSize: 14, lineHeight: 21 }}>{label}</Text>
    </Pressable>
  );
}

export function Chips({ children }: { children: React.ReactNode }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>{children}</ScrollView>;
}

export function Field({ label, error, hint, ...p }: TextInputProps & { label: string; error?: string; hint?: string }) {
  const c = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Txt size={14} weight="600">{label}</Txt>
      <TextInput placeholderTextColor={c.muted} accessibilityLabel={label} {...p}
        onFocus={(e) => { setFocused(true); p.onFocus?.(e); }} onBlur={(e) => { setFocused(false); p.onBlur?.(e); }}
        style={[{ backgroundColor: c.card, borderWidth: 1.5, borderColor: error ? c.danger : focused ? c.primary : c.line, borderRadius: radius.md, paddingHorizontal: 16, minHeight: 54, paddingVertical: 12, fontSize: 16, fontFamily: fontFor('400'), outlineWidth: 0, color: c.text, textAlign: 'auto' }, p.multiline ? { minHeight: 90, textAlignVertical: 'top' } : null, p.style]} />
      {error ? <Txt size={12} color={c.danger}>{error}</Txt> : hint ? <Txt size={12} muted>{hint}</Txt> : null}
    </View>
  );
}

export function Stars({ value, size = 14, count }: { value: number; size?: number; count?: number }) {
  const c = useTheme();
  if (!value) return <Txt size={size - 1} muted>★ —</Txt>;
  return <Row style={{ gap: 3 }}><Ionicons name="star" size={size} color={c.star} /><Txt size={size} weight="700">{value.toFixed(1)}</Txt>{count != null ? <Txt size={size - 1} muted>({count})</Txt> : null}</Row>;
}

export function RatingInput({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  const c = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Txt>{label}</Txt>
      <Row style={{ gap: 4 }}>{[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} onPress={() => onChange(n)} accessibilityLabel={`${n}`} hitSlop={6}>
          <Ionicons name={n <= value ? 'star' : 'star-outline'} size={30} color={c.star} />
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
  return <View style={{ alignItems: 'center', padding: 32, gap: 10 }}><Ionicons name={icon} size={40} color={c.muted} /><Txt muted center>{text}</Txt></View>;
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
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, minHeight: 56, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: danger ? c.dangerSoft : c.chip }}>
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

/** Section heading with an optional action on the far side. */
export function Section({ title, action, onAction, children }: { title: string; action?: string; onAction?: () => void; children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ gap: 12 }}>
      <Row style={{ justifyContent: 'space-between' }}><H2>{title}</H2>{action ? <Txt weight="600" color={c.primary} accessibilityRole="button" onPress={onAction}>{action}</Txt> : null}</Row>
      {children}
    </View>
  );
}

/** One label/value line inside a card. */
export function Info({ label, value }: { label: string; value: string }) {
  return <Row style={{ justifyContent: 'space-between', gap: 16 }}><Txt muted>{label}</Txt><Txt weight="700" style={{ flexShrink: 1 }}>{value}</Txt></Row>;
}

export function Avatar({ name, size = 48 }: { name: string; size?: number }) {
  const c = useTheme();
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}><Txt size={size * 0.4} weight="800" color={c.primary}>{name[0]}</Txt></View>;
}

/** Two-option language switch, shown where people first meet the app (welcome and sign-in). */
export function LangSwitch({ onDark }: { onDark?: boolean }) {
  const c = useTheme();
  const { lang, setLang } = useI18n();
  const opts = [['ar', 'عربي'], ['en', 'English']] as const;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="اللغة / Language" style={{ flexDirection: 'row', padding: 4, borderRadius: 999, backgroundColor: onDark ? 'rgba(255,255,255,0.12)' : c.chip, alignSelf: 'flex-start' }}>
      {opts.map(([k, label]) => {
        const on = lang === k;
        return (
          <Pressable key={k} onPress={() => { if (!on) { Haptics.selectionAsync().catch(() => {}); setLang(k); } }} accessibilityRole="radio" accessibilityState={{ checked: on }}
            style={{ minHeight: 36, minWidth: 70, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? (onDark ? '#fff' : c.card) : 'transparent' }}>
            <Text style={{ fontFamily: fontFor(on ? '700' : '500'), fontSize: 14, lineHeight: 20, color: on ? (onDark ? '#0A0E14' : c.text) : onDark ? 'rgba(255,255,255,0.8)' : c.muted }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
