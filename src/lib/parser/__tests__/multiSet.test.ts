/**
 * Multi-set utterances (Pro): segmentation + sequential parsing with
 * exercise/weight inheritance across segments.
 */

import { describe, expect, it } from '@jest/globals';
import { parseMultiUtterance, splitSetSegments } from '../multiSet';
import { normalize } from '../normalize';
import { emptyContext, type ParseContext } from '../types';
import { EXERCISE_SEED } from '../../data/exerciseSeed';

const lib = EXERCISE_SEED;
const ctx = (): ParseContext => emptyContext('kg');

describe('splitSetSegments', () => {
  it('splits on a repeated weight+reps pair', () => {
    const segs = splitSetSegments(normalize('dumbbell curl 10 kg 20 reps 12 kg 18 reps 15 kg 10 reps'));
    expect(segs).toHaveLength(3);
  });

  it('keeps a single set together', () => {
    expect(splitSetSegments(normalize('bench press 60 kg 10 reps'))).toHaveLength(1);
  });

  it('keeps comma rep lists in one segment', () => {
    expect(splitSetSegments(normalize('bench 60 kg 10, 8, 6 reps'))).toHaveLength(1);
  });

  it('splits bodyweight rep-only sets', () => {
    expect(splitSetSegments(normalize('pull ups 10 reps 8 reps 6 reps'))).toHaveLength(3);
  });
});

describe('parseMultiUtterance', () => {
  it('parses the classic three-set dumbbell curl', () => {
    const sets = parseMultiUtterance(
      'dumbbell curl 10 kg first set 20 reps 12 kg second set 18 reps 15 kg third set 10 reps',
      lib,
      ctx(),
    );
    expect(sets).toHaveLength(3);
    expect(sets[0].exercise?.exercise.name.toLowerCase()).toContain('curl');
    expect(sets[0].weight).toBe(10);
    expect(sets[0].reps).toEqual([20]);
    // Later sets inherit the exercise.
    expect(sets[1].exercise?.exercise.id).toBe(sets[0].exercise?.exercise.id);
    expect(sets[1].weight).toBe(12);
    expect(sets[1].reps).toEqual([18]);
    expect(sets[2].weight).toBe(15);
    expect(sets[2].reps).toEqual([10]);
  });

  it('understands Hinglish ordinals', () => {
    const sets = parseMultiUtterance(
      'bench press 60 kilo 10 baar doosra set 70 kilo 8 baar',
      lib,
      ctx(),
    );
    expect(sets).toHaveLength(2);
    expect(sets[0].weight).toBe(60);
    expect(sets[0].reps).toEqual([10]);
    expect(sets[1].weight).toBe(70);
    expect(sets[1].reps).toEqual([8]);
    expect(sets[1].exercise?.exercise.id).toBe(sets[0].exercise?.exercise.id);
  });

  it('inherits the weight when a later set only changes reps', () => {
    const sets = parseMultiUtterance('squat 100 kg 5 reps 3 reps', lib, ctx());
    expect(sets).toHaveLength(2);
    expect(sets[1].weight).toBe(100);
    expect(sets[1].unit).toBe(sets[0].unit);
    expect(sets[1].missing).not.toContain('weight');
  });

  it('returns a single ParsedSet for ordinary utterances', () => {
    const sets = parseMultiUtterance('bench press 60 kg 10 reps', lib, ctx());
    expect(sets).toHaveLength(1);
    expect(sets[0].reps).toEqual([10]);
  });
});
