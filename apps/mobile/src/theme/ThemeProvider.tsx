import { createContext, useContext, useState, type ReactNode } from 'react';

import { themes, type Theme, type ThemeName } from './themes';

type ThemeContextValue = { theme: Theme; themeName: ThemeName; setThemeName: (name: ThemeName) => void };

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeName, setThemeName] = useState<ThemeName>('normal');
  return (
    <ThemeContext.Provider value={{ theme: themes[themeName], themeName, setThemeName }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside <ThemeProvider>');
  return value;
}
