/**
 * The confirmation card: shows the parsed set ("Dumbbell Curl · 3 × 12 @ 15 kg")
 * with inline editing before saving. Fields the parser was unsure about are
 * highlighted — the app never guesses silently and never saves silently.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import type { ExerciseDef, ParsedSet, WeightUnit } from '@/lib/parser/types';
import { matchExercise } from '@/lib/parser';
import { useNeu } from '@/components/ui/neu';

interface Props {
  card: ParsedSet;
  library: ExerciseDef[];
  preferredUnit: WeightUnit;
  onConfirm: (v: {
    exerciseId: string;
    reps: number[];
    weight: number | null;
    unit: WeightUnit | null;
  }) => void;
  onDiscard: () => void;
}

export function ConfirmationCard({ card, library, preferredUnit, onConfirm, onDiscard }: Props) {
  const { c, n } = useNeu();

  const [exercise, setExercise] = useState<ExerciseDef | null>(card.exercise?.exercise ?? null);
  const [repsText, setRepsText] = useState('');
  const [setsText, setSetsText] = useState('');
  const [weightText, setWeightText] = useState('');
  const [unit, setUnit] = useState<WeightUnit>(card.unit ?? preferredUnit);
  const [bodyweight, setBodyweight] = useState(card.bodyweight);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    // Intentional: re-seed the editable drafts whenever a new card arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setExercise(card.exercise?.exercise ?? null);
    setRepsText(card.reps ? card.reps.join(', ') : '');
    setSetsText(card.reps && card.reps.length > 1 ? String(card.reps.length) : String(card.sets ?? 1));
    setWeightText(card.weight != null ? String(card.weight) : '');
    setUnit(card.unit ?? preferredUnit);
    setBodyweight(card.bodyweight);
  }, [card, preferredUnit]);

  const reps = useMemo(
    () =>
      repsText
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number)
        .filter((n) => Number.isFinite(n) && n > 0),
    [repsText],
  );
  const sets = Math.max(1, parseInt(setsText, 10) || reps.length || 1);
  const weight = bodyweight ? null : parseFloat(weightText);

  const repsMissing = reps.length === 0;
  const weightMissing = !bodyweight && (!Number.isFinite(weight!) || weightText.trim() === '');
  const exerciseMissing = exercise === null;
  const canSave = !repsMissing && !weightMissing && !exerciseMissing;

  const highlight = (missing: boolean, lowConf: boolean) => [
    styles.field,
    { backgroundColor: n.insetBg, boxShadow: n.inset, color: c.text },
    missing && styles.missing,
    !missing && lowConf && styles.lowConfidence,
  ];

  const filtered = useMemo(() => {
    const q = search.trim();
    if (!q) return library;
    const best = matchExercise(q, library, { minScore: 0.3 });
    const starts = library.filter((e) =>
      e.name.toLowerCase().includes(q.toLowerCase()) ||
      e.aliases.some((a) => a.includes(q.toLowerCase())),
    );
    const merged = [...starts];
    if (best && !merged.some((e) => e.id === best.exercise.id)) merged.unshift(best.exercise);
    return merged;
  }, [search, library]);

  const summary = exercise
    ? `${exercise.name} · ${sets} × ${reps.length > 1 ? reps.join('/') : reps[0] ?? '?'}${
        bodyweight ? ' · BW' : weight != null && Number.isFinite(weight) ? ` @ ${weight} ${unit}` : ''
      }`
    : 'Which exercise?';

  return (
    <Animated.View
      entering={FadeInDown.springify().damping(16)}
      exiting={FadeOut.duration(150)}
      style={[styles.cardWrap, { backgroundColor: c.background, boxShadow: n.raised }]}
    >
      <Text style={[styles.summary, { color: c.text }]}>{summary}</Text>
      {card.rawTranscript ? (
        <Text style={[styles.transcript, { color: c.textSecondary }]}>
          “{card.rawTranscript}”
        </Text>
      ) : null}

      {/* Exercise */}
      <Text style={[styles.label, { color: c.textSecondary }]}>Exercise</Text>
      <Pressable
        onPress={() => setPickerOpen(true)}
        style={[
          styles.field,
          { backgroundColor: n.insetBg, boxShadow: n.inset },
          exerciseMissing && styles.missing,
          !exerciseMissing && card.confidence.exercise < 0.75 && styles.lowConfidence,
        ]}
      >
        <Text style={{ color: exercise ? c.text : '#e53935', fontSize: 16 }}>
          {exercise ? exercise.name : 'Tap to choose…'}
        </Text>
      </Pressable>

      <View style={styles.row}>
        {/* Reps */}
        <View style={styles.col}>
          <Text style={[styles.label, { color: c.textSecondary }]}>
            Reps{reps.length > 1 ? ' (per set)' : ''}
          </Text>
          <TextInput
            value={repsText}
            onChangeText={setRepsText}
            keyboardType="numbers-and-punctuation"
            placeholder="e.g. 10 or 5, 5, 4"
            placeholderTextColor={c.textSecondary}
            style={highlight(repsMissing, card.confidence.reps < 0.75)}
          />
        </View>
        {/* Sets */}
        <View style={[styles.col, { maxWidth: 90 }]}>
          <Text style={[styles.label, { color: c.textSecondary }]}>Sets</Text>
          <TextInput
            value={reps.length > 1 ? String(reps.length) : setsText}
            onChangeText={setSetsText}
            editable={reps.length <= 1}
            keyboardType="number-pad"
            style={highlight(false, card.confidence.sets < 0.75)}
          />
        </View>
      </View>

      <View style={styles.row}>
        {/* Weight */}
        <View style={styles.col}>
          <Text style={[styles.label, { color: c.textSecondary }]}>Weight</Text>
          <TextInput
            value={bodyweight ? 'bodyweight' : weightText}
            onChangeText={setWeightText}
            editable={!bodyweight}
            keyboardType="decimal-pad"
            placeholder="?"
            placeholderTextColor="#e53935"
            style={highlight(weightMissing, card.confidence.weight < 0.75)}
          />
        </View>
        {/* Unit + BW toggles */}
        <View style={[styles.col, { maxWidth: 160 }]}>
          <Text style={[styles.label, { color: c.textSecondary }]}>Unit</Text>
          <View style={styles.toggleRow}>
            {(['kg', 'lb'] as const).map((u) => {
              const on = !bodyweight && unit === u;
              return (
                <Pressable
                  key={u}
                  onPress={() => { setUnit(u); setBodyweight(false); }}
                  style={[
                    styles.toggle,
                    on
                      ? { backgroundColor: c.accent, boxShadow: n.raisedSmall }
                      : { backgroundColor: n.insetBg, boxShadow: n.inset },
                  ]}
                >
                  <Text style={[styles.toggleText, { color: on ? c.onAccent : c.textSecondary }]}>
                    {u}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => setBodyweight(!bodyweight)}
              style={[
                styles.toggle,
                bodyweight
                  ? { backgroundColor: c.accent, boxShadow: n.raisedSmall }
                  : { backgroundColor: n.insetBg, boxShadow: n.inset },
              ]}
            >
              <Text
                style={[styles.toggleText, { color: bodyweight ? c.onAccent : c.textSecondary }]}
              >
                BW
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={onDiscard}
          style={[styles.btn, { backgroundColor: n.insetBg, boxShadow: n.inset }]}
        >
          <Text style={[styles.btnText, { color: c.textSecondary }]}>Discard</Text>
        </Pressable>
        <Pressable
          disabled={!canSave}
          onPress={() => {
            if (!exercise) return;
            const repsFinal =
              reps.length > 1 ? reps : Array(sets).fill(reps[0] ?? 0) as number[];
            onConfirm({
              exerciseId: exercise.id,
              reps: repsFinal,
              weight: bodyweight ? null : weight!,
              unit: bodyweight ? null : unit,
            });
          }}
          style={[
            styles.btn,
            { backgroundColor: c.accent, boxShadow: n.raisedSmall },
            !canSave && { opacity: 0.4 },
          ]}
        >
          <Text style={[styles.btnText, { color: c.onAccent }]}>
            {canSave ? 'Save set' : 'Fill highlighted fields'}
          </Text>
        </Pressable>
      </View>

      {/* Exercise picker */}
      <Modal visible={pickerOpen} animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <View style={[styles.modal, { backgroundColor: c.background }]}>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search exercises…"
            placeholderTextColor={c.textSecondary}
            autoFocus
            style={[styles.field, { backgroundColor: n.insetBg, boxShadow: n.inset, color: c.text, margin: 16 }]}
          />
          <FlatList
            data={filtered}
            keyExtractor={(e) => e.id}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => { setExercise(item); setPickerOpen(false); setSearch(''); }}
                style={styles.pickerRow}
              >
                <Text style={{ color: c.text, fontSize: 16 }}>{item.name}</Text>
                <Text style={{ color: c.textSecondary, fontSize: 12 }}>{item.muscleGroup}</Text>
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cardWrap: {
    borderRadius: 20, padding: 16, marginHorizontal: 16, marginTop: 8,
  },
  summary: { fontSize: 20, fontWeight: '800', letterSpacing: 0.2 },
  transcript: { fontSize: 13, fontStyle: 'italic', marginTop: 4 },
  label: {
    fontSize: 11, fontWeight: '600', marginTop: 12, marginBottom: 5,
    textTransform: 'uppercase', letterSpacing: 1,
  },
  field: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16, borderWidth: 1.5, borderColor: 'transparent' },
  missing: { borderColor: '#d64545' },
  lowConfidence: { borderColor: '#fb8c00' },
  row: { flexDirection: 'row', gap: 12 },
  col: { flex: 1 },
  toggleRow: { flexDirection: 'row', gap: 8 },
  toggle: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12 },
  toggleText: { fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 12, marginTop: 16 },
  btn: { flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  btnText: { fontWeight: '700', fontSize: 15 },
  modal: { flex: 1, paddingTop: 48 },
  pickerRow: { paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#8884' },
});
