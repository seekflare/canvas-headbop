export * from './choreography.js';
export * from './synth.js';

import type { HeadbopPose, HeadbopStyleId, HeadbopStyleMeta, StageBackgroundId } from './choreography.js';
import type { SynthTrackId } from './synth.js';

export type SpriteDrawable = HTMLCanvasElement | HTMLImageElement | ImageBitmap;

export interface HeadbopSprite {
  id?: string;
  cut: SpriteDrawable;
  sticker?: HTMLCanvasElement;
}

export interface HeadbopRenderOptions {
  style?: HeadbopStyleId;
  bpm?: number;
  background?: StageBackgroundId | number | string;
  accents?: boolean;
  stickerBorder?: boolean;
  flip?: boolean;
  duration?: number;
}

export interface HeadbopStageState {
  style: HeadbopStyleId;
  styleMeta: HeadbopStyleMeta;
  track: SynthTrackId;
  bpm: number;
  background: StageBackgroundId | number | string;
  castCount: number;
  stickerBorder: boolean;
  accents: boolean;
  flip: boolean;
  duration: number;
  playing: boolean;
  muted: boolean;
  time: number;
  beat: number;
  phase: number;
  poses: HeadbopPose[];
}

export interface MountHeadbopOptions extends HeadbopRenderOptions {
  track?: SynthTrackId;
  castCount?: number;
  sprites?: Array<SpriteDrawable | HeadbopSprite>;
  sampleRate?: number;
  autoplay?: boolean;
  muted?: boolean;
  initialTime?: number;
  onFrame?: (state: HeadbopStageState) => void;
  onAudioChange?: (info: { samples: Float32Array; waveform: Float32Array; key: string }) => void;
}

export interface HeadbopStageController {
  play(): void;
  pause(): void;
  togglePlay(): boolean;
  seek(seconds: number): void;
  setStyle(style: HeadbopStyleId): void;
  setBpm(bpm: number): void;
  setTrack(track: SynthTrackId): void;
  setBackground(bg: StageBackgroundId | number | string): void;
  setCastCount(count: number): void;
  setSprites(sprites?: Array<SpriteDrawable | HeadbopSprite>): void;
  setStickerBorder(enabled: boolean): void;
  setAccents(enabled: boolean): void;
  setFlip(enabled: boolean): void;
  setMuted(muted: boolean): boolean;
  getSamples(): Float32Array;
  getWaveform(): Float32Array;
  getState(): HeadbopStageState;
  destroy(): void;
}

export declare function createStickerSprite(
  source: SpriteDrawable,
  strokeWidth?: number,
  strokeColor?: string
): HTMLCanvasElement;

export declare function createProceduralSprites(count?: number, size?: number): HeadbopSprite[];

export declare function renderHeadbopFrame(
  canvas: HTMLCanvasElement,
  seconds: number,
  options?: HeadbopRenderOptions,
  sprites?: Array<SpriteDrawable | HeadbopSprite>
): HeadbopPose[];

export declare function mountHeadbopStage(
  canvas: HTMLCanvasElement,
  options?: MountHeadbopOptions
): HeadbopStageController;
