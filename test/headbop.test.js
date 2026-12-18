import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  BPM_PRESETS,
  computeHeadbopPoses,
  HEADBOP_STYLE_IDS,
  HEADBOP_STYLES,
  LOOP_DURATION,
  sampleChoreographyTimeline,
  STAGE_HEIGHT,
  STAGE_WIDTH,
} from '../src/choreography.js';
import {
  BACKING_TRACKS,
  computeWaveformPeaks,
  DEFAULT_SAMPLE_RATE,
  encodeWavPcm16,
  synthesizeBeatLoop,
} from '../src/synth.js';
import * as rootExports from '../src/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, '..');

describe('choreography engine', () => {
  it('exposes all 11 pure-geometry headbop styles with metadata', () => {
    assert.equal(HEADBOP_STYLE_IDS.length, 11);
    for (const id of HEADBOP_STYLE_IDS) {
      const meta = HEADBOP_STYLES[id];
      assert.equal(meta.id, id);
      assert.ok(meta.name.length > 0);
      assert.ok(meta.description.length > 10);
      assert.ok(meta.punchlineBeat >= 12 && meta.punchlineBeat <= 16);
    }
  });

  it('produces finite, in-bounds poses across all styles, cast sizes, and timestamps', () => {
    const sampleTimes = [0, 0.25, 1.5, 3.75, 4.9, 5.75, 6.0, 6.25, 7.95, -0.5, 9.25];
    for (const style of HEADBOP_STYLE_IDS) {
      for (const castCount of [1, 2, 3, 4]) {
        for (const t of sampleTimes) {
          const poses = computeHeadbopPoses({ style, bpm: 120 }, castCount, t);
          assert.ok(poses.length >= 1, `${style} cast=${castCount} t=${t} returned no poses`);
          for (const pose of poses) {
            assert.ok(Number.isInteger(pose.source) && pose.source >= 0 && pose.source < castCount);
            for (const key of ['x', 'y', 'width', 'height', 'angle', 'opacity', 'beat', 'phase']) {
              assert.ok(Number.isFinite(pose[key]), `${style} ${key} not finite`);
            }
            assert.ok(pose.x >= 0 && pose.x <= STAGE_WIDTH, `${style} x=${pose.x} out of horizontal bounds`);
            assert.ok(pose.width >= 0 && pose.height >= 0);
            if (style !== 'guest') {
              assert.ok(pose.width > 0 && pose.height > 0);
            }
            assert.ok(pose.opacity > 0 && pose.opacity <= 1);
          }
        }
      }
    }
  });

  it('enforces comedy timing invariants for serious, freeze, wrong, and guest', () => {
    // serious: last cast member stays motionless before beat 12 (t=6s), then moves vigorously after t=6s
    const sEarlyA = computeHeadbopPoses({ style: 'serious', bpm: 120 }, 4, 1.0)[3];
    const sEarlyB = computeHeadbopPoses({ style: 'serious', bpm: 120 }, 4, 1.25)[3];
    assert.equal(sEarlyA.y, sEarlyB.y);
    assert.equal(sEarlyA.angle, sEarlyB.angle);

    const sLateA = computeHeadbopPoses({ style: 'serious', bpm: 120 }, 4, 6.05)[3];
    const sLateB = computeHeadbopPoses({ style: 'serious', bpm: 120 }, 4, 6.17)[3];
    assert.notEqual(sLateA.y, sLateB.y);
    assert.notEqual(sLateA.angle, sLateB.angle);

    // freeze: motionless between phase 9.75 (t=4.875s) and phase 12 (t=6s)
    const fHoldA = computeHeadbopPoses({ style: 'freeze', bpm: 120 }, 2, 5.0)[0];
    const fHoldB = computeHeadbopPoses({ style: 'freeze', bpm: 120 }, 2, 5.5)[0];
    assert.equal(fHoldA.y, fHoldB.y);
    assert.equal(fHoldA.angle, fHoldB.angle);

    // guest: starts with 1 visible sprite, grows to 4 after beat 12.32
    assert.equal(computeHeadbopPoses({ style: 'guest', bpm: 120 }, 4, 0.5).length, 1);
    assert.equal(computeHeadbopPoses({ style: 'guest', bpm: 120 }, 4, 2.5).length, 2);
    assert.equal(computeHeadbopPoses({ style: 'guest', bpm: 120 }, 4, 6.5).length, 4);

    // wrong: last member lags half a beat behind first member
    const wrongPoses = computeHeadbopPoses({ style: 'wrong', bpm: 120 }, 2, 1.0);
    assert.notEqual(wrongPoses[0].angle, wrongPoses[1].angle);
  });

  it('scales coordinates cleanly to custom viewport dimensions and supports timeline sampling', () => {
    const native = computeHeadbopPoses({ style: 'classic', bpm: 120 }, 1, 1.25)[0];
    const half = computeHeadbopPoses({ style: 'classic', bpm: 120, width: 360, height: 640 }, 1, 1.25)[0];
    assert.ok(Math.abs(half.x - native.x * 0.5) < 1e-9);
    assert.ok(Math.abs(half.y - native.y * 0.5) < 1e-9);
    assert.ok(Math.abs(half.width - native.width * 0.5) < 1e-9);

    const timeline = sampleChoreographyTimeline({ style: 'four', bpm: 135 }, 4, { fps: 10, duration: LOOP_DURATION });
    assert.equal(timeline.length, 80);
    assert.equal(timeline[0].poses.length, 4);
  });

  it('preserves exact integer-beat boundaries without wrapTime float drift', () => {
    // At 150 BPM, t = 5.2s lands on exact beat 13.0 (step = 13 % 4 = 1 in pet style).
    const petPose = computeHeadbopPoses({ style: 'pet', bpm: 150 }, 1, 5.2)[0];
    assert.equal(petPose.beat, 13);
    assert.ok(petPose.angle < 0, `expected negative pet tilt on beat 13, got ${petPose.angle}`);

    // Negative timestamps wrap cleanly and non-finite inputs fall back to t = 0.
    const negWrap = computeHeadbopPoses({ style: 'classic', bpm: 120 }, 1, -0.5)[0];
    const posWrap = computeHeadbopPoses({ style: 'classic', bpm: 120 }, 1, 7.5)[0];
    assert.ok(Math.abs(negWrap.y - posWrap.y) < 1e-9);
    const nanPose = computeHeadbopPoses({ style: 'classic', bpm: 120 }, 1, Number.NaN)[0];
    const zeroPose = computeHeadbopPoses({ style: 'classic', bpm: 120 }, 1, 0)[0];
    assert.equal(nanPose.y, zeroPose.y);
  });

  it('rejects invalid style or BPM inputs', () => {
    assert.throws(() => computeHeadbopPoses({ style: 'nonexistent' }, 1, 0), RangeError);
    assert.throws(() => computeHeadbopPoses({ style: 'classic', bpm: 0 }, 1, 0), RangeError);
  });
});

describe('procedural PCM synthesizer & WAV encoder', () => {
  it('synthesizes deterministic, bounded, non-silent PCM across all 11 styles', () => {
    const rate = 16000;
    for (const style of HEADBOP_STYLE_IDS) {
      const a = synthesizeBeatLoop({ style, bpm: 120, castCount: 4, sampleRate: rate, duration: 8 });
      assert.equal(a.length, rate * 8);

      let peak = 0;
      let energy = 0;
      for (let i = 0; i < a.length; i++) {
        const abs = Math.abs(a[i]);
        assert.ok(Number.isFinite(a[i]), `${style} produced non-finite sample`);
        if (abs > peak) peak = abs;
        energy += a[i] * a[i];
      }
      assert.ok(peak <= 1.0, `${style} clipped above 1.0: ${peak}`);
      assert.ok(energy > 10, `${style} produced silent output`);
    }

    const run1 = synthesizeBeatLoop({ style: 'serious', bpm: 120, sampleRate: rate });
    const run2 = synthesizeBeatLoop({ style: 'serious', bpm: 120, sampleRate: rate });
    assert.deepEqual(run1, run2);
  });

  it('produces silence during freeze rest window (4.875s..6.0s) and resumes loudly at beat 12', () => {
    const rate = 16000;
    const pcm = synthesizeBeatLoop({ style: 'freeze', bpm: 120, sampleRate: rate, duration: 8 });

    let restPeak = 0;
    for (let i = Math.round(5.0 * rate); i < Math.round(5.9 * rate); i++) {
      restPeak = Math.max(restPeak, Math.abs(pcm[i]));
    }
    let dropPeak = 0;
    for (let i = Math.round(6.05 * rate); i < Math.round(6.6 * rate); i++) {
      dropPeak = Math.max(dropPeak, Math.abs(pcm[i]));
    }
    assert.equal(restPeak, 0, `expected dead silence during freeze rest, got ${restPeak}`);
    assert.ok(dropPeak > 0.35, `expected strong beat-12 drop after freeze, got ${dropPeak}`);
  });

  it('supports all 3 backing tracks and all BPM presets', () => {
    const rate = 16000;
    for (const track of BACKING_TRACKS) {
      const pcm = synthesizeBeatLoop({ style: 'classic', track, bpm: BPM_PRESETS[2], sampleRate: rate });
      assert.equal(pcm.length, rate * 8);
      const peaks = computeWaveformPeaks(pcm, 64);
      assert.equal(peaks.length, 64);
      assert.ok(peaks.some((v) => v > 0.2));
    }
  });

  it('encodes a valid RIFF/WAVE 16-bit PCM header and payload', () => {
    const sampleRate = DEFAULT_SAMPLE_RATE;
    const pcm = synthesizeBeatLoop({ style: 'pet', bpm: 105, sampleRate: 16000, duration: 2 });
    const wav = encodeWavPcm16(pcm, 16000);
    assert.equal(wav.byteLength, 44 + pcm.length * 2);

    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    const ascii = (start, len) => String.fromCharCode(...wav.slice(start, start + len));
    assert.equal(ascii(0, 4), 'RIFF');
    assert.equal(ascii(8, 4), 'WAVE');
    assert.equal(ascii(12, 4), 'fmt ');
    assert.equal(ascii(36, 4), 'data');
    assert.equal(view.getUint16(20, true), 1); // PCM
    assert.equal(view.getUint16(22, true), 1); // Mono
    assert.equal(view.getUint32(24, true), 16000);
    assert.equal(view.getUint16(34, true), 16);
    assert.equal(view.getUint32(40, true), pcm.length * 2);
    assert.equal(sampleRate, 48000);
  });
});

describe('package exports and docs/lib bundle parity', () => {
  it('re-exports core browser and isomorphic APIs from root entry', () => {
    for (const key of [
      'computeHeadbopPoses',
      'sampleChoreographyTimeline',
      'synthesizeBeatLoop',
      'computeWaveformPeaks',
      'encodeWavPcm16',
      'mountHeadbopStage',
      'renderHeadbopFrame',
      'createProceduralSprites',
      'createStickerSprite',
    ]) {
      assert.equal(typeof rootExports[key], 'function', `missing export ${key}`);
    }
  });

  it('keeps docs/lib JavaScript files byte-identical to src/', () => {
    for (const file of ['choreography.js', 'synth.js', 'renderer.js', 'index.js']) {
      const srcBytes = readFileSync(join(repoRoot, 'src', file), 'utf8');
      const docsBytes = readFileSync(join(repoRoot, 'docs', 'lib', file), 'utf8');
      assert.equal(docsBytes, srcBytes, `docs/lib/${file} drifted from src/${file}`);
    }
  });
});
