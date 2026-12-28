import React from 'react';
import { Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme, radius, night } from '../../lib/theme';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Screen, Txt, Row, Card, Button, Badges, ListItem, Divider, H1 } from '../../components/ui';
import { useTabSpace } from '../../components/TabBar';
import { DuskScene } from '../../components/DuskScene';

export default function Profile() {
  const c = useTheme();
  const { t, lang, setLang } = useI18n();
  const { me, signOut } = useAuth();
  const tabSpace = useTabSpace();

  if (!me) {
    return (
      <Screen bottom={tabSpace}>
        <H1>{t('profile')}</H1>
        <View style={{ height: 340, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: night.base, padding: 22, justifyContent: 'space-between' }}>
          <DuskScene type="sports" flip={lang === 'ar'} road={96} car={0.72} />
          <Txt size={22} weight="800" color="#fff">{t('tagline')}</Txt>
          <Button title={t('signIn')} onPress={() => router.push('/auth')} />
        </View>
        <Card>
          <ListItem icon="language" title={t('language')} onPress={() => setLang(lang === 'ar' ? 'en' : 'ar')} />
          <Divider />
          <ListItem icon="document-text-outline" title={t('terms')} onPress={() => router.push('/legal')} />
        <Divider />
        <ListItem icon="camera-outline" title={lang === 'ar' ? 'حقوق الصور' : 'Photo credits'} onPress={() => router.push('/credits')} />
          <Divider />
          <ListItem icon="camera-outline" title={lang === 'ar' ? 'حقوق الصور' : 'Photo credits'} onPress={() => router.push('/credits')} />
        </Card>
      </Screen>
    );
  }
  const u = me.user;
  const kyc = { verified: t('verified'), pending: t('pending'), none: t('notVerified'), rejected: t('notVerified') }[u.kycStatus];
  return (
    <Screen bottom={tabSpace}>
      <View style={{ borderRadius: radius.xl, overflow: 'hidden', backgroundColor: night.base }}>
        <LinearGradient colors={[night.base, '#2B2A4A', '#B4664F']} locations={[0.25, 0.75, 1.25]} style={{ padding: 22, gap: 18 }}>
          <Row style={{ gap: 16 }}>
            <View style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Txt size={28} weight="800" color={night.base}>{u.name[0]}</Txt></View>
            <View style={{ flex: 1 }}><Txt size={23} weight="800" color="#fff">{u.name}</Txt><Txt size={14} color={night.muted} numberOfLines={1}>{u.email}</Txt></View>
          </Row>
          <Badges list={me.badges} />
          <Row style={{ gap: 0 }}>
            {([[me.asGuest.avg ? me.asGuest.avg.toFixed(1) : '—', t('asRenter')], [me.asHost.avg ? me.asHost.avg.toFixed(1) : '—', t('asHost')], [String(u.points), t('points')]]).map(([v, l], i) => (
              <View key={l} style={{ flex: 1, paddingStart: i ? 16 : 0, borderStartWidth: i ? 1 : 0, borderColor: night.line }}><Txt size={24} weight="800" color="#fff">{v}</Txt><Txt size={13} color={night.muted}>{l}</Txt></View>
            ))}
          </Row>
          <Pressable accessibilityRole="link" onPress={() => router.push(`/user/${u.id}`)} style={{ minHeight: 46, borderRadius: 23, borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', alignItems: 'center', justifyContent: 'center' }}><Txt size={14} weight="600" color="#fff">{lang === 'ar' ? 'ملفي العام والرد على التقييمات' : 'My public profile and review replies'}</Txt></Pressable>
        </LinearGradient>
      </View>

      {u.kycStatus !== 'verified' ? (
        <Card style={{ backgroundColor: c.goldSoft }}>
          <Txt weight="700">{t('verifyTitle')} — {kyc}</Txt>
          {u.kycNote ? <Txt size={13}>{u.kycNote}</Txt> : null}
          {u.kycStatus !== 'pending' ? <Button title={t('verifyTitle')} icon="id-card" onPress={() => router.push('/verify')} /> : null}
        </Card>
      ) : null}

      <Card>
        <ListItem icon="car-sport" title={t('hostMode')} subtitle={t('becomeHost')} onPress={() => router.push('/host')} />
        <Divider />
        <ListItem icon="add-circle" title={t('newCar')} onPress={() => router.push(u.kycStatus === 'verified' ? '/host/new-car' : '/verify')} />
      </Card>

      <Card>
        <ListItem icon="gift" title={lang === 'ar' ? 'الرصيد والمكافآت' : 'Credit and rewards'} subtitle={lang === 'ar' ? `${u.credit} د.أ · ادعُ أصحابك` : `${u.credit} JOD · invite friends`} onPress={() => router.push('/rewards')} />
        <Divider />
        <ListItem icon="heart" title={lang === 'ar' ? 'المفضلة' : 'Favourites'} onPress={() => router.push('/favorites')} />
        <ListItem icon="notifications" title={lang === 'ar' ? 'تنبيهات الأسعار' : 'Price alerts'} subtitle={lang === 'ar' ? 'نخبرك لما تنزل سيارة على ذوقك' : 'Get told when the right car shows up'} onPress={() => router.push('/alerts')} />
      </Card>

      <Card>
        <ListItem icon="shield-checkmark" title={t('security')} subtitle={`${t('twoFactor')}: ${u.mfaEnabled ? '✓' : '—'}`} onPress={() => router.push('/settings/security')} />
        <Divider />
        <ListItem icon="lock-closed" title={t('privacy')} onPress={() => router.push('/settings/privacy')} />
        <Divider />
        <ListItem icon="language" title={t('language')} onPress={() => setLang(lang === 'ar' ? 'en' : 'ar')} />
        <Divider />
        <ListItem icon="help-buoy" title={t('support')} subtitle="support@mishwar.jo" onPress={() => Linking.openURL('mailto:support@mishwar.jo')} />
        <Divider />
        <ListItem icon="document-text-outline" title={t('terms')} onPress={() => router.push('/legal')} />
        {u.role === 'admin' ? <><Divider /><ListItem icon="construct" title="Admin" onPress={() => router.push('/admin')} /></> : null}
      </Card>
      <Button title={t('signOut')} variant="ghost" icon="log-out-outline" onPress={() => signOut()} />
      <Txt size={11} muted center>Mishwar v1.0.0</Txt>
    </Screen>
  );
}
