/**
 * Number-word normalization: converts spoken number words (including
 * compounds like "twenty five" and "one hundred twenty") into digits,
 * leaving everything else untouched.
 */

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19,
};

const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90,
};

/**
 * Hindi/Hinglish number words (gym range), with common Roman spellings.
 * Hindi numbers are irregular single words, so each is additive like UNITS.
 * "saath kilo das baar" → "60 kilo 10 baar". Note: saat = 7, saath = 60.
 */
const HINDI: Record<string, number> = {
  ek: 1, do: 2, teen: 3, chaar: 4, char: 4, paanch: 5, panch: 5,
  chhe: 6, che: 6, cheh: 6, saat: 7, aath: 8, nau: 9, das: 10, dus: 10,
  gyarah: 11, barah: 12, baarah: 12, terah: 13, chaudah: 14,
  pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19,
  bees: 20, bis: 20, ikkis: 21, bais: 22, baees: 22, teis: 23, chaubis: 24,
  pachees: 25, pachchis: 25, pacchis: 25, chhabbis: 26, sattais: 27,
  athais: 28, untees: 29, tees: 30, tis: 30, paintees: 35, paintis: 35,
  chaalis: 40, chalis: 40, paintaalis: 45, paintalis: 45,
  pachaas: 50, pachas: 50, pachpan: 55, saath: 60, painsath: 65,
  sattar: 70, pachhattar: 75, assi: 80, pachasi: 85, nabbe: 90,
};

/** "saade X" = X + ½ → "saade bais kilo" is 22.5 kg. */
const HALF_PREFIXES = new Set(['saade', 'sadhe', 'sade']);

const isNumberWord = (w: string): boolean =>
  w in UNITS || w in TENS || w in HINDI || HALF_PREFIXES.has(w) ||
  w === 'hundred' || w === 'sau' || w === 'and' || w === 'a';

/**
 * Collapse a run of number words into a numeric value.
 * Returns null when the run is not a valid number phrase.
 */
function evaluateRun(words: string[]): number | null {
  let total = 0;
  let current = 0;
  let sawDigitWord = false;
  let addHalf = false;

  for (const w of words) {
    if (w === 'and') continue;
    if (w === 'a') {
      // only valid as "a hundred"
      current = current === 0 ? 1 : current;
      continue;
    }
    if (HALF_PREFIXES.has(w)) {
      addHalf = true;
    } else if (w in UNITS) {
      current += UNITS[w];
      sawDigitWord = true;
    } else if (w in TENS) {
      current += TENS[w];
      sawDigitWord = true;
    } else if (w in HINDI) {
      current += HINDI[w];
      sawDigitWord = true;
    } else if (w === 'hundred' || w === 'sau') {
      current = (current === 0 ? 1 : current) * 100;
      sawDigitWord = true;
    } else {
      return null;
    }
  }
  total += current;
  if (addHalf) total += 0.5;
  return sawDigitWord ? total : null;
}

/**
 * Replace number-word runs with digits in a whitespace-tokenized string.
 * "fifteen kg" → "15 kg"; "one hundred twenty pounds" → "120 pounds".
 * Standalone "one" is kept only when it reads as a count (it is converted;
 * natural speech for logging rarely uses "one" as a pronoun).
 */
export function normalizeNumberWords(text: string): string {
  const tokens = text.split(/\s+/);
  const out: string[] = [];
  let run: string[] = [];

  const flush = () => {
    if (run.length === 0) return;
    // Trim leading/trailing connector words that aren't part of a number.
    while (run.length && (run[0] === 'and' || run[0] === 'a')) {
      out.push(run.shift()!);
    }
    while (run.length && run[run.length - 1] === 'and') {
      run.pop();
      // push after evaluation below
      const val = evaluateRun(run);
      if (val !== null) out.push(String(val));
      else out.push(...run);
      out.push('and');
      run = [];
      return;
    }
    if (run.length === 0) return;
    const val = evaluateRun(run);
    if (val !== null) out.push(String(val));
    else out.push(...run);
    run = [];
  };

  for (const tok of tokens) {
    if (isNumberWord(tok)) {
      run.push(tok);
    } else {
      flush();
      out.push(tok);
    }
  }
  flush();
  return out.join(' ');
}
