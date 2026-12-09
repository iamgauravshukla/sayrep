/**
 * Progress tab — improvement over time, all computed on-device.
 * Everything here is ALL-TIME (not just today):
 *   · strength trend (est. 1RM of the top set per day) for any exercise
 *   · weekly volume (kg lifted per week, last 8 weeks)
 *   · weekly set count (last 8 weeks)
 *   · training split (share of sets per exercise, last 30 days)
 *   · body-weight trend (last 30 entries)
 */

import React, { useCallback, useMemo, useState } from 'react';
import {
  Dimensions, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BarChart, LineChart, PieChart } from 'react-native-gifted-charts';
import { useNeu } from '@/components/ui/neu';
import { IconTrophy } from '@/components/ui/icons';
import {
  getAllSets, getWeights, type SetWithDate, type WeightLog,
} from '@/lib/db/database';
import { computeRecords, epley1RM, toKgWeight } from '@/lib/fitness/strength';
import { addDays, dateKey, parseKey } from '@/lib/fitness/fitness';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = (key: string) => {
  const d = parseKey(key);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

/** Monday of the week a date falls in, as a YYYY-MM-DD key. */
const weekStartKey = (key: string): string => {
  const d = parseKey(key);
  const dow = (d.getDay() + 6) % 7; // Mon=0 … Sun=6
  return dateKey(addDays(d, -dow));
};

/** Inner width available to a chart inside a card. */
const CHART_W = Dimensions.get('window').width - 32 /* margins */ - 32 /* padding */;

const SPLIT_LIGHT = ['#1b1d20', '#55595f', '#8a8f97', '#c9971c', '#3dba72', '#b4b9c0'];
const SPLIT_DARK = ['#eef0f2', '#aab0b8', '#6d737b', '#d9a827', '#3dba72', '#4a4f56'];

export default function ProgressScreen() {
  const { scheme, c, n } = useNeu();

  const [sets, setSets] = useState<SetWithDate[]>([]);
  const [weights, setWeights] = useState<WeightLog[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      setSets(getAllSets());
      setWeights(getWeights(120));
    }, []),
  );

  // Exercises that actually have sets, most recently used first.
  const exercises = useMemo(() => {
    const seen = new Map<string, string>();
    for (let i = sets.length - 1; i >= 0; i--) {
      const s = sets[i];
      if (!seen.has(s.exerciseId)) seen.set(s.exerciseId, s.exerciseName);
    }
    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  }, [sets]);

  const activeId = selectedId ?? exercises[0]?.id ?? null;

  const labelStyle = { color: c.textSecondary, fontSize: 9 } as const;

  // ——— Strength trend: best est. 1RM per day for the chosen exercise ———
  const strength = useMemo(() => {
    if (!activeId) return { points: [] as { value: number; label: string }[], bestKg: 0, best1RM: 0 };
    const byDay = new Map<string, number>();
    let bestKg = 0;
    let best1RM = 0;
    for (const s of sets) {
      if (s.exerciseId !== activeId) continue;
      const kg = toKgWeight(s.weight, s.unit);
      if (kg <= 0) continue;
      const rm = epley1RM(kg, s.reps);
      bestKg = Math.max(bestKg, kg);
      best1RM = Math.max(best1RM, rm);
      byDay.set(s.sessionDate, Math.max(byDay.get(s.sessionDate) ?? 0, rm));
    }
    const entries = [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).slice(-10);
    const points = entries.map(([date, value], i) => ({
      value: Math.round(value * 10) / 10,
      label: entries.length <= 5 || i % 2 === 0 || i === entries.length - 1 ? shortDate(date) : '',
      labelTextStyle: labelStyle,
    }));
    return { points, bestKg, best1RM };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sets, activeId, c.textSecondary]);

  // ——— All-time records per exercise ———
  const records = useMemo(() => computeRecords(sets), [sets]);

  // ——— Weekly volume + set count, last 8 weeks ———
  const weekly = useMemo(() => {
    const vol = new Map<string, number>();
    const count = new Map<string, number>();
    for (const s of sets) {
      const wk = weekStartKey(s.sessionDate);
      const kg = toKgWeight(s.weight, s.unit);
      vol.set(wk, (vol.get(wk) ?? 0) + kg * s.reps);
      count.set(wk, (count.get(wk) ?? 0) + 1);
    }
    const keys = [...vol.keys()].sort().slice(-8);
    return {
      volume: keys.map((k) => ({
        value: Math.round(vol.get(k) ?? 0),
        label: shortDate(k),
        labelTextStyle: labelStyle,
      })),
      setCount: keys.map((k) => ({
        value: count.get(k) ?? 0,
        label: shortDate(k),
        labelTextStyle: labelStyle,
      })),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sets, c.textSecondary]);

  // ——— Training split: share of sets per exercise, last 30 days ———
  const split = useMemo(() => {
    const cutoff = dateKey(addDays(new Date(), -30));
    const palette = scheme === 'dark' ? SPLIT_DARK : SPLIT_LIGHT;
    const counts = new Map<string, { name: string; count: number }>();
    let total = 0;
    for (const s of sets) {
      if (s.sessionDate < cutoff) continue;
      total++;
      const e = counts.get(s.exerciseId);
      if (e) e.count++;
      else counts.set(s.exerciseId, { name: s.exerciseName, count: 1 });
    }
    const sorted = [...counts.values()].sort((a, b) => b.count - a.count);
    const top = sorted.slice(0, 5);
    const other = sorted.slice(5).reduce((acc, e) => acc + e.count, 0);
    const slices = top.map((e, i) => ({
      name: e.name, count: e.count, color: palette[i % palette.length],
    }));
    if (other > 0) slices.push({ name: 'Other', count: other, color: palette[5] });
    return { slices, total };
  }, [sets, scheme]);

  // ——— Body weight, oldest → newest, last 30 entries ———
  const weightTrend = useMemo(() => {
    const asc = [...weights].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-30);
    return asc.map((w, i) => ({
      value: w.weightKg,
      label:
        i === 0 || i === asc.length - 1 || (asc.length > 4 && i === Math.floor(asc.length / 2))
          ? shortDate(w.date)
          : '',
      labelTextStyle: labelStyle,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weights, c.textSecondary]);

  const kg1 = (v: number) => `${Math.round(v * 10) / 10} kg`;

  const empty = sets.length === 0 && weights.length === 0;

  const lineCommon = {
    width: CHART_W - 24,
    height: 140,
    thickness: 2.5,
    curved: true,
    areaChart: true,
    startOpacity: 0.18,
    endOpacity: 0.02,
    yAxisThickness: 0,
    xAxisThickness: 0,
    yAxisLabelWidth: 0,
    hideYAxisText: true,
    noOfSections: 3,
    rulesType: 'dashed' as const,
    rulesColor: c.backgroundSelected,
    initialSpacing: 14,
    endSpacing: 14,
    disableScroll: true,
    isAnimated: true,
    animationDuration: 600,
  };

  const barCommon = (data: { value: number }[]) => {
    const count = data.length;
    const max = Math.max(...data.map((d) => d.value), 1);
    const barWidth = Math.max(10, Math.min(34, (CHART_W - 40) / Math.max(count, 1) - 12));
    return {
      // Headroom so the top value label never clips at the card edge.
      maxValue: Math.ceil(max * 1.25),
      width: CHART_W - 16,
      height: 130,
      barWidth,
      spacing: Math.max(8, (CHART_W - 32 - count * barWidth) / Math.max(count, 1)),
      barBorderRadius: 7,
      yAxisThickness: 0,
      xAxisThickness: 0,
      yAxisLabelWidth: 0,
      hideYAxisText: true,
      noOfSections: 3,
      rulesType: 'dashed' as const,
      rulesColor: c.backgroundSelected,
      disableScroll: true,
      isAnimated: true,
    };
  };

  const spacingFor = (count: number) =>
    count > 1 ? (CHART_W - 24 - 28) / (count - 1) : CHART_W / 2;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={[styles.title, { color: c.text }]}>Progress</Text>
        <Text style={[styles.subtitle, { color: c.textSecondary }]}>
          All time, since your first log — not just today
        </Text>

        {empty ? (
          <Text style={[styles.empty, { color: c.textSecondary }]}>
            Log a few workouts and your charts will grow here.
          </Text>
        ) : (
          <>
            {/* Strength trend — line */}
            <View style={[styles.card, { backgroundColor: c.background, boxShadow: n.raised }]}>
              <Text style={[styles.cardTitle, { color: c.text }]}>Strength trend</Text>
              <Text style={[styles.cardSub, { color: c.textSecondary }]}>
                Est. 1RM of your best set · last 10 workout days
              </Text>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow}>
                {exercises.map((e) => (
                  <Pressable
                    key={e.id}
                    onPress={() => setSelectedId(e.id)}
                    style={[
                      styles.chip,
                      e.id === activeId
                        ? { backgroundColor: c.accent, boxShadow: n.raisedSmall }
                        : { backgroundColor: n.insetBg, boxShadow: n.inset },
                    ]}
                  >
                    <Text
                      style={{
                        color: e.id === activeId ? c.onAccent : c.textSecondary,
                        fontWeight: '700',
                        fontSize: 13,
                      }}
                    >
                      {e.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              {strength.points.length > 0 ? (
                <LineChart
                  {...lineCommon}
                  data={strength.points}
                  spacing={spacingFor(strength.points.length)}
                  color={c.text}
                  startFillColor={c.text}
                  endFillColor={c.text}
                  dataPointsColor={c.text}
                  dataPointsRadius={3.5}
                  showValuesAsDataPointsText
                  textColor={c.textSecondary}
                  textFontSize={10}
                  textShiftY={-8}
                />
              ) : (
                <Text style={[styles.cardSub, { color: c.textSecondary }]}>
                  No weighted sets for this exercise yet.
                </Text>
              )}

              {strength.bestKg > 0 && (
                <View style={styles.statRow}>
                  <View style={styles.stat}>
                    <Text style={[styles.statLabel, { color: c.textSecondary }]}>BEST SET</Text>
                    <Text style={[styles.statValue, { color: c.text }]}>{kg1(strength.bestKg)}</Text>
                  </View>
                  <View style={styles.stat}>
                    <Text style={[styles.statLabel, { color: c.textSecondary }]}>EST. 1RM</Text>
                    <Text style={[styles.statValue, { color: c.success }]}>{kg1(strength.best1RM)}</Text>
                  </View>
                </View>
              )}
            </View>

            {/* All-time records */}
            {records.length > 0 && (
              <View style={[styles.card, { backgroundColor: c.background, boxShadow: n.raised }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <IconTrophy size={17} color={c.gold} />
                  <Text style={[styles.cardTitle, { color: c.text }]}>Records</Text>
                </View>
                <Text style={[styles.cardSub, { color: c.textSecondary }]}>
                  All-time personal bests · est. 1RM by the Epley formula
                </Text>
                {records.map((r, i) => (
                  <View
                    key={r.exerciseId}
                    style={[styles.recordRow, i > 0 && { borderTopWidth: 1, borderTopColor: c.backgroundSelected }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.recordName, { color: c.text }]} numberOfLines={1}>
                        {r.exerciseName}
                      </Text>
                      <Text style={[styles.recordDate, { color: c.textSecondary }]}>
                        {shortDate(r.bestKg > 0 ? r.bestKgDate : r.bestRepsDate)}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      {r.bestKg > 0 ? (
                        <>
                          <Text style={[styles.recordValue, { color: c.text }]}>
                            {kg1(r.bestKg)} × {r.bestKgReps}
                          </Text>
                          <Text style={[styles.recordSub, { color: c.success }]}>
                            1RM ≈ {kg1(r.best1RM)}
                          </Text>
                        </>
                      ) : (
                        <>
                          <Text style={[styles.recordValue, { color: c.text }]}>
                            {r.bestReps} reps
                          </Text>
                          <Text style={[styles.recordSub, { color: c.textSecondary }]}>
                            best set
                          </Text>
                        </>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* Weekly volume — bars */}
            {weekly.volume.length > 0 && (
              <View style={[styles.card, { backgroundColor: c.background, boxShadow: n.raised }]}>
                <Text style={[styles.cardTitle, { color: c.text }]}>Volume per week</Text>
                <Text style={[styles.cardSub, { color: c.textSecondary }]}>
                  Total kg lifted · last 8 weeks
                </Text>
                <BarChart
                  {...barCommon(weekly.volume)}
                  data={weekly.volume}
                  frontColor={c.text}
                  showValuesAsTopLabel
                  topLabelTextStyle={{ color: c.textSecondary, fontSize: 9, fontWeight: '700' }}
                />
              </View>
            )}

            {/* Training split — donut */}
            {split.slices.length > 0 && (
              <View style={[styles.card, { backgroundColor: c.background, boxShadow: n.raised }]}>
                <Text style={[styles.cardTitle, { color: c.text }]}>Training split</Text>
                <Text style={[styles.cardSub, { color: c.textSecondary }]}>
                  Share of sets per exercise · last 30 days
                </Text>
                <View style={styles.donutRow}>
                  <PieChart
                    donut
                    radius={74}
                    innerRadius={48}
                    innerCircleColor={c.background}
                    strokeWidth={3}
                    strokeColor={c.background}
                    data={split.slices.map((s) => ({ value: s.count, color: s.color }))}
                    centerLabelComponent={() => (
                      <View style={{ alignItems: 'center' }}>
                        <Text style={{ color: c.text, fontSize: 22, fontWeight: '900' }}>
                          {split.total}
                        </Text>
                        <Text style={{ color: c.textSecondary, fontSize: 10, fontWeight: '600' }}>
                          sets
                        </Text>
                      </View>
                    )}
                  />
                  <View style={styles.legend}>
                    {split.slices.map((s) => (
                      <View key={s.name} style={styles.legendRow}>
                        <View style={[styles.legendDot, { backgroundColor: s.color }]} />
                        <Text
                          style={[styles.legendName, { color: c.text }]}
                          numberOfLines={1}
                        >
                          {s.name}
                        </Text>
                        <Text style={[styles.legendPct, { color: c.textSecondary }]}>
                          {Math.round((s.count / split.total) * 100)}%
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            )}

            {/* Sets per week — bars */}
            {weekly.setCount.length > 0 && (
              <View style={[styles.card, { backgroundColor: c.background, boxShadow: n.raised }]}>
                <Text style={[styles.cardTitle, { color: c.text }]}>Sets per week</Text>
                <Text style={[styles.cardSub, { color: c.textSecondary }]}>
                  How much you showed up · last 8 weeks
                </Text>
                <BarChart
                  {...barCommon(weekly.setCount)}
                  height={100}
                  data={weekly.setCount}
                  frontColor={c.success}
                  showValuesAsTopLabel
                  topLabelTextStyle={{ color: c.textSecondary, fontSize: 9, fontWeight: '700' }}
                />
              </View>
            )}

            {/* Body weight — line */}
            {weightTrend.length > 1 && (
              <View style={[styles.card, { backgroundColor: c.background, boxShadow: n.raised }]}>
                <Text style={[styles.cardTitle, { color: c.text }]}>Body weight</Text>
                <Text style={[styles.cardSub, { color: c.textSecondary }]}>
                  From your daily logs on the You tab · last 30 entries
                </Text>
                <LineChart
                  {...lineCommon}
                  data={weightTrend}
                  spacing={spacingFor(weightTrend.length)}
                  color={c.gold}
                  startFillColor={c.gold}
                  endFillColor={c.gold}
                  dataPointsColor={c.gold}
                  dataPointsRadius={3}
                />
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scrollContent: { paddingBottom: 130 },
  title: { fontSize: 28, fontWeight: '900', paddingHorizontal: 16, paddingTop: 8 },
  subtitle: { fontSize: 12, paddingHorizontal: 16, marginTop: 2, marginBottom: 4 },
  empty: { textAlign: 'center', marginTop: 64, fontSize: 15, lineHeight: 24, paddingHorizontal: 32 },
  card: { borderRadius: 16, padding: 16, marginHorizontal: 16, marginTop: 12 },
  cardTitle: { fontSize: 17, fontWeight: '800' },
  cardSub: { fontSize: 12, marginTop: 2, marginBottom: 10 },
  chipsRow: { marginBottom: 12 },
  chip: {
    paddingHorizontal: 13, paddingVertical: 8, borderRadius: 16,
    marginRight: 10,
  },
  statRow: { flexDirection: 'row', gap: 12, marginTop: 14 },
  stat: { flex: 1 },
  statLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  statValue: { fontSize: 20, fontWeight: '900', marginTop: 2 },
  recordRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 10,
  },
  recordName: { fontSize: 15, fontWeight: '700' },
  recordDate: { fontSize: 11, marginTop: 1 },
  recordValue: { fontSize: 15, fontWeight: '900' },
  recordSub: { fontSize: 11, fontWeight: '700', marginTop: 1 },
  donutRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 4 },
  legend: { flex: 1, gap: 8 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendName: { flex: 1, fontSize: 13, fontWeight: '600' },
  legendPct: { fontSize: 12, fontWeight: '700' },
});
