import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Path } from 'react-native-svg';
import { useI18n, useL } from '../lib/i18n';
import { Txt } from './ui';
import { DuskScene } from './DuskScene';
import { nativeDriver, useReducedMotion } from './motion';

/** First-launch story in three scenes. Shown once; "Skip" is always there. */
export function Welcome({ onDone }: { onDone: () => void }) {
  const { lang, isRTL, setLang } = useI18n();
  const L = useL();
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: nativeDriver }),
      Animated.timing(pulse, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: nativeDriver }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [reduced, pulse]);

  const slides = [
    { type: 'suv', kicker: L('أهلاً بمشوار', 'Welcome to Mishwar'), title: L('سيارة جارك،\nبسعر أحسن.', "Your neighbour's car,\nat a better price."), body: L('أجّر من ناس موثّقين بهوية ورخصة، وكل تقييم بالاتجاهين.', 'Rent from people verified by ID and licence, with ratings both ways.') },
    { type: 'sports', kicker: 'MISHWAR KEY', title: L('افتحها\nمن تلفونك.', 'Open it\nfrom your phone.'), body: L('بدون مواعيد تسليم مفاتيح: اضغط مطولاً وبتنفتح، وقت رحلتك بس.', 'No key handover: press and hold to open, only during your trip.') },
    { type: 'van', kicker: L('مساعد مشوار', 'Mishwar Assistant'), title: L('احكيله ميزانيتك،\nوهو بيخطط.', 'Tell it your budget,\nit plans the trip.'), body: L('بيقارن السيارات، بيحسبلك البنزين للعقبة ورم، وبيجهزلك الحجز بضغطة.', 'It compares cars, works out the fuel to Aqaba or Rum, and prepares the booking in one tap.') },
  ];
  const s = slides[i];
  const last = i === slides.length - 1;
  const go = (n: number) => {
    if (n >= slides.length) return onDone();
    Animated.timing(fade, { toValue: 0, duration: reduced ? 1 : 160, useNativeDriver: nativeDriver }).start(() => {
      setI(n);
      Animated.timing(fade, { toValue: 1, duration: reduced ? 1 : 320, easing: Easing.out(Easing.cubic), useNativeDriver: nativeDriver }).start();
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#070B12' }}>
      <View style={{ height: height * 0.58 }}>
        <DuskScene key={s.type} type={s.type} flip={isRTL} road={70} car={0.8} />
        {i === 1 ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', top: height * 0.12, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }}>
            <Svg width={150} height={150}><Circle cx={75} cy={75} r={70} stroke="#35D19A" strokeOpacity={0.35} strokeWidth={2} fill="none" /><Circle cx={75} cy={75} r={52} stroke="#35D19A" strokeWidth={5} fill="rgba(53,209,154,0.08)" /></Svg>
            <Ionicons name="lock-open" size={40} color="#35D19A" style={{ position: 'absolute' }} />
          </Animated.View>
        ) : null}
        {i === 2 ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: height * 0.1, left: 0, right: 0, alignItems: 'center' }}>
            <Svg width={260} height={120} viewBox="0 0 260 120">
              <Path d="M20 20 C80 20 60 90 130 70 C190 52 190 104 240 100" stroke="#F0BE4B" strokeWidth={3} strokeDasharray="8 8" fill="none" strokeLinecap="round" />
              <Circle cx={20} cy={20} r={7} fill="#fff" /><Circle cx={240} cy={100} r={9} fill="#F0BE4B" />
            </Svg>
          </View>
        ) : null}
        <LinearGradient colors={['rgba(7,11,18,0)', '#070B12']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 90 }} pointerEvents="none" />
        <SafeAreaView edges={['top']} style={{ position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, direction: isRTL ? 'rtl' : 'ltr' }}>
          <Txt size={22} weight="800" display color="#fff">{L('مشوار', 'Mishwar')}</Txt>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={() => setLang(lang === 'ar' ? 'en' : 'ar')} accessibilityRole="button" style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 20, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' }}>
              <Txt size={14} weight="700" color="#fff">{lang === 'ar' ? 'English' : 'عربي'}</Txt>
            </Pressable>
            {!last ? <Pressable onPress={onDone} accessibilityRole="button" style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 20, justifyContent: 'center' }}><Txt size={14} weight="600" color="rgba(255,255,255,0.8)">{L('تخطّي', 'Skip')}</Txt></Pressable> : null}
          </View>
        </SafeAreaView>
      </View>

      <SafeAreaView edges={['bottom']} style={{ flex: 1, paddingHorizontal: 24, paddingBottom: 12, justifyContent: 'space-between', direction: isRTL ? 'rtl' : 'ltr' }}>
        <Animated.View style={{ gap: 12, opacity: fade, transform: reduced ? [] : [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
          <Txt size={13} weight="700" color="#35D19A" style={{ letterSpacing: isRTL ? 0 : 1.5 }}>{s.kicker}</Txt>
          <Txt size={Math.min(36, height * 0.045)} weight="800" display color="#fff" accessibilityRole="header">{s.title}</Txt>
          <Txt size={16} color="rgba(255,255,255,0.72)">{s.body}</Txt>
        </Animated.View>
        <View style={{ gap: 18 }}>
          <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }} accessibilityLabel={`${i + 1} / ${slides.length}`}>
            {slides.map((_, n) => <View key={n} style={{ width: n === i ? 26 : 8, height: 8, borderRadius: 4, backgroundColor: n === i ? '#fff' : 'rgba(255,255,255,0.28)' }} />)}
          </View>
          <Pressable onPress={() => go(i + 1)} accessibilityRole="button"
            style={({ pressed }) => ({ minHeight: 58, borderRadius: 29, backgroundColor: '#fff', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
            <Txt size={17} weight="800" color="#070B12">{last ? L('يلا نبلش', "Let's go") : L('التالي', 'Next')}</Txt>
            <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={18} color="#070B12" />
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}
