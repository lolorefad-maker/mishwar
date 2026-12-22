import React, { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { api } from '../lib/api';
import { useTheme, radius } from '../lib/theme';
import { useI18n, Key } from '../lib/i18n';
import { Txt, Button, Field, Chip, ErrorBox, H2 } from './ui';

const REASONS = ['fraud', 'harassment', 'offensive', 'fake_listing', 'unsafe_car', 'spam'] as const;

/** Report flow for users, cars, reviews and messages (App Store 1.2). */
export function ReportSheet({ visible, onClose, targetType, targetId, onDone }: { visible: boolean; onClose: () => void; targetType: 'user' | 'car' | 'review' | 'message'; targetId: string; onDone?: () => void }) {
  const c = useTheme();
  const { t, isRTL } = useI18n();
  const [reason, setReason] = useState<string>('fraud');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = async () => {
    setBusy(true); setErr(null);
    try {
      await api('/v1/safety/reports', { body: { targetType, targetId, reason, details: details || undefined } });
      onClose(); onDone?.();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={onClose} />
      <View style={{ backgroundColor: c.card, padding: 20, gap: 12, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, direction: isRTL ? 'rtl' : 'ltr' }}>
        <H2>{t('report')}</H2>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {REASONS.map((r) => <Chip key={r} label={t(`reason_${r}` as Key)} active={reason === r} onPress={() => setReason(r)} />)}
        </View>
        <Field label={t('notes')} value={details} onChangeText={setDetails} multiline maxLength={1000} />
        <ErrorBox text={err} />
        <Button title={t('send')} variant="danger" loading={busy} onPress={send} />
        <Txt size={12} muted center>{t('reportSent').split('.')[0]}.</Txt>
      </View>
    </Modal>
  );
}
