/**
 * Small floating "Pro+" pill, bottom-right above the tab bar, visible on
 * every screen until SayRep Pro is unlocked. Tapping opens the paywall.
 */

import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useProStore } from '@/store/proStore';

export function ProBadge() {
  const pro = useProStore((s) => s.isPro);
  const open = useProStore((s) => s.openPaywall);
  if (pro) return null;

  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        open();
      }}
      hitSlop={8}
      accessibilityLabel="SayRep Pro"
      style={({ pressed }) => [styles.badge, pressed && { opacity: 0.85 }]}
    >
      <Text style={styles.text}>Pro+</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    right: 14,
    bottom: 108,
    backgroundColor: '#d9a827',
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 7,
    zIndex: 50,
    boxShadow: '0 3px 10px rgba(0,0,0,0.25)',
  },
  text: { color: '#15171a', fontSize: 13, fontWeight: '900', letterSpacing: 0.3 },
});
