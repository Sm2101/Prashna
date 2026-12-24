import { useCallback, useEffect, useState } from 'react';
import type { ThemeId } from '../types/exam';

const STORAGE_KEY = 'prashna_theme';

export interface ThemeSpec {
  id: ThemeId;
  label: string;
  shortLabel: string;
  description: string;
  tone: 'light' | 'dark';
  swatchBg: string;
  swatchAccent: string;
  swatchBorder: string;
}

export const THEME_ORDER: ThemeSpec[] = [
  {
    id: 'light',
    label: 'Light',
    shortLabel: 'Light',
    description: 'Crisp daylight study mode',
    tone: 'light',
    swatchBg: '#f8fafc',
    swatchAccent: '#1d4ed8',
    swatchBorder: '#cbd5e1',
  },
  {
    id: 'ocean',
    label: 'Arctic Ocean',
    shortLabel: 'Ocean',
    description: 'Cool slate-blue clarity',
    tone: 'light',
    swatchBg: '#eef5fa',
    swatchAccent: '#0369a1',
    swatchBorder: '#b7d4e6',
  },
  {
    id: 'lavender',
    label: 'Dusk Lavender',
    shortLabel: 'Lavender',
    description: 'Soft violet low-glare daylight',
    tone: 'light',
    swatchBg: '#f5f3fb',
    swatchAccent: '#6d28d9',
    swatchBorder: '#d2c7ec',
  },
  {
    id: 'sepia',
    label: 'Sepia Paper',
    shortLabel: 'Sepia',
    description: 'Warm paper low-blue-light mode',
    tone: 'light',
    swatchBg: '#f5efe2',
    swatchAccent: '#92400e',
    swatchBorder: '#d5c7af',
  },
  {
    id: 'dark',
    label: 'Slate Dark',
    shortLabel: 'Dark',
    description: 'Calm slate night mode',
    tone: 'dark',
    swatchBg: '#0b1120',
    swatchAccent: '#3b82f6',
    swatchBorder: '#24324d',
  },
  {
    id: 'forest',
    label: 'Pine Forest',
    shortLabel: 'Forest',
    description: 'Deep emerald-tinted night calm',
    tone: 'dark',
    swatchBg: '#0a1512',
    swatchAccent: '#10b981',
    swatchBorder: '#214037',
  },
  {
    id: 'carbon',
    label: 'Warm Carbon',
    shortLabel: 'Carbon',
    description: 'Charcoal & amber zero-blue night',
    tone: 'dark',
    swatchBg: '#141210',
    swatchAccent: '#f59e0b',
    swatchBorder: '#3b342d',
  },
  {
    id: 'midnight',
    label: 'Midnight OLED',
    shortLabel: 'Midnight',
    description: 'Deep obsidian indigo focus',
    tone: 'dark',
    swatchBg: '#050811',
    swatchAccent: '#818cf8',
    swatchBorder: '#1f2b47',
  },
];

const THEME_META_COLOR: Record<ThemeId, string> = {
  light: '#1D4ED8',
  ocean: '#0369A1',
  lavender: '#6D28D9',
  sepia: '#F5EFE2',
  dark: '#0B1120',
  forest: '#0A1512',
  carbon: '#141210',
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
    themes: THEME_ORDER,
  };
}
