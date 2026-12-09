/**
 * History screen — month calendar (capped at the install date), sessions
 * grouped by day and exercise, per-day volume totals, exercise trend charts,
 * CSV/JSON export, and long-press-to-delete.
 */

import React, { useCallback, useState } from 'react';
import {
  Pressable, SectionList, Share, StyleSheet, Text, View,
} from 'react-native';
import { confirmDialog } from '@/components/ui/AppDialog';
import { useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useNeu } from '@/components/ui/neu';
import {
  deleteSet, exportAllAsCsv, exportAllAsJson, getSessions, getSetsForSession,
  getSetting, getWorkoutDates,
  type SetEntryWithExercise, type WorkoutSession,
} from '@/lib/db/database';
import { dateKey } from '@/lib/fitness/fitness';
import { toKgWeight } from '@/lib/fitness/strength';
import { WorkoutCalendar } from '@/components/gym/WorkoutCalendar';
import { ExerciseTrendModal } from '@/components/gym/ExerciseTrendModal';

/** All sets of one exercise within one session. */
interface ExerciseGroup {
  key: string;
  exerciseId: string;
  exerciseName: string;
  sets: SetEntryWithExercise[];
  volumeKg: number;
}

interface DaySection {
  title: string;
  subtitle: string;
  data: ExerciseGroup[];
}

function dayLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const today = new Date();
  const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diffDays = Math.round((todayMid.getTime() - date.getTime()) / 86_400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric',
    year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric',
  });
}

function formatVolume(kg: number): string {
  if (kg <= 0) return '';
  return `${Math.round(kg).toLocaleString()} kg`;
}

function buildSections(onlyDate: string | null): DaySection[] {
  const sessions: WorkoutSession[] = getSessions();
  const sections: DaySection[] = [];
  for (const sess of sessions) {
    if (onlyDate && sess.date !== onlyDate) continue;
    const sets = getSetsForSession(sess.id);
    if (!sets.length) continue;

    const groups = new Map<string, ExerciseGroup>();
    for (const s of sets) {
      let g = groups.get(s.exerciseId);
      if (!g) {
        g = {
          key: `${sess.id}:${s.exerciseId}`,
          exerciseId: s.exerciseId,
          exerciseName: s.exerciseName,
          sets: [],
          volumeKg: 0,
        };
        groups.set(s.exerciseId, g);
      }
      g.sets.push(s);
      g.volumeKg += toKgWeight(s.weight, s.unit) * s.reps;
    }

    const dayVolume = [...groups.values()].reduce((acc, g) => acc + g.volumeKg, 0);
    const parts = [`${sets.length} set${sets.length === 1 ? '' : 's'}`];
    const vol = formatVolume(dayVolume);
    if (vol) parts.push(`${vol} lifted`);

    sections.push({
      title: dayLabel(sess.date),
      subtitle: parts.join(' · '),
      data: [...groups.values()],
    });
  }
  return sections;
}

function setChipLabel(s: SetEntryWithExercise): string {
  return s.weight != null ? `${s.reps} × ${s.weight}${s.unit ?? ''}` : `${s.reps} BW`;
}

export default function HistoryScreen() {
  const { c, n } = useNeu();
  const [sections, setSections] = useState<DaySection[]>([]);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [joinDate, setJoinDate] = useState<string>(() => dateKey(new Date()));
  const [workoutDates, setWorkoutDates] = useState<Set<string>>(new Set());
  const [trend, setTrend] = useState<{ id: string; name: string } | null>(null);

  const refresh = useCallback((date: string | null) => {
    setJoinDate(getSetting('user.joinDate') ?? dateKey(new Date()));
    setWorkoutDates(getWorkoutDates());
    setSections(buildSections(date));
  }, []);

  useFocusEffect(useCallback(() => refresh(selectedDate), [refresh, selectedDate]));

  const onSelectDate = (date: string | null) => {
    setSelectedDate(date);
    refresh(date);
  };

  const exportData = async (format: 'csv' | 'json') => {
    const content = format === 'csv' ? exportAllAsCsv() : exportAllAsJson();
    await Share.share({ message: content, title: `sayrep-export.${format}` });
  };

  const confirmDelete = async (s: SetEntryWithExercise) => {
    const ok = await confirmDialog({
      title: 'Delete set?',
      message: `${s.exerciseName} — ${setChipLabel(s)}`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (ok) { deleteSet(s.id); refresh(selectedDate); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: c.text }]}>History</Text>
        <View style={styles.exportRow}>
          <Pressable
            onPress={() => exportData('csv')}
            style={[styles.exportBtn, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}
          >
            <Text style={[styles.exportText, { color: c.text }]}>CSV</Text>
          </Pressable>
          <Pressable
            onPress={() => exportData('json')}
            style={[styles.exportBtn, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}
          >
            <Text style={[styles.exportText, { color: c.text }]}>JSON</Text>
          </Pressable>
        </View>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.key}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View>
            <Pressable
              onPress={() => setCalendarOpen((o) => !o)}
              style={[styles.calToggle, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}
            >
              <Text style={[styles.calToggleText, { color: c.text }]}>Calendar</Text>
              <Text style={[styles.calToggleMeta, { color: c.textSecondary }]}>
                {selectedDate ? dayLabel(selectedDate) : calendarOpen ? 'Hide' : 'Show'}{' '}
                {calendarOpen ? '▲' : '▼'}
              </Text>
            </Pressable>
            {calendarOpen && (
              <WorkoutCalendar
                joinDate={joinDate}
                workoutDates={workoutDates}
                selected={selectedDate}
                onSelect={onSelectDate}
              />
            )}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionHeader, { color: c.text }]}>{section.title}</Text>
            <Text style={[styles.sectionSubtitle, { color: c.textSecondary }]}>
              {section.subtitle}
            </Text>
          </View>
        )}
        renderItem={({ item }) => (
          <Animated.View entering={FadeInDown.duration(250)}>
            <Pressable
              onPress={() => setTrend({ id: item.exerciseId, name: item.exerciseName })}
              style={[styles.groupCard, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}
            >
              <View style={styles.groupHeader}>
                <Text style={[styles.groupName, { color: c.text }]}>{item.exerciseName}</Text>
                <Text style={[styles.groupMeta, { color: c.textSecondary }]}>
                  {item.sets.length} × {item.volumeKg > 0 ? formatVolume(item.volumeKg) : 'BW'} ›
                </Text>
              </View>
              <View style={styles.chipsRow}>
                {item.sets.map((s) => (
                  <Pressable
                    key={s.id}
                    onLongPress={() => confirmDelete(s)}
                    delayLongPress={350}
                    style={[styles.chip, { backgroundColor: n.insetBg, boxShadow: n.inset }]}
                  >
                    <Text style={[styles.chipText, { color: c.text }]}>{setChipLabel(s)}</Text>
                  </Pressable>
                ))}
              </View>
              {item.sets[0]?.rawTranscript ? (
                <Text style={[styles.transcript, { color: c.textSecondary }]} numberOfLines={1}>
                  “{item.sets[0].rawTranscript}”
                </Text>
              ) : null}
            </Pressable>
          </Animated.View>
        )}
        ListEmptyComponent={
          <Text style={[styles.empty, { color: c.textSecondary }]}>
            {selectedDate
              ? `No workout on ${dayLabel(selectedDate).toLowerCase()}.`
              : 'Nothing logged yet.\nYour workouts will appear here, day by day.'}
          </Text>
        }
        ListFooterComponent={
          sections.length ? (
            <Text style={[styles.hint, { color: c.textSecondary }]}>
              Tap an exercise for trends · long-press a set to delete it
            </Text>
          ) : undefined
        }
      />

      <ExerciseTrendModal
        exercise={trend}
        onClose={() => setTrend(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 8,
  },
  title: { fontSize: 28, fontWeight: '900' },
  exportRow: { flexDirection: 'row', gap: 10 },
  exportBtn: {
    borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 7,
  },
  exportText: { fontWeight: '700', fontSize: 12, letterSpacing: 0.5 },
  listContent: { paddingBottom: 110 },
  calToggle: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginHorizontal: 16, marginBottom: 12, borderRadius: 14,
    paddingHorizontal: 16, paddingVertical: 13,
  },
  calToggleText: { fontSize: 15, fontWeight: '700' },
  calToggleMeta: { fontSize: 13, fontWeight: '600' },
  sectionHeaderRow: {
    flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingTop: 18, paddingBottom: 6,
  },
  sectionHeader: { fontSize: 17, fontWeight: '800' },
  sectionSubtitle: { fontSize: 12, fontWeight: '600' },
  groupCard: {
    marginHorizontal: 16, marginVertical: 4, borderRadius: 14,
    paddingHorizontal: 14, paddingVertical: 12,
  },
  groupHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  groupName: { fontSize: 15, fontWeight: '700', flex: 1, marginRight: 8 },
  groupMeta: { fontSize: 12, fontWeight: '600' },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  transcript: { fontSize: 12, fontStyle: 'italic', marginTop: 8 },
  empty: { textAlign: 'center', marginTop: 48, fontSize: 15, lineHeight: 24 },
  hint: { textAlign: 'center', fontSize: 12, marginTop: 12 },
});
