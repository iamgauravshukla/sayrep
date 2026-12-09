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
import { LogoMark } from '@/components/ui/Logo';
import { IconFlame, IconMic } from '@/components/ui/icons';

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
              <View style={styles.brandRow}>
                <LogoMark size={22} />
                <Text style={styles.brand}>SayRep</Text>
              </View>
              <Text style={styles.date}>{summary.dateLabel}</Text>
            </View>

            <Text style={styles.bigNumber}>
              {summary.totalKg.toLocaleString()} <Text style={styles.bigUnit}>kg</Text>
            </Text>
            <View style={styles.bigCaptionRow}>
              <Text style={styles.bigCaption}>
                lifted · {summary.totalSets} set{summary.totalSets === 1 ? '' : 's'}
              </Text>
              {summary.streak > 0 && (
                <>
                  <Text style={styles.bigCaption}> · </Text>
                  <IconFlame size={13} color="#e05d38" />
                  <Text style={styles.bigCaption}> {summary.streak}-day streak</Text>
                </>
              )}
            </View>

            <View style={styles.divider} />

            {summary.exercises.slice(0, 5).map((e) => (
              <View key={e.name} style={styles.exRow}>
                <Text style={styles.exName} numberOfLines={1}>{e.name}</Text>
                <Text style={styles.exTop}>{e.top}</Text>
              </View>
            ))}

            <View style={styles.footerRow}>
              <IconMic size={13} color="#8b9099" />
              <Text style={styles.footer}>logged by voice</Text>
            </View>
          </View>
        </ViewShot>

        <View style={styles.btnRow}>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && { opacity: 0.8 }]}
          >
            <Text style={{ color: PAPER, fontWeight: '700', fontSize: 16 }}>Close</Text>
          </Pressable>
          <Pressable
            onPress={share}
            style={({ pressed }) => [styles.btn, styles.btnGold, pressed && { opacity: 0.85 }]}
          >
            <Text style={{ color: INK, fontWeight: '800', fontSize: 16 }}>Share</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center', justifyContent: 'center', padding: 24,
  },
  shot: { alignSelf: 'stretch' },
  card: {
    backgroundColor: INK, borderRadius: 24, padding: 26,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { color: PAPER, fontSize: 20, fontWeight: '900', letterSpacing: 0.5 },
  date: { color: MUTED, fontSize: 13, fontWeight: '600' },
  bigNumber: { color: PAPER, fontSize: 52, fontWeight: '900', marginTop: 22 },
  bigUnit: { color: GOLD, fontSize: 26, fontWeight: '800' },
  bigCaptionRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  bigCaption: { color: MUTED, fontSize: 14, fontWeight: '600' },
  divider: { height: 1, backgroundColor: '#2a2d31', marginVertical: 18 },
  exRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 6, gap: 12,
  },
  exName: { color: PAPER, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  exTop: { color: GOLD, fontSize: 14, fontWeight: '800' },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 18 },
  footer: { color: MUTED, fontSize: 11, fontWeight: '600' },
  btnRow: { flexDirection: 'row', gap: 12, marginTop: 18, alignSelf: 'stretch' },
  btn: {
    flex: 1, borderRadius: 14, paddingVertical: 13, alignItems: 'center',
  },
  // Flat on the dark backdrop — neumorphic shadows read as a glow here.
  btnGhost: { backgroundColor: 'rgba(255,255,255,0.14)' },
  btnGold: { backgroundColor: GOLD },
});
