/**
 * Models & settings screen: download/activate/delete voice packs (shown with
 * generic names only — no file names or source URLs), pick the preferred
 * unit, rest duration.
 */

import React, { useEffect } from 'react';
import {
  Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { confirmDialog } from '@/components/ui/AppDialog';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNeu } from '@/components/ui/neu';
import { useModelStore } from '@/store/modelStore';
import { useWorkoutStore } from '@/store/workoutStore';
import { useThemeStore, type ThemeMode } from '@/store/themeStore';
import { healthSupported } from '@/lib/health/appleHealth';
import { isHealthSyncEnabled, setHealthSyncEnabled } from '@/lib/health/healthSync';
import {
  getWorkoutReminderHour, isWorkoutReminderEnabled, setWorkoutReminder,
} from '@/lib/notifications';
import { formatBytes } from '@/lib/models/modelManager';
import { useProStore } from '@/store/proStore';

export default function ModelsScreen() {
  const { c, n } = useNeu();
  const pro = useProStore((s) => s.isPro);
  const openPaywall = useProStore((s) => s.openPaywall);
  const m = useModelStore();
  const w = useWorkoutStore();
  const theme = useThemeStore();
  const [healthSync, setHealthSync] = React.useState(isHealthSyncEnabled());
  const [reminderHour, setReminderHour] = React.useState(() =>
    isWorkoutReminderEnabled() ? getWorkoutReminderHour() : 0,
  );

  useEffect(() => {
    m.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
      <ScrollView>
        <Text style={[styles.title, { color: c.text }]}>Voice packs</Text>
        <Text style={[styles.subtitle, { color: c.textSecondary }]}>
          Everything runs on your phone. A voice pack is downloaded once and works
          fully offline; audio never leaves the device.
        </Text>

        {m.error ? (
          <View style={[styles.errorBox, { backgroundColor: c.danger, boxShadow: n.raisedSmall }]}>
            <Text style={styles.errorText}>{m.error}</Text>
          </View>
        ) : null}

        {m.statuses.map((st) => {
          const prog = m.progress[st.spec.id];
          const downloading = prog !== undefined;
          return (
            <View key={st.spec.id} style={[styles.card, { backgroundColor: c.background, boxShadow: n.raised }]}>
              <View style={styles.cardHeader}>
                <Text style={[styles.cardTitle, { color: c.text }]}>{st.spec.label}</Text>
                {st.active && st.state === 'ready' && (
                  <Text style={[styles.activeBadge, { color: c.success, borderColor: c.success }]}>ACTIVE</Text>
                )}
              </View>
              <Text style={[styles.cardDesc, { color: c.textSecondary }]}>
                {st.spec.description}
              </Text>

              {downloading ? (
                <>
                  <View style={[styles.progressTrack, { backgroundColor: n.insetBg, boxShadow: n.inset }]}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${Math.round(prog * 100)}%`, backgroundColor: c.accent },
                      ]}
                    />
                  </View>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: c.textSecondary }}>
                      {Math.round(prog * 100)}% · {formatBytes(prog * st.spec.sizeBytes)} / {formatBytes(st.spec.sizeBytes)}
                    </Text>
                    <Pressable onPress={() => m.cancel(st.spec)}>
                      <Text style={[styles.linkDanger, { color: c.danger }]}>Cancel</Text>
                    </Pressable>
                  </View>
                </>
              ) : st.state === 'ready' ? (
                <View style={styles.rowBetween}>
                  <Text style={{ color: c.textSecondary }}>
                    On device · {formatBytes(st.bytesOnDisk)}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 16 }}>
                    {!st.active && (
                      <Pressable onPress={() => m.activate(st.spec)}>
                        <Text style={[styles.link, { color: c.text }]}>Use this</Text>
                      </Pressable>
                    )}
                    <Pressable
                      onPress={async () => {
                        const ok = await confirmDialog({
                          title: 'Delete voice pack?',
                          message: `The ${st.spec.label} pack will be removed from this device.`,
                          confirmLabel: 'Delete',
                          destructive: true,
                        });
                        if (ok) m.remove(st.spec);
                      }}
                    >
                      <Text style={[styles.linkDanger, { color: c.danger }]}>Delete</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable
                  onPress={() => {
                    if (st.spec.id === 'small-en-q5' && !pro) {
                      openPaywall();
                      return;
                    }
                    m.startDownload(st.spec);
                  }}
                  style={[styles.downloadBtn, { backgroundColor: c.accent, boxShadow: n.raisedSmall }]}
                >
                  <Text style={[styles.downloadBtnText, { color: c.onAccent }]}>
                    {st.spec.id === 'small-en-q5' && !pro
                      ? 'Unlock with Pro'
                      : st.state === 'partial'
                        ? 'Resume download'
                        : `Download (${formatBytes(st.spec.sizeBytes)})`}
                  </Text>
                </Pressable>
              )}
            </View>
          );
        })}

        <Text style={[styles.sectionTitle, { color: c.text }]}>Preferences</Text>
        <View style={[styles.card, { backgroundColor: c.background, boxShadow: n.raised }]}>
          <View style={styles.rowBetween}>
            <Text style={{ color: c.text, fontSize: 16 }}>Default unit</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['kg', 'lb'] as const).map((u) => (
                <Pressable
                  key={u}
                  onPress={() => w.setPreferredUnit(u)}
                  style={[
                    styles.toggle,
                    w.preferredUnit === u
                      ? { backgroundColor: c.accent, boxShadow: n.raisedSmall }
                      : { backgroundColor: n.insetBg, boxShadow: n.inset },
                  ]}
                >
                  <Text
                    style={{
                      color: w.preferredUnit === u ? c.onAccent : c.textSecondary,
                      fontWeight: '700',
                    }}
                  >
                    {u}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={[styles.rowBetween, { marginTop: 16 }]}>
            <Text style={{ color: c.text, fontSize: 16 }}>Rest timer</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[60, 90, 120, 180].map((sec) => (
                <Pressable
                  key={sec}
                  onPress={() => w.setRestDuration(sec)}
                  style={[
                    styles.toggle,
                    w.restDurationSec === sec
                      ? { backgroundColor: c.accent, boxShadow: n.raisedSmall }
                      : { backgroundColor: n.insetBg, boxShadow: n.inset },
                  ]}
                >
                  <Text
                    style={{
                      color: w.restDurationSec === sec ? c.onAccent : c.textSecondary,
                      fontWeight: '700',
                    }}
                  >
                    {sec}s
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={[styles.rowBetween, { marginTop: 16 }]}>
            <Text style={{ color: c.text, fontSize: 16 }}>Appearance</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['system', 'light', 'dark'] as ThemeMode[]).map((mode) => (
                <Pressable
                  key={mode}
                  onPress={() => theme.setMode(mode)}
                  style={[
                    styles.toggle,
                    theme.mode === mode
                      ? { backgroundColor: c.accent, boxShadow: n.raisedSmall }
                      : { backgroundColor: n.insetBg, boxShadow: n.inset },
                  ]}
                >
                  <Text
                    style={{
                      color: theme.mode === mode ? c.onAccent : c.textSecondary,
                      fontWeight: '700',
                      textTransform: 'capitalize',
                    }}
                  >
                    {mode === 'system' ? 'Auto' : mode}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={[styles.rowBetween, { marginTop: 16 }]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={{ color: c.text, fontSize: 16 }}>Reminder</Text>
              <Text style={{ color: c.textSecondary, fontSize: 12, marginTop: 2 }}>
                Nudge if nothing is logged by…
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[0, 18, 19, 20].map((hour) => (
                <Pressable
                  key={hour}
                  onPress={() => {
                    setReminderHour(hour);
                    void setWorkoutReminder(hour > 0, hour > 0 ? hour : undefined);
                  }}
                  style={[
                    styles.toggle,
                    reminderHour === hour
                      ? { backgroundColor: c.accent, boxShadow: n.raisedSmall }
                      : { backgroundColor: n.insetBg, boxShadow: n.inset },
                  ]}
                >
                  <Text
                    style={{
                      color: reminderHour === hour ? c.onAccent : c.textSecondary,
                      fontWeight: '700',
                    }}
                  >
                    {hour === 0 ? 'Off' : `${hour - 12}pm`}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          {healthSupported && (
            <View style={[styles.rowBetween, { marginTop: 16 }]}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={{ color: c.text, fontSize: 16 }}>Health sync</Text>
                <Text style={{ color: c.textSecondary, fontSize: 12, marginTop: 2 }}>
                  Save workouts to Apple Health
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {[true, false].map((on) => (
                  <Pressable
                    key={String(on)}
                    onPress={() => { setHealthSyncEnabled(on); setHealthSync(on); }}
                    style={[
                      styles.toggle,
                      healthSync === on
                        ? { backgroundColor: c.accent, boxShadow: n.raisedSmall }
                        : { backgroundColor: n.insetBg, boxShadow: n.inset },
                    ]}
                  >
                    <Text
                      style={{
                        color: healthSync === on ? c.onAccent : c.textSecondary,
                        fontWeight: '700',
                      }}
                    >
                      {on ? 'On' : 'Off'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        </View>
        <View style={{ height: 48 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { fontSize: 28, fontWeight: '900', paddingHorizontal: 16, paddingTop: 8 },
  subtitle: { fontSize: 13, paddingHorizontal: 16, marginTop: 4, lineHeight: 18 },
  sectionTitle: { fontSize: 20, fontWeight: '800', paddingHorizontal: 16, marginTop: 24 },
  card: { borderRadius: 14, padding: 14, marginHorizontal: 16, marginTop: 12 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 17, fontWeight: '800' },
  activeBadge: {
    fontWeight: '800', fontSize: 11, letterSpacing: 0.5,
    borderWidth: 1, borderRadius: 6,
    paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden',
  },
  cardDesc: { fontSize: 13, marginTop: 4, marginBottom: 10 },
  progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden', marginBottom: 6 },
  progressFill: { height: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { fontWeight: '700' },
  linkDanger: { fontWeight: '700' },
  downloadBtn: { borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  downloadBtnText: { fontWeight: '700' },
  errorBox: { borderRadius: 12, margin: 16, padding: 12 },
  errorText: { color: 'white', fontWeight: '600' },
  toggle: {
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10,
  },
});
