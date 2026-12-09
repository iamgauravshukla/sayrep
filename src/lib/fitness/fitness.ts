/**
 * Pure fitness/gamification logic: BMI, check-in points, streaks, and the
 * weekly tracker window. No I/O — fully unit-testable.
 */

export type Sex = 'male' | 'female' | 'other';

export interface Profile {
  name: string;
  heightCm: number | null;
  age: number | null;
  sex: Sex | null;
}

// ———— BMI ————————————————————————————————————————————————————————————————

export const LB_PER_KG = 2.20462;

export const toKg = (value: number, unit: 'kg' | 'lb') =>
  unit === 'kg' ? value : value / LB_PER_KG;

/** BMI = kg / m². Returns null when inputs are missing/invalid. */
export function bmi(weightKg: number | null, heightCm: number | null): number | null {
  if (!weightKg || !heightCm || weightKg <= 0 || heightCm <= 0) return null;
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

export interface BmiBand {
  label: string;
  /** Inclusive lower bound of the band. */
  min: number;
  color: string;
}

/** WHO adult bands; muted tones that sit in the grey/black palette. */
export const BMI_BANDS: BmiBand[] = [
  { label: 'Underweight', min: 0, color: '#7d94ad' },
  { label: 'Normal', min: 18.5, color: '#3dba72' },
  { label: 'Overweight', min: 25, color: '#c9971c' },
  { label: 'Obese', min: 30, color: '#d64545' },
];

export function bmiBand(value: number): BmiBand {
  let band = BMI_BANDS[0];
  for (const b of BMI_BANDS) if (value >= b.min) band = b;
  return band;
}

/** 0–1 position on a 14–40 BMI gauge, clamped. */
export function bmiGaugeFraction(value: number): number {
  const MIN = 14;
  const MAX = 40;
  return Math.min(1, Math.max(0, (value - MIN) / (MAX - MIN)));
}

// ———— Dates (local calendar) ————————————————————————————————————————————

export const dateKey = (d: Date): string => {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
};

export const parseKey = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (d: Date, n: number): Date => {
  const out = new Date(d);
  out.setDate(out.getDate() + n);
  return out;
};

// ———— Check-in points & streaks —————————————————————————————————————————

export const BASE_POINTS = 10;
export const STREAK_BONUS_PER_DAY = 2;
export const MAX_POINTS_PER_CHECKIN = 20;

/**
 * Points for a check-in given the streak it completes (streak 1 = first day).
 * 10 base, +2 per extra consecutive day, capped at 20.
 */
export function pointsForStreak(streak: number): number {
  const s = Math.max(1, streak);
  return Math.min(MAX_POINTS_PER_CHECKIN, BASE_POINTS + (s - 1) * STREAK_BONUS_PER_DAY);
}

/**
 * Current streak ending at `today`, given the set of checked-in date keys.
 * A missing check-in today still counts yesterday's run (streak continues
 * until today's opportunity has passed).
 */
export function currentStreak(checkedDates: Set<string>, today: Date): number {
  let streak = 0;
  let cursor = checkedDates.has(dateKey(today)) ? today : addDays(today, -1);
  while (checkedDates.has(dateKey(cursor))) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/**
 * Strict run of consecutive checked-in days ending exactly at `day`
 * (0 when `day` itself is not checked). Used to compute the streak a new
 * check-in completes: runEndingAt(yesterday) + 1.
 */
export function runEndingAt(checkedDates: Set<string>, day: Date): number {
  let streak = 0;
  let cursor = day;
  while (checkedDates.has(dateKey(cursor))) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

// ———— Weekly tracker ————————————————————————————————————————————————————

export interface WeekDay {
  key: string;
  /** Mon/Tue/… label. */
  label: string;
  isToday: boolean;
  isFuture: boolean;
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * The 7-day window the weekly tracker shows. Weeks start on the weekday the
 * user first opened the app ("the day they logged in"): joined on a
 * Wednesday → every tracker week runs Wed→Tue, and the current window is the
 * one containing `today`.
 */
export function weekWindow(joinKey: string, today: Date): WeekDay[] {
  const join = parseKey(joinKey);
  const daysSinceJoin = Math.max(
    0,
    Math.floor((today.getTime() - join.getTime()) / 86_400_000),
  );
  const start = addDays(today, -(daysSinceJoin % 7));
  const todayKey = dateKey(today);
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(start, i);
    const key = dateKey(d);
    return {
      key,
      label: DAY_LABELS[d.getDay()],
      isToday: key === todayKey,
      isFuture: d.getTime() > today.getTime() && key !== todayKey,
    };
  });
}
