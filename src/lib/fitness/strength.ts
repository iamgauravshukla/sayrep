/**
 * Strength math & gamification levels — pure functions, fully unit-tested.
 */

export const KG_PER_LB = 0.45359237;

/** Normalize a set's weight to kg ('bw'/null → 0). */
export function toKgWeight(weight: number | null, unit: string | null): number {
  if (weight == null) return 0;
  return unit === 'lb' ? weight * KG_PER_LB : weight;
}

/**
 * Epley one-rep-max estimate: w × (1 + reps/30).
 * reps 1 returns the weight itself; reps > 12 is a rough extrapolation.
 */
export function epley1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

// ——— All-time records ———

export interface RecordInput {
  exerciseId: string;
  exerciseName: string;
  reps: number;
  weight: number | null;
  unit: string | null;
  sessionDate: string; // YYYY-MM-DD
}

export interface ExerciseRecord {
  exerciseId: string;
  exerciseName: string;
  /** Heaviest weight in a set (kg) — 0 for bodyweight-only exercises. */
  bestKg: number;
  /** Reps performed in that heaviest set. */
  bestKgReps: number;
  bestKgDate: string;
  /** Best Epley-estimated 1RM across all sets, and when it happened. */
  best1RM: number;
  best1RMDate: string;
  /** Most reps in one set — the headline record for bodyweight work. */
  bestReps: number;
  bestRepsDate: string;
}

/**
 * All-time personal records per exercise. Weighted exercises come first,
 * strongest est. 1RM on top; bodyweight-only exercises follow, sorted by
 * their rep record.
 */
export function computeRecords(sets: RecordInput[]): ExerciseRecord[] {
  const byExercise = new Map<string, ExerciseRecord>();
  for (const s of sets) {
    if (s.reps <= 0) continue;
    let r = byExercise.get(s.exerciseId);
    if (!r) {
      r = {
        exerciseId: s.exerciseId,
        exerciseName: s.exerciseName,
        bestKg: 0, bestKgReps: 0, bestKgDate: '',
        best1RM: 0, best1RMDate: '',
        bestReps: 0, bestRepsDate: '',
      };
      byExercise.set(s.exerciseId, r);
    }
    const kg = toKgWeight(s.weight, s.unit);
    if (kg > r.bestKg || (kg > 0 && kg === r.bestKg && s.reps > r.bestKgReps)) {
      r.bestKg = kg;
      r.bestKgReps = s.reps;
      r.bestKgDate = s.sessionDate;
    }
    const rm = epley1RM(kg, s.reps);
    if (rm > r.best1RM) {
      r.best1RM = rm;
      r.best1RMDate = s.sessionDate;
    }
    if (s.reps > r.bestReps) {
      r.bestReps = s.reps;
      r.bestRepsDate = s.sessionDate;
    }
  }
  return [...byExercise.values()].sort((a, b) => {
    const aWeighted = a.bestKg > 0 ? 1 : 0;
    const bWeighted = b.bestKg > 0 ? 1 : 0;
    if (aWeighted !== bWeighted) return bWeighted - aWeighted;
    return aWeighted ? b.best1RM - a.best1RM : b.bestReps - a.bestReps;
  });
}

// ——— Plate calculator ———

export const PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25];
export const PLATES_LB = [45, 35, 25, 10, 5, 2.5];
export const DEFAULT_BAR_KG = 20;
export const DEFAULT_BAR_LB = 45;

export interface PlateBreakdown {
  /** Plates for ONE side of the bar, heaviest first. */
  perSide: number[];
  /** Total actually achieved (bar + 2 × side). */
  achieved: number;
  /** True when achieved === target (within rounding). */
  exact: boolean;
}

/**
 * Greedy plate loading. Returns the closest achievable load ≤ target.
 * Target below the bar weight returns an empty bar.
 */
export function plateBreakdown(
  target: number,
  bar: number,
  plates: number[] = PLATES_KG,
): PlateBreakdown {
  const perSideTarget = Math.max(0, (target - bar) / 2);
  let remaining = perSideTarget;
  const perSide: number[] = [];
  for (const p of [...plates].sort((a, b) => b - a)) {
    while (remaining >= p - 1e-9) {
      perSide.push(p);
      remaining -= p;
    }
  }
  const achieved = Math.round((bar + 2 * (perSideTarget - remaining)) * 100) / 100;
  return { perSide, achieved, exact: Math.abs(achieved - target) < 0.01 };
}

// ——— Points → levels ———

export interface Level {
  name: string;
  icon: string;
  min: number;
}

export const LEVELS: Level[] = [
  { name: 'Rookie', icon: '🌱', min: 0 },
  { name: 'Bronze', icon: '🥉', min: 100 },
  { name: 'Silver', icon: '🥈', min: 250 },
  { name: 'Gold', icon: '🥇', min: 500 },
  { name: 'Platinum', icon: '🏆', min: 1000 },
  { name: 'Diamond', icon: '💎', min: 2000 },
  { name: 'Legend', icon: '👑', min: 5000 },
];

export interface LevelProgress {
  current: Level;
  next: Level | null;
  /** 0..1 progress from current level to the next (1 at max level). */
  progress: number;
}

export function levelForPoints(points: number): LevelProgress {
  let current = LEVELS[0];
  let next: Level | null = null;
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (points >= LEVELS[i].min) {
      current = LEVELS[i];
      next = LEVELS[i + 1] ?? null;
      break;
    }
  }
  const progress = next
    ? Math.min(1, (points - current.min) / (next.min - current.min))
    : 1;
  return { current, next, progress };
}
