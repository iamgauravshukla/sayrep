/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

/**
 * Neumorphic grey/black palette. Surfaces share the canvas color and get
 * their depth from the dual soft shadows in `Neu`, not from fill contrast.
 */
export const Colors = {
  light: {
    text: '#1b1d20',
    background: '#e3e6eb',
    backgroundElement: '#e3e6eb',
    backgroundSelected: '#d7dbe1',
    textSecondary: '#70757c',
    accent: '#1b1d20',
    onAccent: '#f4f5f6',
    success: '#1f9d55',
    danger: '#d64545',
    gold: '#c9971c',
  },
  dark: {
    text: '#eef0f2',
    background: '#17191c',
    backgroundElement: '#17191c',
    backgroundSelected: '#23262b',
    textSecondary: '#90959c',
    accent: '#eef0f2',
    onAccent: '#17191c',
    success: '#3dba72',
    danger: '#e46a6a',
    gold: '#d9a827',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/**
 * Soft-UI depth tokens. `raised`/`raisedSmall` are multi-shadow boxShadow
 * strings (light from top-left, dark from bottom-right); `inset` is the
 * pressed-in variant for fields and wells.
 */
export const Neu = {
  light: {
    raised: '-6px -6px 14px rgba(255,255,255,0.95), 7px 7px 16px rgba(165,172,182,0.55)',
    raisedSmall: '-3px -3px 7px rgba(255,255,255,0.9), 4px 4px 8px rgba(165,172,182,0.5)',
    inset: 'inset 3px 3px 7px rgba(165,172,182,0.55), inset -3px -3px 7px rgba(255,255,255,0.9)',
    insetBg: '#dde0e6',
    hairline: 'rgba(27,29,32,0.06)',
  },
  dark: {
    raised: '-5px -5px 12px rgba(44,48,54,0.85), 7px 7px 16px rgba(0,0,0,0.65)',
    raisedSmall: '-3px -3px 6px rgba(44,48,54,0.8), 4px 4px 8px rgba(0,0,0,0.6)',
    inset: 'inset 3px 3px 7px rgba(0,0,0,0.6), inset -3px -3px 7px rgba(44,48,54,0.7)',
    insetBg: '#131518',
    hairline: 'rgba(238,240,242,0.06)',
  },
} as const;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
