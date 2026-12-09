/**
 * Central app state: exercise library, parse context, live transcript,
 * the confirmation card, and the rest timer.
 *
 * Flow: hold mic → live transcript streams in → release → final transcript
 * is parsed → confirmation card shows (NEVER auto-saved) → user confirms
 * (possibly after inline edits) → sets written to SQLite → rest timer starts.
 */

import { create } from 'zustand';
import type { ExerciseDef, ParsedSet, ParseContext, WeightUnit } from '../lib/parser/types';
import { parseMultiUtterance } from '../lib/parser/multiSet';
import { isPro, openPaywall } from './proStore';
import {
  addCustomExercise,
  getAllExercises,
  getLastSet,
  getRecentExerciseIds,
  getSetting,
  setSetting,
  saveSets,
  deleteSet,
  updateSet,
  getSetsForSession,
  getSetsForExercise,
  getOrCreateTodaySession,
  type SetEntryWithExercise,
} from '../lib/db/database';
import { speechEngine } from '../lib/speech/speechEngine';
import { getReadyActiveModelPath } from '../lib/models/modelManager';
import { epley1RM, toKgWeight } from '../lib/fitness/strength';
import {
  cancelRestEndNotification, rescheduleWorkoutReminder, scheduleRestEndNotification,
  scheduleWeeklyRecap,
} from '../lib/notifications';
import { syncTodayWorkout } from '../lib/health/healthSync';
import { maybeAskForReview } from '../lib/reviewPrompt';
import * as Haptics from 'expo-haptics';

export type EngineState =
  | 'no-model'      // nothing downloaded yet → send user to model screen
  | 'loading'       // model loading into memory
  | 'ready'         // idle, can listen
  | 'listening'     // capturing audio
  | 'transcribing'; // final pass after release

export interface RestTimer {
  endsAt: number; // epoch ms
  durationSec: number;
  notificationId?: string | null;
}

/** Set on save when the new set beats every previous one for that exercise. */
export interface PrEvent {
  exerciseName: string;
  kind: 'weight' | '1rm';
  valueKg: number;
}

interface WorkoutState {
  library: ExerciseDef[];
  preferredUnit: WeightUnit;
  currentExercise: ExerciseDef | null;
  recentExerciseIds: string[];

  engineState: EngineState;
  engineError: string | null;
  liveTranscript: string;
  lastProcessTimeMs: number;

  /** Parsed-but-unconfirmed set shown on the confirmation card. */
  pendingCard: ParsedSet | null;
  /** Several sets from one utterance (Pro) — shown as a list to save at once. */
  pendingMulti: ParsedSet[] | null;

  todaySets: SetEntryWithExercise[];
  restTimer: RestTimer | null;
  restDurationSec: number;
  /** Most recent personal record, shown as a banner until cleared. */
  lastPr: PrEvent | null;
  /** Exercises pre-loaded from a routine, shown as empty cards until logged. */
  plannedExerciseIds: string[];

  initApp: () => Promise<void>;
  /** Adds a user-typed exercise to the library (or returns the existing match). */
  addExercise: (name: string) => ExerciseDef;
  reloadEngine: () => Promise<void>;
  startListening: () => Promise<void>;
  stopListening: () => Promise<void>;
  /** Re-parse arbitrary text (used by tests/dev tools and manual entry). */
  parseText: (text: string) => void;
  confirmCard: (edited: {
    exerciseId: string;
    reps: number[];
    weight: number | null;
    unit: WeightUnit | null;
  }) => void;
  discardCard: () => void;
  /** Save every set on the pending multi-set card. */
  confirmMulti: () => void;
  /** Manual entry — same save path as the card, minus voice. */
  addManualSet: (v: {
    exerciseId: string;
    reps: number;
    weight: number | null;
    unit: WeightUnit | null;
  }) => void;
  editSet: (id: string, v: { reps: number; weight: number | null; unit: WeightUnit | null }) => void;
  removeSet: (id: string) => void;
  setPreferredUnit: (u: WeightUnit) => void;
  setRestDuration: (sec: number) => void;
  dismissRestTimer: () => void;
  clearPr: () => void;
  /** Re-read today's sets from the DB (e.g. after a delete in History). */
  refreshToday: () => void;
  /** Pre-load a routine's exercises onto the Log screen (not persisted). */
  planExercises: (exerciseIds: string[]) => void;
}

const buildContext = (s: {
  currentExercise: ExerciseDef | null;
  preferredUnit: WeightUnit;
  recentExerciseIds: string[];
}): ParseContext => {
  const last = getLastSet();
  return {
    currentExercise: s.currentExercise,
    lastSet: last
      ? { exerciseId: last.exerciseId, reps: last.reps, weight: last.weight, unit: last.unit }
      : null,
    preferredUnit: s.preferredUnit,
    recentExerciseIds: s.recentExerciseIds,
  };
};

export const useWorkoutStore = create<WorkoutState>((set, get) => ({
  library: [],
  preferredUnit: 'kg',
  currentExercise: null,
  recentExerciseIds: [],

  engineState: 'no-model',
  engineError: null,
  liveTranscript: '',
  lastProcessTimeMs: 0,

  pendingCard: null,
  pendingMulti: null,

  todaySets: [],
  restTimer: null,
  restDurationSec: 90,
  lastPr: null,
  plannedExerciseIds: [],

  addExercise: (name: string) => {
    const trimmed = name.trim();
    const existing = get().library.find(
      (e) => e.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (existing) return existing;
    const ex: ExerciseDef = {
      id: `custom-${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`,
      name: trimmed,
      aliases: [trimmed.toLowerCase()],
      muscleGroup: 'Custom',
    };
    addCustomExercise(ex);
    set({ library: [...get().library, ex].sort((a, b) => a.name.localeCompare(b.name)) });
    return ex;
  },

  initApp: async () => {
    const library = getAllExercises();
    const preferredUnit = (getSetting('user.preferredUnit') as WeightUnit) ?? 'kg';
    const restDurationSec = Number(getSetting('user.restDurationSec') ?? 90);
    const recentExerciseIds = getRecentExerciseIds();
    const session = getOrCreateTodaySession();
    set({
      library,
      preferredUnit,
      restDurationSec,
      recentExerciseIds,
      todaySets: getSetsForSession(session.id),
    });
    void rescheduleWorkoutReminder();
    await get().reloadEngine();
  },

  reloadEngine: async () => {
    set({ engineError: null });
    const modelPath = await getReadyActiveModelPath();
    if (!modelPath) {
      set({ engineState: 'no-model' });
      return;
    }
    set({ engineState: 'loading' });
    try {
      await speechEngine.init(modelPath);
      set({ engineState: 'ready' });
    } catch (err) {
      set({
        engineState: 'no-model',
        engineError: err instanceof Error ? err.message : String(err),
      });
    }
  },

  startListening: async () => {
    const { engineState } = get();
    if (engineState !== 'ready') return;
    set({ engineState: 'listening', liveTranscript: '', pendingCard: null, pendingMulti: null, engineError: null });
    await speechEngine.start({
      onTranscript: ({ text, isFinal, processTimeMs }) => {
        set({ liveTranscript: text, lastProcessTimeMs: processTimeMs });
        if (isFinal) {
          set({ engineState: 'ready' });
          if (text) get().parseText(text);
        }
      },
      onError: (message) => set({ engineState: 'ready', engineError: message }),
    });
  },

  stopListening: async () => {
    if (get().engineState !== 'listening') return;
    set({ engineState: 'transcribing' });
    await speechEngine.stop();
    // Final transcript event flips state back to 'ready' and parses.
  },

  parseText: (text: string) => {
    const s = get();
    const parsed = parseMultiUtterance(text, s.library, buildContext(s));
    if (parsed.length > 1) {
      if (!isPro()) {
        // Free tier logs one set per utterance — show the paywall, keep set 1.
        set({ pendingCard: parsed[0], pendingMulti: null });
        openPaywall();
        return;
      }
      set({ pendingMulti: parsed, pendingCard: null });
      return;
    }
    set({ pendingCard: parsed[0], pendingMulti: null });
  },

  confirmCard: ({ exerciseId, reps, weight, unit }) => {
    const s = get();
    const card = s.pendingCard;
    if (!card || reps.length === 0) return;

    // Previous bests BEFORE saving, so the new set can be compared.
    const prevSets = getSetsForExercise(exerciseId);
    let prevBestKg = 0;
    let prevBest1RM = 0;
    for (const p of prevSets) {
      const kg = toKgWeight(p.weight, p.unit);
      prevBestKg = Math.max(prevBestKg, kg);
      prevBest1RM = Math.max(prevBest1RM, epley1RM(kg, p.reps));
    }

    saveSets({
      exerciseId,
      reps,
      weight,
      unit,
      rawTranscript: card.rawTranscript,
    });

    const session = getOrCreateTodaySession();
    const exercise = s.library.find((e) => e.id === exerciseId) ?? null;

    // PR check: only meaningful with weight and prior history.
    let lastPr: PrEvent | null = null;
    const newKg = toKgWeight(weight, unit);
    if (prevSets.length > 0 && newKg > 0 && exercise) {
      const new1RM = Math.max(...reps.map((r) => epley1RM(newKg, r)));
      if (newKg > prevBestKg) {
        lastPr = { exerciseName: exercise.name, kind: 'weight', valueKg: newKg };
      } else if (new1RM > prevBest1RM) {
        lastPr = { exerciseName: exercise.name, kind: '1rm', valueKg: new1RM };
      }
    }

    // Replace any pending rest notification with a fresh one.
    void cancelRestEndNotification(s.restTimer?.notificationId);
    const restTimer: RestTimer = {
      endsAt: Date.now() + s.restDurationSec * 1000,
      durationSec: s.restDurationSec,
      notificationId: null,
    };
    void scheduleRestEndNotification(s.restDurationSec).then((id) => {
      const cur = get().restTimer;
      if (cur && cur.endsAt === restTimer.endsAt) {
        set({ restTimer: { ...cur, notificationId: id } });
      } else if (id) {
        void cancelRestEndNotification(id);
      }
    });

    const todaySets = getSetsForSession(session.id);
    set({
      pendingCard: null,
      liveTranscript: '',
      currentExercise: exercise,
      recentExerciseIds: getRecentExerciseIds(),
      todaySets,
      restTimer,
      lastPr,
    });

    void (lastPr
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    ).catch(() => {});
    if (lastPr) void maybeAskForReview();
    syncTodayWorkout(todaySets);
    void scheduleWeeklyRecap();
    void rescheduleWorkoutReminder();
  },

  discardCard: () => set({ pendingCard: null, pendingMulti: null, liveTranscript: '' }),

  confirmMulti: () => {
    const s = get();
    const cards = s.pendingMulti;
    if (!cards || cards.length === 0) return;

    let lastExercise: ExerciseDef | null = null;
    for (const card of cards) {
      const ex = card.exercise?.exercise;
      if (!ex || !card.reps || card.reps.length === 0) continue;
      saveSets({
        exerciseId: ex.id,
        reps: card.reps,
        weight: card.bodyweight ? null : card.weight,
        unit: card.bodyweight ? null : card.unit,
        rawTranscript: card.rawTranscript,
      });
      lastExercise = ex;
    }

    const session = getOrCreateTodaySession();

    // One fresh rest timer for the whole batch.
    void cancelRestEndNotification(s.restTimer?.notificationId);
    const restTimer: RestTimer = {
      endsAt: Date.now() + s.restDurationSec * 1000,
      durationSec: s.restDurationSec,
      notificationId: null,
    };
    void scheduleRestEndNotification(s.restDurationSec).then((id) => {
      const cur = get().restTimer;
      if (cur && cur.endsAt === restTimer.endsAt) {
        set({ restTimer: { ...cur, notificationId: id } });
      } else if (id) {
        void cancelRestEndNotification(id);
      }
    });

    const todaySets = getSetsForSession(session.id);
    set({
      pendingCard: null,
      pendingMulti: null,
      liveTranscript: '',
      currentExercise: lastExercise ?? s.currentExercise,
      recentExerciseIds: getRecentExerciseIds(),
      todaySets,
      restTimer,
    });

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    syncTodayWorkout(todaySets);
    void scheduleWeeklyRecap();
    void rescheduleWorkoutReminder();
  },

  addManualSet: ({ exerciseId, reps, weight, unit }) => {
    if (!Number.isFinite(reps) || reps <= 0) return;
    saveSets({ exerciseId, reps: [reps], weight, unit, rawTranscript: '' });
    const session = getOrCreateTodaySession();
    const exercise = get().library.find((e) => e.id === exerciseId) ?? null;
    const todaySets = getSetsForSession(session.id);
    set({
      currentExercise: exercise,
      recentExerciseIds: getRecentExerciseIds(),
      todaySets,
    });
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    syncTodayWorkout(todaySets);
    void scheduleWeeklyRecap();
    void rescheduleWorkoutReminder();
  },

  editSet: (id, { reps, weight, unit }) => {
    if (!Number.isFinite(reps) || reps <= 0) return;
    updateSet(id, { reps, weight, unit });
    const session = getOrCreateTodaySession();
    const todaySets = getSetsForSession(session.id);
    set({ todaySets });
    syncTodayWorkout(todaySets);
  },

  removeSet: (id) => {
    deleteSet(id);
    const session = getOrCreateTodaySession();
    set({ todaySets: getSetsForSession(session.id) });
  },

  setPreferredUnit: (u) => {
    setSetting('user.preferredUnit', u);
    set({ preferredUnit: u });
  },

  setRestDuration: (sec) => {
    setSetting('user.restDurationSec', String(sec));
    set({ restDurationSec: sec });
  },

  dismissRestTimer: () => {
    void cancelRestEndNotification(get().restTimer?.notificationId);
    set({ restTimer: null });
  },

  clearPr: () => set({ lastPr: null }),

  refreshToday: () => {
    const session = getOrCreateTodaySession();
    set({ todaySets: getSetsForSession(session.id) });
  },

  planExercises: (exerciseIds) => set({ plannedExerciseIds: exerciseIds }),
}));
