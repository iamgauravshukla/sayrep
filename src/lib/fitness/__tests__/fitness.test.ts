import { describe, expect, it } from '@jest/globals';
import {
  bmi, bmiBand, bmiGaugeFraction, toKg,
  pointsForStreak, currentStreak, runEndingAt,
  weekWindow, dateKey,
} from '../fitness';

describe('bmi', () => {
  it('computes kg/m² rounded to 1 decimal', () => {
    expect(bmi(70, 175)).toBe(22.9);
    expect(bmi(60, 160)).toBe(23.4);
  });

  it('returns null on missing/invalid input', () => {
    expect(bmi(null, 175)).toBeNull();
    expect(bmi(70, null)).toBeNull();
    expect(bmi(0, 175)).toBeNull();
    expect(bmi(70, -1)).toBeNull();
  });

  it('converts pounds', () => {
    expect(toKg(154.3, 'lb')).toBeCloseTo(70, 1);
    expect(toKg(70, 'kg')).toBe(70);
  });

  it('bands are WHO cutoffs', () => {
    expect(bmiBand(17).label).toBe('Underweight');
    expect(bmiBand(18.5).label).toBe('Normal');
    expect(bmiBand(24.9).label).toBe('Normal');
    expect(bmiBand(25).label).toBe('Overweight');
    expect(bmiBand(31).label).toBe('Obese');
  });

  it('gauge fraction clamps to [0,1]', () => {
    expect(bmiGaugeFraction(10)).toBe(0);
    expect(bmiGaugeFraction(27)).toBeCloseTo(0.5, 2);
    expect(bmiGaugeFraction(45)).toBe(1);
  });
});

describe('check-in points', () => {
  it('10 base, +2 per streak day, capped at 20', () => {
    expect(pointsForStreak(1)).toBe(10);
    expect(pointsForStreak(2)).toBe(12);
    expect(pointsForStreak(5)).toBe(18);
    expect(pointsForStreak(6)).toBe(20);
    expect(pointsForStreak(30)).toBe(20);
  });
});

describe('currentStreak', () => {
  const d = (s: string) => s; // readability
  const today = new Date(2026, 11, 9); // Dec 9 2026

  it('counts consecutive days ending today', () => {
    const set = new Set([d('2026-12-07'), d('2026-12-08'), d('2026-12-09')]);
    expect(currentStreak(set, today)).toBe(3);
  });

  it('still counts a run ending yesterday (today not yet checked)', () => {
    const set = new Set([d('2026-12-07'), d('2026-12-08')]);
    expect(currentStreak(set, today)).toBe(2);
  });

  it('breaks on a gap', () => {
    const set = new Set([d('2026-12-06'), d('2026-12-09')]);
    expect(currentStreak(set, today)).toBe(1);
  });

  it('zero when nothing recent', () => {
    expect(currentStreak(new Set(['2026-12-01']), today)).toBe(0);
  });
});

describe('runEndingAt (strict, for new check-in streaks)', () => {
  it('does not bridge a gap day', () => {
    // Checked Dec 6+7, missed Dec 8; checking in Dec 9 must restart at 1.
    const set = new Set(['2026-12-06', '2026-12-07']);
    const yesterday = new Date(2026, 11, 8);
    expect(runEndingAt(set, yesterday)).toBe(0);
  });

  it('counts a run ending exactly at the given day', () => {
    const set = new Set(['2026-12-07', '2026-12-08']);
    expect(runEndingAt(set, new Date(2026, 11, 8))).toBe(2);
  });
});

describe('weekWindow', () => {
  it('starts weeks on the join weekday', () => {
    // Joined Wed Dec 2 2026; today is Wed Dec 9 → window starts today.
    const win = weekWindow('2026-12-02', new Date(2026, 11, 9));
    expect(win[0].key).toBe('2026-12-09');
    expect(win[0].isToday).toBe(true);
    expect(win).toHaveLength(7);
    expect(win[6].isFuture).toBe(true);
  });

  it('mid-week: window contains today', () => {
    // Joined Wed Dec 2; today Fri Dec 11 → window = Dec 9..15.
    const win = weekWindow('2026-12-02', new Date(2026, 11, 11));
    expect(win[0].key).toBe('2026-12-09');
    expect(win.map((w) => w.isToday)).toEqual([false, false, true, false, false, false, false]);
  });

  it('join day itself: window starts on join date', () => {
    const today = new Date(2026, 11, 9);
    const win = weekWindow(dateKey(today), today);
    expect(win[0].key).toBe('2026-12-09');
  });
});
