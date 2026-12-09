/**
 * Per-exercise trend sheet: best set, estimated 1RM, totals, and a
 * top-set-per-session bar chart. Opens from a History exercise card.
 */

import React, { useMemo } from 'react';
import {
  Modal, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { getSetsForExercise } from '@/lib/db/database';
import { epley1RM, toKgWeight } from '@/lib/fitness/strength';
import { parseKey } from '@/lib/fitness/fitness';
import { useNeu } from '@/components/ui/neu';

interface SessionPoint {
  date: string;
  topKg: number;
  volumeKg: number;
  best1RM: number;
}

interface Props {
  exercise: { id: string; name: string } | null;
  onClose: () => void;
}

export function ExerciseTrendModal({ exercise, onClose }: Props) {
  const { c, n } = useNeu();

  const stats = useMemo(() => {
    if (!exercise) return null;
    const sets = getSetsForExercise(exercise.id);
    if (!sets.length) return null;

    const byDate = new Map<string, SessionPoint>();
    let bestKg = 0;
    let bestKgReps = 0;
    let best1RM = 0;
    let totalVolume = 0;
    for (const s of sets) {
      const kg = toKgWeight(s.weight, s.unit);
      const oneRm = epley1RM(kg, s.reps);
      totalVolume += kg * s.reps;
      if (kg > bestKg) { bestKg = kg; bestKgReps = s.reps; }
      if (oneRm > best1RM) best1RM = oneRm;
      let p = byDate.get(s.sessionDate);
      if (!p) {
        p = { date: s.sessionDate, topKg: 0, volumeKg: 0, best1RM: 0 };
        byDate.set(s.sessionDate, p);
      }
      p.topKg = Math.max(p.topKg, kg);
      p.volumeKg += kg * s.reps;
      p.best1RM = Math.max(p.best1RM, oneRm);
    }
    const points = [...byDate.values()].slice(-12);
    const maxTop = Math.max(...points.map((p) => p.topKg), 1);
    return {
      bodyweight: bestKg === 0,
      bestKg, bestKgReps, best1RM,
      totalSets: sets.length,
      totalVolume,
      sessions: byDate.size,
      points,
      maxTop,
    };
  }, [exercise]);

  const fmt = (n: number) => Math.round(n * 10) / 10;

  return (
    <Modal visible={exercise != null} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: c.background }]}>
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: c.text }]} numberOfLines={1}>
              {exercise?.name}
            </Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <Text style={[styles.close, { color: c.textSecondary }]}>✕</Text>
            </Pressable>
          </View>

          {!stats ? (
            <Text style={[styles.emptyText, { color: c.textSecondary }]}>
              No sets logged for this exercise yet.
            </Text>
          ) : (
            <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
              <View style={styles.statGrid}>
                {!stats.bodyweight && (
                  <View style={[styles.stat, { backgroundColor: n.insetBg, boxShadow: n.inset }]}>
                    <Text style={[styles.statLabel, { color: c.textSecondary }]}>BEST SET</Text>
                    <Text style={[styles.statValue, { color: c.text }]}>
                      {fmt(stats.bestKg)} kg
                    </Text>
                    <Text style={[styles.statHint, { color: c.textSecondary }]}>
                      × {stats.bestKgReps} reps
                    </Text>
                  </View>
                )}
                {!stats.bodyweight && (
                  <View style={[styles.stat, { backgroundColor: n.insetBg, boxShadow: n.inset }]}>
                    <Text style={[styles.statLabel, { color: c.textSecondary }]}>EST. 1RM</Text>
                    <Text style={[styles.statValue, { color: c.success }]}>
                      {fmt(stats.best1RM)} kg
                    </Text>
                    <Text style={[styles.statHint, { color: c.textSecondary }]}>Epley formula</Text>
                  </View>
                )}
                <View style={[styles.stat, { backgroundColor: n.insetBg, boxShadow: n.inset }]}>
                  <Text style={[styles.statLabel, { color: c.textSecondary }]}>SETS</Text>
                  <Text style={[styles.statValue, { color: c.text }]}>{stats.totalSets}</Text>
                  <Text style={[styles.statHint, { color: c.textSecondary }]}>
                    over {stats.sessions} day{stats.sessions === 1 ? '' : 's'}
                  </Text>
                </View>
                {stats.totalVolume > 0 && (
                  <View style={[styles.stat, { backgroundColor: n.insetBg, boxShadow: n.inset }]}>
                    <Text style={[styles.statLabel, { color: c.textSecondary }]}>VOLUME</Text>
                    <Text style={[styles.statValue, { color: c.text }]}>
                      {Math.round(stats.totalVolume).toLocaleString()} kg
                    </Text>
                    <Text style={[styles.statHint, { color: c.textSecondary }]}>all time</Text>
                  </View>
                )}
              </View>

              {!stats.bodyweight && stats.points.length >= 2 && (
                <>
                  <Text style={[styles.chartTitle, { color: c.textSecondary }]}>
                    TOP SET PER DAY
                  </Text>
                  <View style={styles.chartRow}>
                    {stats.points.map((p) => (
                      <View key={p.date} style={styles.barSlot}>
                        <Text style={[styles.barValue, { color: c.textSecondary }]}>
                          {fmt(p.topKg)}
                        </Text>
                        <View
                          style={[
                            styles.bar,
                            {
                              height: 16 + (p.topKg / stats.maxTop) * 90,
                              backgroundColor:
                                p.topKg === stats.maxTop ? c.accent : c.backgroundSelected,
                            },
                          ]}
                        />
                        <Text style={[styles.barLabel, { color: c.textSecondary }]}>
                          {parseKey(p.date).toLocaleDateString(undefined, {
                            day: 'numeric', month: 'numeric',
                          })}
                        </Text>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' },
  sheet: {
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingTop: 18, paddingBottom: 30, maxHeight: '75%',
  },
  headerRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: { fontSize: 20, fontWeight: '900', flex: 1, marginRight: 12 },
  close: { fontSize: 20, fontWeight: '700' },
  emptyText: { fontSize: 14, paddingVertical: 24, textAlign: 'center' },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { flexBasis: '47%', flexGrow: 1, borderRadius: 14, padding: 12 },
  statLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  statValue: { fontSize: 22, fontWeight: '900', marginTop: 3 },
  statHint: { fontSize: 11, marginTop: 1 },
  chartTitle: { fontSize: 10, fontWeight: '800', letterSpacing: 1, marginTop: 20, marginBottom: 6 },
  chartRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  barSlot: { flex: 1, alignItems: 'center' },
  barValue: { fontSize: 9, fontWeight: '700', marginBottom: 2 },
  bar: { width: '70%', borderRadius: 5 },
  barLabel: { fontSize: 9, marginTop: 3 },
});
