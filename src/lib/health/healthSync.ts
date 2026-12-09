/**
 * Mirrors today's logged session into Apple Health as one strength-training
 * workout (first set → last set, min 5 minutes). Re-saving the same day
 * replaces the previous entry instead of duplicating it. Controlled by the
 * 'health.syncWorkouts' setting; silently does nothing on Android or when
 * the user declined Health write access.
 */

import { getSetting, setSetting, type SetEntryWithExercise } from '../db/database';
import { dateKey } from '../fitness/fitness';
import { healthSupported, saveStrengthWorkout } from './appleHealth';

export const isHealthSyncEnabled = () =>
  healthSupported && getSetting('health.syncWorkouts') !== '0';

export const setHealthSyncEnabled = (on: boolean) =>
  setSetting('health.syncWorkouts', on ? '1' : '0');

let syncing = false;

/** Fire-and-forget: call after today's sets change. */
export function syncTodayWorkout(todaySets: SetEntryWithExercise[]): void {
  if (!isHealthSyncEnabled() || todaySets.length === 0 || syncing) return;

  const times = todaySets
    .map((s) => new Date(s.createdAt).getTime())
    .filter((t) => Number.isFinite(t));
  if (times.length === 0) return;

  const start = new Date(Math.min(...times));
  // A single set still deserves a visible block in Fitness.
  const end = new Date(Math.max(Math.max(...times), start.getTime() + 5 * 60 * 1000));

  const key = `health.workoutUuid.${dateKey(start)}`;
  syncing = true;
  void saveStrengthWorkout(start, end, getSetting(key))
    .then((uuid) => {
      if (uuid) setSetting(key, uuid);
    })
    .finally(() => {
      syncing = false;
    });
}
