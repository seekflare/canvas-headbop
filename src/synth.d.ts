import type { HeadbopStyleId } from './choreography.js';

export type BackingTrackId = 'pocket-pop' | 'bass-taxi' | 'sugar-rush';
export type SynthTrackId = 'auto' | HeadbopStyleId | BackingTrackId | 0 | 1 | 2;
export type SynthInstrumentId =
  | 'uke'
  | 'pizz'
  | 'bell'
  | 'bar'
  | 'pop'
  | 'boing'
  | 'reed'
  | 'kazoo'
  | 'whistle'
  | 'chip'
  | 'wah'
  | 'key'
  | 'brass';

export interface SynthLoopOptions {
  style?: HeadbopStyleId;
  track?: SynthTrackId;
  bpm?: number;
  castCount?: number;
  sampleRate?: number;
  duration?: number;
}

export interface SynthEnsemble {
  kick(beat: number, gain?: number, freq?: number): void;
  hat(beat: number, gain?: number, length?: number): void;
  snare(beat: number, gain?: number, clap?: number): void;
  wood(beat: number, freq: number, gain?: number): void;
  bass(beat: number, midi: number, length?: number, gain?: number, slide?: number): void;
  note(beat: number, midi: number, length?: number, gain?: number, inst?: SynthInstrumentId, bend?: number): void;
  glide(beat: number, fromMidi: number, toMidi: number, length?: number, gain?: number, squeak?: boolean): void;
  sweep(fromBeat: number, toBeat: number, gain: number): void;
  splash(beat: number): void;
  rest(fromSeconds: number, toSeconds: number): void;
  finish(): Float32Array;
}

export declare const DEFAULT_SAMPLE_RATE: number;
export declare const DEFAULT_DURATION: number;
export declare const BACKING_TRACKS: readonly BackingTrackId[];
export declare const TRACK_LABELS: Readonly<Record<'auto' | BackingTrackId, string>>;

export declare function createSynthEnsemble(sampleRate?: number, bpm?: number, duration?: number): SynthEnsemble;
export declare function synthesizeBeatLoop(options?: SynthLoopOptions): Float32Array;
export declare function computeWaveformPeaks(samples: Float32Array, buckets?: number): Float32Array;
export declare function encodeWavPcm16(samples: Float32Array, sampleRate?: number): Uint8Array;
