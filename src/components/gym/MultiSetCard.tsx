/**
 * Multi-set confirmation card (Pro): one utterance parsed into several sets —
 * "dumbbell curl 10 kg 20 reps, 12 kg 18 reps, 15 kg 10 reps". Shows every
 * set as a row; Save all logs the valid ones in one tap.
 */

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import type { ParsedSet } from '@/lib/parser/types';
import { useNeu } from '@/components/ui/neu';
import { IconCheck } from '@/components/ui/icons';

interface Props {
  cards: ParsedSet[];
  onConfirm: () => void;
  onDiscard: () => void;
}

const rowValid = (p: ParsedSet) =>
  p.exercise != null && p.reps != null && p.reps.length > 0 &&
  (p.bodyweight || p.weight != null);

export function MultiSetCard({ cards, onConfirm, onDiscard }: Props) {
  const { c, n } = useNeu();
  const valid = cards.filter(rowValid);
  const title = cards[0]?.exercise?.exercise.name ?? 'Multiple sets';

  return (
    <Animated.View
      entering={FadeInDown.springify().damping(16)}
      exiting={FadeOut.duration(150)}
      style={[styles.cardWrap, { backgroundColor: c.background, boxShadow: n.raised }]}
    >
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: c.text }]}>{title}</Text>
        <View style={[styles.countPill, { backgroundColor: c.gold }]}>
          <Text style={styles.countPillText}>{cards.length} sets</Text>
        </View>
      </View>
      {cards[0]?.rawTranscript ? (
        <Text style={[styles.transcript, { color: c.textSecondary }]} numberOfLines={2}>
          “{cards[0].rawTranscript}”
        </Text>
      ) : null}

      <View style={[styles.rows, { backgroundColor: n.insetBg, boxShadow: n.inset }]}>
        {cards.map((p, i) => {
          const ok = rowValid(p);
          const sameExercise = p.exercise?.exercise.name === title;
          return (
            <View
              key={i}
              style={[
                styles.row,
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#8883' },
              ]}
            >
              <Text style={[styles.rowNum, { color: c.textSecondary }]}>Set {i + 1}</Text>
              <Text style={[styles.rowText, { color: ok ? c.text : '#d64545' }]} numberOfLines={1}>
                {!sameExercise && p.exercise ? `${p.exercise.exercise.name} · ` : ''}
                {p.reps?.join('/') ?? '?'} reps
                {p.bodyweight ? ' · BW' : p.weight != null ? ` @ ${p.weight} ${p.unit ?? ''}` : ' @ ?'}
              </Text>
              {ok && <IconCheck size={15} color={c.gold} />}
            </View>
          );
        })}
      </View>

      {valid.length < cards.length && (
        <Text style={styles.invalidHint}>
          Rows in red are incomplete and will be skipped.
        </Text>
      )}

      <View style={styles.actions}>
        <Pressable
          onPress={onDiscard}
          style={[styles.btn, { backgroundColor: n.insetBg, boxShadow: n.inset }]}
        >
          <Text style={[styles.btnText, { color: c.textSecondary }]}>Discard</Text>
        </Pressable>
        <Pressable
          disabled={valid.length === 0}
          onPress={onConfirm}
          style={[
            styles.btn,
            { backgroundColor: c.accent, boxShadow: n.raisedSmall },
            valid.length === 0 && { opacity: 0.4 },
          ]}
        >
          <Text style={[styles.btnText, { color: c.onAccent }]}>
            Save {valid.length} set{valid.length === 1 ? '' : 's'}
          </Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cardWrap: { borderRadius: 20, padding: 16, marginHorizontal: 16, marginTop: 8 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 20, fontWeight: '800', letterSpacing: 0.2, flex: 1, marginRight: 10 },
  countPill: { borderRadius: 11, paddingHorizontal: 10, paddingVertical: 4 },
  countPillText: { color: '#15171a', fontSize: 12, fontWeight: '900' },
  transcript: { fontSize: 13, fontStyle: 'italic', marginTop: 4 },
  rows: { borderRadius: 14, paddingHorizontal: 14, marginTop: 12 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, gap: 10 },
  rowNum: { fontSize: 12, fontWeight: '800', width: 42 },
  rowText: { fontSize: 15, fontWeight: '700', flex: 1 },
  invalidHint: { color: '#d64545', fontSize: 12, fontWeight: '600', marginTop: 8 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 14 },
  btn: { flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  btnText: { fontWeight: '700', fontSize: 15 },
});
