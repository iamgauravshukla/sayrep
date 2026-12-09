/**
 * Model download/management state for the Settings screen.
 */

import { create } from 'zustand';
import {
  MODEL_CATALOG,
  getAllModelStatuses,
  downloadModel,
  cancelDownload,
  deleteModel,
  getActiveModelId,
  setActiveModelId,
  getDownloadBaseUrl,
  setDownloadBaseUrl,
  type ModelStatus,
  type ModelSpec,
} from '../lib/models/modelManager';
import { useWorkoutStore } from './workoutStore';

interface ModelState {
  statuses: ModelStatus[];
  activeModelId: string;
  downloadBaseUrl: string;
  /** modelId → 0..1 while downloading. */
  progress: Record<string, number>;
  error: string | null;

  refresh: () => Promise<void>;
  startDownload: (spec: ModelSpec) => Promise<void>;
  cancel: (spec: ModelSpec) => Promise<void>;
  remove: (spec: ModelSpec) => Promise<void>;
  activate: (spec: ModelSpec) => Promise<void>;
  setBaseUrl: (url: string) => Promise<void>;
}

export const useModelStore = create<ModelState>((set, get) => ({
  statuses: [],
  activeModelId: MODEL_CATALOG[0].id,
  downloadBaseUrl: '',
  progress: {},
  error: null,

  refresh: async () => {
    set({
      statuses: await getAllModelStatuses(),
      activeModelId: getActiveModelId(),
      downloadBaseUrl: getDownloadBaseUrl(),
    });
  },

  startDownload: async (spec) => {
    set({ error: null, progress: { ...get().progress, [spec.id]: 0 } });
    try {
      const path = await downloadModel(spec, ({ fraction }) => {
        set({ progress: { ...get().progress, [spec.id]: fraction } });
      });
      if (path) {
        // First completed download becomes active automatically.
        const statuses = await getAllModelStatuses();
        const readyCount = statuses.filter((s) => s.state === 'ready').length;
        if (readyCount === 1) setActiveModelId(spec.id);
        await useWorkoutStore.getState().reloadEngine();
      }
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
    } finally {
      const { [spec.id]: _, ...rest } = get().progress;
      set({ progress: rest });
      await get().refresh();
    }
  },

  cancel: async (spec) => {
    await cancelDownload(spec);
    const { [spec.id]: _, ...rest } = get().progress;
    set({ progress: rest });
    await get().refresh();
  },

  remove: async (spec) => {
    await deleteModel(spec);
    await get().refresh();
    await useWorkoutStore.getState().reloadEngine();
  },

  activate: async (spec) => {
    setActiveModelId(spec.id);
    await get().refresh();
    await useWorkoutStore.getState().reloadEngine();
  },

  setBaseUrl: async (url) => {
    setDownloadBaseUrl(url);
    await get().refresh();
  },
}));
