/**
 * The upstream package ships an index.d.ts that declares the wrong module
 * name ("react-native-live-audio-stream"), so we declare the real one.
 */
declare module '@fugood/react-native-audio-pcm-stream' {
  export interface Options {
    sampleRate: number;
    /** 1 | 2 */
    channels: number;
    /** 8 | 16 */
    bitsPerSample: number;
    /** Android MediaRecorder.AudioSource; 6 = VOICE_RECOGNITION */
    audioSource?: number;
    wavFile: string;
    bufferSize?: number;
  }

  export interface IAudioRecord {
    init: (options: Options) => void;
    start: () => void;
    stop: () => Promise<string>;
    on: (event: 'data', callback: (data: string) => void) => void;
  }

  const AudioRecord: IAudioRecord;
  export default AudioRecord;
}
