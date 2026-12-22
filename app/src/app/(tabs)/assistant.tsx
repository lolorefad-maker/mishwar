import React, { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { api } from '../../lib/api';
import { useTheme, radius } from '../../lib/theme';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Txt, Row, Button, Card, Empty, ErrorBox } from '../../components/ui';
import { CarCard, Car } from '../../components/CarCard';

type Turn = { role: 'user' | 'assistant'; content: string; cars?: Car[] };

export default function Assistant() {
  const c = useTheme();
  const { t, isRTL } = useI18n();
  const { me, reload } = useAuth();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  if (!me) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: 16 }}><Empty text={t('signInNeeded')} icon="sparkles-outline" /><Button title={t('signIn')} onPress={() => router.push('/auth')} /></SafeAreaView>;

  // App Store 5.1.2(i): ask before sending anything to a third-party AI
  if (!me.user.aiConsent) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: 20, justifyContent: 'center', gap: 16, direction: isRTL ? 'rtl' : 'ltr' }}>
        <View style={{ alignItems: 'center' }}><LinearGradient colors={[c.primary, c.hero2]} style={{ width: 80, height: 80, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="sparkles" size={38} color="#fff" /></LinearGradient></View>
        <Txt size={22} weight="800" center>{t('assistantTitle')}</Txt>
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
      <Row style={{ padding: 16, paddingBottom: 8 }}>
        <LinearGradient colors={[c.primary, c.hero2]} style={{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="sparkles" size={20} color="#fff" /></LinearGradient>
        <View><Txt size={18} weight="800">{t('assistantTitle')}</Txt><Txt size={12} muted>AI · {isRTL ? 'ممكن يغلط، تأكد من التفاصيل قبل الحجز' : 'May make mistakes — check details before booking'}</Txt></View>
      </Row>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={80}>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, gap: 12 }}>
          <View style={{ alignSelf: 'flex-start', maxWidth: '88%', backgroundColor: c.card, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: c.line }}>
            <Txt>{t('assistantHello')}</Txt>
          </View>
          {!turns.length ? (
            <View style={{ gap: 8 }}>
              {t('suggestions').split('|').map((s) => (
                <Pressable key={s} onPress={() => send(s)} style={{ alignSelf: 'flex-start', borderWidth: 1, borderColor: c.primary, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}>
                  <Txt size={14} color={c.primary} weight="600">{s}</Txt>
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
        <Row style={{ padding: 10, gap: 8, borderTopWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
          <TextInput value={text} onChangeText={setText} onSubmitEditing={() => send()} placeholder={isRTL ? 'مثلاً: معي 80 دينار ليومين بالعقبة' : 'e.g. 80 JOD for 2 days in Aqaba'} placeholderTextColor={c.muted}
            maxLength={2000} style={{ flex: 1, color: c.text, backgroundColor: c.chip, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, textAlign: 'auto' }} />
          <Pressable onPress={() => send()} accessibilityLabel={t('send')} style={{ backgroundColor: c.primary, borderRadius: 22, padding: 11 }}>
            <Ionicons name="arrow-up" size={20} color="#fff" />
          </Pressable>
        </Row>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
