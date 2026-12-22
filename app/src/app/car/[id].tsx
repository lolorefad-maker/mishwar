import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { api } from '../../lib/api';
import { useTheme, radius } from '../../lib/theme';
import { useI18n, useL, money, cityName, Key } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Txt, Row, Card, Button, Stars, Badges, Loading, ErrorBox, H2, Divider, Chips } from '../../components/ui';
import { CarHero, Car } from '../../components/CarCard';
import { ReportSheet } from '../../components/ReportSheet';

type Full = Car & { mileageLimit: number; fuelPolicy: string; cancelPolicy: string; cancelPolicyText: { ar: string; en: string }; features: string[]; description?: string; rules?: string; weekendPrice: number | null; minDays: number; extraKmPrice: number; extras: { key: string; price: number; per: 'day' | 'trip'; label: { ar: string; en: string } }[] };
type Review = { rating: number; comment: string | null; created_at: string; author: string; reply: string | null };

export default function CarScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  const { t, lang, isRTL } = useI18n();
  const L = useL();
  const { me } = useAuth();
  const [data, setData] = useState<{ car: Full; reviews: Review[]; favorite: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState(0);
  const [reporting, setReporting] = useState(false);
  const { width } = useWindowDimensions();

  useEffect(() => { api(`/v1/cars/${id}`).then(setData).catch((e) => setError(e.message)); }, [id]);
  if (error) return <SafeAreaView style={{ flex: 1, padding: 16, backgroundColor: c.bg }}><ErrorBox text={error} /></SafeAreaView>;
  if (!data) return <Loading />;
  const car = data.car;
  const mine = me?.user.id === car.host.id;

  const toggleFav = async () => {
    if (!me) return router.push('/auth');
    await api(`/v1/users/me/favorites/${car.id}`, { method: data.favorite ? 'DELETE' : 'PUT' });
    setData({ ...data, favorite: !data.favorite });
  };

  const book = () => {
    if (!me) return router.push('/auth');
    if (me.user.kycStatus !== 'verified') return router.push('/verify');
    router.push(`/book/${car.id}`);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, direction: isRTL ? 'rtl' : 'ltr' }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View>
          {car.photos.length > 1 ? (
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}
              onScroll={(e) => setPhoto(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, e.nativeEvent.layoutMeasurement.width)))} scrollEventThrottle={32}>
              {car.photos.map((p, i) => <View key={p} style={{ width }}><CarHero car={{ ...car, photos: [car.photos[i]] }} height={300} /></View>)}
            </ScrollView>
          ) : <CarHero car={car} height={300} />}
          {car.photos.length > 1 ? <Txt size={12} color="#fff" style={{ position: 'absolute', bottom: 10, end: 14 }}>{photo + 1}/{car.photos.length}</Txt> : null}
          <SafeAreaView edges={['top']} style={{ position: 'absolute', top: 0, start: 0, end: 0 }}>
            <Row style={{ justifyContent: 'space-between', padding: 12 }}>
              <Pressable onPress={() => router.back()} style={{ backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 999, padding: 8 }} accessibilityLabel={t('back')}>
                <Ionicons name={isRTL ? 'arrow-forward' : 'arrow-back'} size={22} color="#fff" />
              </Pressable>
              <Pressable onPress={toggleFav} style={{ backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 999, padding: 8 }} accessibilityLabel="favorite">
                <Ionicons name={data.favorite ? 'heart' : 'heart-outline'} size={22} color={data.favorite ? '#FF5A5F' : '#fff'} />
              </Pressable>
            </Row>
          </SafeAreaView>
        </View>

        <View style={{ padding: 16, gap: 14 }}>
          <View style={{ gap: 6 }}>
            <Txt size={24} weight="800">{car.make} {car.model} {car.year}</Txt>
            <Row style={{ gap: 12, flexWrap: 'wrap' }}>
              <Stars value={car.rating} count={car.reviews} />
              <Txt muted>· {car.trips} {t('trips_n')}</Txt>
              <Txt muted>· {cityName(car.city, lang)}{car.area ? `، ${car.area}` : ''}</Txt>
            </Row>
          </View>

          <Chips>
            {[
              ['people', `${car.seats} ${t('seats')}`], ['cog', t(car.transmission as Key)], [car.fuel === 'electric' ? 'flash' : 'water', t(car.fuel as Key)],
              ['speedometer', `${car.mileageLimit} ${t('kmDay')}`], ...(car.instantBook ? [['flash', t('instant')]] : []), ...(car.deliveryAvailable ? [['bicycle', `${t('delivery')} ${money(car.deliveryFee, lang)}`]] : []),
            ].map(([icon, label]) => (
              <Row key={label} style={{ backgroundColor: c.chip, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, gap: 6 }}>
                <Ionicons name={icon as any} size={14} color={c.text} /><Txt size={13} weight="600">{label}</Txt>
              </Row>
            ))}
          </Chips>

          <Pressable onPress={() => router.push(`/user/${car.host.id}`)}>
            <Card>
              <Row style={{ justifyContent: 'space-between' }}>
                <Row>
                  <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Txt size={18} weight="800" color={c.primary}>{car.host.name[0]}</Txt>
                  </View>
                  <View><Txt size={12} muted>{t('hostedBy')}</Txt><Txt weight="700" size={16}>{car.host.name}</Txt></View>
                </Row>
                <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={c.muted} />
              </Row>
              <Badges list={car.host.badges} />
            </Card>
          </Pressable>

          {car.description ? <View style={{ gap: 6 }}><H2>{t('description')}</H2><Txt>{car.description}</Txt></View> : null}
          {car.features?.length ? <View style={{ gap: 8 }}><H2>{t('features')}</H2>
            <Row style={{ flexWrap: 'wrap', gap: 8 }}>{car.features.map((f) => <Row key={f} style={{ gap: 4 }}><Ionicons name="checkmark-circle" size={16} color={c.primary} /><Txt size={14}>{f}</Txt></Row>)}</Row>
          </View> : null}

          <Card>
            <Row style={{ justifyContent: 'space-between' }}><Txt muted>{t('cancelPolicy')}</Txt><Txt weight="700">{t(car.cancelPolicy as Key)}</Txt></Row>
            <Txt size={13} muted>{car.cancelPolicyText[lang]}</Txt>
            <Divider />
            <Row style={{ justifyContent: 'space-between' }}><Txt muted>{t('fuelPolicy')}</Txt><Txt weight="700">{t(car.fuelPolicy as Key)}</Txt></Row>
            <Divider />
            <Row style={{ justifyContent: 'space-between' }}><Txt muted>{t('deposit')}</Txt><Txt weight="700">{money(car.deposit, lang)}</Txt></Row>
            <Txt size={13} muted>{t('depositHint')}</Txt>
          </Card>

          {car.extras.length ? <View style={{ gap: 8 }}><H2>{L('إضافات', 'Extras')}</H2>
            {car.extras.map((x) => <Row key={x.key} style={{ justifyContent: 'space-between' }}><Txt>{x.label[lang]}</Txt><Txt weight="700">{money(x.price, lang)} {x.per === 'day' ? L('/يوم', '/day') : L('/رحلة', '/trip')}</Txt></Row>)}
          </View> : null}
          <Card>
            {car.weekendPrice ? <Row style={{ justifyContent: 'space-between' }}><Txt muted>{L('الجمعة والسبت', 'Fridays and Saturdays')}</Txt><Txt weight="700">{money(car.weekendPrice, lang)}</Txt></Row> : null}
            <Row style={{ justifyContent: 'space-between' }}><Txt muted>{L('الكيلو الزايد', 'Extra kilometre')}</Txt><Txt weight="700">{money(car.extraKmPrice, lang)}</Txt></Row>
            {car.minDays > 1 ? <Row style={{ justifyContent: 'space-between' }}><Txt muted>{L('أقل مدة', 'Minimum trip')}</Txt><Txt weight="700">{car.minDays} {t('days')}</Txt></Row> : null}
          </Card>

          {car.rules ? <View style={{ gap: 6 }}><H2>{t('rules')}</H2><Txt>{car.rules}</Txt></View> : null}

          <View style={{ gap: 10 }}>
            <H2>{t('reviews')} ({data.reviews.length})</H2>
            {data.reviews.map((r, i) => (
              <Card key={i} style={{ gap: 6 }}>
                <Row style={{ justifyContent: 'space-between' }}><Txt weight="700">{r.author}</Txt><Stars value={r.rating} /></Row>
                {r.comment ? <Txt size={14}>{r.comment}</Txt> : null}
                {r.reply ? <View style={{ backgroundColor: c.chip, borderRadius: 12, padding: 10 }}><Txt size={12} weight="700">{L('رد المالك', 'Owner reply')}</Txt><Txt size={14}>{r.reply}</Txt></View> : null}
                <Txt size={12} muted>{r.created_at.slice(0, 10)}</Txt>
              </Card>
            ))}
          </View>

          {me && !mine ? <Button title={t('report')} variant="ghost" icon="flag-outline" onPress={() => setReporting(true)} small style={{ alignSelf: 'flex-start' }} /> : null}
        </View>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={{ position: 'absolute', bottom: 0, start: 0, end: 0, backgroundColor: c.card, borderTopWidth: 1, borderColor: c.line }}>
        <Row style={{ padding: 14, justifyContent: 'space-between' }}>
          <View><Txt size={20} weight="800">{money(car.priceDay, lang)}<Txt muted size={14}>{t('perDay')}</Txt></Txt></View>
          {mine
            ? <Button title={t('hostMode')} variant="dark" onPress={() => router.push('/host')} />
            : <Button title={car.instantBook ? t('bookNow') : t('requestBook')} icon={car.instantBook ? 'flash' : 'paper-plane'} onPress={book} style={{ minWidth: 160 }} />}
        </Row>
      </SafeAreaView>
      <ReportSheet visible={reporting} onClose={() => setReporting(false)} targetType="car" targetId={car.id} onDone={() => Alert.alert('✓', t('reportSent'))} />
    </View>
  );
}
