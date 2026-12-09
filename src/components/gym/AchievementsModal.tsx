/**
 * Achievements — animated tier progress (Bronze → Elite), opened from the
 * level row on the You tab. Medal pops in, points count up, the progress
 * bar fills, and the tier ladder staggers in. "Share" renders a branded
 * card (fixed ink/gold colors, not the app theme) via react-native-view-shot.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue,
  withDelay, withTiming, ZoomIn,
} from 'react-native-reanimated';
import ViewShot from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { alertDialog } from '@/components/ui/AppDialog';
import { LogoMark, TAGLINE } from '@/components/ui/Logo';
import { IconFlame, TierIcon } from '@/components/ui/icons';
import { useNeu } from '@/components/ui/neu';
import { LEVELS, levelForPoints } from '@/lib/fitness/strength';

const INK = '#15171a';
const PAPER = '#f2f3f5';
const GOLD = '#d9a827';
const MUTED = '#9aa0a8';

/** Counts 0 → target over `duration` ms, restarting when target changes. */
function useCountUp(target: number, duration = 900, delay = 250) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let raf = 0;
    let start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) * (1 - t) * (1 - t); // ease-out cubic
      setValue(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    const timer = setTimeout(() => { raf = requestAnimationFrame(tick); }, delay);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); };
  }, [target, duration, delay]);
  return value;
}

function ProgressBar({
  progress, trackColor, trackShadow, delay = 600,
}: {
  progress: number; trackColor: string; trackShadow: string; delay?: number;
}) {
  const [trackW, setTrackW] = useState(0);
  const fill = useSharedValue(0);
  useEffect(() => {
    if (trackW > 0) {
      fill.value = withDelay(
        delay,
        withTiming(trackW * progress, { duration: 900, easing: Easing.out(Easing.cubic) }),
      );
    }
  }, [trackW, progress, delay, fill]);
  const fillStyle = useAnimatedStyle(() => ({ width: fill.value }));
  return (
    <View
      style={[styles.track, { backgroundColor: trackColor, boxShadow: trackShadow }]}
      onLayout={(e) => setTrackW(e.nativeEvent.layout.width)}
    >
      <Animated.View style={[styles.fill, fillStyle]} />
    </View>
  );
}

export function AchievementsModal({
  visible, onClose, points, streak,
}: {
  visible: boolean;
  onClose: () => void;
  points: number;
  streak: number;
}) {
  const { c, n } = useNeu();
  const lvl = levelForPoints(points);
  const shown = useCountUp(visible ? points : 0);
  const [shareOpen, setShareOpen] = useState(false);
  const shotRef = useRef<React.ComponentRef<typeof ViewShot>>(null);

  const share = async () => {
    try {
      const uri = await shotRef.current?.capture?.();
      if (!uri) return;
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your tier' });
    } catch (e) {
      await alertDialog('Share failed', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.screen, { backgroundColor: c.background }]}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: c.text }]}>Achievements</Text>
          <Pressable
            onPress={onClose}
            hitSlop={10}
            style={[styles.closeBtn, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}
          >
            <Text style={{ color: c.textSecondary, fontSize: 16, fontWeight: '800' }}>✕</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {/* Hero medal */}
          <Animated.View
            entering={ZoomIn.springify().damping(11).delay(120)}
            style={styles.medal}
          >
            <TierIcon tier={lvl.current.name} size={84} />
          </Animated.View>
          <Animated.Text entering={FadeIn.delay(300)} style={[styles.tierName, { color: c.text }]}>
            {lvl.current.name}
          </Animated.Text>
          <Animated.Text entering={FadeIn.delay(380)} style={[styles.points, { color: c.gold }]}>
            {shown.toLocaleString()} pts
          </Animated.Text>

          <Animated.View entering={FadeIn.delay(450)} style={styles.heroBar}>
            <ProgressBar progress={lvl.progress} trackColor={n.insetBg} trackShadow={n.inset} />
            <Text style={[styles.toNext, { color: c.textSecondary }]}>
              {lvl.next
                ? `${(lvl.next.min - points).toLocaleString()} pts to ${lvl.next.name}`
                : 'Top of the ladder — Elite!'}
            </Text>
          </Animated.View>

          {/* Tier ladder */}
          <View style={[styles.ladder, { backgroundColor: c.background, boxShadow: n.raised }]}>
            {LEVELS.map((t, i) => {
              const achieved = points >= t.min;
              const isCurrent = t.name === lvl.current.name;
              return (
                <Animated.View
                  key={t.name}
                  entering={FadeInDown.delay(550 + i * 90)}
                  style={[
                    styles.tierRow,
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: n.insetBg },
                    !achieved && { opacity: 0.45 },
                  ]}
                >
                  <View style={styles.tierIcon}>
                    <TierIcon tier={t.name} size={26} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.tierRowName, { color: c.text }, isCurrent && { color: c.gold }]}>
                      {t.name}{isCurrent ? ' · you' : ''}
                    </Text>
                    <Text style={[styles.tierRowMin, { color: c.textSecondary }]}>
                      {t.min === 0 ? 'Start here' : `${t.min.toLocaleString()} pts`}
                    </Text>
                  </View>
                  <Text style={[styles.tierCheck, { color: achieved ? c.gold : c.textSecondary }]}>
                    {achieved ? '✓' : ''}
                  </Text>
                </Animated.View>
              );
            })}
          </View>

          <Animated.Text
            entering={FadeIn.delay(1100)}
            style={[styles.hint, { color: c.textSecondary }]}
          >
            Earn points with daily gym check-ins — streaks pay more.
          </Animated.Text>

          <Pressable
            onPress={() => setShareOpen(true)}
            style={[styles.shareBtn, { backgroundColor: c.accent, boxShadow: n.raisedSmall }]}
          >
            <Text style={{ color: c.onAccent, fontWeight: '700', fontSize: 16 }}>
              Share my tier
            </Text>
          </Pressable>
        </ScrollView>

        {/* Share overlay (inline — a sibling Modal can't present over this one) */}
        {shareOpen && (
          <View style={styles.backdrop}>
            <ViewShot ref={shotRef} options={{ format: 'png', quality: 1 }} style={styles.shot}>
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.brandRow}>
                    <LogoMark size={22} />
                    <Text style={styles.brand}>SayRep</Text>
                  </View>
                  <Text style={styles.cardKicker}>ACHIEVEMENTS</Text>
                </View>

                <View style={styles.cardMedal}>
                  <TierIcon tier={lvl.current.name} size={64} />
                </View>
                <Text style={styles.cardTier}>{lvl.current.name}</Text>
                <View style={styles.cardPointsRow}>
                  <Text style={styles.cardPoints}>{points.toLocaleString()} pts</Text>
                  {streak > 0 && (
                    <>
                      <Text style={styles.cardPoints}>  ·  </Text>
                      <IconFlame size={15} color="#e05d38" />
                      <Text style={styles.cardPoints}> {streak}-day streak</Text>
                    </>
                  )}
                </View>
                {lvl.next && (
                  <Text style={styles.cardNext}>
                    {(lvl.next.min - points).toLocaleString()} pts to {lvl.next.name}
                  </Text>
                )}

                <Text style={styles.cardFooter}>{TAGLINE}</Text>
              </View>
            </ViewShot>

            <View style={styles.btnRow}>
              <Pressable
                onPress={() => setShareOpen(false)}
                style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && { opacity: 0.8 }]}
              >
                <Text style={{ color: PAPER, fontWeight: '700', fontSize: 16 }}>Close</Text>
              </Pressable>
              <Pressable
                onPress={share}
                style={({ pressed }) => [styles.btn, styles.btnGold, pressed && { opacity: 0.85 }]}
              >
                <Text style={{ color: INK, fontWeight: '800', fontSize: 16 }}>Share</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 72, paddingHorizontal: 24, paddingBottom: 8,
  },
  title: { fontSize: 28, fontWeight: '900' },
  closeBtn: {
    width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
  },
  scroll: { paddingHorizontal: 24, paddingBottom: 48, alignItems: 'center' },
  medal: { marginTop: 22 },
  tierName: { fontSize: 30, fontWeight: '900', marginTop: 6 },
  points: { fontSize: 17, fontWeight: '800', marginTop: 4 },
  heroBar: { alignSelf: 'stretch', marginTop: 18 },
  track: { height: 14, borderRadius: 7, overflow: 'hidden' },
  fill: { height: 14, borderRadius: 7, backgroundColor: GOLD },
  toNext: { fontSize: 13, fontWeight: '600', marginTop: 8, textAlign: 'center' },
  ladder: {
    alignSelf: 'stretch', borderRadius: 20, paddingHorizontal: 18,
    paddingVertical: 6, marginTop: 26,
  },
  tierRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, gap: 12 },
  tierIcon: { width: 30, alignItems: 'center' },
  tierRowName: { fontSize: 16, fontWeight: '800' },
  tierRowMin: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  tierCheck: { fontSize: 18, fontWeight: '900', width: 22, textAlign: 'center' },
  hint: { fontSize: 12.5, fontWeight: '600', marginTop: 18, textAlign: 'center' },
  shareBtn: {
    alignSelf: 'stretch', borderRadius: 14, paddingVertical: 14,
    alignItems: 'center', marginTop: 16,
  },
  // Share overlay
  backdrop: {
    ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center', justifyContent: 'center', padding: 24,
  },
  shot: { alignSelf: 'stretch' },
  card: { backgroundColor: INK, borderRadius: 24, padding: 26, alignItems: 'center' },
  cardHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    alignSelf: 'stretch',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { color: PAPER, fontSize: 20, fontWeight: '900', letterSpacing: 0.5 },
  cardKicker: { color: MUTED, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  cardMedal: { marginTop: 22 },
  cardTier: { color: PAPER, fontSize: 34, fontWeight: '900', marginTop: 4 },
  cardPointsRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  cardPoints: { color: GOLD, fontSize: 15, fontWeight: '800' },
  cardNext: { color: MUTED, fontSize: 13, fontWeight: '600', marginTop: 4 },
  cardFooter: { color: MUTED, fontSize: 11, fontWeight: '600', marginTop: 22 },
  btnRow: { flexDirection: 'row', gap: 12, marginTop: 18, alignSelf: 'stretch' },
  btn: { flex: 1, borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  // Flat on the dark backdrop — neumorphic shadows read as a glow here.
  btnGhost: { backgroundColor: 'rgba(255,255,255,0.14)' },
  btnGold: { backgroundColor: GOLD },
});
