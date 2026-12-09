/**
 * Whisper model download manager.
 *
 * Models are NOT bundled with the app — they are downloaded on demand from
 * a configurable "open download link" base URL (your own CDN), with
 * resumable transfers, progress reporting, size verification and deletion.
 *
 * Uses the legacy expo-file-system API deliberately: it is the one that
 * supports resumable downloads with progress callbacks.
 */

import * as FileSystem from 'expo-file-system/legacy';
import { getSetting, setSetting } from '../db/database';

export interface ModelSpec {
  id: string;
  label: string;
  /** File name appended to the download base URL. */
  fileName: string;
  /** Expected size in bytes, used for integrity + storage UI. */
  sizeBytes: number;
  description: string;
}

/**
 * Quantized Whisper English models (ggml format for whisper.cpp).
 * base.en is the default tier; small.en is the high-accuracy tier.
 */
export const MODEL_CATALOG: ModelSpec[] = [
  {
    id: 'base-en-q5',
    label: 'Standard',
    fileName: 'ggml-base.en-q5_1.bin',
    sizeBytes: 59_832_000,
    description: 'Good accuracy, fast on most phones. ~57 MB download.',
  },
  {
    id: 'small-en-q5',
    label: 'Pro',
    fileName: 'ggml-small.en-q5_1.bin',
    sizeBytes: 190_085_000,
    description: 'Highest accuracy, best with accents. ~181 MB download, needs a mid-range phone or better.',
  },
];

/**
 * Default open download link. Replace with your own CDN base URL in
 * Settings; files must be reachable at `<base>/<fileName>`.
 */
export const DEFAULT_DOWNLOAD_BASE =
  'https://huggingface.co/ggerganov/whisper.cpp/resolve/main';

const SETTING_BASE_URL = 'model.downloadBaseUrl';
const SETTING_ACTIVE_MODEL = 'model.activeId';

const modelsDir = `${FileSystem.documentDirectory}models/`;

export const getDownloadBaseUrl = () =>
  getSetting(SETTING_BASE_URL) ?? DEFAULT_DOWNLOAD_BASE;
export const setDownloadBaseUrl = (url: string) =>
  setSetting(SETTING_BASE_URL, url.replace(/\/+$/, ''));

export const getActiveModelId = () =>
  getSetting(SETTING_ACTIVE_MODEL) ?? MODEL_CATALOG[0].id;
export const setActiveModelId = (id: string) => setSetting(SETTING_ACTIVE_MODEL, id);

export const modelPath = (spec: ModelSpec) => `${modelsDir}${spec.fileName}`;

export type ModelState = 'not-downloaded' | 'partial' | 'ready';

export interface ModelStatus {
  spec: ModelSpec;
  state: ModelState;
  bytesOnDisk: number;
  active: boolean;
}

async function ensureDir() {
  const info = await FileSystem.getInfoAsync(modelsDir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(modelsDir, { intermediates: true });
  }
}

export async function getModelStatus(spec: ModelSpec): Promise<ModelStatus> {
  const info = await FileSystem.getInfoAsync(modelPath(spec));
  const bytes = info.exists && !info.isDirectory ? (info.size ?? 0) : 0;
  // Allow 2% size tolerance — catalog sizes are approximate.
  const complete = bytes > spec.sizeBytes * 0.98;
  return {
    spec,
    state: !info.exists ? 'not-downloaded' : complete ? 'ready' : 'partial',
    bytesOnDisk: bytes,
    active: getActiveModelId() === spec.id,
  };
}

export async function getAllModelStatuses(): Promise<ModelStatus[]> {
  return Promise.all(MODEL_CATALOG.map(getModelStatus));
}

/** Path of the active model if it is fully downloaded, else null. */
export async function getReadyActiveModelPath(): Promise<string | null> {
  const spec = MODEL_CATALOG.find((m) => m.id === getActiveModelId());
  if (!spec) return null;
  const status = await getModelStatus(spec);
  return status.state === 'ready' ? modelPath(spec) : null;
}

const activeDownloads = new Map<string, FileSystem.DownloadResumable>();

export interface DownloadProgress {
  received: number;
  total: number;
  fraction: number;
}

/**
 * Download (or resume) a model. Progress is reported via callback.
 * Returns the final file path, or null when cancelled.
 */
export async function downloadModel(
  spec: ModelSpec,
  onProgress: (p: DownloadProgress) => void,
): Promise<string | null> {
  await ensureDir();
  const url = `${getDownloadBaseUrl()}/${spec.fileName}`;
  const dest = modelPath(spec);

  const callback: FileSystem.DownloadProgressCallback = (d) => {
    const total = d.totalBytesExpectedToWrite > 0 ? d.totalBytesExpectedToWrite : spec.sizeBytes;
    onProgress({
      received: d.totalBytesWritten,
      total,
      fraction: Math.min(1, d.totalBytesWritten / total),
    });
  };

  const resumable = FileSystem.createDownloadResumable(url, dest, {}, callback);
  activeDownloads.set(spec.id, resumable);
  try {
    const result = await resumable.downloadAsync();
    if (!result) return null; // paused/cancelled
    const status = await getModelStatus(spec);
    if (status.state !== 'ready') {
      throw new Error(
        `Download incomplete: got ${status.bytesOnDisk} of ~${spec.sizeBytes} bytes`,
      );
    }
    return dest;
  } finally {
    activeDownloads.delete(spec.id);
  }
}

export async function cancelDownload(spec: ModelSpec) {
  const dl = activeDownloads.get(spec.id);
  if (dl) {
    await dl.cancelAsync();
    activeDownloads.delete(spec.id);
  }
  // Remove the partial file so state goes back to not-downloaded.
  const info = await FileSystem.getInfoAsync(modelPath(spec));
  if (info.exists) await FileSystem.deleteAsync(modelPath(spec), { idempotent: true });
}

export async function deleteModel(spec: ModelSpec) {
  const info = await FileSystem.getInfoAsync(modelPath(spec));
  if (info.exists) await FileSystem.deleteAsync(modelPath(spec), { idempotent: true });
}

export const formatBytes = (n: number): string => {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)} GB`;
  if (n >= 1_000_000) return `${Math.round(n / 1_000_000)} MB`;
  if (n >= 1_000) return `${Math.round(n / 1_000)} KB`;
  return `${n} B`;
};
