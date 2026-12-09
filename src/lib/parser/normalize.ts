/**
 * Stage 1 of the pipeline: turn a raw speech transcript into a clean,
 * canonical token string the grammar can parse deterministically.
 *
 * - lowercases, strips punctuation (commas are kept — they separate per-set reps)
 * - converts number words to digits ("fifteen" → "15")
 * - canonicalizes unit aliases (kgs/kilos/kilograms → kg; lbs/pounds → lb)
 * - canonicalizes keyword aliases (rep/repetitions → reps; set → sets)
 * - strips filler words ("uh", "i did", "like"…)
 * - rewrites compact notation ("3x10" → "3 by 10", "22,5" decimal → "22.5")
 */

import { normalizeNumberWords } from './numberWords';

const UNIT_ALIASES: Record<string, string> = {
  kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg',
  lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
};

const KEYWORD_ALIASES: Record<string, string> = {
  rep: 'reps', reps: 'reps', repetition: 'reps', repetitions: 'reps',
  set: 'sets', sets: 'sets',
  time: 'sets', times: 'sets', // "three times" ≈ three sets in gym speech
  baar: 'reps', dafa: 'reps', // Hinglish: "das baar" = 10 reps
};

const FILLERS = new Set([
  'uh', 'um', 'uhh', 'umm', 'like', 'just', 'did', 'i', "i'm", 'im', 'so',
  'okay', 'ok', 'then', 'the', 'my', 'a', 'an', 'today', 'now', 'done',
  'finished', 'completed', 'please', 'log', 'add', 'record',
  // Hinglish fillers: "maine bench press kiya saath kilo das baar"
  'maine', 'mene', 'kiya', 'kiye', 'kari', 'karo', 'liya', 'lagaya',
  'ka', 'ke', 'ki', 'hai', 'mein', 'aaj', 'wala', 'vala', 'aur',
]);

export function normalize(raw: string): string {
  let text = raw.toLowerCase().trim();

  // Hyphenated number words: "twenty-five" → "twenty five"
  text = text.replace(/(\w)-(\w)/g, '$1 $2');

  // Compact set×rep notation: "3x10" / "3 x 10" → "3 by 10"
  text = text.replace(/(\d+)\s*[x×]\s*(\d+)/g, '$1 by $2');

  // European decimal comma between digits: "22,5" → "22.5"
  text = text.replace(/(\d),(\d)/g, '$1.$2');

  // Attach commas as separate tokens, drop other punctuation.
  text = text.replace(/,/g, ' , ');
  text = text.replace(/[^\w\s.,']/g, ' ');

  // Split number+unit glued together: "15kg" → "15 kg", "60lbs" → "60 lbs"
  text = text.replace(/(\d+(?:\.\d+)?)([a-z]+)/g, '$1 $2');

  // Number words → digits (before alias mapping so "fifteen kg" works).
  text = normalizeNumberWords(text);

  const tokens = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (const tok of tokens) {
    if (tok in UNIT_ALIASES) {
      out.push(UNIT_ALIASES[tok]);
    } else if (tok in KEYWORD_ALIASES) {
      out.push(KEYWORD_ALIASES[tok]);
    } else if (FILLERS.has(tok)) {
      continue;
    } else {
      out.push(tok);
    }
  }
  return out.join(' ');
}
