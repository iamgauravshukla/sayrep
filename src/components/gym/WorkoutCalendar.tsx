/**
 * Month calendar for the History tab.
 * Days before the install (join) date and after today are disabled;
 * workout days get a green dot; tapping a day filters History to it.
 */

import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { dateKey, parseKey } from '@/lib/fitness/fitness';
import { useNeu } from '@/components/ui/neu';

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface Props {
  /** Install/join date (YYYY-MM-DD) — nothing before this is selectable. */
  joinDate: string;
  workoutDates: Set<string>;
  selected: string | null;
  onSelect: (date: string | null) => void;
}

interface Cell {
  key: string | null; // null = leading/trailing blank
  day: number;
  disabled: boolean;
  hasWorkout: boolean;
  isToday: boolean;
}

export function WorkoutCalendar({ joinDate, workoutDates, selected, onSelect }: Props) {
  const { c, n } = useNeu();
  const todayKey = dateKey(new Date());

  const [monthAnchor, setMonthAnchor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const joinMonth = useMemo(() => {
    const j = parseKey(joinDate);
    return new Date(j.getFullYear(), j.getMonth(), 1);
  }, [joinDate]);
  const thisMonth = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  }, []);

  const canGoBack = monthAnchor > joinMonth;
  const canGoForward = monthAnchor < thisMonth;

  const weeks = useMemo(() => {
    const year = monthAnchor.getFullYear();
    const month = monthAnchor.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    // Monday-first offset: JS getDay() is 0=Sun.
    const lead = (new Date(year, month, 1).getDay() + 6) % 7;

    const cells: Cell[] = [];
    for (let i = 0; i < lead; i++) {
      cells.push({ key: null, day: 0, disabled: true, hasWorkout: false, isToday: false });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const key = dateKey(new Date(year, month, day));
      cells.push({
        key,
        day,
        disabled: key < joinDate || key > todayKey,
        hasWorkout: workoutDates.has(key),
        isToday: key === todayKey,
      });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ key: null, day: 0, disabled: true, hasWorkout: false, isToday: false });
    }
    const out: Cell[][] = [];
    for (let i = 0; i < cells.length; i += 7) out.push(cells.slice(i, i + 7));
    return out;
  }, [monthAnchor, joinDate, todayKey, workoutDates]);

  const monthLabel = monthAnchor.toLocaleDateString(undefined, {
    month: 'long', year: 'numeric',
  });

  const shift = (delta: number) =>
    setMonthAnchor((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));

  return (
    <View style={[styles.card, { backgroundColor: c.background, boxShadow: n.raised }]}>
      <View style={styles.headerRow}>
        <Pressable
          onPress={() => canGoBack && shift(-1)}
          hitSlop={10}
          style={{ opacity: canGoBack ? 1 : 0.25 }}
        >
          <Text style={[styles.chevron, { color: c.text }]}>‹</Text>
        </Pressable>
        <Text style={[styles.monthLabel, { color: c.text }]}>{monthLabel}</Text>
        <Pressable
          onPress={() => canGoForward && shift(1)}
          hitSlop={10}
          style={{ opacity: canGoForward ? 1 : 0.25 }}
        >
          <Text style={[styles.chevron, { color: c.text }]}>›</Text>
        </Pressable>
      </View>

      <View style={styles.dowRow}>
        {DOW.map((d) => (
          <Text key={d} style={[styles.dow, { color: c.textSecondary }]}>{d[0]}</Text>
        ))}
      </View>

      {weeks.map((week, wi) => (
        <View key={wi} style={styles.weekRow}>
          {week.map((cell, ci) => {
            if (!cell.key) return <View key={ci} style={styles.cell} />;
            const isSelected = cell.key === selected;
            return (
              <Pressable
                key={ci}
                style={styles.cell}
                disabled={cell.disabled}
                onPress={() => onSelect(isSelected ? null : cell.key)}
              >
                <View
                  style={[
                    styles.dayCircle,
                    cell.isToday && { borderWidth: 1.5, borderColor: c.text },
                    isSelected && { backgroundColor: c.accent, boxShadow: n.raisedSmall },
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      { color: isSelected ? c.onAccent : c.text },
                      cell.disabled && { opacity: 0.25 },
                    ]}
                  >
                    {cell.day}
                  </Text>
                  {cell.hasWorkout && !isSelected && (
                    <View style={[styles.dot, { backgroundColor: c.success }]} />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16, marginHorizontal: 16, marginTop: 4, marginBottom: 8,
    paddingHorizontal: 10, paddingVertical: 12,
  },
  headerRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 10, marginBottom: 8,
  },
  monthLabel: { fontSize: 15, fontWeight: '800' },
  chevron: { fontSize: 26, fontWeight: '700', paddingHorizontal: 8, marginTop: -4 },
  dowRow: { flexDirection: 'row' },
  dow: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', marginBottom: 4 },
  weekRow: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 2 },
  dayCircle: {
    width: 36, height: 36, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center',
  },
  dayText: { fontSize: 14, fontWeight: '600' },
  dot: {
    position: 'absolute', bottom: 3, width: 5, height: 5, borderRadius: 2.5,
  },
});
