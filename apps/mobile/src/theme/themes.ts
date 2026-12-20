import type { ImageSourcePropType, ViewStyle } from 'react-native';

import { font } from './font';
import { moreThemes } from './moreThemes';

// Every screen reads colours and fonts from here. The names match the API's theme choices.
export type Theme = {
  name: string;
  colors: {
    background: string;
    surface: string;
    text: string;
    muted: string;
    accent: string; // main buttons and the selected chip
    onAccent: string; // text on top of the accent
    soft: string; // tinted panels, hover and selected backgrounds
    danger: string;
    tiles: string[]; // pastel backgrounds behind photos and sections
  };
  radius: number;
  fonts: { display?: string; body?: string };
  // The extras below make a whole look, not just colours. All optional.
  card?: ViewStyle; // borders and shadows on cards
  buttonRadius?: number; // 999 (pills) when not set
  upperLabels?: boolean; // small labels in CAPITALS
  upperButtons?: boolean;
  dark?: boolean; // light status bar text
  photo?: ImageSourcePropType; // the home banner, or the backdrop behind every screen
  photoSide?: boolean; // banner photo on the right half instead of under the title
};

const baseThemes = {
  blush: {
    name: 'Blush',
    colors: {
      background: '#FBF5F2',
      surface: '#FFFFFF',
      text: '#3B2A2E',
      muted: '#7E676C',
      accent: '#3B2A2E',
      onAccent: '#FFFFFF',
      soft: '#F6DADD',
      danger: '#B3261E',
      tiles: ['#F6DADD', '#EFE3D6', '#F3E7EA', '#E9DDE4', '#F7E6DC', '#EEDFE2'],
    },
    radius: 22,
    fonts: { display: font('Playfair Display', 'serif'), body: font('DM Sans', 'sans') },
  },
  sage: {
    name: 'Sage',
    colors: {
      background: '#F3F2EC',
      surface: '#FFFFFF',
      text: '#26322B',
      muted: '#5F6B62',
      accent: '#3E5544',
      onAccent: '#FFFFFF',
      soft: '#DDE6DA',
      danger: '#B3261E',
      tiles: ['#DDE6DA', '#ECE6D9', '#E3E8E0', '#E8E2D4', '#DCE3E3', '#EAE7DD'],
    },
    radius: 18,
    fonts: { display: font('DM Serif Display', 'serif'), body: font('Inter', 'sans') },
  },
  lavender: {
    name: 'Lavender',
    colors: {
      background: '#F6F3FB',
      surface: '#FFFFFF',
      text: '#2F2843',
      muted: '#6B6385',
      accent: '#5E4BAA',
      onAccent: '#FFFFFF',
      soft: '#E6DEFA',
      danger: '#B3261E',
      tiles: ['#E6DEFA', '#FBE3EC', '#E0ECFA', '#F1E4F7', '#FFF0DC', '#E3F3EE'],
    },
    radius: 26,
    fonts: { display: font('Fredoka', 'sans'), body: font('Nunito', 'sans') },
  },
  latte: {
    name: 'Latte',
    colors: {
      background: '#F5F0E8',
      surface: '#FBF8F3',
      text: '#2B2420',
      muted: '#6E645B',
      accent: '#2B2420',
      onAccent: '#F5F0E8',
      soft: '#E9DFD2',
      danger: '#A3261E',
      tiles: ['#E9DFD2', '#EFE9E1', '#E2D6C8', '#F1EAE0', '#E6DCCF', '#ECE3D8'],
    },
    radius: 14,
    fonts: { display: font('Instrument Serif', 'serif'), body: font('Manrope', 'sans') },
  },
} satisfies Record<string, Theme>;

export type ThemeName = keyof typeof baseThemes | keyof typeof moreThemes;

export const themes: Record<ThemeName, Theme> = { ...baseThemes, ...moreThemes };
