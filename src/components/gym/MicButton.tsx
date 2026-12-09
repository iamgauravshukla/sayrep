/**
 * The hold-to-talk mic button — soft-UI centerpiece of the Log screen.
 *
 * A raised neumorphic disc (no gradients, no emoji): the mic glyph is drawn
 * from plain Views so it stays crisp and tintable. States:
 *  - ready: slow breathing, charcoal glyph
 *  - listening: glyph turns red, two soft pulse rings expand
 *  - transcribing: spinner
 *  - no-model/loading: dimmed
 *
 * Interaction: press starts listening immediately. A quick tap (<400 ms)
 * keeps listening until tapped again; a long hold stops when released.
 */

import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { EngineState } from '@/store/workoutStore';
import { useNeu } from '@/components/ui/neu';

const HOLD_THRESHOLD_MS = 400;
const SIZE = 148;

/** A cute microphone drawn from Views: capsule, cradle, stem and foot. */
function MicGlyph({ color, grill }: { color: string; grill: string }) {
  return (
    <View style={glyph.wrap}>
      <View style={[glyph.capsule, { backgroundColor: color }]}>
        <View style={[glyph.slot, { backgroundColor: grill }]} />
        <View style={[glyph.slot, { backgroundColor: grill }]} />
        <View style={[glyph.slot, { backgroundColor: grill }]} />
      </View>
      <View style={[glyph.cradle, { borderColor: color }]} />
      <View style={[glyph.stem, { backgroundColor: color }]} />
      <View style={[glyph.foot, { backgroundColor: color }]} />
    </View>
  );
}

const glyph = StyleSheet.create({
  wrap: { alignItems: 'center', height: 58, justifyContent: 'flex-start' },
  capsule: {
    width: 22, height: 34, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center', gap: 3.5,
    zIndex: 1,
  },
  slot: { width: 10, height: 2, borderRadius: 1 },
  cradle: {
    position: 'absolute', top: 14,
    width: 36, height: 30,
    borderWidth: 3,
    borderTopWidth: 0,
    borderBottomLeftRadius: 18, borderBottomRightRadius: 18,
    borderTopLeftRadius: 2, borderTopRightRadius: 2,
  },
  stem: { width: 3, height: 8, borderRadius: 1.5, marginTop: 2 },
  foot: { width: 16, height: 3, borderRadius: 1.5, marginTop: 1 },
});

function PulseRing({ delay, active, color }: { delay: number; active: boolean; color: string }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    if (active) {
      progress.value = 0;
      progress.value = withDelay(
        delay,
        withRepeat(
          withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }),
          -1,
        ),
      );
    } else {
      cancelAnimation(progress);
      progress.value = withTiming(0, { duration: 200 });
    }
  }, [active, delay, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: active ? 0.4 * (1 - progress.value) : 0,
    transform: [{ scale: 1 + progress.value * 0.85 }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.ring, { borderColor: color }, style]}
    />
  );
}

interface Props {
  engineState: EngineState;
  onStart: () => void;
  onStop: () => void;
}

export function MicButton({ engineState, onStart, onStop }: Props) {
  const { c, n } = useNeu();
  const pressStartedAt = useRef(0);
  const listening = engineState === 'listening';
  const transcribing = engineState === 'transcribing';
  const disabled = engineState === 'no-model' || engineState === 'loading';

  const breath = useSharedValue(1);
  const pressScale = useSharedValue(1);

  // Idle breathing loop; stops while listening (rings take over).
  useEffect(() => {
    if (engineState === 'ready') {
      breath.value = withRepeat(
        withSequence(
          withTiming(1.035, { duration: 1500, easing: Easing.inOut(Easing.sin) }),
          withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
      );
    } else {
      cancelAnimation(breath);
      breath.value = withTiming(1, { duration: 200 });
    }
  }, [engineState, breath]);

  const buttonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: breath.value * pressScale.value }],
  }));

  const handlePressIn = () => {
    if (disabled || transcribing) return;
    pressScale.value = withSpring(0.94, { damping: 14, stiffness: 220 });
    if (listening) return; // tap-to-stop resolved on press out
    pressStartedAt.current = Date.now();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onStart();
  };

  const handlePressOut = () => {
    pressScale.value = withSpring(1, { damping: 12, stiffness: 180 });
    if (disabled || transcribing) return;
    const heldMs = Date.now() - pressStartedAt.current;
    if (listening && pressStartedAt.current === 0) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onStop();
      return;
    }
    if (heldMs >= HOLD_THRESHOLD_MS) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onStop();
    }
    pressStartedAt.current = 0;
  };

  const glyphColor = disabled
    ? c.textSecondary
    : listening
      ? c.danger
      : c.accent;

  const label =
    engineState === 'no-model' ? 'No voice pack' :
    engineState === 'loading' ? 'Loading…' :
    listening ? 'Listening' :
    transcribing ? 'Transcribing' : 'Hold & speak';

  return (
    <View style={styles.wrap}>
      <View style={styles.stage}>
        <PulseRing delay={0} active={listening} color={c.danger} />
        <PulseRing delay={800} active={listening} color={c.danger} />
        <Animated.View style={[styles.disc, { boxShadow: n.raised }, buttonStyle]}>
          <Pressable
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            disabled={transcribing}
            accessibilityRole="button"
            accessibilityLabel="Log a set by voice"
            style={[styles.button, { backgroundColor: c.background }]}
          >
            {transcribing ? (
              <ActivityIndicator color={c.text} size="large" />
            ) : (
              <MicGlyph color={glyphColor} grill={c.background} />
            )}
            <Text
              style={[
                styles.label,
                { color: listening ? c.danger : c.textSecondary },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Bottom padding keeps the button clear of the floating tab bar.
  wrap: { alignItems: 'center', paddingTop: 8, paddingBottom: 100 },
  stage: {
    width: SIZE + 40,
    height: SIZE + 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 2,
  },
  disc: { borderRadius: SIZE / 2 },
  button: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontWeight: '500', marginTop: 6, fontSize: 14, letterSpacing: 0.2 },
});
