import { describe, expect, it } from '@jest/globals';
import {
  computeRecords, epley1RM, levelForPoints, plateBreakdown, PLATES_KG, toKgWeight,
} from '../strength';

describe('epley1RM', () => {
  it('returns the weight itself for a single', () => {
    expect(epley1RM(100, 1)).toBe(100);
  });
  it('estimates 60×10 as 80', () => {
    expect(epley1RM(60, 10)).toBe(80);
  });
  it('is zero for bodyweight / invalid input', () => {
    expect(epley1RM(0, 10)).toBe(0);
    expect(epley1RM(100, 0)).toBe(0);
  });
});

describe('toKgWeight', () => {
  it('converts lb', () => {
    expect(toKgWeight(100, 'lb')).toBeCloseTo(45.36, 2);
  });
  it('passes kg through and nulls to 0', () => {
    expect(toKgWeight(60, 'kg')).toBe(60);
    expect(toKgWeight(null, null)).toBe(0);
  });
});

describe('plateBreakdown', () => {
  it('loads 100 kg on a 20 kg bar as 25+15 per side', () => {
    const r = plateBreakdown(100, 20, PLATES_KG);
    expect(r.perSide).toEqual([25, 15]);
    expect(r.achieved).toBe(100);
    expect(r.exact).toBe(true);
  });
  it('loads 72.5 kg on a 20 kg bar', () => {
    const r = plateBreakdown(72.5, 20, PLATES_KG);
    expect(r.perSide).toEqual([25, 1.25]);
    expect(r.exact).toBe(true);
  });
  it('rounds down when target is not achievable', () => {
    const r = plateBreakdown(101, 20, PLATES_KG);
    expect(r.achieved).toBe(100);
    expect(r.exact).toBe(false);
  });
  it('returns an empty bar when target is below bar weight', () => {
    const r = plateBreakdown(15, 20, PLATES_KG);
    expect(r.perSide).toEqual([]);
    expect(r.achieved).toBe(20);
  });
});

describe('levelForPoints', () => {
  it('starts at Rookie with progress toward Bronze', () => {
    const l = levelForPoints(50);
    expect(l.current.name).toBe('Rookie');
    expect(l.next?.name).toBe('Bronze');
    expect(l.progress).toBeCloseTo(0.5);
  });
  it('hits Bronze exactly at 100', () => {
    expect(levelForPoints(100).current.name).toBe('Bronze');
  });
  it('caps at Legend with full progress', () => {
    const l = levelForPoints(9999);
    expect(l.current.name).toBe('Legend');
    expect(l.next).toBeNull();
    expect(l.progress).toBe(1);
  });
});

describe('computeRecords', () => {
  const set = (
    exerciseId: string, reps: number, weight: number | null,
    unit: string | null, sessionDate: string,
  ) => ({ exerciseId, exerciseName: exerciseId, reps, weight, unit, sessionDate });

  it('tracks best set, best est. 1RM and best reps with dates', () => {
    const r = computeRecords([
      set('bench', 10, 60, 'kg', '2026-12-01'),
      set('bench', 8, 70, 'kg', '2026-12-03'),
      set('bench', 12, 50, 'kg', '2026-12-05'),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].bestKg).toBe(70);
    expect(r[0].bestKgReps).toBe(8);
    expect(r[0].bestKgDate).toBe('2026-12-03');
    // 70×8 → 88.7 beats 60×10 → 80 and 50×12 → 70
    expect(r[0].best1RM).toBeCloseTo(88.7, 1);
    expect(r[0].best1RMDate).toBe('2026-12-03');
    expect(r[0].bestReps).toBe(12);
    expect(r[0].bestRepsDate).toBe('2026-12-05');
  });

  it('prefers more reps at the same top weight', () => {
    const r = computeRecords([
      set('squat', 5, 100, 'kg', '2026-12-01'),
      set('squat', 8, 100, 'kg', '2026-12-02'),
    ]);
    expect(r[0].bestKgReps).toBe(8);
    expect(r[0].bestKgDate).toBe('2026-12-02');
  });

  it('normalizes lb to kg', () => {
    const r = computeRecords([set('bench', 5, 100, 'lb', '2026-12-01')]);
    expect(r[0].bestKg).toBeCloseTo(45.36, 2);
  });

  it('sorts weighted by 1RM first, then bodyweight by reps', () => {
    const r = computeRecords([
      set('pushup', 30, null, null, '2026-12-01'),
      set('pullup', 12, null, null, '2026-12-01'),
      set('curl', 10, 20, 'kg', '2026-12-01'),
      set('bench', 5, 100, 'kg', '2026-12-01'),
    ]);
    expect(r.map((x) => x.exerciseId)).toEqual(['bench', 'curl', 'pushup', 'pullup']);
    expect(r[2].bestKg).toBe(0);
    expect(r[2].bestReps).toBe(30);
  });

  it('ignores zero-rep sets and handles empty input', () => {
    expect(computeRecords([])).toEqual([]);
    expect(computeRecords([set('bench', 0, 100, 'kg', '2026-12-01')])).toEqual([]);
  });
});
