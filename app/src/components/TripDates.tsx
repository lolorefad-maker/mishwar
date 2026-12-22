import React from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../lib/theme';
import { useI18n } from '../lib/i18n';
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
  const days = Array.from({ length: 21 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; });
  const setDay = (d: Date) => { const s = new Date(d); s.setHours(value.start.getHours(), 0, 0, 0); onChange({ ...value, start: s }); };
  const setHour = (h: number) => { const s = new Date(value.start); s.setHours(h, 0, 0, 0); onChange({ ...value, start: s }); };
  const loc = lang === 'ar' ? 'ar-JO' : 'en-GB';
  const now = new Date();
  return (
    <View style={{ gap: 10 }}>
      <Txt size={13} weight="600" muted>{t('pickup')}</Txt>
      <Chips>
        {days.map((d) => (
          <Chip key={d.toDateString()} active={d.toDateString() === value.start.toDateString()} onPress={() => setDay(d)}
            label={d.toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' })} />
        ))}
      </Chips>
      <Chips>
        {HOURS.map((h) => {
          const past = value.start.toDateString() === now.toDateString() && h <= now.getHours();
          return past ? null : <Chip key={h} active={value.start.getHours() === h} onPress={() => setHour(h)} label={`${String(h).padStart(2, '0')}:00`} icon="time-outline" />;
        })}
      </Chips>
      <Row style={{ justifyContent: 'space-between', backgroundColor: c.chip, borderRadius: 14, padding: 8 }}>
        <Pressable accessibilityLabel="-" onPress={() => onChange({ ...value, days: Math.max(1, value.days - 1) })} style={{ padding: 8 }}><Ionicons name="remove-circle" size={28} color={c.text} /></Pressable>
        <Txt size={16} weight="700">{value.days} {value.days === 1 ? t('day') : t('days')}</Txt>
        <Pressable accessibilityLabel="+" onPress={() => onChange({ ...value, days: Math.min(60, value.days + 1) })} style={{ padding: 8 }}><Ionicons name="add-circle" size={28} color={c.primary} /></Pressable>
      </Row>
      {value.days >= 7 ? <Txt size={12} color={c.primary} weight="600">{lang === 'ar' ? (value.days >= 28 ? '🎉 خصم شهري 25%' : '🎉 خصم أسبوعي 10%') : (value.days >= 28 ? '🎉 25% monthly discount' : '🎉 10% weekly discount')}</Txt> : null}
    </View>
  );
}
