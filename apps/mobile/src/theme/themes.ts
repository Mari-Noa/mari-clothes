// Every screen reads colours and fonts from here, so Cyber and Girly in Phase 3 are just new entries.
export type Theme = {
  name: string;
  colors: { background: string; surface: string; text: string; muted: string; accent: string; danger: string };
  radius: number;
  fontFamily?: string;
};

export const themes = {
  normal: {
    name: 'Normal',
    colors: {
      background: '#F7F7F8',
      surface: '#FFFFFF',
      text: '#1C1C1E',
      muted: '#6B6B70',
      accent: '#3B6FE0',
      danger: '#C62828',
    },
    radius: 12,
  },
} satisfies Record<string, Theme>;

export type ThemeName = keyof typeof themes;
