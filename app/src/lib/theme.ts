import { useColorScheme } from 'react-native';

/*
 * "Dusk drive": warm paper by day, deep night by dark mode, one emerald for actions, gold for reputation.
 * The hero scenes stay dark in both modes, so their colours live in `night` instead of the palettes.
 */
const light = {
  bg: '#F5F3EE',
  card: '#FFFFFF',
  ink: '#0A0E14',
  text: '#12161D',
  muted: '#5E6572',
  line: '#E5E1D8',
  primary: '#077A56',
  primaryDark: '#055C41',
  primarySoft: '#DDF2E8',
  onPrimary: '#FFFFFF',
  gold: '#8A6610',
  star: '#D99A17',
  goldSoft: '#FAF0D2',
  danger: '#C4281C',
  dangerSoft: '#FCEAE7',
  info: '#1D5BD6',
  chip: '#EBE8E0',
  hero1: '#070B12',
  hero2: '#10382D',
  shadow: 'rgba(40,32,18,0.10)',
};

const dark: typeof light = {
  bg: '#07090D',
  card: '#10141B',
  ink: '#F4F2EC',
  text: '#ECEDEE',
  muted: '#9BA3B0',
  line: '#202733',
  primary: '#35D19A',
  primaryDark: '#1FA877',
  primarySoft: '#0D2B22',
  onPrimary: '#04150E',
  gold: '#E9C35A',
  star: '#F0BE4B',
  goldSoft: '#2A2210',
  danger: '#FF8A7E',
  dangerSoft: '#371614',
  info: '#7DB0FF',
  chip: '#1A202B',
  hero1: '#05070B',
  hero2: '#0C2D24',
  shadow: 'rgba(0,0,0,0.5)',
};

export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);
export const useIsDark = () => useColorScheme() === 'dark';

/** Colours for the always-dark scenes: hero, featured cards, booking bar, tab bar. */
export const night = {
  base: '#070B12', raised: '#121823', line: 'rgba(255,255,255,0.14)', glass: 'rgba(255,255,255,0.10)',
  text: '#FFFFFF', muted: 'rgba(255,255,255,0.74)', mint: '#5FE3B2', amber: '#FFB46B',
};

export const radius = { sm: 12, md: 16, lg: 24, xl: 32, pill: 999 };
export const space = (n: number) => n * 4;

type Weight = '400' | '500' | '600' | '700' | '800';
/** Each weight is its own font file, so weight is chosen by family name (Android fakes bold otherwise). */
export function fontFor(weight: Weight = '400', display = weight === '800') {
  if (display) return weight === '800' ? 'Alexandria_700Bold' : 'Alexandria_600SemiBold';
  return { '400': 'IBMPlexSansArabic_400Regular', '500': 'IBMPlexSansArabic_500Medium', '600': 'IBMPlexSansArabic_600SemiBold', '700': 'IBMPlexSansArabic_700Bold', '800': 'IBMPlexSansArabic_700Bold' }[weight];
}

/** Backdrop behind the drawn car when a listing has no photo, picked from the car type. */
export const typeGradient: Record<string, [string, string, string]> = {
  economy: ['#0B2B26', '#1B6B57', '#E9B872'],
  sedan: ['#0C1730', '#33508A', '#E7A27C'],
  suv: ['#22170E', '#8A5A2B', '#F2C27E'],
  luxury: ['#0B0B0D', '#3A3122', '#D8B25C'],
  van: ['#131A2B', '#4C5F8C', '#D9C4B0'],
  pickup: ['#1E130D', '#7A4B32', '#EDB27A'],
  electric: ['#06242C', '#0E7C86', '#A9E9D0'],
  sports: ['#1F0708', '#9A2A21', '#FFB067'],
};
