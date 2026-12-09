/**
 * Apple Health (HealthKit) bridge.
 *
 * Reads today's steps, active energy and exercise minutes (Apple Watch data
 * lands in HealthKit automatically, so reading HealthKit covers the watch),
 * and can write today's strength session back as an HKWorkout so it counts
 * toward rings/Fitness. iOS only: every entry point no-ops on other
 * platforms, so Android never shows or touches Apple Health.
 */

import { Platform } from 'react-native';
import {
  deleteObjects,
  isHealthDataAvailable,
  queryStatisticsForQuantity,
  requestAuthorization,
  saveWorkoutSample,
  WorkoutActivityType,
} from '@kingstinct/react-native-healthkit';

export const healthSupported = Platform.OS === 'ios';

export interface TodayActivity {
  steps: number;
  activeKcal: number;
  activeMinutes: number;
}

const READ_TYPES = [
  'HKQuantityTypeIdentifierStepCount',
  'HKQuantityTypeIdentifierActiveEnergyBurned',
  'HKQuantityTypeIdentifierAppleExerciseTime',
] as const;

let authorized = false;

/**
 * Resolves true once HealthKit access is granted (asks on first run).
 * Read and workout-write are requested together in one sheet at launch —
 * iOS cannot present the sheet later while one of our modals is open.
 */
export async function initHealth(): Promise<boolean> {
  if (!healthSupported) return false;
  if (authorized) return true;
  try {
    if (!(await isHealthDataAvailable())) return false;
    authorized = await requestAuthorization({
      toRead: [...READ_TYPES],
      toShare: ['HKWorkoutTypeIdentifier'],
    });
  } catch (e) {
    if (__DEV__) console.warn('[health] authorization failed', e);
    authorized = false;
  }
  return authorized;
}

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

type ReadType = (typeof READ_TYPES)[number];

async function sumToday<T extends ReadType>(
  identifier: T,
  unit: Parameters<typeof queryStatisticsForQuantity<T>>[2] extends
    | { unit?: infer U }
    | undefined
    ? U
    : never,
): Promise<number> {
  const stats = await queryStatisticsForQuantity(identifier, ['cumulativeSum'], {
    filter: { date: { startDate: startOfToday(), endDate: new Date() } },
    unit,
  });
  return Math.round(stats.sumQuantity?.quantity ?? 0);
}

export async function getTodayActivity(): Promise<TodayActivity | null> {
  if (!(await initHealth())) return null;
  try {
    const [steps, activeKcal, activeMinutes] = await Promise.all([
      sumToday('HKQuantityTypeIdentifierStepCount', 'count'),
      sumToday('HKQuantityTypeIdentifierActiveEnergyBurned', 'kcal'),
      sumToday('HKQuantityTypeIdentifierAppleExerciseTime', 'min'),
    ]);
    return { steps, activeKcal, activeMinutes };
  } catch {
    return null;
  }
}

/**
 * Saves (or re-saves) a strength-training workout covering the given span.
 * Returns the new workout's UUID, or null when saving is not possible.
 * Pass the previous UUID for the same day so the old entry is replaced
 * instead of duplicated.
 */
export async function saveStrengthWorkout(
  start: Date,
  end: Date,
  replaceUuid?: string | null,
): Promise<string | null> {
  if (!(await initHealth())) return null;
  try {
    if (replaceUuid) {
      await deleteObjects('HKWorkoutTypeIdentifier', { uuid: replaceUuid }).catch(() => 0);
    }
    const workout = await saveWorkoutSample(
      WorkoutActivityType.traditionalStrengthTraining,
      [],
      start,
      end,
    );
    return workout.uuid ?? null;
  } catch (e) {
    if (__DEV__) console.warn('[health] save workout failed', e);
    return null;
  }
}
