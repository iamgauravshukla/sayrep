/**
 * Profile / fitness state: BMI inputs, daily weight log, gym check-ins with
 * points and streaks, and the weekly tracker window. Everything persists in
 * the on-device SQLite; nothing leaves the phone.
 */

import { create } from 'zustand';
import {
  bmi, toKg, dateKey, pointsForStreak, currentStreak, runEndingAt, weekWindow,
  type Sex, type WeekDay,
} from '../lib/fitness/fitness';
import {
  getSetting, setSetting,
  getWeights, upsertWeight,
  getCheckins, insertCheckin, getTotalPoints,
  type WeightLog, type Checkin,
} from '../lib/db/database';
import { useWorkoutStore } from './workoutStore';

interface ProfileState {
  name: string;
  heightCm: number | null;
  age: number | null;
  sex: Sex | null;
  /** First day the app was opened — anchors the weekly tracker. */
  joinDate: string;

  weights: WeightLog[];
  checkins: Checkin[];
  totalPoints: number;
  streak: number;
  checkedInToday: boolean;
  week: WeekDay[];

  /** Latest known weight in kg (today's log, else most recent, else null). */
  currentWeightKg: number | null;
  bmiValue: number | null;

  load: () => void;
  saveProfile: (p: { name?: string; heightCm?: number | null; age?: number | null; sex?: Sex | null }) => void;
  logWeight: (value: number) => void;
  checkIn: () => { points: number; streak: number } | null;
}

const num = (s: string | null): number | null => {
  if (s == null || s === '') return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
};

function derive(weights: WeightLog[], checkins: Checkin[], heightCm: number | null, joinDate: string) {
  const today = new Date();
  const latest = weights[0] ?? null;
  const currentWeightKg = latest?.weightKg ?? null;
  const checked = new Set(checkins.map((c) => c.date));
  return {
    currentWeightKg,
    bmiValue: bmi(currentWeightKg, heightCm),
    streak: currentStreak(checked, today),
    checkedInToday: checked.has(dateKey(today)),
    week: weekWindow(joinDate, today),
  };
}

export const useProfileStore = create<ProfileState>((set, get) => ({
  name: '',
  heightCm: null,
  age: null,
  sex: null,
  joinDate: dateKey(new Date()),

  weights: [],
  checkins: [],
  totalPoints: 0,
  streak: 0,
  checkedInToday: false,
  week: [],

  currentWeightKg: null,
  bmiValue: null,

  load: () => {
    // Join date is set exactly once, the first day the app is opened.
    let joinDate = getSetting('user.joinDate');
    if (!joinDate) {
      joinDate = dateKey(new Date());
      setSetting('user.joinDate', joinDate);
    }
    const heightCm = num(getSetting('user.heightCm'));
    const weights = getWeights();
    const checkins = getCheckins();
    set({
      name: getSetting('user.name') ?? '',
      heightCm,
      age: num(getSetting('user.age')),
      sex: (getSetting('user.sex') as Sex | null) ?? null,
      joinDate,
      weights,
      checkins,
      totalPoints: getTotalPoints(),
      ...derive(weights, checkins, heightCm, joinDate),
    });
  },

  saveProfile: (p) => {
    const s = get();
    const next = {
      name: p.name ?? s.name,
      heightCm: p.heightCm !== undefined ? p.heightCm : s.heightCm,
      age: p.age !== undefined ? p.age : s.age,
      sex: p.sex !== undefined ? p.sex : s.sex,
    };
    setSetting('user.name', next.name);
    setSetting('user.heightCm', next.heightCm == null ? '' : String(next.heightCm));
    setSetting('user.age', next.age == null ? '' : String(next.age));
    setSetting('user.sex', next.sex ?? '');
    set({
      ...next,
      bmiValue: bmi(s.currentWeightKg, next.heightCm),
    });
  },

  logWeight: (value) => {
    const s = get();
    const unit = useWorkoutStore.getState().preferredUnit;
    const kg = Math.round(toKg(value, unit) * 10) / 10;
    if (!Number.isFinite(kg) || kg <= 0 || kg > 500) return;
    upsertWeight(dateKey(new Date()), kg);
    const weights = getWeights();
    set({ weights, ...derive(weights, s.checkins, s.heightCm, s.joinDate) });
  },

  checkIn: () => {
    const s = get();
    const today = new Date();
    const key = dateKey(today);
    if (s.checkedInToday) return null;
    // Streak this check-in completes: strict run ending yesterday + today.
    const checked = new Set(s.checkins.map((c) => c.date));
    const streak = runEndingAt(checked, new Date(today.getTime() - 86_400_000)) + 1;
    const points = pointsForStreak(streak);
    if (!insertCheckin(key, points, streak)) return null;
    const checkins = getCheckins();
    set({
      checkins,
      totalPoints: getTotalPoints(),
      ...derive(s.weights, checkins, s.heightCm, s.joinDate),
    });
    return { points, streak };
  },
}));
