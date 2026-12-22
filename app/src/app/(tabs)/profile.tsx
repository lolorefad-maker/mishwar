import React from 'react';
import { Linking, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme, radius } from '../../lib/theme';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Screen, Txt, Row, Card, Button, Stars, Badges, ListItem, Divider, H1 } from '../../components/ui';

export default function Profile() {
  const c = useTheme();
  const { t, lang, setLang } = useI18n();
  const { me, signOut } = useAuth();

  if (!me) {
    return (
      <Screen>
        <H1>{t('profile')}</H1>
        <Card><Txt>{t('tagline')}</Txt><Button title={t('signIn')} onPress={() => router.push('/auth')} /></Card>
        <Card>
          <ListItem icon="language" title={t('language')} onPress={() => setLang(lang === 'ar' ? 'en' : 'ar')} />
          <Divider />
          <ListItem icon="document-text-outline" title={t('terms')} onPress={() => router.push('/legal')} />
        </Card>
      </Screen>
    );
  }
  const u = me.user;
  const kyc = { verified: t('verified'), pending: t('pending'), none: t('notVerified'), rejected: t('notVerified') }[u.kycStatus];
  return (
    <Screen>
      <LinearGradient colors={[c.hero1, c.hero2]} style={{ borderRadius: radius.xl, padding: 18, gap: 10 }}>
        <Row>
          <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}><Txt size={24} weight="800" color="#fff">{u.name[0]}</Txt></View>
          <View style={{ flex: 1 }}>
            <Txt size={20} weight="800" color="#fff">{u.name}</Txt>
            <Txt size={13} color="rgba(255,255,255,0.75)">{u.email}</Txt>
          </View>
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row style={{ gap: 14 }}>
            <View><Txt size={11} color="rgba(255,255,255,0.7)">{t('asHost')}</Txt><Stars value={me.asHost.avg} count={me.asHost.count} /></View>
            <View><Txt size={11} color="rgba(255,255,255,0.7)">{t('asRenter')}</Txt><Stars value={me.asGuest.avg} count={me.asGuest.count} /></View>
          </Row>
          <View style={{ backgroundColor: c.gold, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}><Txt weight="800" color="#fff" size={13}>⭐ {u.points} {t('points')}</Txt></View>
        </Row>
        <Badges list={me.badges} />
        <Txt size={13} weight="700" color="#fff" accessibilityRole="link" onPress={() => router.push(`/user/${u.id}`)}>{lang === 'ar' ? 'ملفي العام والرد على التقييمات' : 'My public profile and review replies'}</Txt>
      </LinearGradient>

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
      <Txt size={11} muted center>Mishwar v1.0.0 · 🇯🇴</Txt>
    </Screen>
  );
}
