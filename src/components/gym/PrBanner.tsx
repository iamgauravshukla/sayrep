/**
 * "New PR!" banner — pops in after a record-breaking save and
 * dismisses itself (or on tap).
 */

import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeOut, ZoomIn } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import type { PrEvent } from '@/store/workoutStore';
import { useNeu } from '@/components/ui/neu';
import { IconTrophy } from '@/components/ui/icons';

interface Props {
  pr: PrEvent;
  onDismiss: () => void;
}

export function PrBanner({ pr, onDismiss }: Props) {
  const { c, n } = useNeu();
  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const t = setTimeout(onDismiss, 5000);
    return () => clearTimeout(t);
  }, [pr, onDismiss]);

  const value = Math.round(pr.valueKg * 10) / 10;
  const detail =
    pr.kind === 'weight'
      ? `${value} kg — heaviest ever`
      : `est. 1RM now ${value} kg`;

  return (
    <Animated.View entering={ZoomIn.springify().damping(14)} exiting={FadeOut.duration(200)}>
      <Pressable
        onPress={onDismiss}
        style={[
          styles.banner,
          { backgroundColor: c.background, boxShadow: n.raised, borderColor: c.gold },
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <IconTrophy size={17} color={c.gold} />
          <Text style={[styles.big, { color: c.gold }]}>New PR — {pr.exerciseName}</Text>
        </View>
        <Text style={[styles.sub, { color: c.textSecondary }]}>{detail}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: 16, marginTop: 8, borderRadius: 16, padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  big: { fontWeight: '800', fontSize: 16, letterSpacing: 0.2 },
  sub: { fontWeight: '500', fontSize: 13, marginTop: 2 },
});
