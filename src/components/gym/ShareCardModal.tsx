/**
 * Share card — renders today's workout as a story-sized image and opens
 * the share sheet. The card uses fixed brand colors (not the app theme)
 * so it always looks right on Instagram/WhatsApp.
 */

import React, { useRef } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import ViewShot from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { alertDialog } from '@/components/ui/AppDialog';
import { useNeu } from '@/components/ui/neu';

export interface ShareSummary {
  dateLabel: string; // e.g. "Tue, 9 Dec"
  totalSets: number;
  totalKg: number;
  streak: number; // 0 to hide
  exercises: { name: string; top: string }[]; // top set label per exercise
}

const INK = '#15171a';
const PAPER = '#f2f3f5';
const GOLD = '#d9a827';
const MUTED = '#9aa0a8';

export function ShareCardModal({
  summary, visible, onClose,
}: {
  summary: ShareSummary;
  visible: boolean;
  onClose: () => void;
}) {
  const { c, n } = useNeu();
  const shotRef = useRef<React.ComponentRef<typeof ViewShot>>(null);

  const share = async () => {
    try {
      const uri = await shotRef.current?.capture?.();
      if (!uri) return;
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your workout' });
    } catch (e) {
      await alertDialog('Share failed', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <ViewShot ref={shotRef} options={{ format: 'png', quality: 1 }} style={styles.shot}>
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.brand}>SayRep</Text>
              <Text style={styles.date}>{summary.dateLabel}</Text>
            </View>

            <Text style={styles.bigNumber}>
              {summary.totalKg.toLocaleString()} <Text style={styles.bigUnit}>kg</Text>
            </Text>
            <Text style={styles.bigCaption}>
              lifted · {summary.totalSets} set{summary.totalSets === 1 ? '' : 's'}
              {summary.streak > 0 ? ` · 🔥 ${summary.streak}-day streak` : ''}
            </Text>

            <View style={styles.divider} />

            {summary.exercises.slice(0, 5).map((e) => (
              <View key={e.name} style={styles.exRow}>
                <Text style={styles.exName} numberOfLines={1}>{e.name}</Text>
                <Text style={styles.exTop}>{e.top}</Text>
              </View>
            ))}

            <Text style={styles.footer}>logged by voice 🎙</Text>
          </View>
        </ViewShot>

        <View style={styles.btnRow}>
          <Pressable
            onPress={onClose}
            style={[styles.btn, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}
          >
            <Text style={{ color: c.textSecondary, fontWeight: '700', fontSize: 16 }}>Close</Text>
          </Pressable>
          <Pressable
            onPress={share}
            style={[styles.btn, { backgroundColor: c.accent, boxShadow: n.raisedSmall }]}
          >
            <Text style={{ color: c.onAccent, fontWeight: '700', fontSize: 16 }}>Share</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center', justifyContent: 'center', padding: 24,
  },
  shot: { alignSelf: 'stretch' },
  card: {
    backgroundColor: INK, borderRadius: 24, padding: 26,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { color: PAPER, fontSize: 20, fontWeight: '900', letterSpacing: 0.5 },
  date: { color: MUTED, fontSize: 13, fontWeight: '600' },
  bigNumber: { color: PAPER, fontSize: 52, fontWeight: '900', marginTop: 22 },
  bigUnit: { color: GOLD, fontSize: 26, fontWeight: '800' },
  bigCaption: { color: MUTED, fontSize: 14, fontWeight: '600', marginTop: 4 },
  divider: { height: 1, backgroundColor: '#2a2d31', marginVertical: 18 },
  exRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 6, gap: 12,
  },
  exName: { color: PAPER, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  exTop: { color: GOLD, fontSize: 14, fontWeight: '800' },
  footer: { color: MUTED, fontSize: 11, fontWeight: '600', marginTop: 18, textAlign: 'center' },
  btnRow: { flexDirection: 'row', gap: 12, marginTop: 18, alignSelf: 'stretch' },
  btn: {
    flex: 1, borderRadius: 14, paddingVertical: 13, alignItems: 'center',
  },
});
