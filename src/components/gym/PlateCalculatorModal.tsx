/**
 * Plate calculator — "what do I load for 72.5 kg?"
 * Greedy breakdown per side, kg or lb plate sets, adjustable bar.
 */

import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import {
  DEFAULT_BAR_KG, DEFAULT_BAR_LB, PLATES_KG, PLATES_LB, plateBreakdown,
} from '@/lib/fitness/strength';
import type { WeightUnit } from '@/lib/parser/types';
import { useNeu } from '@/components/ui/neu';

/** Monochrome plate shades — heavier plates read darker. */
const PLATE_SHADES: Record<string, string> = {
  '45': '#23262b', '35': '#3a3e45', '25': '#23262b', '20': '#3a3e45',
  '15': '#51565e', '10': '#686d75', '5': '#878c94', '2.5': '#a4a9b0',
  '1.25': '#c0c4ca',
};

interface Props {
  visible: boolean;
  initialUnit: WeightUnit;
  onClose: () => void;
}

export function PlateCalculatorModal({ visible, initialUnit, onClose }: Props) {
  const { c, n } = useNeu();

  const [unit, setUnit] = useState<WeightUnit>(initialUnit === 'lb' ? 'lb' : 'kg');
  const [targetText, setTargetText] = useState('');
  const [barText, setBarText] = useState('');

  const bar = parseFloat(barText) || (unit === 'kg' ? DEFAULT_BAR_KG : DEFAULT_BAR_LB);
  const target = parseFloat(targetText);

  const result = useMemo(() => {
    if (!Number.isFinite(target) || target <= 0) return null;
    return plateBreakdown(target, bar, unit === 'kg' ? PLATES_KG : PLATES_LB);
  }, [target, bar, unit]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <View style={[styles.sheet, { backgroundColor: c.background }]}>
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: c.text }]}>Plate calculator</Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <Text style={[styles.close, { color: c.textSecondary }]}>✕</Text>
            </Pressable>
          </View>

          <View style={styles.row}>
            <View style={{ flex: 2 }}>
              <Text style={[styles.label, { color: c.textSecondary }]}>Target ({unit})</Text>
              <TextInput
                value={targetText}
                onChangeText={setTargetText}
                placeholder={unit === 'kg' ? '100' : '225'}
                placeholderTextColor={c.textSecondary}
                keyboardType="decimal-pad"
                autoFocus
                style={[styles.input, { backgroundColor: n.insetBg, boxShadow: n.inset, color: c.text }]}
              />
            </View>
            <View style={{ flex: 1.4 }}>
              <Text style={[styles.label, { color: c.textSecondary }]}>Bar</Text>
              <TextInput
                value={barText}
                onChangeText={setBarText}
                placeholder={String(unit === 'kg' ? DEFAULT_BAR_KG : DEFAULT_BAR_LB)}
                placeholderTextColor={c.textSecondary}
                keyboardType="decimal-pad"
                style={[styles.input, { backgroundColor: n.insetBg, boxShadow: n.inset, color: c.text }]}
              />
            </View>
            <View style={styles.unitCol}>
              {(['kg', 'lb'] as WeightUnit[]).map((u) => (
                <Pressable
                  key={u}
                  onPress={() => setUnit(u)}
                  style={[
                    styles.unitBtn,
                    unit === u
                      ? { backgroundColor: c.accent, boxShadow: n.raisedSmall }
                      : { backgroundColor: n.insetBg, boxShadow: n.inset },
                  ]}
                >
                  <Text
                    style={{
                      color: unit === u ? c.onAccent : c.textSecondary,
                      fontWeight: '700',
                    }}
                  >
                    {u}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {result && (
            <>
              <Text style={[styles.perSide, { color: c.text }]}>
                Per side:{' '}
                {result.perSide.length
                  ? result.perSide.join(' + ')
                  : 'empty bar'}
              </Text>

              {/* Half-bar visual */}
              <View style={styles.barRow}>
                <View style={[styles.barShaft, { backgroundColor: c.textSecondary }]} />
                {result.perSide.map((p, i) => (
                  <View
                    key={`${p}-${i}`}
                    style={[
                      styles.plate,
                      {
                        height: 26 + Math.min(p, 25) * 2.2,
                        backgroundColor: PLATE_SHADES[String(p)] ?? '#686d75',
                        boxShadow: n.raisedSmall,
                      },
                    ]}
                  >
                    <Text style={[styles.plateText, { color: p >= 5 ? '#fff' : '#17191c' }]}>
                      {p}
                    </Text>
                  </View>
                ))}
              </View>

              <Text
                style={[
                  styles.achieved,
                  { color: result.exact ? c.success : '#fb8c00' },
                ]}
              >
                {result.exact
                  ? `= ${result.achieved} ${unit} ✓`
                  : `Closest: ${result.achieved} ${unit} (can't hit ${target} exactly)`}
              </Text>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' },
  sheet: {
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingTop: 18, paddingBottom: 34,
  },
  headerRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: { fontSize: 20, fontWeight: '800', letterSpacing: 0.2 },
  close: { fontSize: 20, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-end' },
  label: {
    fontSize: 11, fontWeight: '600', textTransform: 'uppercase',
    letterSpacing: 1, marginBottom: 5,
  },
  input: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 18 },
  unitCol: { flexDirection: 'row', gap: 8 },
  unitBtn: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11 },
  perSide: { fontSize: 16, fontWeight: '800', marginTop: 18 },
  barRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, height: 90 },
  barShaft: { width: 46, height: 8, borderRadius: 4 },
  plate: {
    width: 20, borderRadius: 5, marginLeft: 3,
    alignItems: 'center', justifyContent: 'center',
  },
  plateText: { fontSize: 8, fontWeight: '900' },
  achieved: { fontSize: 14, fontWeight: '800', marginTop: 10 },
});
