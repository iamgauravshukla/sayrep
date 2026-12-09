/**
 * Stage 2: deterministic grammar over the normalized token stream.
 *
 * The extractor runs ordered rules over tokens, consuming what it
 * recognizes and tagging fields with how they were derived:
 *  - 'explicit'  — anchored by a keyword/unit ("10 reps", "60 kg", "3 sets")
 *  - 'pattern'   — part of a known shape ("3 by 10 at 60", "for 5, 5, 4")
 *  - 'inferred'  — positional inference on leftover bare numbers
 * Whatever word-span remains unconsumed is the exercise-name candidate.
 */

export type Derivation = 'explicit' | 'pattern' | 'inferred';

export interface Extraction {
  reps: number[] | null;
  repsDerivation: Derivation | null;
  sets: number | null;
  setsDerivation: Derivation | null;
  weight: number | null;
  weightDerivation: Derivation | null;
  unit: 'kg' | 'lb' | null;
  repeatLast: boolean;
  /** Leftover words — candidate exercise name span(s), longest first. */
  exerciseSpans: string[];
}

interface Tok {
  text: string;
  num: number | null;
  consumed: boolean;
}

const CONNECTORS = new Set(['by', 'at', 'of', 'for', 'with', 'and', 'per', 'each', ',']);
const REPEAT_PHRASES = [/\bsame again\b/, /\brepeat( that| last)?\b/, /\bone more( set)?\b/, /\bagain\b/, /^same$/];

const toNum = (t: string): number | null => {
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const v = parseFloat(t);
  return Number.isFinite(v) ? v : null;
};

export function extract(normalized: string): Extraction {
  const ex: Extraction = {
    reps: null, repsDerivation: null,
    sets: null, setsDerivation: null,
    weight: null, weightDerivation: null,
    unit: null,
    repeatLast: false,
    exerciseSpans: [],
  };

  // Repeat intent only applies when no numbers were spoken —
  // "same again" repeats; "again with 20 kg" still parses normally.
  if (!/\d/.test(normalized) && REPEAT_PHRASES.some((re) => re.test(normalized))) {
    ex.repeatLast = true;
    return ex;
  }

  const toks: Tok[] = normalized
    .split(/\s+/)
    .filter(Boolean)
    .map((text) => ({ text, num: toNum(text), consumed: false }));

  const isNum = (i: number) => i >= 0 && i < toks.length && !toks[i].consumed && toks[i].num !== null;
  const is = (i: number, w: string) => i >= 0 && i < toks.length && !toks[i].consumed && toks[i].text === w;
  const isUnit = (i: number) => is(i, 'kg') || is(i, 'lb');
  const consume = (...idx: number[]) => idx.forEach((i) => (toks[i].consumed = true));

  // Rule 1: NUM by NUM [at NUM [unit]]  — "3 by 10 at 60"
  for (let i = 0; i + 2 < toks.length; i++) {
    if (isNum(i) && is(i + 1, 'by') && isNum(i + 2)) {
      ex.sets = toks[i].num!;
      ex.setsDerivation = 'pattern';
      ex.reps = [toks[i + 2].num!];
      ex.repsDerivation = 'pattern';
      consume(i, i + 1, i + 2);
      if (is(i + 3, 'at') && isNum(i + 4)) {
        ex.weight = toks[i + 4].num!;
        ex.weightDerivation = 'pattern';
        consume(i + 3, i + 4);
        if (isUnit(i + 5)) {
          ex.unit = toks[i + 5].text as 'kg' | 'lb';
          consume(i + 5);
        }
      }
      break;
    }
  }

  // Rule 2: NUM unit → weight  — "15 kg", "60 lb"
  if (ex.weight === null) {
    for (let i = 0; i + 1 < toks.length; i++) {
      if (isNum(i) && isUnit(i + 1)) {
        ex.weight = toks[i].num!;
        ex.unit = toks[i + 1].text as 'kg' | 'lb';
        ex.weightDerivation = 'explicit';
        consume(i, i + 1);
        break;
      }
    }
  }

  // Rule 3: NUM reps → reps  — "12 reps"; also "reps NUM"
  if (ex.reps === null) {
    for (let i = 0; i < toks.length; i++) {
      if (isNum(i) && is(i + 1, 'reps')) {
        ex.reps = [toks[i].num!];
        ex.repsDerivation = 'explicit';
        consume(i, i + 1);
        break;
      }
      if (is(i, 'reps') && isNum(i + 1)) {
        ex.reps = [toks[i + 1].num!];
        ex.repsDerivation = 'explicit';
        consume(i, i + 1);
        break;
      }
    }
  }

  // Rule 4: NUM sets / sets NUM → sets — "3 sets"
  if (ex.sets === null) {
    for (let i = 0; i < toks.length; i++) {
      if (isNum(i) && is(i + 1, 'sets')) {
        ex.sets = toks[i].num!;
        ex.setsDerivation = 'explicit';
        consume(i, i + 1);
        break;
      }
      if (is(i, 'sets') && isNum(i + 1)) {
        ex.sets = toks[i + 1].num!;
        ex.setsDerivation = 'explicit';
        consume(i, i + 1);
        break;
      }
    }
  }

  // Rule 5: for NUM (, NUM)* → per-set reps — "for 5, 5, 4" / "for 5 5 4"
  if (ex.reps === null || ex.reps.length === 1) {
    for (let i = 0; i < toks.length; i++) {
      if (!is(i, 'for') || !isNum(i + 1)) continue;
      const list: number[] = [];
      const used: number[] = [i];
      let j = i + 1;
      while (j < toks.length) {
        if (isNum(j)) {
          list.push(toks[j].num!);
          used.push(j);
          j++;
        } else if (is(j, ',') && isNum(j + 1)) {
          used.push(j);
          j++;
        } else break;
      }
      if (list.length >= 1) {
        ex.reps = list;
        ex.repsDerivation = 'pattern';
        if (list.length > 1) {
          ex.sets = list.length;
          ex.setsDerivation = 'pattern';
        }
        consume(...used);
        break;
      }
    }
  }

  // Rule 6: at NUM [unit] → weight — "at 60"
  if (ex.weight === null) {
    for (let i = 0; i + 1 < toks.length; i++) {
      if (is(i, 'at') && isNum(i + 1)) {
        ex.weight = toks[i + 1].num!;
        ex.weightDerivation = 'explicit';
        consume(i, i + 1);
        if (isUnit(i + 2)) {
          ex.unit = toks[i + 2].text as 'kg' | 'lb';
          consume(i + 2);
        }
        break;
      }
    }
  }

  // Collect leftover bare numbers (comma-separated lists allowed).
  const bare: { idx: number; val: number }[] = [];
  for (let i = 0; i < toks.length; i++) {
    if (isNum(i)) bare.push({ idx: i, val: toks[i].num! });
  }

  // Rule 7: a run of ≥2 bare numbers → per-set reps ("pull ups 8 7 6").
  if (ex.reps === null && bare.length >= 2) {
    ex.reps = bare.map((b) => b.val);
    ex.repsDerivation = 'inferred';
    if (ex.sets === null) {
      ex.sets = bare.length;
      ex.setsDerivation = 'inferred';
    }
    consume(...bare.map((b) => b.idx));
    bare.length = 0;
  }

  // Rule 8: one leftover bare number → fill the single missing slot.
  if (bare.length === 1) {
    const { idx, val } = bare[0];
    if (ex.reps !== null && ex.weight === null) {
      ex.weight = val;
      ex.weightDerivation = 'inferred';
      consume(idx);
    } else if (ex.weight !== null && ex.reps === null) {
      ex.reps = [val];
      ex.repsDerivation = 'inferred';
      consume(idx);
    } else if (ex.reps === null && ex.weight === null) {
      // Truly ambiguous ("squats 100") — treat as weight, low confidence.
      ex.weight = val;
      ex.weightDerivation = 'inferred';
      consume(idx);
    }
  }

  // Remaining word spans → exercise-name candidates.
  const spans: string[] = [];
  let current: string[] = [];
  for (const t of toks) {
    const isWord = !t.consumed && t.num === null && !CONNECTORS.has(t.text)
      && t.text !== 'reps' && t.text !== 'sets' && t.text !== 'kg' && t.text !== 'lb';
    if (isWord) {
      current.push(t.text);
    } else if (current.length) {
      spans.push(current.join(' '));
      current = [];
    }
  }
  if (current.length) spans.push(current.join(' '));
  spans.sort((a, b) => b.length - a.length);
  ex.exerciseSpans = spans;

  return ex;
}
