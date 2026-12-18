export const TAU = Math.PI * 2;
export const STAGE_WIDTH = 720;
export const STAGE_HEIGHT = 1280;
export const LOOP_DURATION = 8;
export const BPM_PRESETS = Object.freeze([90, 105, 120, 135, 150]);

export const HEADBOP_STYLES = Object.freeze({
  classic: Object.freeze({
    id: 'classic',
    name: 'Classic Headbop',
    shortName: 'Classic',
    description: 'Deep kick-locked nod with a slight roll on the rebound and a subtle pause before the final bar.',
    punchlineBeat: 12,
    restWindow: Object.freeze([7, 8]),
  }),
  four: Object.freeze({
    id: 'four',
    name: '4-Head Bop',
    shortName: '4-Head',
    description: 'Four copies trade diagonal nods, shift into a four-corner cascade, then lock in together on Bar 4 (6.0s).',
    punchlineBeat: 12,
    restWindow: null,
  }),
  squad: Object.freeze({
    id: 'squad',
    name: 'Squad Bop',
    shortName: 'Squad',
    description: 'A phase-delayed wave travels forward through the cast, then reverses direction for the second half.',
    punchlineBeat: 12,
    restWindow: null,
  }),
  battle: Object.freeze({
    id: 'battle',
    name: 'Bop Battle',
    shortName: 'Battle',
    description: 'Two sides trade alternating solos at shrinking intervals before jumping together on Bar 4 (6.0s).',
    punchlineBeat: 12,
    restWindow: null,
  }),
  echo: Object.freeze({
    id: 'echo',
    name: 'Echo Trail',
    shortName: 'Echo',
    description: 'Three progressively smaller, translucent copies trail the lead face by 0.33 beats each.',
    punchlineBeat: 12,
    restWindow: null,
  }),
  pet: Object.freeze({
    id: 'pet',
    name: 'Pet Bop',
    shortName: 'Pet',
    description: 'Curious alternating left-right head tilt followed by double-time energetic bounces.',
    punchlineBeat: 12,
    restWindow: null,
  }),
  character: Object.freeze({
    id: 'character',
    name: 'Character Bop',
    shortName: 'Character',
    description: 'Wide horizontal groove lean with vertical figure-eight bobbing and crisp upright snaps.',
    punchlineBeat: 12,
    restWindow: null,
  }),
  serious: Object.freeze({
    id: 'serious',
    name: 'The Serious One',
    shortName: 'Serious',
    description: 'The last cast member stays stone-still while the rest nod, then takes a double-time solo on Bar 4 (6.0s).',
    punchlineBeat: 12,
    restWindow: Object.freeze([11, 12]),
  }),
  wrong: Object.freeze({
    id: 'wrong',
    name: 'Wrong Beat',
    shortName: 'Offbeat',
    description: 'The last face deliberately lags half a beat behind everyone else and gets caught solo during drops.',
    punchlineBeat: 14,
    restWindow: Object.freeze([7, 8.5]),
  }),
  guest: Object.freeze({
    id: 'guest',
    name: 'Unexpected Guest',
    shortName: 'Guest',
    description: 'Starts solo, then slides over as surprise cast members pop in on Bar 2 (2.0s) and Bar 4 (6.0s).',
    punchlineBeat: 12,
    restWindow: Object.freeze([11, 12]),
  }),
  freeze: Object.freeze({
    id: 'freeze',
    name: 'Freeze & Drop',
    shortName: 'Freeze',
    description: 'An abrupt silent hold before Bar 4 sets up an explosive double-time finale drop at 6.0s.',
    punchlineBeat: 12,
    restWindow: Object.freeze([9.75, 12]),
  }),
});

export const HEADBOP_STYLE_IDS = Object.freeze(Object.keys(HEADBOP_STYLES));

export const STAGE_BACKGROUNDS = Object.freeze([
  Object.freeze({ id: 'noir', name: 'Studio Ink', color: '#14151a', animated: false }),
  Object.freeze({ id: 'lemon', name: 'Lemon Pop', color: '#ffda39', animated: false }),
  Object.freeze({ id: 'bubblegum', name: 'Bubblegum', color: '#ff92bc', animated: false }),
  Object.freeze({ id: 'lilac', name: 'Lilac', color: '#a897ff', animated: false }),
  Object.freeze({ id: 'mint', name: 'Mint', color: '#8eeacf', animated: false }),
  Object.freeze({ id: 'ivory', name: 'Warm Ivory', color: '#f8f6ee', animated: false }),
  Object.freeze({ id: 'lagoon', name: 'Lagoon Ripples', color: '#4ddaff', animated: true }),
]);

const sinTau = (t) => Math.sin(TAU * t);
const frac = (t) => t - Math.floor(t);
const smoothstep = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lerp = (a, b, t) => a + (b - a) * t;

function wrapTime(seconds, duration) {
  if (!Number.isFinite(seconds)) return 0;
  if (seconds >= 0 && seconds < duration) return seconds;
  const wrapped = ((seconds % duration) + duration) % duration;
  return wrapped >= duration ? 0 : wrapped;
}

/**
 * Computes deterministic sprite poses for a single timestamp in the 8-second beat loop.
 * Coordinates default to the native 720x1280 portrait stage and scale proportionally
 * when custom `width` / `height` values are provided.
 */
export function computeHeadbopPoses(options = {}, castCount = 1, seconds = 0) {
  const {
    style = 'classic',
    bpm = 120,
    flip = false,
    width = STAGE_WIDTH,
    height = STAGE_HEIGHT,
    duration = LOOP_DURATION,
  } = options;

  if (!Object.prototype.hasOwnProperty.call(HEADBOP_STYLES, style)) {
    throw new RangeError(`Unknown headbop style "${style}". Expected one of: ${HEADBOP_STYLE_IDS.join(', ')}`);
  }
  if (!Number.isFinite(bpm) || bpm <= 0) {
    throw new RangeError(`Invalid BPM "${bpm}". Expected a positive finite number.`);
  }
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new RangeError(`Invalid duration "${duration}". Expected a positive finite number.`);
  }

  const count = Math.max(1, Math.min(4, Math.floor(Number(castCount) || 1)));
  const time = wrapTime(seconds, duration);
  const beat = (time * bpm) / 60;
  // Normalized 16-step timeline phase so setup/punchline cues stay aligned across BPMs.
  const phase = (time / duration) * 16;

  const isSolo = style === 'classic' || style === 'pet' || style === 'character';
  const slotCount = isSolo
    ? 1
    : style === 'four' || style === 'echo'
      ? 4
      : style === 'battle'
        ? 2
        : style === 'guest' || style === 'squad'
          ? count === 1 ? 4 : count
          : style === 'freeze'
            ? count
            : Math.max(2, count);

  const scaleX = width / STAGE_WIDTH;
  const scaleY = height / STAGE_HEIGHT;
  const poses = [];

  for (let i = 0; i < slotCount; i++) {
    let source = i % count;
    if (isSolo || style === 'echo' || style === 'four') {
      source = Math.floor((phase * count) / 16) % count;
    }
    if (style === 'battle' && count > 2 && phase >= 8) {
      source = (i + 2) % count;
    }

    const side = i % 2 ? 1 : -1;
    const isLast = i === slotCount - 1;

    let x = 360;
    let y = 640;
    let size = 603;
    let delay = 0;
    let power = 1;
    let travel = 65;
    let turn = 0.17;
    let sway = 25;
    let tilt = 0;
    let opacity = 1;
    let tempo = 1;

    if (slotCount > 1) {
      x = slotCount === 3 && isLast ? 360 : 360 + side * 173;
      y = slotCount === 2 ? 640 + side * 143 : i < 2 ? 426 : 852;
      size = slotCount === 2 ? 325 : 316;
      travel = 43;
      turn = 0.137;
      sway = 6;
    }

    if (style === 'classic') {
      power = phase > 12 ? 1.1 : 1;
      if (phase >= 7 && phase < 8) power = 0.25;
      tilt = 0.032 * sinTau(beat / 4);
    } else if (style === 'pet') {
      const step = Math.floor(beat) % 4;
      tilt = [-0.22, -0.22, 0.22, 0.22][step];
      power = step % 2 ? 1 : 0.18;
      tempo = step % 2 ? 2 : 1;
      size = 555;
      sway = 15;
      turn = 0.09;
      travel = 54;
    } else if (style === 'character') {
      size = 525;
      sway = 66;
      turn = 0.29;
      y += Math.cos((TAU * beat) / 4) * 103;
      travel = 38;
      tilt = 0.06 * Math.sign(sinTau(beat / 2));
    } else if (style === 'echo') {
      const lag = 3 - i;
      delay = lag * 0.33;
      size = 405 - lag * 58;
      y = 827 - lag * 162;
      x = 360 + sinTau((beat - delay) / 4) * 114;
      sway = 0;
      travel = 42;
      opacity = 1 - lag * 0.16;
      turn = 0.2;
    } else if (style === 'four') {
      delay = phase < 8 ? (i === 0 || i === 3 ? 0 : 0.5) : phase < 12 ? i * 0.22 : 0;
      tilt = side * 0.08;
      turn *= side;
      power = phase > 12 ? 1.24 : 0.9;
    } else if (style === 'squad') {
      delay = (phase < 8 ? i : slotCount - i - 1) * 0.22;
      y += (i % 2 ? 1 : -1) * 70 * sinTau((beat - delay) / 4);
      tilt = -side * 0.1;
      power = 0.78 + 0.49 * Math.max(0, Math.cos(TAU * (beat / 4 - i / slotCount)));
    } else if (style === 'serious') {
      const late = phase >= 12;
      power = isLast ? (late ? 1.38 : 0) : late || phase >= 11 ? 0 : 0.89;
      if (isLast && late) {
        tempo = 2;
        turn = 0.22;
      }
      if (isLast && !late) {
        tilt = -0.034;
      }
    } else if (style === 'wrong') {
      if (isLast) {
        delay = 0.5;
        tilt = -0.13;
        turn = 0.2;
      } else if ((phase >= 7 && phase < 8.5) || phase >= 14) {
        power = 0;
      }
    } else if (style === 'battle') {
      power = phase >= 12 ? 1.08 : Math.floor(phase / (phase < 8 ? 2 : 1)) % 2 === i ? 1.27 : 0.13;
      tilt = -side * 0.155;
      turn = -side * 0.23;
      y = 640 + side * 213 + side * smoothstep(phase - 11) * -55;
      x = 360 + side * (126 - 32 * power);
      size = 357;
      if (phase >= 12) size = 301;
    } else if (style === 'guest') {
      const reveal = [0, 4, 12, 12.32][i];
      if (phase < reveal) continue;
      const p = smoothstep((phase - 3.3) / 0.7);
      const q = smoothstep((phase - 11.3) / 0.7);
      if (i === 0) {
        x = lerp(360, x, p);
        size = lerp(580, size, p);
      }
      if (i < 2) {
        y = lerp(640 + p * side * 88, y, q);
      }
      if (i > 0) {
        size *= smoothstep((phase - reveal) / 0.36);
      }
      delay = i * 0.46;
    } else if (style === 'freeze') {
      if (phase > 9.75 && phase < 12) {
        power = 0;
        tilt = -0.18;
        size *= 0.85;
      }
      if (phase >= 12) {
        tempo = 2;
        power = 1.19;
        turn = 0.21;
      }
    }

    const t = (beat - delay) * tempo;
    const u = frac(t);
    // Damped spring impulse blended with cosine bounce and upbeat anticipation.
    const hit = Math.exp(-u * 7) * Math.cos(8 * u) + 0.27 * Math.pow(u, 6);
    const nod = (0.6 * Math.cos(TAU * u) + 0.4 * hit) * power;
    const lean = sinTau((t - 0.14) / 2) * turn * power;
    const finaleBoost = phase >= 12 ? 1.025 : 1;
    const base = size * finaleBoost * (1 + nod * 0.057);
    const rawW = base * (1 + 0.045 * nod);
    const rawH = base * (1 - 0.06 * nod);
    const angle = tilt + lean;

    // Rotated square half-extent clamping keeps sprites inside the horizontal safe frame.
    const margin = (Math.cos(angle) + Math.abs(Math.sin(angle))) * Math.max(rawW, rawH) * 0.5;
    const cx = x + sinTau((t + 0.15) / 2) * sway * power;
    const safe = margin > 353 ? 353 / margin : 1;
    const boundedX = Math.max(margin * safe + 4, Math.min(716 - margin * safe, cx));

    const finalX = flip ? STAGE_WIDTH - boundedX : boundedX;
    const finalY = y + travel * nod;

    poses.push({
      source,
      x: finalX * scaleX,
      y: finalY * scaleY,
      width: rawW * safe * scaleX,
      height: rawH * safe * scaleY,
      angle: flip ? -angle : angle,
      opacity,
      beat,
      phase,
    });
  }

  return poses;
}

/**
 * Samples the full loop timeline at a fixed frame rate (useful for Node.js tests,
 * SVG/CSS keyframe export, or offline renderers).
 */
export function sampleChoreographyTimeline(options = {}, castCount = 1, { fps = 30, duration = LOOP_DURATION } = {}) {
  const frameCount = Math.max(1, Math.round(duration * fps));
  const frames = new Array(frameCount);
  for (let i = 0; i < frameCount; i++) {
    const time = i / fps;
    frames[i] = {
      frame: i,
      time,
      poses: computeHeadbopPoses({ ...options, duration }, castCount, time),
    };
  }
  return frames;
}
