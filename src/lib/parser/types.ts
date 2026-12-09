/**
 * Core types for the voice → structured-set parsing pipeline.
 */

export type WeightUnit = 'kg' | 'lb';

export interface ExerciseDef {
  id: string;
  name: string;
  aliases: string[];
  muscleGroup: string;
  /** Exercises that are typically done with bodyweight (pull ups, dips…). */
  bodyweight?: boolean;
}

export interface ExerciseMatch {
  exercise: ExerciseDef;
  /** 0–1 similarity score of the spoken name against name/aliases. */
  score: number;
  /** The raw text span that was matched. */
  matchedText: string;
}

/** Per-field confidence, 0–1. Drives "highlight, don't guess" in the UI. */
export interface FieldConfidence {
  exercise: number;
  reps: number;
  weight: number;
  sets: number;
}

export interface ParsedSet {
  /** Best exercise match, or null when nothing in the utterance matched. */
  exercise: ExerciseMatch | null;
  /**
   * Reps per set. Length 1 means "same reps each set" (combine with `sets`).
   * Length > 1 means explicit per-set reps ("squats 100 for 5, 5, 4").
   */
  reps: number[] | null;
  /** Number of sets. Null = unknown (defaults to reps.length or 1 at save time). */
  sets: number | null;
  /** Weight value, null for bodyweight/unknown. */
  weight: number | null;
  /** Unit, resolved from speech or user preference; null when truly unknown. */
  unit: WeightUnit | null;
  /** True when the utterance means "repeat the last logged set". */
  repeatLast: boolean;
  /** True when parser determined this is a bodyweight entry (no weight expected). */
  bodyweight: boolean;
  confidence: FieldConfidence;
  /** Fields the UI should highlight for user attention instead of guessing. */
  missing: (keyof FieldConfidence)[];
  rawTranscript: string;
  /** Normalized text the grammar actually ran on (for debugging/audit). */
  normalizedText: string;
}

/** Session-scoped context the parser can draw on. */
export interface ParseContext {
  /** Exercise currently being performed (set earlier in this session). */
  currentExercise: ExerciseDef | null;
  /** The last fully-saved set, used for "same again". */
  lastSet: {
    exerciseId: string;
    reps: number;
    weight: number | null;
    unit: WeightUnit | null;
  } | null;
  /** User's preferred unit, used when speech names a weight with no unit. */
  preferredUnit: WeightUnit;
  /** Exercise ids ranked by recent usage — boosts fuzzy matching. */
  recentExerciseIds: string[];
}

export const emptyContext = (preferredUnit: WeightUnit = 'kg'): ParseContext => ({
  currentExercise: null,
  lastSet: null,
  preferredUnit,
  recentExerciseIds: [],
});
