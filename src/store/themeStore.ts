/**
 * App-wide appearance override: follow the system, or force light/dark.
 * Persisted in SQLite settings under 'ui.themeMode'.
 */

import { create } from 'zustand';
import { useColorScheme } from 'react-native';
import { getSetting, setSetting } from '@/lib/db/database';

export type ThemeMode = 'system' | 'light' | 'dark';

interface ThemeState {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

const load = (): ThemeMode => {
  const v = getSetting('ui.themeMode');
  return v === 'light' || v === 'dark' ? v : 'system';
};

export const useThemeStore = create<ThemeState>((set) => ({
  mode: load(),
  setMode: (mode) => {
    setSetting('ui.themeMode', mode);
    set({ mode });
  },
}));

/** The scheme the app should render with, after applying the override. */
export function useAppScheme(): 'light' | 'dark' {
  const system = useColorScheme();
  const mode = useThemeStore((s) => s.mode);
  if (mode === 'system') return system === 'dark' ? 'dark' : 'light';
  return mode;
}
