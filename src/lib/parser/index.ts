/**
 * parseUtterance: raw transcript → ParsedSet.
 *
 * Pipeline: normalize → grammar extraction → exercise fuzzy match →
 * context resolution (current exercise, "same again", preferred unit) →
 * per-field confidence + missing-field flags.
 *
 * Design rule: never guess silently. Anything inferred gets lower
 * confidence; anything unknown lands in `missing` for the UI to highlight.
 */

import { normalize } from './normalize';
import { extract, type Derivation } from './grammar';
import { matchExercise } from './exerciseMatcher';
import type { ExerciseDef, FieldConfidence, ParseContext, ParsedSet } from './types';

export { normalize } from './normalize';
export { extract } from './grammar';
export { matchExercise } from './exerciseMatcher';
export * from './types';

const CONF: Record<Derivation, number> = {
  explicit: 0.95,
  pattern: 0.9,
  inferred: 0.6,
};

const conf = (d: Derivation | null): number => (d ? CONF[d] : 0);

export function parseUtterance(
  raw: string,
  library: ExerciseDef[],
  ctx: ParseContext,
): ParsedSet {
  const normalized = normalize(raw);
  const g = extract(normalized);

  // --- "same again" -------------------------------------------------------
  if (g.repeatLast) {
    const last = ctx.lastSet;
    const lastExercise = last
      ? library.find((e) => e.id === last.exerciseId) ?? null
      : null;
    return {
      exercise: lastExercise
        ? { exercise: lastExercise, score: 1, matchedText: 'same again' }
        : null,
      reps: last ? [last.reps] : null,
      sets: 1,
      weight: last?.weight ?? null,
      unit: last?.unit ?? null,
      repeatLast: true,
      bodyweight: lastExercise?.bodyweight === true && last?.weight == null,
      confidence: {
        exercise: last ? 1 : 0,
        reps: last ? 1 : 0,
        weight: last ? 1 : 0,
        sets: 1,
      },
      missing: last ? [] : ['exercise', 'reps'],
      rawTranscript: raw,
      normalizedText: normalized,
    };
  }

  // --- exercise -----------------------------------------------------------
  let exercise = null;
  for (const span of g.exerciseSpans) {
    exercise = matchExercise(span, library, { recentIds: ctx.recentExerciseIds });
    if (exercise) break;
  }

  let exerciseConf = exercise ? exercise.score : 0;
  if (!exercise && ctx.currentExercise) {
    // No exercise named — fall back to the one currently being performed.
    exercise = {
      exercise: ctx.currentExercise,
      score: 0.7,
      matchedText: '(current exercise)',
    };
    exerciseConf = 0.7;
  }

  const isBodyweight =
    exercise?.exercise.bodyweight === true && g.weight === null;

  // --- unit ---------------------------------------------------------------
  let unit = g.unit;
  let unitInferred = false;
  if (g.weight !== null && unit === null) {
    unit = ctx.preferredUnit;
    unitInferred = true;
  }

  // --- confidence ---------------------------------------------------------
  const confidence: FieldConfidence = {
    exercise: exerciseConf,
    reps: conf(g.repsDerivation),
    weight: isBodyweight ? 1 : conf(g.weightDerivation) * (unitInferred ? 0.95 : 1),
    sets: g.sets !== null ? conf(g.setsDerivation) : g.reps !== null ? 0.8 : 0,
  };

  // Ambiguous single bare number assigned to weight while reps are unknown
  // ("squats 100") — keep it visible but force user attention on both.
  if (g.weightDerivation === 'inferred' && g.reps === null) {
    confidence.weight = 0.45;
  }

  // --- missing fields -----------------------------------------------------
  const missing: ParsedSet['missing'] = [];
  if (confidence.exercise < 0.5) missing.push('exercise');
  if (g.reps === null || confidence.reps < 0.5) missing.push('reps');
  if (!isBodyweight && (g.weight === null || confidence.weight < 0.5)) {
    missing.push('weight');
  }

  return {
    exercise,
    reps: g.reps,
    sets: g.sets ?? (g.reps && g.reps.length > 1 ? g.reps.length : g.reps ? 1 : null),
    weight: isBodyweight ? null : g.weight,
    unit: isBodyweight ? null : unit,
    repeatLast: false,
    bodyweight: isBodyweight,
    confidence,
    missing,
    rawTranscript: raw,
    normalizedText: normalized,
  };
}
