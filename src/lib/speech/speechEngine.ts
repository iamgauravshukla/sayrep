/**
 * On-device speech-to-text via whisper.rn (whisper.cpp bindings).
 *
 * Push-to-talk flow:
 *   engine.init(modelPath)  — load the downloaded ggml model (once)
 *   engine.start(callbacks) — capture mic PCM, stream partial transcripts
 *   engine.stop()           — end capture, emit the final transcript
 *
 * Implementation: we capture raw 16 kHz / 16-bit / mono PCM with
 * @fugood/react-native-audio-pcm-stream and feed the accumulated buffer to
 * WhisperContext.transcribeData — a fresh pass every ~1.5 s for the live
 * transcript, and one final pass on release. Utterances are capped at 10 s.
 *
 * Privacy: audio lives only in this process's memory and is discarded as
 * soon as transcription finishes. Nothing is written to disk or sent out.
 */

import { Platform, PermissionsAndroid } from 'react-native';
// Root import 'whisper.rn' is not resolvable under its exports map; the
// /index subpath resolves via the react-native condition for Metro and TS.
import { initWhisper, type WhisperContext } from 'whisper.rn/index';
import LiveAudioStream from '@fugood/react-native-audio-pcm-stream';

export interface TranscriptEvent {
  text: string;
  isFinal: boolean;
  /** Whisper processing time for the pass, ms — used to watch latency. */
  processTimeMs: number;
}

export interface SpeechCallbacks {
  onTranscript: (e: TranscriptEvent) => void;
  onError: (message: string) => void;
}

const SAMPLE_RATE = 16_000;
const BYTES_PER_SECOND = SAMPLE_RATE * 2; // 16-bit mono
const MAX_UTTERANCE_SEC = 10;
const PARTIAL_INTERVAL_MS = 1_500;

export async function requestMicPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true; // iOS prompts automatically
  const res = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
    {
      title: 'Microphone access',
      message: 'SayRep listens only while you hold the mic button, to log your set.',
      buttonPositive: 'Allow',
      buttonNegative: 'Not now',
    },
  );
  return res === PermissionsAndroid.RESULTS.GRANTED;
}

// Hermes does not guarantee atob(); decode base64 PCM chunks ourselves.
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_LOOKUP = (() => {
  const l = new Uint8Array(256);
  for (let i = 0; i < B64.length; i++) l[B64.charCodeAt(i)] = i;
  return l;
})();

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[\r\n=]+/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i + 1 < clean.length; i += 4) {
    const a = B64_LOOKUP[clean.charCodeAt(i)];
    const b = B64_LOOKUP[clean.charCodeAt(i + 1)];
    const c = i + 2 < clean.length ? B64_LOOKUP[clean.charCodeAt(i + 2)] : 0;
    const d = i + 3 < clean.length ? B64_LOOKUP[clean.charCodeAt(i + 3)] : 0;
    out[o++] = (a << 2) | (b >> 4);
    if (i + 2 < clean.length) out[o++] = ((b & 15) << 4) | (c >> 2);
    if (i + 3 < clean.length) out[o++] = ((c & 3) << 6) | d;
  }
  return out.subarray(0, o);
}

export class SpeechEngine {
  private ctx: WhisperContext | null = null;
  private loadedModelPath: string | null = null;

  private chunks: Uint8Array[] = [];
  private totalBytes = 0;
  private capturing = false;
  private transcribing = false;
  private partialTimer: ReturnType<typeof setInterval> | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private cb: SpeechCallbacks | null = null;

  get isReady() {
    return this.ctx !== null;
  }

  /** Load (or switch) the model. Heavy — call once per model, not per tap. */
  async init(modelPath: string): Promise<void> {
    if (this.ctx && this.loadedModelPath === modelPath) return;
    await this.release();
    this.ctx = await initWhisper({ filePath: modelPath });
    this.loadedModelPath = modelPath;
  }

  async start(cb: SpeechCallbacks): Promise<void> {
    if (!this.ctx) {
      cb.onError('Speech model is not loaded yet.');
      return;
    }
    if (this.capturing) return;

    const ok = await requestMicPermission();
    if (!ok) {
      cb.onError('Microphone permission was declined.');
      return;
    }

    this.cb = cb;
    this.chunks = [];
    this.totalBytes = 0;
    this.capturing = true;

    try {
      LiveAudioStream.init({
        sampleRate: SAMPLE_RATE,
        channels: 1,
        bitsPerSample: 16,
        audioSource: 6, // VOICE_RECOGNITION on Android
        bufferSize: 16 * 1024,
        wavFile: '', // never write audio to disk
      });
      LiveAudioStream.on('data', (b64: string) => {
        if (!this.capturing) return;
        const bytes = base64ToBytes(b64);
        this.chunks.push(bytes);
        this.totalBytes += bytes.length;
      });
      LiveAudioStream.start();
    } catch (err) {
      this.capturing = false;
      cb.onError(err instanceof Error ? err.message : String(err));
      return;
    }

    // Live partial transcripts while speaking.
    this.partialTimer = setInterval(() => void this.runPass(false), PARTIAL_INTERVAL_MS);
    // Hard cap per utterance.
    this.stopTimer = setTimeout(() => void this.stop(), MAX_UTTERANCE_SEC * 1000);
  }

  /** Stop capture and emit the final transcript. */
  async stop(): Promise<void> {
    if (!this.capturing) return;
    this.capturing = false;
    if (this.partialTimer) clearInterval(this.partialTimer);
    if (this.stopTimer) clearTimeout(this.stopTimer);
    this.partialTimer = null;
    this.stopTimer = null;
    try {
      LiveAudioStream.stop();
    } catch {
      // stream already stopped
    }
    await this.runPass(true);
    // Discard audio immediately after transcription (privacy requirement).
    this.chunks = [];
    this.totalBytes = 0;
  }

  private buffer(): ArrayBuffer {
    const out = new Uint8Array(this.totalBytes);
    let o = 0;
    for (const c of this.chunks) {
      out.set(c, o);
      o += c.length;
    }
    return out.buffer;
  }

  private async runPass(isFinal: boolean): Promise<void> {
    if (!this.ctx || !this.cb) return;
    // Skip overlapping partial passes; the final pass always runs after.
    if (this.transcribing && !isFinal) return;
    if (this.totalBytes < BYTES_PER_SECOND * 0.5) {
      if (isFinal) this.cb.onTranscript({ text: '', isFinal: true, processTimeMs: 0 });
      return;
    }
    this.transcribing = true;
    const startedAt = Date.now();
    try {
      const { promise } = this.ctx.transcribeData(this.buffer(), {
        language: 'en',
        maxThreads: 4,
      });
      const result = await promise;
      this.cb.onTranscript({
        text: (result.result ?? '').trim(),
        isFinal,
        processTimeMs: Date.now() - startedAt,
      });
    } catch (err) {
      if (isFinal) this.cb.onError(err instanceof Error ? err.message : String(err));
    } finally {
      this.transcribing = false;
    }
  }

  async release(): Promise<void> {
    if (this.capturing) await this.stop();
    if (this.ctx) {
      await this.ctx.release();
      this.ctx = null;
      this.loadedModelPath = null;
    }
  }
}

/** App-wide singleton — model load is expensive, share one context. */
export const speechEngine = new SpeechEngine();
