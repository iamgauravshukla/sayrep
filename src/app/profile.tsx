/**
 * Profile tab: BMI profile, daily weight log, gym check-in with points &
 * streaks, and the weekly tracker anchored to the day the user joined.
 * Everything lives in on-device SQLite.
 */

import React, { useCallback, useMemo, useState } from 'react';
import {
  Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import Constants from 'expo-constants';
import { alertDialog, confirmDialog } from '@/components/ui/AppDialog';
import { IconCrown, IconFlame, TierIcon } from '@/components/ui/icons';
import { AchievementsModal } from '@/components/gym/AchievementsModal';
import { useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { buildReportHtml } from '@/lib/export/pdfReport';
import { exportFullBackup, importFullBackup } from '@/lib/db/database';
import { levelForPoints } from '@/lib/fitness/strength';
import { LogoMark, TAGLINE } from '@/components/ui/Logo';
import { useNeu } from '@/components/ui/neu';
import { useProfileStore } from '@/store/profileStore';
import { useProStore } from '@/store/proStore';
import { useWorkoutStore } from '@/store/workoutStore';
import {
  bmiBand, bmiGaugeFraction, BMI_BANDS, dateKey, LB_PER_KG, parseKey,
  type Sex,
} from '@/lib/fitness/fitness';

export default function ProfileScreen() {
  const { c, n } = useNeu();
  const p = useProfileStore();
  const pro = useProStore((s) => s.isPro);
  const openPaywall = useProStore((s) => s.openPaywall);
  const unit = useWorkoutStore((s) => s.preferredUnit);

  const [weightDraft, setWeightDraft] = useState('');
  const [justEarned, setJustEarned] = useState<{ points: number; streak: number } | null>(null);
  const [achievementsOpen, setAchievementsOpen] = useState(false);

  useFocusEffect(useCallback(() => p.load(), [])); // eslint-disable-line react-hooks/exhaustive-deps

  const kgToDisplay = (kg: number) =>
    unit === 'kg' ? kg : Math.round(kg * LB_PER_KG * 10) / 10;

  const weekNumber = useMemo(() => {
    const days = Math.max(
      0,
      // eslint-disable-next-line react-hooks/purity -- "weeks since join" needs the clock
      Math.floor((Date.now() - parseKey(p.joinDate).getTime()) / 86_400_000),
    );
    return Math.floor(days / 7) + 1;
  }, [p.joinDate]);

  const weightByDate = useMemo(
    () => new Map(p.weights.map((w) => [w.date, w.weightKg])),
    [p.weights],
  );
  const checkinDates = useMemo(
    () => new Set(p.checkins.map((ci) => ci.date)),
    [p.checkins],
  );

  // Last 14 weight entries, oldest first, for the mini chart.
  const chart = useMemo(() => {
    const entries = [...p.weights].slice(0, 14).reverse();
    if (entries.length === 0) return null;
    const values = entries.map((e) => e.weightKg);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = Math.max(0.1, max - min);
    return { entries, min, max, span };
  }, [p.weights]);

  const weekDelta = useMemo(() => {
    if (p.weights.length < 2) return null;
    const latest = p.weights[0];
    const weekAgo = p.weights.find(
      (w) => parseKey(latest.date).getTime() - parseKey(w.date).getTime() >= 6 * 86_400_000,
    );
    if (!weekAgo) return null;
    return Math.round((latest.weightKg - weekAgo.weightKg) * 10) / 10;
  }, [p.weights]);

  const onCheckIn = () => {
    const res = p.checkIn();
    if (res) {
      setJustEarned(res);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const onLogWeight = () => {
    const v = parseFloat(weightDraft);
    if (!Number.isFinite(v) || v <= 0) return;
    p.logWeight(v);
    setWeightDraft('');
    Keyboard.dismiss();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const band = p.bmiValue != null ? bmiBand(p.bmiValue) : null;
  const lvl = levelForPoints(p.totalPoints);

  const onBackup = async () => {
    try {
      const json = exportFullBackup();
      const stamp = dateKey(new Date()).replace(/-/g, '');
      const file = new File(Paths.cache, `sayrep-backup-${stamp}.json`);
      if (file.exists) file.delete();
      file.create();
      file.write(json);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, {
          mimeType: 'application/json',
          dialogTitle: 'Save your SayRep backup',
        });
      } else {
        await alertDialog('Backup ready', `Saved to:\n${file.uri}`);
      }
    } catch (e) {
      await alertDialog('Backup failed', e instanceof Error ? e.message : String(e));
    }
  };

  const onRestore = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'public.json', 'public.text'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.length) return;
      const json = await new File(picked.assets[0].uri).text();
      const ok = await confirmDialog({
        title: 'Restore backup?',
        message:
          'This replaces ALL current data — workouts, weights, check-ins and settings — with the backup. This cannot be undone.',
        confirmLabel: 'Replace everything',
        destructive: true,
      });
      if (!ok) return;
      try {
        const res = importFullBackup(json);
        p.load();
        void useWorkoutStore.getState().initApp();
        await alertDialog('Restored ✓', `${res.sets} sets and ${res.checkins} check-ins are back.`);
      } catch (e) {
        await alertDialog('Restore failed', e instanceof Error ? e.message : String(e));
      }
    } catch (e) {
      await alertDialog('Restore failed', e instanceof Error ? e.message : String(e));
    }
  };

  const [exporting, setExporting] = useState(false);
  const onExportPdf = async () => {
    if (exporting) return;
    if (!pro) {
      openPaywall();
      return;
    }
    setExporting(true);
    try {
      const { uri } = await Print.printToFileAsync({ html: buildReportHtml() });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          UTI: 'com.adobe.pdf',
          dialogTitle: 'Save your progress report',
        });
      } else {
        await alertDialog('Report ready', `Saved to:\n${uri}`);
      }
    } catch (e) {
      await alertDialog('Export failed', e instanceof Error ? e.message : String(e));
    } finally {
      setExporting(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        {/* Header */}
        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: c.text }]}>
            {p.name ? `Hey, ${p.name}` : 'You'}
          </Text>
          <View style={[styles.pointsPill, { flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
            <TierIcon tier={lvl.current.name} size={15} />
            <Text style={[styles.pointsPillText, { color: c.gold }]}>
              {p.totalPoints} pts
            </Text>
          </View>
        </View>

        {/* Level progress — tap for the full achievements screen */}
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setAchievementsOpen(true);
          }}
          style={({ pressed }) => [styles.levelRow, pressed && { opacity: 0.7 }]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <TierIcon tier={lvl.current.name} size={18} />
            <Text style={[styles.levelName, { color: c.text }]}>
              {lvl.current.name}{'  '}
              <Text style={{ color: c.textSecondary, fontWeight: '700' }}>›</Text>
            </Text>
          </View>
          <View style={[styles.levelTrack, { backgroundColor: n.insetBg, boxShadow: n.inset }]}>
            <View style={[styles.levelFill, { width: `${Math.round(lvl.progress * 100)}%` }]} />
          </View>
          <Text style={[styles.levelNext, { color: c.textSecondary }]}>
            {lvl.next
              ? `${lvl.next.min - p.totalPoints} pts to ${lvl.next.name} · tap to see progress`
              : 'Elite — top of the ladder!'}
          </Text>
        </Pressable>

        {/* ——— Daily check-in ——— */}
        <View style={[styles.hero, { backgroundColor: c.accent, boxShadow: n.raised }, p.checkedInToday && { opacity: 0.92 }]}>
          <Text style={[styles.heroKicker, { color: c.onAccent, opacity: 0.55 }]}>DAILY GYM CHECK-IN</Text>
          {p.checkedInToday ? (
            <>
              <Text style={[styles.heroBig, { color: c.onAccent }]}>
                Checked in!{justEarned ? ` +${justEarned.points} pts` : ''}
              </Text>
              <View style={styles.streakRow}>
                <IconFlame size={14} color={c.onAccent} />
                <Text style={[styles.heroSub, { color: c.onAccent, opacity: 0.7 }]}>
                  {p.streak}-day streak · come back tomorrow for{' '}
                  +{Math.min(20, 10 + p.streak * 2)} pts
                </Text>
              </View>
            </>
          ) : (
            <>
              <Text style={[styles.heroBig, { color: c.onAccent }]}>Hit the gym today?</Text>
              <Pressable
                onPress={onCheckIn}
                style={({ pressed }) => [
                  styles.checkinBtn,
                  { backgroundColor: c.background },
                  pressed && { transform: [{ scale: 0.97 }] },
                ]}
              >
                <Text style={[styles.checkinBtnText, { color: c.text }]}>Check in</Text>
              </Pressable>
              <View style={styles.streakRow}>
                {p.streak > 0 && <IconFlame size={14} color={c.onAccent} />}
                <Text style={[styles.heroSub, { color: c.onAccent, opacity: 0.7 }]}>
                  {p.streak > 0
                    ? `${p.streak}-day streak on the line`
                    : `Earn ${10} pts — streaks earn up to 20`}
                </Text>
              </View>
            </>
          )}
        </View>

        {/* ——— Weekly tracker ——— */}
        <View style={[styles.card, { backgroundColor: c.background, boxShadow: n.raised }]}>
          <View style={styles.cardHeaderRow}>
            <Text style={[styles.cardTitle, { color: c.text }]}>This week</Text>
            <Text style={[styles.cardMeta, { color: c.textSecondary }]}>
              Week {weekNumber} of your journey
            </Text>
          </View>
          <View style={styles.weekRow}>
            {p.week.map((d) => {
              const checked = checkinDates.has(d.key);
              const weighed = weightByDate.has(d.key);
              return (
                <View key={d.key} style={styles.weekDay}>
                  <View
                    style={[
                      styles.dayDot,
                      { borderColor: c.backgroundSelected },
                      checked && styles.dayDotChecked,
                      !checked && weighed && styles.dayDotWeighed,
                      d.isToday && [styles.dayDotToday, { borderColor: c.text }],
                      d.isFuture && { opacity: 0.35 },
                    ]}
                  >
                    <Text style={styles.dayDotText}>
                      {checked ? '✓' : weighed ? '○' : ''}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.dayLabel,
                      { color: d.isToday ? c.text : c.textSecondary },
                      d.isToday && { fontWeight: '900' },
                    ]}
                  >
                    {d.label}
                  </Text>
                </View>
              );
            })}
          </View>
          <Text style={[styles.legend, { color: c.textSecondary }]}>
            ✓ checked in · ○ weight logged
          </Text>
        </View>

        {/* ——— Weight log ——— */}
        <View style={[styles.card, { backgroundColor: c.background, boxShadow: n.raised }]}>
          <View style={styles.cardHeaderRow}>
            <Text style={[styles.cardTitle, { color: c.text }]}>Weight</Text>
            {weekDelta != null && (
              <Text
                style={[
                  styles.cardMeta,
                  { color: weekDelta <= 0 ? c.success : '#fb8c00', fontWeight: '800' },
                ]}
              >
                {weekDelta > 0 ? '▲' : '▼'} {Math.abs(kgToDisplay(Math.abs(weekDelta)))} {unit} this week
              </Text>
            )}
          </View>

          {p.currentWeightKg != null && (
            <Text style={[styles.weightNow, { color: c.text }]}>
              {kgToDisplay(p.currentWeightKg)}
              <Text style={{ fontSize: 18, color: c.textSecondary }}> {unit}</Text>
            </Text>
          )}

          {chart && chart.entries.length >= 2 && (
            <View style={styles.chartRow}>
              {chart.entries.map((e) => {
                const f = (e.weightKg - chart.min) / chart.span;
                return (
                  <View key={e.date} style={styles.chartBarSlot}>
                    <View
                      style={[
                        styles.chartBar,
                        { height: 12 + f * 48 },
                        e.date === p.weights[0]?.date && { backgroundColor: c.text },
                      ]}
                    />
                  </View>
                );
              })}
            </View>
          )}

          <View style={styles.inlineRow}>
            <TextInput
              value={weightDraft}
              onChangeText={setWeightDraft}
              placeholder={`Today's weight (${unit})`}
              placeholderTextColor={c.textSecondary}
              keyboardType="decimal-pad"
              style={[styles.input, { backgroundColor: n.insetBg, boxShadow: n.inset, color: c.text, flex: 1 }]}
            />
            <Pressable
              onPress={onLogWeight}
              style={[styles.smallBtn, { backgroundColor: c.accent, boxShadow: n.raisedSmall }]}
            >
              <Text style={[styles.smallBtnText, { color: c.onAccent }]}>Log</Text>
            </Pressable>
          </View>
        </View>

        {/* ——— Body profile & BMI ——— */}
        <View style={[styles.card, { backgroundColor: c.background, boxShadow: n.raised }]}>
          <Text style={[styles.cardTitle, { color: c.text }]}>Body profile</Text>

          <View style={styles.inlineRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: c.textSecondary }]}>Name</Text>
              <TextInput
                value={p.name}
                onChangeText={(t) => p.saveProfile({ name: t })}
                placeholder="Your name"
                placeholderTextColor={c.textSecondary}
                style={[styles.input, { backgroundColor: n.insetBg, boxShadow: n.inset, color: c.text }]}
              />
            </View>
          </View>

          <View style={styles.inlineRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: c.textSecondary }]}>Height (cm)</Text>
              <TextInput
                value={p.heightCm != null ? String(p.heightCm) : ''}
                onChangeText={(t) => {
                  const v = parseFloat(t);
                  p.saveProfile({ heightCm: Number.isFinite(v) && v > 0 ? v : null });
                }}
                placeholder="175"
                placeholderTextColor={c.textSecondary}
                keyboardType="decimal-pad"
                style={[styles.input, { backgroundColor: n.insetBg, boxShadow: n.inset, color: c.text }]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: c.textSecondary }]}>Age</Text>
              <TextInput
                value={p.age != null ? String(p.age) : ''}
                onChangeText={(t) => {
                  const v = parseInt(t, 10);
                  p.saveProfile({ age: Number.isFinite(v) && v > 0 ? v : null });
                }}
                placeholder="25"
                placeholderTextColor={c.textSecondary}
                keyboardType="number-pad"
                style={[styles.input, { backgroundColor: n.insetBg, boxShadow: n.inset, color: c.text }]}
              />
            </View>
          </View>

          <Text style={[styles.label, { color: c.textSecondary }]}>Sex</Text>
          <View style={styles.inlineRow}>
            {(['male', 'female', 'other'] as Sex[]).map((s) => (
              <Pressable
                key={s}
                onPress={() => p.saveProfile({ sex: s })}
                style={[
                  styles.toggle,
                  p.sex === s
                    ? { backgroundColor: c.accent, boxShadow: n.raisedSmall }
                    : { backgroundColor: n.insetBg, boxShadow: n.inset },
                ]}
              >
                <Text
                  style={{
                    color: p.sex === s ? c.onAccent : c.textSecondary,
                    fontWeight: '700',
                    textTransform: 'capitalize',
                  }}
                >
                  {s}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* BMI */}
          <View style={styles.bmiRow}>
            <View>
              <Text style={[styles.label, { color: c.textSecondary }]}>BMI</Text>
              <Text style={[styles.bmiValue, { color: band?.color ?? c.text }]}>
                {p.bmiValue ?? '—'}
              </Text>
            </View>
            {band && (
              <View style={[styles.bmiBadge, { backgroundColor: `${band.color}22`, borderColor: band.color }]}>
                <Text style={{ color: band.color, fontWeight: '900' }}>{band.label}</Text>
              </View>
            )}
          </View>
          {p.bmiValue != null ? (
            <>
              <View style={styles.gauge}>
                {BMI_BANDS.map((b, i) => (
                  <View key={b.label} style={{ flex: i === 0 ? 4.5 : i === 1 ? 6.5 : i === 2 ? 5 : 10, backgroundColor: b.color }} />
                ))}
                <View style={[styles.gaugeMarker, { left: `${bmiGaugeFraction(p.bmiValue) * 100}%` }]} />
              </View>
              <Text style={[styles.legend, { color: c.textSecondary }]}>
                14 — 18.5 — 25 — 30 — 40
              </Text>
            </>
          ) : (
            <Text style={[styles.legend, { color: c.textSecondary }]}>
              Add your height and log a weight to see your BMI.
            </Text>
          )}
        </View>

        {/* ——— PDF export ——— */}
        <View style={[styles.card, { backgroundColor: c.background, boxShadow: n.raised }]}>
          <Text style={[styles.cardTitle, { color: c.text }]}>Progress report</Text>
          <Text style={[styles.legend, { color: c.textSecondary, marginTop: 6 }]}>
            Points, streak, BMI, weight log and recent workouts — as a PDF you
            can save or share. Generated on-device.
          </Text>
          <Pressable
            onPress={onExportPdf}
            disabled={exporting}
            style={({ pressed }) => [
              styles.exportBtn,
              { backgroundColor: c.accent, boxShadow: n.raisedSmall },
              (pressed || exporting) && { opacity: 0.7 },
            ]}
          >
            <Text style={[styles.exportBtnText, { color: c.onAccent }]}>
              {exporting ? 'Generating…' : pro ? 'Export PDF' : 'Export PDF · Pro'}
            </Text>
          </Pressable>
        </View>

        {/* ——— Backup & restore ——— */}
        <View style={[styles.card, { backgroundColor: c.background, boxShadow: n.raised }]}>
          <Text style={[styles.cardTitle, { color: c.text }]}>Backup & restore</Text>
          <Text style={[styles.legend, { color: c.textSecondary, marginTop: 6 }]}>
            Your entire database — workouts, weights, check-ins, settings — as
            one file you keep wherever you like. Restore replaces everything.
          </Text>
          <View style={styles.inlineRow}>
            <Pressable
              onPress={onBackup}
              style={[styles.backupBtn, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}
            >
              <Text style={{ color: c.text, fontWeight: '700', fontSize: 15 }}>Back up</Text>
            </Pressable>
            <Pressable
              onPress={onRestore}
              style={[styles.backupBtn, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}
            >
              <Text style={{ color: c.danger, fontWeight: '700', fontSize: 15 }}>Restore</Text>
            </Pressable>
          </View>
        </View>

        {/* ——— About ——— */}
        <View style={[styles.card, styles.aboutCard, { backgroundColor: c.background, boxShadow: n.raised }]}>
          <LogoMark size={36} color={c.text} />
          <Text style={[styles.aboutName, { color: c.text }]}>SayRep</Text>
          <Text style={[styles.aboutTagline, { color: c.textSecondary }]}>
            {TAGLINE} · v{Constants.expoConfig?.version ?? '1.0.0'}
          </Text>
          <Text style={[styles.legend, { color: c.textSecondary, textAlign: 'center', marginTop: 10 }]}>
            Built by one person — no ads, no tracking, everything on-device.
          </Text>
          <Pressable
            onPress={openPaywall}
            style={({ pressed }) => [
              styles.coffeeBtn,
              { backgroundColor: c.gold },
              pressed && { opacity: 0.85 },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <IconCrown size={17} color="#15171a" />
              <Text style={styles.coffeeBtnText}>
                {pro ? 'You have SayRep Pro' : 'SayRep Pro & tip jar'}
              </Text>
            </View>
          </Pressable>
        </View>
      </ScrollView>

      <AchievementsModal
        visible={achievementsOpen}
        onClose={() => setAchievementsOpen(false)}
        points={p.totalPoints}
        streak={p.streak}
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
  title: { fontSize: 28, fontWeight: '900', flexShrink: 1 },
  pointsPill: {
    borderColor: '#c9971c55', borderWidth: 1,
    borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6,
  },
  pointsPillText: { fontWeight: '800', fontSize: 15 },

  hero: { borderRadius: 20, marginHorizontal: 16, marginTop: 8, padding: 20 },
  heroKicker: { fontWeight: '700', fontSize: 11, letterSpacing: 1.5 },
  heroBig: { fontSize: 26, fontWeight: '800', marginTop: 6 },
  heroSub: { fontSize: 14, fontWeight: '500' },
  streakRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10 },
  checkinBtn: {
    borderRadius: 14, paddingVertical: 14,
    alignItems: 'center', marginTop: 14,
  },
  checkinBtnText: { fontWeight: '800', fontSize: 18 },

  card: { borderRadius: 16, marginHorizontal: 16, marginTop: 14, padding: 16 },
  aboutCard: { alignItems: 'center', paddingVertical: 24 },
  aboutName: { fontSize: 20, fontWeight: '900', letterSpacing: 0.5, marginTop: 10 },
  aboutTagline: { fontSize: 12.5, fontWeight: '600', marginTop: 3 },
  coffeeBtn: {
    borderRadius: 14, paddingVertical: 12, paddingHorizontal: 26,
    marginTop: 14, alignItems: 'center',
  },
  coffeeBtnText: { color: '#15171a', fontSize: 15.5, fontWeight: '800' },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 18, fontWeight: '800' },
  cardMeta: { fontSize: 12, fontWeight: '600' },

  weekRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  weekDay: { alignItems: 'center', gap: 6 },
  dayDot: {
    width: 38, height: 38, borderRadius: 19, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
  },
  dayDotChecked: { backgroundColor: '#3dba72', borderColor: '#3dba72' },
  dayDotWeighed: { borderColor: '#8a8f97' },
  dayDotToday: { borderWidth: 3 },
  dayDotText: { color: 'white', fontWeight: '900', fontSize: 15 },
  dayLabel: { fontSize: 11, fontWeight: '600' },
  legend: { fontSize: 11, marginTop: 10 },

  weightNow: { fontSize: 40, fontWeight: '900', marginTop: 8 },
  chartRow: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 4,
    height: 64, marginTop: 10,
  },
  chartBarSlot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  chartBar: { width: '72%', borderRadius: 4, backgroundColor: '#8a8f97' },

  inlineRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  input: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  smallBtn: {
    borderRadius: 12, paddingHorizontal: 20,
    justifyContent: 'center',
  },
  smallBtnText: { fontWeight: '700', fontSize: 16 },
  label: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', marginTop: 10, marginBottom: 4 },
  toggle: {
    flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12,
  },

  bmiRow: {
    flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between',
    marginTop: 6,
  },
  bmiValue: { fontSize: 44, fontWeight: '900' },
  bmiBadge: {
    borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8,
    marginBottom: 8,
  },
  gauge: {
    flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden',
    marginTop: 10,
  },
  exportBtn: {
    borderRadius: 14, paddingVertical: 13,
    alignItems: 'center', marginTop: 14,
  },
  exportBtnText: { fontWeight: '700', fontSize: 16 },
  backupBtn: {
    flex: 1, borderRadius: 14, paddingVertical: 12,
    alignItems: 'center', marginTop: 4,
  },
  levelRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 16, marginTop: 2,
  },
  levelName: { fontSize: 13, fontWeight: '800' },
  levelTrack: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  levelFill: { height: '100%', backgroundColor: '#c9971c', borderRadius: 4 },
  levelNext: { fontSize: 11, fontWeight: '600' },
  gaugeMarker: {
    position: 'absolute', top: -4, width: 4, height: 18, borderRadius: 2,
    backgroundColor: 'white', borderWidth: 1, borderColor: '#0008',
    marginLeft: -2,
  },
});
