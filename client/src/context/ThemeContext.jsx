import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export const ACCENT_THEMES = [
  { id: 'violet', label: 'Violet', color: '#766cf2', hover: '#8980ff', rgb: '118, 108, 242' },
  { id: 'blue', label: 'Blue', color: '#3488f5', hover: '#5aa0ff', rgb: '52, 136, 245' },
  { id: 'teal', label: 'Teal', color: '#0f9f92', hover: '#21b8a8', rgb: '15, 159, 146' },
  { id: 'rose', label: 'Rose', color: '#d94f91', hover: '#ec70aa', rgb: '217, 79, 145' },
];

const STORAGE_KEYS = {
  mode: 'careerpilot-theme-mode',
  accent: 'careerpilot-theme-accent',
};

const DEFAULT_ACCENT = ACCENT_THEMES[0].id;
const ThemeContext = createContext(null);

function getStoredPreferences() {
  const mode = localStorage.getItem(STORAGE_KEYS.mode);
  const accent = localStorage.getItem(STORAGE_KEYS.accent);

  return {
    mode: mode === 'light' ? 'light' : 'dark',
    accent: ACCENT_THEMES.some((theme) => theme.id === accent) ? accent : DEFAULT_ACCENT,
  };
}

export function ThemeProvider({ children }) {
  const [preferences, setPreferences] = useState(getStoredPreferences);

  useEffect(() => {
    const root = document.documentElement;
    const accent = ACCENT_THEMES.find((theme) => theme.id === preferences.accent);

    root.dataset.theme = preferences.mode;
    root.style.setProperty('--accent', accent.color);
    root.style.setProperty('--accent-hover', accent.hover);
    root.style.setProperty('--accent-rgb', accent.rgb);
    localStorage.setItem(STORAGE_KEYS.mode, preferences.mode);
    localStorage.setItem(STORAGE_KEYS.accent, preferences.accent);
  }, [preferences]);

  const toggleMode = useCallback(() => {
    setPreferences((current) => ({
      ...current,
      mode: current.mode === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const setAccent = useCallback((accent) => {
    if (!ACCENT_THEMES.some((theme) => theme.id === accent)) {
      return;
    }

    setPreferences((current) => ({ ...current, accent }));
  }, []);

  const value = useMemo(() => ({
    ...preferences,
    toggleMode,
    setAccent,
  }), [preferences, toggleMode, setAccent]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
