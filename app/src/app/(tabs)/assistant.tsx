import React, { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { api } from '../../lib/api';
import { useTheme, radius, fontFor } from '../../lib/theme';
import { useI18n, useL } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Txt, Row, Button, Card, ErrorBox } from '../../components/ui';
import { SignedOut } from '../../components/SignedOut';
import { useKeyboardOpen, useTabSpace } from '../../components/TabBar';
import { CarCard, Car } from '../../components/CarCard';

type Turn = { role: 'user' | 'assistant'; content: string; cars?: Car[] };

export default function Assistant() {
  const c = useTheme();
  const { t, isRTL } = useI18n();
  const L = useL();
  const tabSpace = useTabSpace();
  const keyboard = useKeyboardOpen();
  const { me, reload } = useAuth();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  if (!me) return <SignedOut title={t('assistantTitle')} body={L('احكيله ميزانيتك ووين رايح، وهو بلاقيلك السيارة.', 'Say your budget and where you are going; it finds the car.')} type="electric" />;

  // App Store 5.1.2(i): ask before sending anything to a third-party AI
  if (!me.user.aiConsent) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: 20, paddingBottom: tabSpace, justifyContent: 'center', gap: 16, direction: isRTL ? 'rtl' : 'ltr' }}>
        <View style={{ alignItems: 'center' }}><LinearGradient colors={[c.primary, c.hero2]} style={{ width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="sparkles" size={36} color="#fff" /></LinearGradient></View>
        <Txt size={28} weight="800" center>{t('assistantTitle')}</Txt>
        <Card><Txt weight="700">{t('aiConsentTitle')}</Txt><Txt>{t('aiConsentBody')}</Txt></Card>
        <Button title={t('allow')} icon="checkmark" onPress={async () => { await api('/v1/users/me/ai-consent', { body: { accept: true } }); await reload(); }} />
        <Button title={t('notNow')} variant="ghost" onPress={() => router.push('/')} />
      </SafeAreaView>
    );
  }

  const send = async (msg?: string) => {
    const content = (msg ?? text).trim();
    if (!content || busy) return;
    setText(''); setErr(null);
    const next: Turn[] = [...turns, { role: 'user', content }];
    setTurns(next); setBusy(true);
    try {
      const r = await api('/v1/agent/chat', { body: { messages: next.slice(-12).map(({ role, content: c2 }) => ({ role, content: c2.slice(0, 2000) })) } });
      setTurns([...next, { role: 'assistant', content: r.reply, cars: r.cars }]);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); setTimeout(() => scroll.current?.scrollToEnd(), 50); }
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg, direction: isRTL ? 'rtl' : 'ltr' }}>
      <Row style={{ padding: 20, paddingBottom: 10, gap: 12 }}>
        <LinearGradient colors={[c.primary, c.hero2]} style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="sparkles" size={20} color="#fff" /></LinearGradient>
        <View style={{ flex: 1 }}><Txt size={20} weight="800">{t('assistantTitle')}</Txt><Txt size={13} muted>{isRTL ? 'ممكن يغلط، تأكد من التفاصيل قبل الحجز' : 'May make mistakes — check details before booking'}</Txt></View>
      </Row>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, gap: 12 }}>
          <View style={{ alignSelf: 'flex-start', maxWidth: '88%', backgroundColor: c.card, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: c.line }}>
            <Txt>{t('assistantHello')}</Txt>
          </View>
          {!turns.length ? (
            <View style={{ gap: 8 }}>
              {t('suggestions').split('|').map((s) => (
                <Pressable key={s} onPress={() => send(s)} style={{ alignSelf: 'flex-start', borderWidth: 1, borderColor: c.line, backgroundColor: c.card, borderRadius: 999, paddingHorizontal: 18, minHeight: 46, justifyContent: 'center' }}>
                  <Txt size={15} color={c.primary} weight="600">{s}</Txt>
                </Pressable>
              ))}
            </View>
          ) : null}
          {turns.map((m, i) => (
            <View key={i} style={{ gap: 10 }}>
              <View style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '88%', backgroundColor: m.role === 'user' ? c.ink : c.card, borderRadius: radius.lg, padding: 14, borderWidth: m.role === 'user' ? 0 : 1, borderColor: c.line }}>
                <Txt color={m.role === 'user' ? c.bg : undefined}>{m.content}</Txt>
              </View>
              {m.cars?.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                  {m.cars.map((car) => <CarCard key={car.id} car={car} compact />)}
                </ScrollView>
              ) : null}
            </View>
          ))}
          {busy ? <Row><ActivityIndicator color={c.primary} /><Txt muted>{isRTL ? 'عم دوّرلك…' : 'Looking…'}</Txt></Row> : null}
          <ErrorBox text={err} />
        </ScrollView>
        <Row style={{ marginHorizontal: 14, marginBottom: keyboard ? 10 : tabSpace - 8, padding: 6, paddingStart: 20, gap: 8, borderRadius: 32, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
          <TextInput value={text} onChangeText={setText} onSubmitEditing={() => send()} accessibilityLabel={t('typeMessage')} placeholder={isRTL ? 'معي 80 دينار ليومين بالعقبة' : '80 JOD for 2 days in Aqaba'} placeholderTextColor={c.muted}
            maxLength={2000} style={{ flex: 1, minWidth: 0, color: c.text, minHeight: 48, fontSize: 16, fontFamily: fontFor('400'), textAlign: 'auto', outlineWidth: 0 }} />
          <Pressable onPress={() => send()} accessibilityRole="button" accessibilityLabel={t('send')} disabled={busy || !text.trim()} style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: text.trim() ? c.primary : c.chip }}>
            <Ionicons name="arrow-up" size={22} color={text.trim() ? c.onPrimary : c.muted} />
          </Pressable>
        </Row>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
