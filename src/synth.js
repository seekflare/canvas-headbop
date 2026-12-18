import { HEADBOP_STYLE_IDS, LOOP_DURATION, TAU } from './choreography.js';

export const DEFAULT_SAMPLE_RATE = 48000;
export const DEFAULT_DURATION = LOOP_DURATION;
export const BACKING_TRACKS = Object.freeze(['pocket-pop', 'bass-taxi', 'sugar-rush']);
export const TRACK_LABELS = Object.freeze({
  auto: 'Auto (Matched)',
  'pocket-pop': 'Pocket Pop',
  'bass-taxi': 'Bass Taxi',
  'sugar-rush': 'Sugar Rush',
});

const { sin, exp, tanh, min, sqrt } = Math;
const midiToHz = (note) => 440 * Math.pow(2, (note - 69) / 12);

const CHORDS = {
  C: [48, [60, 64, 67, 72]],
  G: [43, [59, 62, 67, 71]],
  G7: [43, [59, 62, 65, 67]],
  F: [41, [60, 65, 69, 72]],
  Am: [45, [60, 64, 69, 72]],
  Dm: [38, [57, 62, 65, 69]],
  Bb: [46, [62, 65, 70, 74]],
  Em: [40, [59, 64, 67, 71]],
};

/**
 * Pure-math mono PCM synthesizer scheduled in musical beats.
 * Pitched envelopes run in physical seconds so tempo changes never transpose pitch.
 */
export function createSynthEnsemble(sampleRate = DEFAULT_SAMPLE_RATE, bpm = 120, duration = DEFAULT_DURATION) {
  const beatSeconds = 60 / bpm;
  const totalSamples = Math.max(1, Math.round(sampleRate * duration));
  const pcm = new Float32Array(totalSamples);
  let seed = 3230;
  const noise = () => (((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2147483648) - 1) * 1.732;
  const cache = new Map();

  function voice(beatPos, seconds, gain, fn, attack = 0.003, release = 0.016, cacheKey) {
    const start = Math.round(beatPos * beatSeconds * sampleRate);
    if (start < 0 || start >= pcm.length) return;
    const size = Math.round(seconds * sampleRate);
    if (size <= 0) return;

    let signal = cacheKey ? cache.get(cacheKey) : undefined;
    if (!signal) {
      signal = new Float32Array(size);
      for (let i = 0; i < size; i++) {
        const t = i / sampleRate;
        const env = min(1, t / attack, (seconds - t) / release);
        signal[i] = fn(t, i / size) * (env > 0 ? env : 0);
      }
      if (cacheKey) cache.set(cacheKey, signal);
    }

    const end = min(signal.length, pcm.length - start);
    for (let i = 0; i < end; i++) {
      pcm[start + i] += gain * signal[i];
    }
  }

  const kick = (b, v = 1, f = 53) =>
    voice(
      b,
      0.36,
      v,
      (t) =>
        0.7 * tanh(1.3 * sin(TAU * (f * t + 2.1 * (1 - exp(-42 * t)) + 0.125 * (1 - exp(-140 * t))))) * exp(-11 * t) +
        0.1 * noise() * exp(-210 * t),
      0.001,
      0.02,
      `kick:${f}`
    );

  function hat(b, v = 0.09, length = 0.052) {
    let last = 0;
    voice(
      b,
      length * 2,
      v,
      (t) => {
        const n = noise();
        const high = n - last;
        last = n;
        return (0.45 * high + 0.17 * sin(TAU * 6200 * t) * sin(TAU * 7525 * t)) * exp((-4 * t) / length);
      },
      0.001,
      0.009,
      `hat:${length}`
    );
  }

  function snare(b, v = 0.38, clap = 0) {
    for (let j = 0; j <= clap; j++) {
      let last = 0;
      voice(
        b + (j * 0.011) / beatSeconds,
        0.195,
        v,
        (t) => {
          const n = noise();
          const high = 1.15 * n - 0.65 * last;
          last = n;
          return j
            ? 0.39 * high * exp(-38 * t)
            : (0.37 * high + 0.69 * sin(TAU * 194 * t) * exp(-14 * t)) * exp(-24 * t);
        },
        0.001,
        0.02,
        `snare:${j}`
      );
    }
  }

  const wood = (b, f, v = 0.3) =>
    voice(
      b,
      0.14,
      v,
      (t) => (sin(TAU * f * t + 0.21 * sin(TAU * 1.6 * f * t)) + 0.36 * sin(TAU * 2.29 * f * t)) * exp(-34 * t),
      0.0015,
      0.01,
      `wood:${f}`
    );

  function bass(b, midi, length = 0.6, v = 0.34, slide = 0) {
    const w = TAU * midiToHz(midi);
    voice(
      b,
      beatSeconds * length,
      v,
      (t) => {
        const p = w * (t + slide * 0.022 * (1 - exp(-t / 0.022)));
        return tanh(1.48 * sin(p) + 0.27 * sin(2 * p) + 0.1 * sin(3 * p)) * exp(-2 * t);
      },
      0.005,
      0.037,
      `bass:${midi}:${length}:${slide}`
    );
  }

  function note(b, midi, length = 0.4, v = 0.21, inst = 'pop', bend = 0) {
    const w = TAU * midiToHz(midi);
    const key = `${inst}:${midi}:${length}:${bend}`;
    const play = (fn, attack = 0.003, release = 0.025) => voice(b, beatSeconds * length, v, fn, attack, release, key);

    switch (inst) {
      case 'uke':
      case 'pizz':
        return play((t) => {
          const p = w * (t + 0.0007 * (1 - exp(-t / 0.013)));
          let s =
            sin(p) +
            0.41 * sin(2.003 * p) * exp(-5 * t) +
            0.33 * sin(3.002 * p) * exp(-11 * t) +
            0.145 * sin(4.018 * p) * exp(-7 * t) +
            0.076 * sin(5.008 * p);
          if (inst === 'uke') s += 0.24 * sin(0.993 * p) + 0.11 * sin(1.989 * p);
          return (s + 0.05 * exp(-90 * t) * noise()) * exp((inst === 'uke' ? -6 : -10) * t);
        }, 0.002, 0.028);

      case 'bell':
        return play(
          (t) =>
            (sin(w * t) +
              0.28 * sin(2.008 * w * t) * exp(-8 * t) +
              0.25 * sin(2.96 * w * t) * exp(-4 * t) +
              0.07 * sin(4.09 * w * t)) *
            exp(-6.9 * t),
          0.0025,
          0.033
        );

      case 'bar':
        return play(
          (t) => (sin(w * t) + 0.34 * sin(w * t * 3.951) * exp(-28 * t) + 0.105 * sin(9.08 * w * t) * exp(-64 * t)) * exp(-10.6 * t),
          0.0025,
          0.033
        );

      case 'pop':
        return play((t) => {
          const p = w * (t - 0.005 * (1 - exp(-t / 0.016))) + 0.08 * sin(TAU * 7 * t);
          return (sin(p) + 0.22 * sin(2 * p) + 0.1 * sin(3 * p)) * exp(-11 * t);
        });

      case 'boing':
        return play((t) => {
          const p = w * (t + 0.015 * (1 - exp(-t / 0.025))) + 2.4 * sin(TAU * 13 * t) * exp(-9 * t);
          return (sin(p + 0.9 * sin(2 * p) * exp(-9 * t)) + 0.23 * sin(2 * p)) * exp(-6 * t);
        }, 0.003, 0.052);

      case 'reed':
      case 'kazoo':
        return play((t, x) => {
          const p = w * (t + bend * 0.05 * (1 - exp(-t / 0.05))) + 0.22 * sin(TAU * 5.8 * t) * min(t * 10, 1);
          const s =
            inst === 'reed'
              ? sin(p) + 0.34 * sin(3 * p) + 0.14 * sin(5 * p) + 0.11 * sin(2 * p) + 0.1 * sin(4 * p)
              : sin(p) + 0.46 * sin(2 * p) + 0.29 * sin(3 * p) + 0.14 * sin(4 * p) + 0.066 * sin(6 * p) + 0.2 * sin(1.006 * p);
          return tanh(1.03 * s) * (1 - 0.38 * x);
        }, 0.012, 0.035);

      case 'whistle':
        return play((t, x) => {
          const p = w * (t + bend * 0.05 * (1 - exp(-t / 0.05))) + 0.34 * sin(TAU * 5.2 * t) * min(1, t * 4);
          return (sin(p) + 0.072 * sin(2 * p) + 0.024 * sin(3 * p)) * (1 - 0.4 * x);
        }, 0.021, 0.045);

      case 'chip':
        return play((t) => {
          const p = w * t + 0.065 * sin(TAU * 6 * t);
          return (
            (sin(p) + 0.197 * sin(3 * p) + 0.092 * sin(5 * p) + 0.056 * sin(7 * p) + 0.039 * sin(9 * p) + 0.029 * sin(11 * p)) *
            exp(-4 * t)
          );
        }, 0.003, 0.014);

      case 'wah':
        return play((t) => {
          const p = w * (t + 0.019 * bend * (1 - exp(-t / 0.019)));
          return tanh(1.4 * (sin(p + 0.79 * sin(2 * p) * exp(-12 * t)) + 0.32 * sin(2 * p) + 0.21 * sin(3 * p) * exp(-9 * t))) * exp(-3.6 * t);
        }, 0.005, 0.039);

      case 'key':
        return play((t) => {
          const p = w * t + 0.03 * sin(TAU * 5 * t);
          return (sin(p + 1.68 * exp(-25 * t) * sin(2.01 * p)) + 0.23 * sin(2 * p) + 0.17 * sin(0.997 * p)) * exp(-4 * t);
        }, 0.005, 0.049);

      case 'brass':
        return play((t) => {
          const p = w * t + 0.03 * sin(TAU * 5 * t);
          return (
            tanh(1.5 * (sin(p) + 0.5 * sin(2 * p) * exp(-1.75 * t) + 0.33 * sin(3 * p) * exp(-3.5 * t) + 0.25 * sin(4 * p) * exp(-5.25 * t))) *
            exp(-2.3 * t)
          );
        }, 0.012, 0.05);

      default:
        throw new RangeError(`Unknown synth voice "${inst}"`);
    }
  }

  function glide(b, fromMidi, toMidi, length = 0.6, v = 0.156, squeak = false) {
    let phase = 0;
    voice(
      b,
      beatSeconds * length,
      v,
      (t, x) => {
        phase += (TAU * midiToHz(fromMidi + (toMidi - fromMidi) * x * x * (3 - 2 * x))) / sampleRate;
        const p = phase + 0.08 * sin(TAU * 6.5 * t);
        return (sin(p) + (squeak ? 0.43 * sin(2 * p) + 0.18 * sin(3 * p) : 0.06 * sin(2 * p))) * (0.55 + 0.45 * sin(Math.PI * x));
      },
      0.018,
      0.04
    );
  }

  const sweep = (fromBeat, toBeat, v) =>
    voice(fromBeat, (toBeat - fromBeat) * beatSeconds, v, (_t, x) => noise() * 0.5 * x * x, 0.04, 0.025);

  const splash = (b) => voice(b, 0.89, 0.078, (t) => noise() * exp(-5 * t), 0.001, 0.05);

  function rest(fromSec, toSec) {
    const start = Math.max(0, Math.min(pcm.length, Math.round(fromSec * sampleRate)));
    const end = Math.max(start, Math.min(pcm.length, Math.round(toSec * sampleRate)));
    const fadeLen = Math.min(start, Math.round(sampleRate * 0.02));
    for (let i = 1; i <= fadeLen; i++) {
      pcm[start - i] *= i / (sampleRate * 0.02);
    }
    pcm.fill(0, start, end);
  }

  function finish() {
    let power = 0;
    for (let i = 0; i < pcm.length; i++) {
      const s = (pcm[i] = tanh(1.38 * pcm[i]) * min(1, i / 96, (pcm.length - i - 1) / 1100));
      power += s * s;
    }
    const rms = sqrt(power / pcm.length);
    const gain = rms > 1e-6 ? min(1.7, 0.16 / rms) : 1;
    for (let i = 0; i < pcm.length; i++) {
      pcm[i] = 0.83 * tanh((pcm[i] * gain) / 0.83);
    }
    return pcm;
  }

  return { kick, hat, snare, wood, bass, note, glide, sweep, splash, rest, finish };
}

function renderArrangedScore(style, bpm, count, sampleRate, duration) {
  const { kick, hat, snare, wood, bass, note, glide, sweep, splash, rest, finish } = createSynthEnsemble(
    sampleRate,
    bpm,
    duration
  );
  const { C, G, G7, F, Am, Dm, Bb, Em } = CHORDS;
  const at = (sec) => (sec * bpm) / 60;
  const beats = Math.round(at(duration));
  const drop = at((duration * 6) / 8);

  const hand = (b, v = 0.27) => {
    snare(b, v, 2);
    wood(b + 0.008, 1077, v * 0.46);
  };
  const pluck = (b, n, l = 0.87, v = 0.39) => {
    note(b, n, l, v, 'pizz');
    note(b, n + 12, l * 0.69, v * 0.34, 'pizz');
  };
  const strum = (b, notes, v = 0.061, l = 0.4, up = false) =>
    notes.forEach((n, i) => note(b + (up ? notes.length - 1 - i : i) * 0.018, n, l, v, 'uke'));
  const chord = (b, notes, l, v, inst = 'key') => notes.forEach((n, i) => note(b + i * 0.008, n, l, v, inst));
  const phrase = (b, notes, inst, v) => notes.forEach(([k, n, l, bend = -0.068]) => note(b + k, n, l, v, inst, bend));
  const bars = (changes, play) => {
    for (let bar = 0; 4 * bar < beats; bar++) {
      play(bar * 4, ...changes[bar % changes.length], bar);
    }
  };

  function bounce(a, root, keys) {
    for (const k of [0, 1.56, 2, 3.58]) kick(a + k, k % 1 ? 0.44 : 0.72);
    for (const k of [1, 3]) hand(a + k, 0.215);
    for (let k = 0; k < 4; k++) hat(a + k + 0.56, 0.094, 0.092);
    for (const [k, n, l] of [
      [0, 0, 0.73],
      [0.58, 12, 0.31],
      [1.6, 7, 0.45],
      [2.02, 0, 0.42],
      [2.58, 12, 0.6],
      [3.53, 7, 0.32],
    ]) {
      bass(a + k, root + n, l, 0.245, 0.12);
    }
    for (const k of [0.56, 2.52, 3.35]) strum(a + k, keys, 0.05, 0.285);
  }

  const arrangements = {
    pet() {
      bars([C, F, G7, C], (a, root, keys, j) => {
        for (const k of [0, 2]) {
          kick(a + k, k ? 0.55 : 0.62, 66);
          pluck(a + k, root + (k ? 7 : 0), 0.98, 0.285);
          wood(a + k + 1, 578, 0.121);
          hat(a + k + 1.01, 0.093, 0.104);
          strum(a + k + 1, keys, 0.059, 0.335, k === 2);
          const s = a + k;
          const [n, i, m] = [
            [67, 76, 79],
            [69, 77, 81],
            [67, 74, 77],
            [64, 72, 76],
          ][j % 4];
          if (s === beats - 2) {
            note(s, 62, 0.29, 0.157, 'kazoo', -0.11);
            note(s + 0.32, 67, 0.36, 0.15, 'kazoo', 0.1);
            note(s + 1, 72, 0.55, 0.216, 'bar');
            note(s + 1.5, 84, 0.44, 0.144, 'bell');
            note(s + 1.5, 60, 0.46, 0.18);
            continue;
          }
          if (!k) glide(s + 0.025, n, n + 5, 0.56, 0.126);
          else {
            note(s, n + 5, 0.47, 0.162, 'reed', -0.06);
            note(s + 0.49, n, 0.33, 0.142, 'pizz');
          }
          for (const [dx, p, f] of [
            [1, i, 860],
            [1.5, m, 1230],
          ]) {
            note(s + dx, p - (k ? 12 : 0), 0.52, 0.194, 'bar');
            wood(s + dx, f, 0.099);
            note(s + dx, p - (k ? 24 : 12), 0.39, 0.126);
          }
        }
        if (j === 1) note(a + 3.76, 84, 0.22, 0.088, 'bell');
      });
    },

    battle() {
      bars([C, Am, F, G7], bounce);
      for (const [start, n, m, q] of [
        [0, 72, 76, 79],
        [2, 69, 72, 76],
      ]) {
        const unit = at(1) / 2;
        phrase(at(start), [[0, n, 0.42], [0.62 * unit, m, 0.29], [unit, q, 0.75 * unit, -0.15]], 'kazoo', 0.197);
        phrase(at(start + 1), [[0, n - 12, 0.38], [0.56 * unit, m - 12, 0.39], [unit, q - 12, 0.5 * unit]], 'wah', 0.214);
        note(at(start + 1.775), n - 12, 0.39 * unit, 0.155, 'boing');
      }
      [72, 60, 77, 65].forEach((n, k) => {
        const b = at(4 + k / 2);
        note(b, n, 0.41, 0.19, k % 2 ? 'wah' : 'reed', k % 2 ? 0.15 : -0.065);
        note(b + at(0.25), n + 4, 0.35, 0.159, k % 2 ? 'boing' : 'kazoo');
      });
      for (const [t, n, l] of [
        [0, 74, 0.4],
        [0.25, 77, 0.4],
        [0.5, 79, 0.78],
        [1, 76, 0.47],
        [1.3, 74, 0.33],
        [1.5, 72, 0.65],
      ]) {
        note(drop + at(t), n, l, 0.147, 'kazoo', -0.055);
        note(drop + at(t), n - 12, l, 0.173, 'wah', 0.14);
      }
      splash(drop);
      glide(at(7.735), 79, 67, at(0.25), 0.097, true);
    },

    freeze() {
      for (let a = 0; a < at(4); a += 4) {
        bounce(a, ...(a % 8 ? Bb : Dm));
        const n = a % 8 ? 65 : 62;
        note(a, n, 0.59, 0.157, 'wah', -0.16);
        phrase(a, [[1, n + 7, 0.46], [1.55, n + 12, 0.37], [2, n + 7, 0.49], [2.57, n + 12, 0.34]], 'bar', 0.18);
        glide(a + 3, n + 12, n + 17, 0.78, 0.124, true);
      }
      [62, 65, 69, 72, 74, 77, 81].forEach((n, i) => {
        const b = at(4 + i * 0.125);
        note(b, n, 0.235, 0.146);
        wood(b, 290 + 61 * i, 0.13);
        kick(b, 0.34, 63);
      });
      sweep(at(4), at(4.875), 0.153);
      glide(at(4.6), 74, 87, at(0.27), 0.13);
      rest(4.875, duration);
      for (let i = 0; drop + i / 2 < beats; i++) {
        const b = drop + i / 2;
        const n = [50, 62, 65, 69, 72, 69, 65, 62][i % 8];
        kick(b, i % 2 ? 0.42 : 0.94, 52);
        hat(b + 0.02, 0.091, 0.083);
        bass(b, i % 2 ? 50 : 38, 0.43, 0.283, 0.17);
        note(b, n, 0.5, 0.222, i % 8 === 0 || i % 8 === 7 ? 'boing' : 'wah', 0.15);
        if (i % 4 === 0) chord(b, [57, 62, 65, 69], 0.44, 0.085, 'brass');
        if (i % 4 === 2) hand(b, 0.288);
      }
    },

    classic() {
      bars([C, Am, F, G7], (a, root, keys, j) => {
        for (let k = 0; k < 4; k++) {
          kick(a + k, k % 2 ? 0.52 : 0.69, 56);
          hat(a + k + 0.68, 0.097, 0.1);
          if (k % 2) hand(a + k, 0.196);
          else strum(a + k + 0.63, keys, 0.056, 0.26);
          bass(a + k, root + [0, 7, 12, 7][k], 0.59, 0.28, 0.1);
        }
        const riff = [
          [[0, 60, 0.37], [0.68, 64, 0.28], [1, 67, 0.56], [2, 64, 0.45], [2.7, 67, 0.25], [3, 69, 0.76]],
          [[0, 60, 0.37], [0.68, 64, 0.28], [1, 69, 0.54], [2, 72, 0.43]],
          [[0, 65, 0.5], [1, 69, 0.32], [1.64, 72, 0.31], [2, 74, 0.33], [2.64, 72, 0.28], [3, 69, 0.66]],
          [[0, 67, 0.64], [1, 69, 0.6], [2, 71, 0.36], [2.66, 74, 0.3], [3, 72, 0.74]],
        ][j % 4];
        phrase(a, riff, j === 2 ? 'wah' : 'reed', 0.187);
      });
      rest(3.5, 4);
      wood(at(3.56), 509, 0.127);
      wood(at(3.84), 803, 0.12);
    },

    four() {
      for (let b = 0; b < beats; b++) {
        const [root, keys] = [C, Am, F, G7][Math.floor(b / 4) % 4];
        const k = b % 4;
        const n = keys[[0, 1, 2, 1][k]];
        kick(b, k % 2 ? 0.5 : 0.7, 70);
        if (k % 2) hat(b, 0.13, 0.11);
        else pluck(b, root, 0.85, 0.28);
        if (b < at(4)) {
          note(b, n, 0.52, 0.175, 'bar');
          wood(b, 380, 0.116);
          note(b + 0.5, n + 12, 0.37, 0.127, 'chip');
          note(b + 0.5, keys[3], 0.42, 0.099);
          if (k === 3) hat(b + 0.75, 0.118);
        } else if (b < drop) {
          for (let i = 0; i < 4; i++) note(b + i * 0.22, keys[k % 2 ? 3 - i : i], 0.34, 0.179 - i * 0.012, 'bar');
          wood(b, 595, 0.101);
        } else {
          hand(b, 0.22);
          strum(b, keys, 0.071, 0.46);
          note(b, [79, 77, 74, 72][k], 0.54, 0.161, 'chip');
          note(b, [60, 62, 67, 60][k], 0.66, 0.169, 'boing');
        }
      }
    },

    squad() {
      bars([F, C, G7, C], (a, root, keys) => {
        for (let k = 0; k < 4; k++) {
          const b = a + k;
          kick(b, k % 2 ? 0.42 : 0.61, 65);
          if (k % 2) hand(b, 0.174);
          else bass(b, root, 0.91, 0.235, -0.19);
          if (!(k % 2) || b >= drop) {
            for (let i = 0; i < count; i++) {
              const ix = b < at(4) ? i : count - 1 - i;
              note(b + i * 0.22, keys[ix], 0.44, i ? 0.154 : 0.182, ['pizz', 'bar', 'pop', 'reed'][ix], -0.074);
            }
          } else {
            wood(b, 478, 0.097);
            hat(b + 0.52, 0.083, 0.122);
            note(b + 0.49, root + 12, 0.41, 0.146, 'wah');
          }
        }
      });
      note(beats - 0.84, 84, 0.69, 0.067, 'bell');
    },

    echo() {
      bars([F, Am, Dm, G7], (a, root, keys, j) => {
        kick(a, 0.58, 58);
        kick(a + 2.65, 0.58, 58);
        for (const k of [1, 3]) {
          wood(a + k, 742, 0.14);
          chord(a + k + 0.04, keys, 0.52, 0.049);
        }
        for (let k = 0; k < 4; k++) hat(a + k + 0.65, 0.079, 0.105);
        for (const k of [0, 2]) {
          const n = [
            [72, 69],
            [76, 72],
            [77, 74],
            [79, 72],
          ][j % 4][k / 2];
          bass(a + k, root + (k ? 7 : 0), 1.17, 0.218, 0.22);
          for (let i = 0; i < 4; i++) note(a + k + i * 0.33, n, 0.39, [0.209, 0.135, 0.088, 0.056][i], k ? 'bar' : 'whistle', -0.155);
          note(a + k, n - 12, 0.58, 0.116);
          wood(a + k + 0.99, 634, 0.058);
          if (j % 2 && k) glide(a + k + 1.37, n - 5, n, 0.556, 0.097);
        }
      });
    },

    character() {
      bars([Am, Em, F, G7], (a, root, keys, j) => {
        for (let k = 0; k < 4; k++) {
          const b = a + k;
          if (!(k % 2)) {
            kick(b, 0.66, 57);
            bass(b, root, 0.77, 0.255, 0.12);
            glide(b, keys[0], keys[k ? 1 : 2], 0.54, 0.109, true);
          } else {
            snare(b, 0.234);
            wood(b + 0.07, 379, 0.165);
            note(b, keys[2] - 12, 0.56, 0.19, 'boing');
          }
          for (let i = 0; i < 2; i++) note(b + 0.52 + i * 0.225, keys[(k + i * 2 + j) % 4] + 12, 0.189, i ? 0.069 : 0.111, 'chip');
          if (j % 2) hat(b + 0.25, 0.065, 0.07);
        }
      });
    },

    serious() {
      for (let b = 0; b < at(5.5); b++) {
        const n = [48, 43, 48, 43, 41, 48, 41, 48, 43, 38, 43, 38][b % 12];
        kick(b, 0.44, 64);
        pluck(b, n, 0.654, 0.302);
        note(b + 0.025, n + 12, 0.49, 0.155, 'reed', -0.025);
        wood(b + 0.5, 485, 0.106);
        if (b % 2) strum(b + 0.5, (b < 4 ? C : b < 8 ? F : G)[1], 0.067, 0.239);
        if (b % 4 === 0) note(b + 0.49, b < 8 ? 72 : 71, 0.498, 0.097, 'pizz');
      }
      rest(5.5, 6);
      for (let i = 0; drop + i / 2 < beats; i++) {
        const b = drop + i / 2;
        if (!(i % 2)) {
          kick(b, 0.72, 59);
          pluck(b, 48, 0.515, 0.265);
        } else {
          hand(b, 0.183);
        }
        note(b, [60, 64, 67, 72, 69, 67, 64, 60][i % 8], 0.435, 0.19, i < 4 ? 'kazoo' : 'wah', -0.17);
        if (i === 3) glide(b, 79, 84, 0.46, 0.1);
      }
      note(beats - 0.5, 48, 0.47, 0.211, 'boing');
    },

    wrong() {
      for (let b = 0; b < beats; b++) {
        const n = [60, 64, 67, 64, 65, 69, 72, 69, 67, 71, 74, 71, 72, 67, 64, 60][b % 16];
        const solo = (b >= at(3.5) && b < at(4.25)) || b >= at(7);
        if (!solo) {
          kick(b, 0.64, 65);
          note(b, n, 0.43, 0.18, 'pizz');
          pluck(b, n - 12, 0.57, 0.216);
          if (b % 2) wood(b, 728, 0.158);
        }
        if (b < at(7)) hat(b + 0.5, 0.07, 0.088);
        note(b + 0.5, solo ? n - 5 : n + 7, 0.392, solo ? 0.195 : 0.14, 'boing');
        if (solo) note(b + 0.5, n - 12, 0.439, 0.137, 'wah', 0.3);
      }
    },

    guest() {
      for (let b = 0; b < beats; b++) {
        if (b >= at(5.5) && b < drop) continue;
        const n = [60, 64, 67, 72, 69, 67, 64, 60, 65, 69, 72, 69, 67, 71, 74, 72][b % 16];
        if (!(b % 2)) {
          pluck(b, n - 12, 0.87, 0.27);
          kick(b, 0.57, 70);
        }
        note(b, n, 0.566, 0.169, 'bar');
        if (b >= at(2)) {
          hat(b + 0.46, 0.076, 0.076);
          note(b + 0.46, n + 7, 0.375, 0.136);
        }
        if (b >= drop && count >= 3) {
          note(b + 0.92, n, 0.34, 0.138, 'pizz');
          hand(b + 0.056, 0.192);
          if (count === 4) note(b + 1.38, n + 12, 0.32, 0.098, 'bell');
        }
      }
      glide(at(2), 72, 79, 0.38, 0.149);
      note(at(2), 60, 0.548, 0.172, 'boing');
      if (count >= 3) {
        glide(at(5.25), 79, 69, 0.518, 0.096);
        note(drop, 72, 0.4, 0.181, 'boing');
      }
      if (count === 4) {
        note(at(6.16), 79, 0.39, 0.171, 'chip');
        note(at(6.16), 84, 0.688, 0.08, 'bell');
      }
      strum(beats - 2, C[1], 0.073, 0.651);
      note(beats - 0.5, 72, 0.36, 0.111, 'kazoo');
    },
  };

  if (!Object.prototype.hasOwnProperty.call(arrangements, style)) {
    throw new RangeError(`Unknown arrangement "${style}". Expected one of: ${HEADBOP_STYLE_IDS.join(', ')}`);
  }

  arrangements[style]();
  return finish();
}

function renderBackingTrack(trackIndex, style, bpm, sampleRate, duration) {
  const totalSamples = Math.max(1, Math.round(sampleRate * duration));
  const out = new Float32Array(totalSamples);
  let seed = 5042;
  const noise = () => (((seed = Math.imul(seed, 16807) >>> 0) / 2147483648) - 1);

  function voice(atSec, lenSec, fn) {
    const start = Math.round(atSec * sampleRate);
    for (let j = 0; j < lenSec * sampleRate && start + j < out.length; j++) {
      const t = j / sampleRate;
      out[start + j] += fn(t) * min(1, t * 600, (lenSec - t) * 75);
    }
  }

  const chords = [
    [55, 82.41, 73.42, 49],
    [65.41, 65.41, 58.27, 49],
    [73.42, 98, 82.41, 110],
  ][trackIndex];

  const beatSec = 60 / bpm;
  const beats = Math.round(duration / beatSec);
  const pause = style === 'freeze' ? 9.75 : style === 'serious' ? 11 : Infinity;

  for (let k = 0; k < beats * 4; k++) {
    const q = k / 4;
    const pos = (q * 16) / beats;
    const tick = k % 16;
    const t = q * beatSec;
    if (pos >= pause && pos < 12) continue;
    const hz = chords[Math.floor(pos / 4) % 4];

    if (k % 4 === 0 || (tick === 14 && trackIndex !== 0)) {
      voice(t, 0.31, (s) => 0.77 * exp(-14 * s) * sin(TAU * (49 * s + 2 * (1 - exp(-44 * s)))));
    }
    if (tick === 4 || tick === 12) {
      voice(t, 0.16, (s) => (0.37 * noise() + 0.18 * sin(1190 * s)) * exp(-22 * s));
      voice(t + 0.013, 0.12, (s) => 0.19 * noise() * exp(-27 * s));
    }
    if (k % 2 === 0 || (pos > 12 && k % 4 === 3)) {
      voice(t, 0.08, (s) => noise() * (k % 4 === 2 ? 0.19 : 0.075) * exp(-62 * s));
    }
    if (tick === 0 || tick === 3 || tick === 6 || tick === 10 || tick === 12 || tick === 14) {
      const f = hz * (tick === 6 ? 1.5 : tick === 14 ? 2 : 1);
      voice(t, beatSec * 0.62, (s) => 0.32 * exp(-6 * s) * tanh(1.48 * sin(TAU * f * s) + 0.25 * sin(TAU * f * 2 * s)));
    }
    const riff = [
      [4, 0, 6, 0, 0, 4, 5, 0, 8, 0, 0, 6, 0, 0, 5, 0],
      [0, 0, 3, 0, 0, 3, 0, 0, 3.56, 0, 2, 0, 0, 0, 3, 0],
      [6, 8, 0, 10, 0, 8, 0, 0, 6, 0, 5, 0, 4, 0, 0, 5],
    ][trackIndex][tick];
    if (riff) {
      voice(t, 0.31, (s) => {
        const p = TAU * hz * riff * s;
        return 0.21 * exp(-12 * s) * (sin(p + 0.72 * sin(2 * p) * exp(-20 * s)) + 0.33 * sin(2.005 * p));
      });
    }
  }

  for (let i = 0; i < out.length; i++) {
    out[i] = tanh(out[i] * 1.22) * 0.93 * min(1, (out.length - 1 - i) / 500);
  }
  return out;
}

/**
 * Synthesizes a deterministic mono PCM beat loop (`Float32Array` in [-1, 1])
 * locked to the requested choreography style, track, BPM, and cast count.
 */
export function synthesizeBeatLoop(options = {}) {
  const {
    style = 'classic',
    track = 'auto',
    bpm = 120,
    castCount = 4,
    sampleRate = DEFAULT_SAMPLE_RATE,
    duration = DEFAULT_DURATION,
  } = options;

  if (!Number.isFinite(bpm) || bpm <= 0) {
    throw new RangeError(`Invalid BPM "${bpm}". Expected a positive finite number.`);
  }
  if (!Number.isFinite(sampleRate) || sampleRate < 8000) {
    throw new RangeError(`Invalid sampleRate "${sampleRate}". Expected >= 8000 Hz.`);
  }
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new RangeError(`Invalid duration "${duration}". Expected a positive finite number.`);
  }

  const clampedCast = Math.max(1, Math.min(4, Math.floor(Number(castCount) || 1)));

  if (typeof track === 'number') {
    if (!Number.isInteger(track) || track < 0 || track >= BACKING_TRACKS.length) {
      throw new RangeError(`Track index must be 0, 1, or 2; got "${track}".`);
    }
    return renderBackingTrack(track, style, bpm, sampleRate, duration);
  }

  const backingIdx = BACKING_TRACKS.indexOf(track);
  if (backingIdx !== -1) {
    return renderBackingTrack(backingIdx, style, bpm, sampleRate, duration);
  }

  const arrangedStyle = track === 'auto' ? style : track;
  const activeVoices = track === 'auto' && (style === 'squad' || style === 'guest') && clampedCast > 1 ? clampedCast : 4;
  return renderArrangedScore(arrangedStyle, bpm, activeVoices, sampleRate, duration);
}

/**
 * Downsamples a PCM Float32Array into peak amplitudes per bucket for waveform displays.
 */
export function computeWaveformPeaks(samples, buckets = 160) {
  const count = Math.max(1, Math.floor(buckets));
  const peaks = new Float32Array(count);
  if (!samples || samples.length === 0) return peaks;

  const stride = samples.length / count;
  for (let b = 0; b < count; b++) {
    const start = Math.floor(b * stride);
    const end = Math.min(samples.length, Math.max(start + 1, Math.floor((b + 1) * stride)));
    let maxAbs = 0;
    for (let i = start; i < end; i++) {
      const a = Math.abs(samples[i]);
      if (a > maxAbs) maxAbs = a;
    }
    peaks[b] = maxAbs;
  }
  return peaks;
}

/**
 * Encodes mono Float32Array PCM samples into a standard 16-bit PCM RIFF/WAVE binary (`Uint8Array`).
 * Works identically in browsers (for Blob downloads) and Node.js (`fs.writeFileSync`).
 */
export function encodeWavPcm16(samples, sampleRate = DEFAULT_SAMPLE_RATE) {
  const dataLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  const writeAscii = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // IEEE PCM format = 1
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataLength, true);

  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }

  return new Uint8Array(buffer);
}
