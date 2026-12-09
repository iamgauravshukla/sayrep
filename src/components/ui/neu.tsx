/**
 * Soft-UI building blocks. Every surface in the app goes through these so
 * the dual-shadow treatment stays consistent:
 *
 *   useNeu()    → palette + shadow tokens for the active scheme
 *   <NeuCard>   → raised panel (canvas-colored, dual soft shadows)
 *   <NeuWell>   → inset well for fields, chart areas, chips
 *   <NeuButton> → raised pressable that sinks (inset) while pressed
 */

import React, { useState } from 'react';
import {
  Pressable, StyleSheet, View,
  type PressableProps, type StyleProp, type ViewStyle,
} from 'react-native';
import { Colors, Neu } from '@/constants/theme';
import { useAppScheme } from '@/store/themeStore';

export function useNeu() {
  const scheme = useAppScheme();
  return { scheme, c: Colors[scheme], n: Neu[scheme] } as const;
}

interface SurfaceProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Smaller shadow spread, for compact elements. */
  small?: boolean;
}

export function NeuCard({ children, style, small }: SurfaceProps) {
  const { c, n } = useNeu();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.background, boxShadow: small ? n.raisedSmall : n.raised },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function NeuWell({ children, style }: SurfaceProps) {
  const { n } = useNeu();
  return (
    <View
      style={[styles.well, { backgroundColor: n.insetBg, boxShadow: n.inset }, style]}
    >
      {children}
    </View>
  );
}

interface NeuButtonProps extends Omit<PressableProps, 'style'> {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Filled accent (black-on-grey) instead of canvas-colored. */
  primary?: boolean;
}

export function NeuButton({ children, style, primary, ...press }: NeuButtonProps) {
  const { c, n } = useNeu();
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      {...press}
      onPressIn={(e) => { setPressed(true); press.onPressIn?.(e); }}
      onPressOut={(e) => { setPressed(false); press.onPressOut?.(e); }}
      style={[
        styles.button,
        primary
          ? { backgroundColor: c.accent, boxShadow: pressed ? undefined : n.raisedSmall }
          : pressed
            ? { backgroundColor: n.insetBg, boxShadow: n.inset }
            : { backgroundColor: c.background, boxShadow: n.raisedSmall },
        pressed && { transform: [{ scale: 0.985 }] },
        press.disabled && { opacity: 0.45 },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, padding: 16 },
  well: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  button: { borderRadius: 14, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
});
