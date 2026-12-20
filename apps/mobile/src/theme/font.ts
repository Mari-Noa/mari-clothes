import { Platform } from 'react-native';

// Web loads these from Google Fonts (public/index.html); phones fall back to the system fonts.
export const font = (web: string, fallback: 'serif' | 'sans') =>
  Platform.select({
    web: `"${web}", ${fallback === 'serif' ? 'Georgia, serif' : 'system-ui, sans-serif'}`,
    ios: fallback === 'serif' ? 'Georgia' : undefined,
    android: fallback === 'serif' ? 'serif' : undefined,
  });
