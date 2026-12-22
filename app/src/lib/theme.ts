import { useColorScheme } from 'react-native';

const light = {
  bg: '#F6F5F1',
  card: '#FFFFFF',
  ink: '#0B1220',
  text: '#141A26',
  muted: '#6B7280',
  line: '#E7E4DC',
  primary: '#0E9F6E',
  primaryDark: '#087F57',
  primarySoft: '#E3F5EC',
  gold: '#C9A227',
  goldSoft: '#FBF3D9',
  danger: '#D92D20',
  dangerSoft: '#FDECEA',
  info: '#2563EB',
  chip: '#EFEDE6',
  hero1: '#0B1220',
  hero2: '#123A2E',
};

const dark: typeof light = {
  bg: '#0A0F1A',
  card: '#121A28',
  ink: '#F5F5F0',
  text: '#ECEDEE',
  muted: '#9AA3B2',
  line: '#1F2A3C',
  primary: '#19C08A',
  primaryDark: '#0E9F6E',
  primarySoft: '#0F2E25',
  gold: '#E3BF4A',
  goldSoft: '#2B2412',
  danger: '#F97066',
  dangerSoft: '#3A1513',
  info: '#60A5FA',
  chip: '#1A2436',
  hero1: '#05080F',
  hero2: '#0F3328',
};

export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);

export const radius = { sm: 10, md: 14, lg: 20, xl: 28 };
export const space = (n: number) => n * 4;

// Gradient used for car cards without photos, picked from the car type
export const typeGradient: Record<string, [string, string]> = {
  economy: ['#0E9F6E', '#0B5D46'],
  sedan: ['#1F3A5F', '#0B1220'],
  suv: ['#7C5C2E', '#2B1E0C'],
  luxury: ['#1A1A1A', '#4A3B12'],
  van: ['#3B4A6B', '#101828'],
  pickup: ['#5B4636', '#1C140E'],
  electric: ['#0EA5A4', '#0B3B4A'],
  sports: ['#B42318', '#3A0A06'],
};
