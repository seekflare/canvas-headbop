export {
  BPM_PRESETS,
  computeHeadbopPoses,
  HEADBOP_STYLE_IDS,
  HEADBOP_STYLES,
  LOOP_DURATION,
  sampleChoreographyTimeline,
  STAGE_BACKGROUNDS,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  TAU,
} from './choreography.js';

export {
  BACKING_TRACKS,
  computeWaveformPeaks,
  createSynthEnsemble,
  DEFAULT_DURATION,
  DEFAULT_SAMPLE_RATE,
  encodeWavPcm16,
  synthesizeBeatLoop,
  TRACK_LABELS,
} from './synth.js';

export {
  createProceduralSprites,
  createStickerSprite,
  mountHeadbopStage,
  renderHeadbopFrame,
} from './renderer.js';
