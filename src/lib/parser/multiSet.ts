/**
 * Multi-set utterances (Pro): one spoken command logging several sets, e.g.
 *   "dumbbell curl 10 kg first set 20 reps, 12 kg second set 18 reps,
 *    15 kg third set 10 reps"
 *
 * Ordinal "…set" labels are noise — stripped before parsing. The normalized
 * text is then split into segments wherever a weight or reps value starts a
 * new set (a second weight after one weight+reps pair, a second reps value,
 * and so on). Each segment runs through the ordinary parseUtterance, with
 * the exercise, unit and weight inherited from the previous segment when a
 * later one does not restate them.
 */

import { normalize } from './normalize';
import { parseUtterance } from './index';
import type { ExerciseDef, ParseContext, ParsedSet } from './types';

/** "first set", "2nd set", "set two", "pehla set", "doosra set"… */
const ORDINAL_SET_RE =
  /\b(?:(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|1st|2nd|3rd|[0-9]+th|pehla|pehle|doosra|dusra|teesra|tisra|chautha|chotha|paanchva|panchva|paanchwa)\s+set|set\s+(?:one|two|three|four|five|six|number\s+\d+|\d+))\b/gi;

/** Split normalized text into one-chunk-per-set segments. */
export function splitSetSegments(normalized: string): string[] {
  const re = /(\d+(?:\.\d+)?)\s+(kg|lb)|(\d+(?:\.\d+)?)\s+reps/g;
  const cuts: number[] = [];
  let hasWeight = false;
  let hasReps = false;
  let m: RegExpExecArray | null;
  while ((m = re.exec(normalized))) {
    const isWeight = m[2] != null;
    if ((isWeight && hasWeight) || (!isWeight && hasReps)) {
      // A second weight (or reps) value — a new set starts here.
      cuts.push(m.index);
      hasWeight = isWeight;
      hasReps = !isWeight;
    } else if (isWeight) {
      hasWeight = true;
    } else {
      hasReps = true;
    }
  }
  if (cuts.length === 0) return [normalized];
  const segments: string[] = [];
  let start = 0;
  for (const cut of cuts) {
    segments.push(normalized.slice(start, cut).trim());
    start = cut;
  }
  segments.push(normalized.slice(start).trim());
  return segments.filter(Boolean);
}

/**
 * Parse an utterance that may contain several sets. Always returns at least
 * one ParsedSet; a single-set utterance behaves exactly like parseUtterance.
 */
export function parseMultiUtterance(
  raw: string,
  library: ExerciseDef[],
  ctx: ParseContext,
): ParsedSet[] {
  const cleaned = raw.replace(ORDINAL_SET_RE, ' ');
  const normalized = normalize(cleaned);
  const segments = splitSetSegments(normalized);
  if (segments.length <= 1) return [parseUtterance(cleaned, library, ctx)];

  const results: ParsedSet[] = [];
  let runCtx: ParseContext = { ...ctx };
  for (const seg of segments) {
    const p = parseUtterance(seg, library, runCtx);

    // Later segments rarely restate weight/unit — carry them forward.
    const prev = results[results.length - 1];
    if (prev && p.weight == null && !p.bodyweight && prev.weight != null) {
      p.weight = prev.weight;
      p.unit = prev.unit;
      p.confidence.weight = 0.7;
      p.missing = p.missing.filter((f) => f !== 'weight');
    }

    results.push(p);
    if (p.exercise) {
      runCtx = { ...runCtx, currentExercise: p.exercise.exercise };
    }
    if (p.unit) {
      runCtx = { ...runCtx, preferredUnit: p.unit };
    }
  }

  // Drop trailing fragments that parsed into nothing usable.
  const usable = results.filter((p) => p.reps !== null || p.weight !== null);
  return usable.length > 0 ? usable : [results[0]];
}
