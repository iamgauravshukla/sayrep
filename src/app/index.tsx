/**
 * Log screen — the main workout surface.
 * Big mic button, live transcript while speaking, confirmation card,
 * today's sets, and the auto rest timer.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { confirmDialog } from '@/components/ui/AppDialog';
import { LogoMark } from '@/components/ui/Logo';
import { getTodayActivity, type TodayActivity } from '@/lib/health/appleHealth';
import { ShareCardModal, type ShareSummary } from '@/components/gym/ShareCardModal';
import { useProfileStore } from '@/store/profileStore';
import { useRoutineStore } from '@/store/routineStore';
import { useProStore } from '@/store/proStore';
import { PrBanner } from '@/components/gym/PrBanner';
import { PlateCalculatorModal } from '@/components/gym/PlateCalculatorModal';
import {
  SetEditorModal, type SetEditorRequest,
} from '@/components/gym/SetEditorModal';
import type { SetEntryWithExercise } from '@/lib/db/database';
import { toKgWeight } from '@/lib/fitness/strength';
import { NeuButton, useNeu } from '@/components/ui/neu';
import { Link, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  Easing, FadeIn, FadeInDown, FadeOut,
  useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';
import { useWorkoutStore } from '@/store/workoutStore';
import { MicButton } from '@/components/gym/MicButton';
import { ConfirmationCard } from '@/components/gym/ConfirmationCard';
import { MultiSetCard } from '@/components/gym/MultiSetCard';
import { RestTimerBar } from '@/components/gym/RestTimerBar';

/** Three bouncing dots shown while the mic is listening. */
function ListeningDots({ color }: { color: string }) {
  return (
    <View style={styles.dotsRow}>
      {[0, 1, 2].map((i) => (
        <BouncingDot key={i} delay={i * 160} color={color} />
      ))}
    </View>
  );
}

function BouncingDot({ delay, color }: { delay: number; color: string }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(-6, { duration: 320, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 320, easing: Easing.in(Easing.quad) }),
        ),
        -1,
      ),
    );
  }, [delay, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />;
}

/** Tiny monochrome barbell, drawn from Views, for the plate-calc button. */
function BarbellGlyph({ color }: { color: string }) {
  return (
    <View style={styles.bbRow}>
      <View style={[styles.bbPlate, { backgroundColor: color }]} />
      <View style={[styles.bbBar, { backgroundColor: color }]} />
      <View style={[styles.bbPlate, { backgroundColor: color }]} />
    </View>
  );
}

export default function LogScreen() {
  const { c, n } = useNeu();
  const s = useWorkoutStore();

  useEffect(() => {
    s.initApp();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showTranscript = s.engineState === 'listening' || s.engineState === 'transcribing';
  const [plateCalc, setPlateCalc] = useState(false);
  const [editor, setEditor] = useState<SetEditorRequest | null>(null);
  const [activity, setActivity] = useState<TodayActivity | null>(null);
  const routines = useRoutineStore();
  const pro = useProStore((s) => s.isPro);
  const openPaywall = useProStore((s) => s.openPaywall);
  const [routineModal, setRoutineModal] = useState(false);
  const [routineName, setRoutineName] = useState('');

  // On focus: refresh today's sets (History can delete them) and pull
  // today's steps/energy/minutes from Apple Health (covers Apple Watch).
  const refreshToday = s.refreshToday;
  useFocusEffect(
    useCallback(() => {
      refreshToday();
      let alive = true;
      getTodayActivity().then((a) => { if (alive && a) setActivity(a); });
      return () => { alive = false; };
    }, [refreshToday]),
  );

  // One card per exercise, sets in logged order — repeat mentions of the
  // same exercise land in the same card.
  const groups = useMemo(() => {
    const map = new Map<string, { name: string; sets: SetEntryWithExercise[] }>();
    for (const set of s.todaySets) {
      const g = map.get(set.exerciseId);
      if (g) g.sets.push(set);
      else map.set(set.exerciseId, { name: set.exerciseName, sets: [set] });
    }
    // Routine exercises not logged yet render as empty cards to fill in.
    for (const id of s.plannedExerciseIds) {
      if (!map.has(id)) {
        const ex = s.library.find((e) => e.id === id);
        if (ex) map.set(id, { name: ex.name, sets: [] });
      }
    }
    return [...map.entries()].map(([exerciseId, g]) => ({ exerciseId, ...g }));
  }, [s.todaySets, s.plannedExerciseIds, s.library]);

  // ——— Share card: today's session as an image ———
  const [shareOpen, setShareOpen] = useState(false);
  const streak = useProfileStore((p) => p.streak);
  const shareSummary = useMemo<ShareSummary>(() => {
    let totalKg = 0;
    for (const t of s.todaySets) totalKg += toKgWeight(t.weight, t.unit) * t.reps;
    const exercises = groups
      .filter((g) => g.sets.length > 0)
      .map((g) => {
        let best = g.sets[0];
        let bestKg = toKgWeight(best.weight, best.unit);
        for (const st of g.sets) {
          const kg = toKgWeight(st.weight, st.unit);
          if (kg > bestKg || (kg === bestKg && st.reps > best.reps)) { best = st; bestKg = kg; }
        }
        const top = best.weight != null
          ? `${best.weight} ${best.unit ?? 'kg'} × ${best.reps}`
          : `${best.reps} reps`;
        return { name: g.name, top };
      });
    const now = new Date();
    const dateLabel = now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    return {
      dateLabel,
      totalSets: s.todaySets.length,
      totalKg: Math.round(totalKg),
      streak,
      exercises,
    };
  }, [s.todaySets, groups, streak]);

  const saveRoutine = () => {
    const ids = [...new Set(s.todaySets.map((t) => t.exerciseId))];
    routines.addRoutine(routineName, ids);
    setRoutineModal(false);
    setRoutineName('');
  };

  const openAdd = (group?: { exerciseId: string; sets: SetEntryWithExercise[] }) => {
    const exercise = group
      ? s.library.find((e) => e.id === group.exerciseId)
      : undefined;
    const last = group?.sets[group.sets.length - 1];
    setEditor({
      mode: 'add',
      exercise,
      prefill: last
        ? { reps: last.reps, weight: last.weight, unit: last.unit ?? undefined }
        : undefined,
    });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
      <View style={styles.titleRow}>
        <Pressable
          accessibilityLabel="SayRep"
          style={styles.brandRow}
          onLongPress={
            __DEV__
              ? () =>
                  s.parseText(
                    'dumbbell curl 10 kg first set 20 reps 12 kg second set 18 reps 15 kg third set 10 reps',
                  )
              : undefined
          }
        >
          <LogoMark size={44} color={c.text} />
        </Pressable>
        <View style={styles.toolRow}>
          <Pressable
            onPress={() => openAdd()}
            hitSlop={8}
            style={[styles.toolBtn, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}
            accessibilityLabel="Add set manually"
          >
            <Text style={[styles.toolBtnPlus, { color: c.text }]}>＋</Text>
          </Pressable>
          <Pressable
            onPress={() => setPlateCalc(true)}
            hitSlop={8}
            style={[styles.toolBtn, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}
            accessibilityLabel="Plate calculator"
          >
            <BarbellGlyph color={c.text} />
          </Pressable>
        </View>
      </View>

      {activity && (
        <View style={styles.healthRow}>
          <View style={[styles.healthPill, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}>
            <Text style={[styles.healthValue, { color: c.text }]}>
              {activity.steps.toLocaleString()}
            </Text>
            <Text style={[styles.healthUnit, { color: c.textSecondary }]}> steps</Text>
          </View>
          <View style={[styles.healthPill, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}>
            <Text style={[styles.healthValue, { color: c.text }]}>{activity.activeKcal}</Text>
            <Text style={[styles.healthUnit, { color: c.textSecondary }]}> kcal</Text>
          </View>
          <View style={[styles.healthPill, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}>
            <Text style={[styles.healthValue, { color: c.text }]}>{activity.activeMinutes}</Text>
            <Text style={[styles.healthUnit, { color: c.textSecondary }]}> min active</Text>
          </View>
          <Text style={[styles.healthSource, { color: c.textSecondary }]}>Apple Health</Text>
        </View>
      )}

      {s.engineState === 'no-model' && (
        <Link href="/models" asChild>
          <Pressable style={StyleSheet.flatten([styles.banner, { backgroundColor: c.accent }])}>
            <Text style={[styles.bannerText, { color: c.onAccent }]}>
              {s.engineError
                ? `Speech engine error: ${s.engineError} — tap to manage voice packs`
                : 'Download a voice pack to start voice logging →'}
            </Text>
          </Pressable>
        </Link>
      )}
      {s.engineError && s.engineState !== 'no-model' ? (
        <View style={[styles.banner, { backgroundColor: c.danger }]}>
          <Text style={[styles.bannerText, { color: '#fff' }]}>{s.engineError}</Text>
        </View>
      ) : null}

      {s.restTimer && <RestTimerBar timer={s.restTimer} onDismiss={s.dismissRestTimer} />}

      {s.lastPr && <PrBanner pr={s.lastPr} onDismiss={s.clearPr} />}

      {/* Routine chips — one tap pre-loads a saved day */}
      {routines.routines.length > 0 && groups.length === 0 && !s.pendingCard && !showTranscript && (
        <View style={styles.routineRow}>
          <Text style={[styles.routineLabel, { color: c.textSecondary }]}>Routines</Text>
          <View style={styles.routineChips}>
            {routines.routines.map((r) => (
              <Pressable
                key={r.id}
                onPress={() => s.planExercises(r.exerciseIds)}
                onLongPress={async () => {
                  if (await confirmDialog({ title: 'Delete routine?', message: r.name, confirmLabel: 'Delete', destructive: true })) {
                    routines.removeRoutine(r.id);
                  }
                }}
                style={[styles.routineChip, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}
              >
                <Text style={{ color: c.text, fontWeight: '600', fontSize: 13 }}>{r.name}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={[styles.routineHint, { color: c.textSecondary }]}>
            Long-press a routine to delete it
          </Text>
        </View>
      )}

      {/* Live transcript */}
      {showTranscript && (
        <Animated.View
          entering={FadeInDown.duration(220)}
          exiting={FadeOut.duration(150)}
          style={[styles.transcriptBox, { backgroundColor: n.insetBg, boxShadow: n.inset }]}
        >
          {s.liveTranscript ? (
            <Text style={[styles.transcriptText, { color: c.text }]}>{s.liveTranscript}</Text>
          ) : s.engineState === 'transcribing' ? (
            <Text style={[styles.transcriptText, { color: c.textSecondary }]}>Transcribing…</Text>
          ) : (
            <ListeningDots color={c.text} />
          )}
        </Animated.View>
      )}

      {/* Confirmation card — the only path to saving */}
      {s.pendingCard && (
        <ConfirmationCard
          card={s.pendingCard}
          library={s.library}
          preferredUnit={s.preferredUnit}
          onConfirm={s.confirmCard}
          onDiscard={s.discardCard}
        />
      )}

      {/* Multi-set card (Pro) — several sets from one utterance */}
      {s.pendingMulti && (
        <MultiSetCard
          cards={s.pendingMulti}
          onConfirm={s.confirmMulti}
          onDiscard={s.discardCard}
        />
      )}

      {/* Today's sets — one card per exercise, repeat mentions merge in */}
      <FlatList
        style={styles.list}
        data={groups}
        keyExtractor={(g) => g.exerciseId}
        ListHeaderComponent={
          groups.length ? (
            <View style={styles.listHeaderRow}>
              <Text style={[styles.listHeader, { color: c.textSecondary }]}>Today</Text>
              <Text style={[styles.listHeaderStat, { color: c.textSecondary }]}>
                {s.todaySets.length} {s.todaySets.length === 1 ? 'set' : 'sets'} ·{' '}
                {Math.round(
                  s.todaySets.reduce((sum, t) => sum + toKgWeight(t.weight, t.unit) * t.reps, 0),
                ).toLocaleString()}{' '}
                kg
              </Text>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          groups.length ? (
            <View>
              <Text style={[styles.footerHint, { color: c.textSecondary }]}>
                Tap a set to edit or delete it
              </Text>
              {s.todaySets.length > 0 && (
                <View style={styles.footerLinks}>
                  <Pressable
                    onPress={() => {
                      // Free tier: two saved routines; Pro removes the cap.
                      if (!pro && routines.routines.length >= 2) {
                        openPaywall();
                        return;
                      }
                      setRoutineModal(true);
                    }}
                    style={({ pressed }) => [styles.saveRoutineBtn, pressed && { opacity: 0.5 }]}
                  >
                    <Text style={[styles.saveRoutineText, { color: c.textSecondary }]}>
                      Save today as routine
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setShareOpen(true)}
                    style={({ pressed }) => [styles.saveRoutineBtn, pressed && { opacity: 0.5 }]}
                  >
                    <Text style={[styles.saveRoutineText, { color: c.textSecondary }]}>
                      Share today&apos;s workout
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          !s.pendingCard && !showTranscript ? (
            <Text style={[styles.empty, { color: c.textSecondary }]}>
              No sets yet. Hold the mic and say{'\n'}“bench press 60 kilos 10 reps”
              {'\n'}or tap ＋ to add one by hand
            </Text>
          ) : undefined
        }
        renderItem={({ item: group, index }) => (
          <Animated.View
            entering={FadeIn.delay(Math.min(index * 40, 240)).duration(250)}
            style={[styles.groupCard, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}
          >
            <Text style={[styles.setName, { color: c.text }]}>{group.name}</Text>
            {group.sets.length === 0 && (
              <Text style={[styles.setDetail, { color: c.textSecondary }]}>
                Planned — speak a set or tap ＋
              </Text>
            )}
            {group.sets.map((item) => (
              <Pressable
                key={item.id}
                onPress={() =>
                  setEditor({
                    mode: 'edit',
                    setId: item.id,
                    exerciseName: item.exerciseName,
                    reps: item.reps,
                    weight: item.weight,
                    unit: item.unit,
                  })
                }
                style={({ pressed }) => [styles.setLine, pressed && { opacity: 0.5 }]}
              >
                <Text style={[styles.setDetail, { color: c.textSecondary }]}>
                  Set {item.setIndex} · {item.reps} reps
                  {item.weight != null ? ` @ ${item.weight} ${item.unit ?? ''}` : ' · BW'}
                </Text>
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>✎</Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => openAdd(group)}
              style={({ pressed }) => [styles.addSetBtn, pressed && { opacity: 0.5 }]}
            >
              <Text style={[styles.addSetText, { color: c.text }]}>＋ Add set</Text>
            </Pressable>
          </Animated.View>
        )}
      />

      <MicButton
        engineState={s.engineState}
        onStart={s.startListening}
        onStop={s.stopListening}
      />

      <PlateCalculatorModal
        visible={plateCalc}
        initialUnit={s.preferredUnit}
        onClose={() => setPlateCalc(false)}
      />

      {/* Name-your-routine modal */}
      <Modal
        visible={routineModal}
        transparent
        animationType="fade"
        onRequestClose={() => setRoutineModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.routineModalCard, { backgroundColor: c.background, boxShadow: n.raised }]}>
            <Text style={[styles.routineModalTitle, { color: c.text }]}>Save routine</Text>
            <Text style={[styles.routineModalSub, { color: c.textSecondary }]}>
              Saves today&apos;s exercises as a one-tap starting point.
            </Text>
            <TextInput
              value={routineName}
              onChangeText={setRoutineName}
              placeholder="e.g. Push day"
              placeholderTextColor={c.textSecondary}
              autoFocus
              style={[styles.routineInput, { backgroundColor: n.insetBg, boxShadow: n.inset, color: c.text }]}
            />
            <View style={styles.routineModalBtns}>
              <NeuButton style={styles.routineModalBtn} onPress={() => setRoutineModal(false)}>
                <Text style={{ color: c.textSecondary, fontWeight: '700' }}>Cancel</Text>
              </NeuButton>
              <NeuButton
                primary
                style={styles.routineModalBtn}
                disabled={!routineName.trim()}
                onPress={saveRoutine}
              >
                <Text style={{ color: c.onAccent, fontWeight: '700' }}>Save</Text>
              </NeuButton>
            </View>
          </View>
        </View>
      </Modal>

      <SetEditorModal
        request={editor}
        library={s.library}
        preferredUnit={s.preferredUnit}
        onCreateExercise={s.addExercise}
        onSave={(v) => {
          if (v.setId) s.editSet(v.setId, { reps: v.reps, weight: v.weight, unit: v.unit });
          else s.addManualSet(v);
        }}
        onDelete={s.removeSet}
        onClose={() => setEditor(null)}
      />
      <ShareCardModal
        summary={shareSummary}
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  titleRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingRight: 16,
  },
  brandRow: { paddingLeft: 16, paddingVertical: 8 },
  toolRow: { flexDirection: 'row', gap: 12 },
  toolBtn: {
    width: 42, height: 42, borderRadius: 21,
    alignItems: 'center', justifyContent: 'center',
  },
  toolBtnPlus: { fontSize: 20, fontWeight: '600' },
  healthRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 16, marginBottom: 6,
  },
  healthPill: {
    flexDirection: 'row', alignItems: 'baseline',
    borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6,
  },
  healthValue: { fontSize: 13, fontWeight: '700' },
  healthUnit: { fontSize: 11, fontWeight: '500' },
  healthSource: { flex: 1, textAlign: 'right', fontSize: 10, fontWeight: '500' },
  routineRow: { paddingHorizontal: 16, marginTop: 10 },
  routineLabel: {
    fontSize: 12, fontWeight: '700', textTransform: 'uppercase',
    letterSpacing: 1, marginBottom: 10,
  },
  routineChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  routineChip: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 },
  routineHint: { fontSize: 11, marginTop: 10 },
  footerLinks: { alignItems: 'center' },
  saveRoutineBtn: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12 },
  saveRoutineText: { fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
  modalBackdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center', justifyContent: 'center', padding: 28,
  },
  routineModalCard: { borderRadius: 18, padding: 20, width: '100%' },
  routineModalTitle: { fontSize: 18, fontWeight: '800' },
  routineModalSub: { fontSize: 13, marginTop: 4, marginBottom: 14 },
  routineInput: {
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11,
    fontSize: 16, marginBottom: 16,
  },
  routineModalBtns: { flexDirection: 'row', gap: 10 },
  routineModalBtn: { flex: 1 },
  bbRow: { flexDirection: 'row', alignItems: 'center' },
  bbBar: { width: 12, height: 2, borderRadius: 1 },
  bbPlate: { width: 3.5, height: 12, borderRadius: 1.5 },
  banner: {
    marginHorizontal: 16, borderRadius: 12,
    padding: 12, marginTop: 4,
  },
  bannerText: { fontWeight: '600' },
  transcriptBox: { marginHorizontal: 16, marginTop: 8, borderRadius: 12, padding: 16, minHeight: 64 },
  transcriptText: { fontSize: 18, fontWeight: '600' },
  list: { flex: 1, marginTop: 8 },
  listHeaderRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline',
    paddingHorizontal: 16, marginBottom: 6,
  },
  listHeader: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  listHeaderStat: { fontSize: 12, fontWeight: '500' },
  empty: { textAlign: 'center', marginTop: 48, fontSize: 15, lineHeight: 24 },
  groupCard: {
    marginHorizontal: 16, marginVertical: 7, borderRadius: 16,
    paddingHorizontal: 16, paddingVertical: 12,
  },
  setName: { fontSize: 15, fontWeight: '700', letterSpacing: 0.2 },
  setLine: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 6,
  },
  setDetail: { fontSize: 13 },
  addSetBtn: { marginTop: 5, alignSelf: 'flex-start' },
  addSetText: { fontWeight: '700', fontSize: 13 },
  footerHint: { textAlign: 'center', fontSize: 12, marginTop: 12, marginBottom: 6 },
  dotsRow: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
