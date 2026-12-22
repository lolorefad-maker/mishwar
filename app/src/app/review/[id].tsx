import React, { useEffect, useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { Screen, Txt, Card, Button, Field, ErrorBox, RatingInput, H1 } from '../../components/ui';

export default function Review() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const [role, setRole] = useState<'guest' | 'host' | null>(null);
  const [rating, setRating] = useState(5);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api(`/v1/bookings/${id}`).then((r) => {
      setRole(r.booking.role);
      setScores(r.booking.role === 'guest' ? { cleanliness: 5, accuracy: 5, communication: 5, punctuality: 5 } : { care: 5, punctuality: 5, communication: 5, rules: 5 });
    });
  }, [id]);

  const submit = async () => {
    setBusy(true); setErr(null);
    try { await api(`/v1/bookings/${id}/review`, { body: { rating, scores, comment: comment || undefined } }); router.back(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  if (!role) return <Screen><Txt muted>…</Txt></Screen>;
  const label = (k: string) => t((k === 'rules' ? 'rulesScore' : k) as any);
  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('leaveReview') }} />
      <H1>{t('leaveReview')}</H1>
      <Card><RatingInput label={t('reviews')} value={rating} onChange={setRating} /></Card>
      <Card>{Object.keys(scores).map((k) => <RatingInput key={k} label={label(k)} value={scores[k]} onChange={(n) => setScores({ ...scores, [k]: n })} />)}</Card>
      <Field label={t('comment')} value={comment} onChangeText={setComment} multiline maxLength={1000} />
      <Txt size={13} muted>🙈 {t('reviewHidden')}</Txt>
      <ErrorBox text={err} />
      <Button title={t('submit')} icon="star" loading={busy} onPress={submit} />
    </Screen>
  );
}
