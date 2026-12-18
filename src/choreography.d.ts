export type HeadbopStyleId =
  | 'classic'
  | 'four'
  | 'squad'
  | 'battle'
  | 'echo'
  | 'pet'
  | 'character'
  | 'serious'
  | 'wrong'
  | 'guest'
  | 'freeze';

export type StageBackgroundId =
  | 'noir'
  | 'lemon'
  | 'bubblegum'
  | 'lilac'
  | 'mint'
  | 'ivory'
  | 'lagoon';

export interface HeadbopStyleMeta {
  readonly id: HeadbopStyleId;
  readonly name: string;
  readonly shortName: string;
  readonly description: string;
  readonly punchlineBeat: number;
  readonly restWindow: readonly [number, number] | null;
}

export interface StageBackgroundMeta {
  readonly id: StageBackgroundId;
  readonly name: string;
  readonly color: string;
  readonly animated: boolean;
}

export interface HeadbopPoseOptions {
  style?: HeadbopStyleId;
  bpm?: number;
  flip?: boolean;
  width?: number;
  height?: number;
  duration?: number;
}

export interface HeadbopPose {
  source: number;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  opacity: number;
  beat: number;
  phase: number;
}

export interface TimelineFrame {
  frame: number;
  time: number;
  poses: HeadbopPose[];
}

export declare const TAU: number;
export declare const STAGE_WIDTH: number;
export declare const STAGE_HEIGHT: number;
export declare const LOOP_DURATION: number;
export declare const BPM_PRESETS: readonly number[];
export declare const HEADBOP_STYLES: Readonly<Record<HeadbopStyleId, HeadbopStyleMeta>>;
export declare const HEADBOP_STYLE_IDS: readonly HeadbopStyleId[];
export declare const STAGE_BACKGROUNDS: readonly StageBackgroundMeta[];

export declare function computeHeadbopPoses(
  options?: HeadbopPoseOptions,
  castCount?: number,
  seconds?: number
): HeadbopPose[];

export declare function sampleChoreographyTimeline(
  options?: HeadbopPoseOptions,
  castCount?: number,
  sampling?: { fps?: number; duration?: number }
): TimelineFrame[];
