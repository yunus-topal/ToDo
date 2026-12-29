import { useColorScheme } from 'react-native';

import type { LabelColor } from '../domain/labels';

export const light = {
  background: '#F6F6F3',
  card: '#FFFFFF',
  reachedCard: '#E3F1E8',
  text: '#1C1D1A',
  muted: '#676A62',
  border: '#DEDFD8',
  accent: '#22694A',
  onAccent: '#FFFFFF',
  track: '#E6E8E1',
  danger: '#B3372A',
} as const;

export type Theme = Record<keyof typeof light, `#${string}`>;

export const dark: Theme = {
  background: '#131512',
  card: '#1D201C',
  reachedCard: '#1B3527',
  text: '#ECEEE8',
  muted: '#A0A59A',
  border: '#31352F',
  accent: '#7CCBA2',
  onAccent: '#0C2418',
  track: '#2C302A',
  danger: '#F0897C',
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

const lightLabels: Record<LabelColor, string> = {
  blue: '#257DE0',
  orange: '#F47230',
  aqua: '#00B894',
  yellow: '#F2A600',
  pink: '#EE7FAC',
  green: '#008A17',
  violet: '#6A4CE2',
  red: '#EC4647',
};

const darkLabels: Record<LabelColor, string> = {
  blue: '#338CED',
  orange: '#E76624',
  aqua: '#00A888',
  yellow: '#D28E05',
  pink: '#E24D8B',
  green: '#0AAC23',
  violet: '#9887EF',
  red: '#EB6263',
};

export function useLabelPalette(): Record<LabelColor, string> {
  return useColorScheme() === 'dark' ? darkLabels : lightLabels;
}
