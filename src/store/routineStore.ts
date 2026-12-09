/**
 * Workout routines (templates): a named list of exercises the user can
 * pre-load onto the Log screen with one tap. Stored as JSON in the
 * settings table — small, local, included in backups.
 */

import { create } from 'zustand';
import { getSetting, setSetting } from '@/lib/db/database';

export interface Routine {
  id: string;
  name: string;
  exerciseIds: string[];
}

const KEY = 'routines';

const load = (): Routine[] => {
  try {
    const raw = getSetting(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const persist = (routines: Routine[]) => setSetting(KEY, JSON.stringify(routines));

interface RoutineState {
  routines: Routine[];
  addRoutine: (name: string, exerciseIds: string[]) => void;
  removeRoutine: (id: string) => void;
}

export const useRoutineStore = create<RoutineState>((set, get) => ({
  routines: load(),

  addRoutine: (name, exerciseIds) => {
    const trimmed = name.trim();
    if (!trimmed || exerciseIds.length === 0) return;
    const routines = [
      ...get().routines.filter((r) => r.name !== trimmed),
      { id: `routine_${Date.now()}`, name: trimmed, exerciseIds },
    ];
    persist(routines);
    set({ routines });
  },

  removeRoutine: (id) => {
    const routines = get().routines.filter((r) => r.id !== id);
    persist(routines);
    set({ routines });
  },
}));
