import { createContext, useContext, useState, type ReactNode } from 'react';

import { themes, type Theme, type ThemeName } from './themes';

export type PhotoMode = 'banner' | 'background';

type ThemeContextValue = {
  theme: Theme;
  themeName: ThemeName;
  setThemeName: (name: ThemeName) => void;
  photoMode: PhotoMode;
  setPhotoMode: (mode: PhotoMode) => void;
  vibeCards: boolean; // outfit cards dress for their vibe
  setVibeCards: (on: boolean) => void;
  backdrop: boolean; // the photo fills the screen behind see-through cards
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeName, setThemeName] = useState<ThemeName>('blush');
  const [photoMode, setPhotoMode] = useState<PhotoMode>('banner');
  const [vibeCards, setVibeCards] = useState(true);
  const base = themes[themeName];
  const backdrop = photoMode === 'background' && !!base.photo;
  // Over a photo, cards and the tab bar turn slightly see-through.
  const theme = backdrop ? { ...base, colors: { ...base.colors, surface: `${base.colors.surface}D9` } } : base;
  return (
    <ThemeContext.Provider
      value={{ theme, themeName, setThemeName, photoMode, setPhotoMode, vibeCards, setVibeCards, backdrop }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

/** Everything inside wears another theme, like an outfit card dressed for its vibe. */
export function ThemeOverride({ name, children }: { name: ThemeName; children: ReactNode }) {
  const outer = useTheme();
  return (
    <ThemeContext.Provider value={{ ...outer, theme: themes[name], backdrop: false }}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside <ThemeProvider>');
  return value;
}
