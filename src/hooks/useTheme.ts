import { useCallback, useEffect, useState } from 'react';
import type { ThemeId } from '../types/exam';

const STORAGE_KEY = 'prashna_theme';

export const THEME_ORDER: { id: ThemeId; label: string; shortLabel: string; description: string }[] = [
  { id: 'light', label: 'Light', shortLabel: 'Light', description: 'Crisp daylight study mode' },
  { id: 'dark', label: 'Dark', shortLabel: 'Dark', description: 'Calm slate night mode' },
  { id: 'sepia', label: 'Sepia Paper', shortLabel: 'Sepia', description: 'Warm paper low-blue-light mode' },
  { id: 'midnight', label: 'Midnight', shortLabel: 'Midnight', description: 'Deep OLED focus mode' },
];

const THEME_META_COLOR: Record<ThemeId, string> = {
  light: '#1D4ED8',
  dark: '#0F172A',
  sepia: '#F6F1E7',
  midnight: '#050811',
};

function readInitialTheme(): ThemeId {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY) as ThemeId | null;
    if (saved && THEME_ORDER.some((t) => t.id === saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

export function applyThemeToDocument(theme: ThemeId) {
  if (typeof document === 'undefined') return;
  if (theme === 'light') {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.setAttribute('data-theme', theme);
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', THEME_META_COLOR[theme]);
  }
}

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeId>(readInitialTheme);

  useEffect(() => {
    applyThemeToDocument(theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const cycleTheme = useCallback(() => {
    setThemeState((prev) => {
      const idx = THEME_ORDER.findIndex((t) => t.id === prev);
      const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
      return next.id;
    });
  }, []);

  const currentSpec = THEME_ORDER.find((t) => t.id === theme) ?? THEME_ORDER[0];
  const nextIndex = (THEME_ORDER.findIndex((t) => t.id === theme) + 1) % THEME_ORDER.length;
  const nextSpec = THEME_ORDER[nextIndex];

  return {
    theme,
    currentSpec,
    nextSpec,
    setTheme: setThemeState,
    cycleTheme,
  };
}
