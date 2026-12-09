/**
 * Contract tests for the voice parser — every phrase shape from the spec,
 * plus normalizer and matcher unit coverage.
 */

import { describe, expect, it } from '@jest/globals';
import { parseUtterance } from '../index';
import { normalize } from '../normalize';
import { matchExercise } from '../exerciseMatcher';
import { emptyContext, type ParseContext } from '../types';
import { EXERCISE_SEED } from '../../data/exerciseSeed';

const lib = EXERCISE_SEED;
const ctx = (): ParseContext => emptyContext('kg');

const byId = (id: string) => lib.find((e) => e.id === id)!;

describe('normalize', () => {
  it('converts number words to digits', () => {
    expect(normalize('fifteen kg')).toBe('15 kg');
    expect(normalize('twelve reps')).toBe('12 reps');
    expect(normalize('twenty five kilos')).toBe('25 kg');
    expect(normalize('one hundred twenty pounds')).toBe('120 lb');
  });

  it('canonicalizes units and keywords', () => {
    expect(normalize('60 kilos')).toBe('60 kg');
    expect(normalize('60 lbs')).toBe('60 lb');
    expect(normalize('3 set')).toBe('3 sets');
    expect(normalize('10 repetitions')).toBe('10 reps');
  });

  it('splits glued number+unit and rewrites 3x10', () => {
    expect(normalize('15kg')).toBe('15 kg');
    expect(normalize('3x10')).toBe('3 by 10');
  });

  it('strips fillers', () => {
    expect(normalize('uh I did like 10 reps')).toBe('10 reps');
  });
});

describe('exercise matcher', () => {
  it('matches exact names and aliases', () => {
    expect(matchExercise('dumbbell curl', lib)!.exercise.id).toBe('dumbbell-curl');
    expect(matchExercise('db curl', lib)!.exercise.id).toBe('dumbbell-curl');
    expect(matchExercise('bench', lib)!.exercise.id).toBe('bench-press');
  });

  it('tolerates STT noise and plurals', () => {
    expect(matchExercise('dumble curls', lib)!.exercise.id).toBe('dumbbell-curl');
    expect(matchExercise('benchpress', lib)!.exercise.id).toBe('bench-press');
    expect(matchExercise('squats', lib)!.exercise.id).toBe('squat');
  });

  it('returns null for nonsense', () => {
    expect(matchExercise('xyzzy frobnicate', lib)).toBeNull();
  });
});

describe('parseUtterance — spec phrases', () => {
  it('"12 reps of 15kg dumbbell curl three sets"', () => {
    const p = parseUtterance('12 reps of 15kg dumbbell curl three sets', lib, ctx());
    expect(p.exercise!.exercise.id).toBe('dumbbell-curl');
    expect(p.reps).toEqual([12]);
    expect(p.weight).toBe(15);
    expect(p.unit).toBe('kg');
    expect(p.sets).toBe(3);
    expect(p.missing).toEqual([]);
  });

  it('"bench press 60 kilos 10 reps"', () => {
    const p = parseUtterance('bench press 60 kilos 10 reps', lib, ctx());
    expect(p.exercise!.exercise.id).toBe('bench-press');
    expect(p.weight).toBe(60);
    expect(p.unit).toBe('kg');
    expect(p.reps).toEqual([10]);
    expect(p.sets).toBe(1); // defaults to 1
    expect(p.missing).toEqual([]);
  });

  it('"3 by 10 at 60" uses the current exercise', () => {
    const c = ctx();
    c.currentExercise = byId('bench-press');
    const p = parseUtterance('3 by 10 at 60', lib, c);
    expect(p.exercise!.exercise.id).toBe('bench-press');
    expect(p.sets).toBe(3);
    expect(p.reps).toEqual([10]);
    expect(p.weight).toBe(60);
    expect(p.unit).toBe('kg'); // from preferred unit
    expect(p.missing).toEqual([]);
  });

  it('"3 by 10 at 60" with no current exercise flags exercise as missing', () => {
    const p = parseUtterance('3 by 10 at 60', lib, ctx());
    expect(p.exercise).toBeNull();
    expect(p.missing).toContain('exercise');
  });

  it('"squats 100 for 5, 5, 4" — per-set reps', () => {
    const p = parseUtterance('squats 100 for 5, 5, 4', lib, ctx());
    expect(p.exercise!.exercise.id).toBe('squat');
    expect(p.weight).toBe(100);
    expect(p.reps).toEqual([5, 5, 4]);
    expect(p.sets).toBe(3);
    expect(p.missing).toEqual([]);
  });

  it('"pull ups 8 7 6" — bodyweight, per-set reps', () => {
    const p = parseUtterance('pull ups 8 7 6', lib, ctx());
    expect(p.exercise!.exercise.id).toBe('pull-up');
    expect(p.bodyweight).toBe(true);
    expect(p.weight).toBeNull();
    expect(p.reps).toEqual([8, 7, 6]);
    expect(p.sets).toBe(3);
    expect(p.missing).toEqual([]);
  });

  it('"same again" repeats the last set', () => {
    const c = ctx();
    c.lastSet = { exerciseId: 'bench-press', reps: 10, weight: 60, unit: 'kg' };
    const p = parseUtterance('same again', lib, c);
    expect(p.repeatLast).toBe(true);
    expect(p.exercise!.exercise.id).toBe('bench-press');
    expect(p.reps).toEqual([10]);
    expect(p.weight).toBe(60);
    expect(p.missing).toEqual([]);
  });

  it('"same again" with no history flags missing fields', () => {
    const p = parseUtterance('same again', lib, ctx());
    expect(p.repeatLast).toBe(true);
    expect(p.missing).toContain('exercise');
  });

  it('mixed number words and digits: "fifteen kg twelve reps curls"', () => {
    const p = parseUtterance('fifteen kg twelve reps curls', lib, ctx());
    expect(p.weight).toBe(15);
    expect(p.unit).toBe('kg');
    expect(p.reps).toEqual([12]);
    expect(p.exercise!.exercise.id).toBe('dumbbell-curl');
  });
});

describe('parseUtterance — robustness', () => {
  it('pounds: "bench press 135 pounds 5 reps"', () => {
    const p = parseUtterance('bench press 135 pounds 5 reps', lib, ctx());
    expect(p.weight).toBe(135);
    expect(p.unit).toBe('lb');
  });

  it('decimal weights: "22.5 kg lateral raises 15 reps"', () => {
    const p = parseUtterance('22.5 kg lateral raises 15 reps', lib, ctx());
    expect(p.weight).toBe(22.5);
    expect(p.exercise!.exercise.id).toBe('lateral-raise');
  });

  it('3x10 notation: "leg press 3x10 at 200"', () => {
    const p = parseUtterance('leg press 3x10 at 200', lib, ctx());
    expect(p.exercise!.exercise.id).toBe('leg-press');
    expect(p.sets).toBe(3);
    expect(p.reps).toEqual([10]);
    expect(p.weight).toBe(200);
  });

  it('ambiguous "squats 100" keeps weight low-confidence and flags reps', () => {
    const p = parseUtterance('squats 100', lib, ctx());
    expect(p.exercise!.exercise.id).toBe('squat');
    expect(p.weight).toBe(100);
    expect(p.confidence.weight).toBeLessThan(0.5);
    expect(p.missing).toContain('reps');
    expect(p.missing).toContain('weight');
  });

  it('single leftover number fills reps when weight is known', () => {
    const p = parseUtterance('deadlift 140 kg 5', lib, ctx());
    expect(p.weight).toBe(140);
    expect(p.reps).toEqual([5]);
    expect(p.confidence.reps).toBeLessThan(0.95); // inferred, not explicit
  });

  it('filler-laden speech still parses', () => {
    const p = parseUtterance('uh so I just did like 8 reps of hammer curls at twelve kg', lib, ctx());
    expect(p.exercise!.exercise.id).toBe('hammer-curl');
    expect(p.reps).toEqual([8]);
    expect(p.weight).toBe(12);
    expect(p.unit).toBe('kg');
  });

  it('never saves silently: empty utterance flags everything', () => {
    const p = parseUtterance('', lib, ctx());
    expect(p.missing).toContain('exercise');
    expect(p.missing).toContain('reps');
  });
});

describe('Hinglish logging', () => {
  it('normalizes Hindi number words and keywords', () => {
    expect(normalize('saath kilo das baar')).toBe('60 kg 10 reps');
    expect(normalize('pachaas kilo paanch reps')).toBe('50 kg 5 reps');
    expect(normalize('saade bais kilo aath baar')).toBe('22.5 kg 8 reps');
    expect(normalize('sau bees kilo teen baar')).toBe('120 kg 3 reps');
    expect(normalize('maine bench press kiya saat baar')).toBe('bench press 7 reps');
  });

  it('parses a full Hinglish utterance', () => {
    const p = parseUtterance('bench press saath kilo das baar', lib, ctx());
    expect(p.exercise!.exercise.id).toBe('bench-press');
    expect(p.weight).toBe(60);
    expect(p.unit).toBe('kg');
    expect(p.reps).toEqual([10]);
    expect(p.missing).toEqual([]);
  });

  it('parses saade (half) weights', () => {
    const p = parseUtterance('squat saade sattais kilo paanch baar', lib, ctx());
    expect(p.exercise!.exercise.id).toBe('squat');
    expect(p.weight).toBe(27.5);
    expect(p.reps).toEqual([5]);
  });
});
