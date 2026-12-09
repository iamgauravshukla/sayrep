/**
 * Rest timer bar — starts automatically after a set is saved (spec).
 * Counts down, buzzes at zero, dismissible with a tap.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { RestTimer } from '@/store/workoutStore';
import { useNeu } from '@/components/ui/neu';

interface Props {
  timer: RestTimer;
  onDismiss: () => void;
}

export function RestTimerBar({ timer, onDismiss }: Props) {
  const { c, n } = useNeu();
  const [remaining, setRemaining] = useState(
     
    () => Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000)),
  );
  const buzzed = useRef(false);

  useEffect(() => {
    buzzed.current = false;
    const iv = setInterval(() => {
      const left = Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0 && !buzzed.current) {
        buzzed.current = true;
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }, 250);
    return () => clearInterval(iv);
  }, [timer]);

  const mm = Math.floor(remaining / 60);
  const ss = String(remaining % 60).padStart(2, '0');
  const fraction = timer.durationSec > 0 ? remaining / timer.durationSec : 0;
  const done = remaining === 0;

  return (
    <Pressable
      onPress={onDismiss}
      style={[
        styles.bar,
        done
          ? { backgroundColor: c.accent, boxShadow: n.raisedSmall }
          : { backgroundColor: n.insetBg, boxShadow: n.inset },
      ]}
    >
      {!done && (
        <View
          style={[styles.fill, { width: `${fraction * 100}%`, backgroundColor: c.accent }]}
        />
      )}
      <Text
        style={[
          styles.text,
          { color: done ? c.onAccent : c.text },
        ]}
      >
        {done ? 'Rest over — go!  (tap to dismiss)' : `Rest ${mm}:${ss}`}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    marginHorizontal: 16,
    marginTop: 8,
    height: 44,
    borderRadius: 14,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  fill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    opacity: 0.14,
  },
  text: { fontWeight: '600', textAlign: 'center', letterSpacing: 0.3 },
});
