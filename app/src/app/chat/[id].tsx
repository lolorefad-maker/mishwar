import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../lib/api';
import { useTheme, radius } from '../../lib/theme';
import { useI18n } from '../../lib/i18n';
import { Txt, Row, ErrorBox } from '../../components/ui';
import { ReportSheet } from '../../components/ReportSheet';

type Msg = { id: string; body: string; mine: boolean; created_at: string };

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  const { t, isRTL } = useI18n();
  const [items, setItems] = useState<Msg[]>([]);
  const [unlocked, setUnlocked] = useState(false);
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);
  const list = useRef<React.ComponentRef<typeof FlatList<Msg>>>(null);

  const load = useCallback(() => api(`/v1/bookings/${id}/messages`).then((r) => { setItems(r.items); setUnlocked(r.contactsUnlocked); }).catch((e) => setErr(e.message)), [id]);
  useEffect(() => { load(); const iv = setInterval(load, 8000); return () => clearInterval(iv); }, [load]);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    try {
      const r = await api(`/v1/bookings/${id}/messages`, { body: { body } });
      setItems((x) => [...x, r.message]);
      if (r.filtered) setErr(t('chatLocked'));
    } catch (e: any) { setErr(e.message); setText(body); }
  };

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: c.bg, direction: isRTL ? 'rtl' : 'ltr' }}>
      <Stack.Screen options={{ title: t('chat') }} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        {!unlocked ? <View style={{ backgroundColor: c.goldSoft, padding: 10 }}><Txt size={13}>{t('chatLocked')}</Txt></View> : null}
        <FlatList ref={list} data={items} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 14, gap: 8 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          renderItem={({ item }) => (
            <Pressable onLongPress={() => !item.mine && setReportId(item.id)}
              style={{ alignSelf: item.mine ? 'flex-end' : 'flex-start', maxWidth: '80%', backgroundColor: item.mine ? c.primary : c.card, borderRadius: radius.lg, padding: 12, borderWidth: item.mine ? 0 : 1, borderColor: c.line }}>
              <Txt color={item.mine ? c.onPrimary : undefined}>{item.body}</Txt>
              <Txt size={10} color={item.mine ? 'rgba(255,255,255,0.7)' : c.muted}>{new Date(item.created_at.replace(' ', 'T') + (item.created_at.includes('Z') ? '' : 'Z')).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Txt>
            </Pressable>
          )} />
        <View style={{ paddingHorizontal: 12 }}><ErrorBox text={err} /></View>
        <Row style={{ padding: 10, gap: 8, borderTopWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
          <TextInput value={text} onChangeText={setText} placeholder={t('typeMessage')} placeholderTextColor={c.muted} maxLength={1000} multiline
            style={{ flex: 1, color: c.text, backgroundColor: c.chip, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, maxHeight: 120, textAlign: 'auto' }} />
          <Pressable onPress={send} accessibilityLabel={t('send')} style={{ backgroundColor: c.primary, borderRadius: 22, padding: 11 }}>
            <Ionicons name="send" size={20} color={c.onPrimary} style={{ transform: [{ scaleX: isRTL ? -1 : 1 }] }} />
          </Pressable>
        </Row>
      </KeyboardAvoidingView>
      <ReportSheet visible={!!reportId} onClose={() => setReportId(null)} targetType="message" targetId={reportId || ''} />
    </SafeAreaView>
  );
}
