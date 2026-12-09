/**
 * Manual set entry and editing — the non-voice path.
 *
 * mode "add":  pick an exercise (searchable library), reps, weight, unit → save.
 * mode "edit": fixed exercise, edit reps/weight/unit, or delete the set.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { DialogCard } from '@/components/ui/AppDialog';
import type { ExerciseDef, WeightUnit } from '@/lib/parser/types';
import { matchExercise } from '@/lib/parser';
import { useNeu } from '@/components/ui/neu';

export interface SetEditorValue {
  exerciseId: string;
  reps: number;
  weight: number | null;
  unit: WeightUnit | null;
}

export type SetEditorRequest =
  | { mode: 'add'; exercise?: ExerciseDef; prefill?: { reps?: number; weight?: number | null; unit?: WeightUnit | null } }
  | {
      mode: 'edit';
      setId: string;
      exerciseName: string;
      reps: number;
      weight: number | null;
      unit: WeightUnit | null;
    };

interface Props {
  request: SetEditorRequest | null;
  library: ExerciseDef[];
  preferredUnit: WeightUnit;
  onSave: (v: SetEditorValue & { setId?: string }) => void;
  onDelete: (setId: string) => void;
  onClose: () => void;
  /** Create a custom exercise from a typed name ("Other"). */
  onCreateExercise: (name: string) => ExerciseDef;
}

export function SetEditorModal({
  request, library, preferredUnit, onSave, onDelete, onClose, onCreateExercise,
}: Props) {
  const { c, n } = useNeu();

  const [exercise, setExercise] = useState<ExerciseDef | null>(null);
  const [repsText, setRepsText] = useState('');
  const [weightText, setWeightText] = useState('');
  const [unit, setUnit] = useState<WeightUnit>(preferredUnit);
  const [bodyweight, setBodyweight] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!request) return;
    // Intentional: re-seed drafts whenever a new request opens the sheet.
    if (request.mode === 'add') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setExercise(request.exercise ?? null);
      setRepsText(request.prefill?.reps ? String(request.prefill.reps) : '');
      setWeightText(request.prefill?.weight != null ? String(request.prefill.weight) : '');
      setUnit(request.prefill?.unit ?? preferredUnit);
      setBodyweight(request.prefill ? request.prefill.weight == null : false);
      setPickerOpen(!request.exercise);
    } else {
      setExercise(null);
      setRepsText(String(request.reps));
      setWeightText(request.weight != null ? String(request.weight) : '');
      setUnit(request.unit ?? preferredUnit);
      setBodyweight(request.weight == null);
      setPickerOpen(false);
    }
    setSearch('');
  }, [request, preferredUnit]);

  const reps = parseInt(repsText, 10);
  const weight = bodyweight ? null : parseFloat(weightText);
  const repsOk = Number.isFinite(reps) && reps > 0;
  const weightOk = bodyweight || (Number.isFinite(weight!) && weightText.trim() !== '');
  const exerciseOk = request?.mode === 'edit' || exercise != null;
  const canSave = repsOk && weightOk && exerciseOk;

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

  const title =
    request?.mode === 'edit' ? `Edit set — ${request.exerciseName}` : 'Add set';

  const save = () => {
    if (!request || !canSave) return;
    const v = {
      reps,
      weight: bodyweight ? null : weight!,
      unit: bodyweight ? null : unit,
    };
    if (request.mode === 'edit') {
      onSave({ ...v, exerciseId: '', setId: request.setId });
    } else if (exercise) {
      onSave({ ...v, exerciseId: exercise.id });
    }
    onClose();
  };

  // Rendered inline inside this Modal: a second RN Modal (the global
  // dialog host) cannot present while this sheet is up.
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const confirmDelete = () => {
    if (request?.mode !== 'edit') return;
    setConfirmingDelete(true);
  };

  return (
    <Modal visible={request != null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: c.background }]}>
        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: c.text }]} numberOfLines={1}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={{ color: c.textSecondary, fontSize: 22, fontWeight: '700' }}>✕</Text>
          </Pressable>
        </View>

        {request?.mode === 'add' && (
          <>
            <Text style={[styles.label, { color: c.textSecondary }]}>Exercise</Text>
            <Pressable
              onPress={() => setPickerOpen(true)}
              style={[
                styles.field,
                { backgroundColor: n.insetBg, boxShadow: n.inset },
                !exercise && styles.missing,
              ]}
            >
              <Text style={{ color: exercise ? c.text : '#e53935', fontSize: 16 }}>
                {exercise ? exercise.name : 'Tap to choose…'}
              </Text>
            </Pressable>
          </>
        )}

        <View style={styles.row}>
          <View style={styles.col}>
            <Text style={[styles.label, { color: c.textSecondary }]}>Reps</Text>
            <TextInput
              value={repsText}
              onChangeText={setRepsText}
              keyboardType="number-pad"
              placeholder="10"
              placeholderTextColor={c.textSecondary}
              style={[styles.input, { backgroundColor: n.insetBg, boxShadow: n.inset, color: c.text }, !repsOk && styles.missing]}
            />
          </View>
          <View style={styles.col}>
            <Text style={[styles.label, { color: c.textSecondary }]}>Weight</Text>
            <TextInput
              value={bodyweight ? 'bodyweight' : weightText}
              onChangeText={setWeightText}
              editable={!bodyweight}
              keyboardType="decimal-pad"
              placeholder="60"
              placeholderTextColor={c.textSecondary}
              style={[styles.input, { backgroundColor: n.insetBg, boxShadow: n.inset, color: c.text }, !weightOk && styles.missing]}
            />
          </View>
        </View>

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
                <Text style={{ color: on ? c.onAccent : c.textSecondary, fontWeight: '700' }}>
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
            <Text style={{ color: bodyweight ? c.onAccent : c.textSecondary, fontWeight: '700' }}>
              BW
            </Text>
          </Pressable>
        </View>

        <View style={styles.actions}>
          {request?.mode === 'edit' ? (
            <Pressable
              onPress={confirmDelete}
              style={[styles.btn, styles.btnDanger, { borderColor: c.danger }]}
            >
              <Text style={[styles.btnText, { color: c.danger }]}>Delete</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={onClose}
              style={[styles.btn, { backgroundColor: n.insetBg, boxShadow: n.inset }]}
            >
              <Text style={[styles.btnText, { color: c.textSecondary }]}>Cancel</Text>
            </Pressable>
          )}
          <Pressable
            disabled={!canSave}
            onPress={save}
            style={[
              styles.btn,
              { backgroundColor: c.accent, boxShadow: n.raisedSmall },
              !canSave && { opacity: 0.4 },
            ]}
          >
            <Text style={[styles.btnText, { color: c.onAccent }]}>Save</Text>
          </Pressable>
        </View>

        {/* Exercise picker (add mode) */}
        <Modal visible={pickerOpen} animationType="slide" onRequestClose={() => setPickerOpen(false)}>
          <View style={[styles.pickerModal, { backgroundColor: c.background }]}>
            <View style={styles.pickerHeader}>
              <Pressable
                onPress={() => { setPickerOpen(false); setSearch(''); }}
                hitSlop={10}
                style={[styles.pickerBackBtn, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}
              >
                <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>‹</Text>
              </Pressable>
              <Text style={[styles.pickerTitle, { color: c.text }]}>Choose exercise</Text>
            </View>
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search, or type a new exercise…"
              placeholderTextColor={c.textSecondary}
              autoFocus
              style={[styles.input, { backgroundColor: n.insetBg, boxShadow: n.inset, color: c.text, marginHorizontal: 16, marginBottom: 8 }]}
            />
            <FlatList
              data={filtered}
              keyExtractor={(e) => e.id}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => { setExercise(item); setPickerOpen(false); setSearch(''); }}
                  style={styles.pickerRow}
                >
                  <Text style={{ color: c.text, fontSize: 16 }}>{item.name}</Text>
                  <Text style={{ color: c.textSecondary, fontSize: 12 }}>{item.muscleGroup}</Text>
                </Pressable>
              )}
              ListFooterComponent={
                search.trim().length > 1 ? (
                  <Pressable
                    onPress={() => {
                      const ex = onCreateExercise(search);
                      setExercise(ex);
                      setPickerOpen(false);
                      setSearch('');
                    }}
                    style={styles.pickerRow}
                  >
                    <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }}>
                      ＋ Other — add “{search.trim()}”
                    </Text>
                    <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                      Saves it to your library
                    </Text>
                  </Pressable>
                ) : (
                  <Text style={[styles.pickerHint, { color: c.textSecondary }]}>
                    Can’t find yours? Type its name above and add it.
                  </Text>
                )
              }
            />
          </View>
        </Modal>
      </View>

      {confirmingDelete && request?.mode === 'edit' && (
        <DialogCard
          title="Delete this set?"
          message="This cannot be undone."
          confirmLabel="Delete"
          cancelLabel="Cancel"
          destructive
          onClose={(ok) => {
            setConfirmingDelete(false);
            if (ok) { onDelete(request.setId); onClose(); }
          }}
        />
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#0006' },
  sheet: {
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingTop: 18, paddingBottom: 36,
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '900', flex: 1, marginRight: 12 },
  label: {
    fontSize: 11, fontWeight: '600', textTransform: 'uppercase',
    letterSpacing: 1, marginTop: 14, marginBottom: 6,
  },
  field: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, borderWidth: 1.5, borderColor: 'transparent' },
  input: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, fontSize: 16, borderWidth: 1.5, borderColor: 'transparent' },
  missing: { borderColor: '#d64545' },
  row: { flexDirection: 'row', gap: 12 },
  col: { flex: 1 },
  toggleRow: { flexDirection: 'row', gap: 8 },
  toggle: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 20 },
  btn: { flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  btnDanger: { borderWidth: 1 },
  btnText: { fontWeight: '700', fontSize: 15 },
  pickerModal: { flex: 1, paddingTop: 64 },
  pickerHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, marginBottom: 10,
  },
  pickerBackBtn: {
    width: 36, height: 36, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center',
  },
  pickerTitle: { fontSize: 20, fontWeight: '900' },
  pickerHint: {
    fontSize: 12.5, fontWeight: '600', textAlign: 'center',
    paddingVertical: 18, paddingHorizontal: 24,
  },
  pickerRow: { paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#8884' },
});
