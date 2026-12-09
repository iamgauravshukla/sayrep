/**
 * Stage 3: fuzzy-match a spoken exercise-name span against the exercise
 * library (names + aliases), tolerant of STT noise ("dumble curl",
 * "benchpress") and plural/singular drift.
 *
 * Scoring blends:
 *  - normalized Levenshtein similarity on the whole phrase
 *  - token-overlap (Jaccard) so word order doesn't matter
 *  - a small boost for recently-used exercises
 */

import type { ExerciseDef, ExerciseMatch } from './types';

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Strip trailing plural 's' per token: "squats" → "squat", "ups" → "up". */
const singular = (t: string) => (t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t);

function tokenSet(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      .map(singular),
  );
}

function similarity(spoken: string, candidate: string): number {
  const a = squash(spoken);
  const b = squash(candidate);
  if (!a || !b) return 0;
  if (a === b) return 1;

  const lev = 1 - levenshtein(a, b) / Math.max(a.length, b.length);

  const ta = tokenSet(spoken);
  const tb = tokenSet(candidate);
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  const jaccard = inter / (ta.size + tb.size - inter || 1);

  // Containment helps "incline dumbbell press" vs spoken "dumbbell press".
  const contains = b.includes(a) || a.includes(b) ? 0.15 : 0;

  return Math.min(1, 0.55 * lev + 0.45 * jaccard + contains);
}

export interface MatcherOptions {
  /** Exercise ids to boost (most recent first). */
  recentIds?: string[];
  /** Matches scoring below this are discarded. */
  minScore?: number;
}

export function matchExercise(
  spoken: string,
  library: ExerciseDef[],
  opts: MatcherOptions = {},
): ExerciseMatch | null {
  const { recentIds = [], minScore = 0.55 } = opts;
  const trimmed = spoken.trim();
  if (!trimmed) return null;

  let best: ExerciseMatch | null = null;
  for (const ex of library) {
    let score = similarity(trimmed, ex.name);
    for (const alias of ex.aliases) {
      const s = similarity(trimmed, alias);
      if (s > score) score = s;
    }
    const recentIdx = recentIds.indexOf(ex.id);
    if (recentIdx >= 0) {
      score += Math.max(0, 0.06 - recentIdx * 0.01);
    }
    score = Math.min(1, score);
    if (score >= minScore && (!best || score > best.score)) {
      best = { exercise: ex, score, matchedText: trimmed };
    }
  }
  return best;
}
