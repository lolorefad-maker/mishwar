import React from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../lib/theme';
import { useI18n, useL, dayCount } from '../lib/i18n';
import { Chip, Chips, Row, Txt } from './ui';

export type TripWindow = { start: Date; days: number };

export function defaultTrip(): TripWindow {
  const s = new Date(); s.setDate(s.getDate() + 1); s.setHours(10, 0, 0, 0);
  return { start: s, days: 2 };
}
export const tripEnd = (w: TripWindow) => new Date(w.start.getTime() + w.days * 864e5);

const HOURS = [8, 10, 12, 15, 18, 21];

export function TripDates({ value, onChange }: { value: TripWindow; onChange: (w: TripWindow) => void }) {
  const c = useTheme();
  const { t, lang } = useI18n();
  const L = useL();
  const days = Array.from({ length: 21 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; });
  const setDay = (d: Date) => { const s = new Date(d); s.setHours(value.start.getHours(), 0, 0, 0); onChange({ ...value, start: s }); };
  const setHour = (h: number) => { const s = new Date(value.start); s.setHours(h, 0, 0, 0); onChange({ ...value, start: s }); };
  const loc = lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB';
  const now = new Date();
  const isDay = (d: Date) => d.toDateString() === value.start.toDateString();
  return (
    <View style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}><Txt size={14} weight="600">{t('pickup')}</Txt><Txt size={14} muted>{value.start.toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' })}</Txt></Row>
      <Chips>
        {days.map((d) => (
          <Pressable key={d.toDateString()} onPress={() => setDay(d)} accessibilityRole="button" accessibilityState={{ selected: isDay(d) }} accessibilityLabel={d.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })}
            style={({ pressed }) => ({ width: 66, height: 82, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: isDay(d) ? c.ink : c.line, backgroundColor: isDay(d) ? c.ink : c.card, opacity: pressed ? 0.7 : 1 })}>
            <Txt size={12} numberOfLines={1} color={isDay(d) ? c.bg : c.muted}>{d.toLocaleDateString(loc, { weekday: 'short' })}</Txt>
            <Txt size={20} weight="800" color={isDay(d) ? c.bg : c.text}>{d.getDate()}</Txt>
          </Pressable>
        ))}
      </Chips>
      <Chips>
        {HOURS.map((h) => {
          const past = value.start.toDateString() === now.toDateString() && h <= now.getHours();
          return past ? null : <Chip key={h} active={value.start.getHours() === h} onPress={() => setHour(h)} label={`${String(h).padStart(2, '0')}:00`} icon="time-outline" />;
        })}
      </Chips>
      <Row style={{ justifyContent: 'space-between', backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 20, padding: 8 }}>
        {([['remove', -1], ['add', 1]] as const).map(([icon, by], i) => {
          const off = by < 0 ? value.days <= 1 : value.days >= 60;
          const button = (
            <Pressable key={icon} accessibilityRole="button" accessibilityLabel={by < 0 ? L('أنقص يوم', 'One day less') : L('زيد يوم', 'One day more')} disabled={off} onPress={() => onChange({ ...value, days: value.days + by })}
              style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: by > 0 ? c.primary : c.chip, opacity: off ? 0.4 : pressed ? 0.7 : 1 })}>
              <Ionicons name={icon} size={22} color={by > 0 ? c.onPrimary : c.text} />
            </Pressable>
          );
          return i ? button : <React.Fragment key={icon}>{button}<Txt size={18} weight="800">{dayCount(value.days, lang)}</Txt></React.Fragment>;
        })}
      </Row>
      {value.days >= 7 ? <Txt size={14} color={c.primary} weight="600">{lang === 'ar' ? (value.days >= 28 ? 'خصم شهري 25%' : 'خصم أسبوعي 10%') : (value.days >= 28 ? '25% monthly discount' : '10% weekly discount')}</Txt> : null}
    </View>
  );
}
