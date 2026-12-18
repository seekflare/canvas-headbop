import {
  computeHeadbopPoses,
  HEADBOP_STYLES,
  LOOP_DURATION,
  STAGE_BACKGROUNDS,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  TAU,
} from './choreography.js';
import { computeWaveformPeaks, DEFAULT_SAMPLE_RATE, synthesizeBeatLoop } from './synth.js';

const sinTau = (t) => Math.sin(TAU * t);
const frac = (t) => t - Math.floor(t);

function wrapTime(seconds, duration) {
  if (!Number.isFinite(seconds)) return 0;
  if (seconds >= 0 && seconds < duration) return seconds;
  const wrapped = ((seconds % duration) + duration) % duration;
  return wrapped >= duration ? 0 : wrapped;
}

function traceRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawFourPointStar(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const b = a - Math.PI / 4;
    ctx.quadraticCurveTo(
      x + Math.cos(b) * r * 0.13,
      y + Math.sin(b) * r * 0.13,
      x + Math.cos(a) * r,
      y + Math.sin(a) * r
    );
  }
  ctx.fill();
}

function drawLagoonBackdrop(ctx, time, beat, accents) {
  const sky = ctx.createLinearGradient(0, 0, 0, STAGE_HEIGHT);
  sky.addColorStop(0, '#53c9ff');
  sky.addColorStop(0.68, '#ccfff7');
  sky.addColorStop(1, '#73eafa');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

  const sea = ctx.createLinearGradient(0, 835, 0, STAGE_HEIGHT);
  sea.addColorStop(0, '#55eee6');
  sea.addColorStop(1, '#159dec');
  ctx.fillStyle = sea;
  ctx.beginPath();
  const swell = 24 * sinTau(time / 4);
  ctx.moveTo(0, 865 + swell);
  ctx.bezierCurveTo(210, 806 - swell, 478, 931 + swell, STAGE_WIDTH, 849 - swell);
  ctx.lineTo(STAGE_WIDTH, STAGE_HEIGHT);
  ctx.lineTo(0, STAGE_HEIGHT);
  ctx.closePath();
  ctx.fill();

  if (!accents) return;

  ctx.save();
  const hit = 0.5 + 0.5 * Math.cos(beat * TAU);
  ctx.fillStyle = 'rgba(8, 121, 182, 0.24)';
  ctx.beginPath();
  ctx.ellipse(360, 988, 128 + 38 * hit, 19 + 7 * hit, 0, 0, TAU);
  ctx.fill();

  for (let i = 0; i < 3; i++) {
    const phase = frac((beat + i) / 3);
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.83 * (1 - phase)).toFixed(3)})`;
    ctx.lineWidth = 6 - 3 * phase;
    ctx.beginPath();
    ctx.ellipse(360, 988, 153 + 242 * phase, 28 + 94 * phase, 0, 0, TAU);
    ctx.stroke();
  }

  const bubbles = [
    [84, 385, 35, 1],
    [615, 346, 23, 2],
    [526, 226, 12, 3],
    [89, 815, 16, 4],
    [661, 744, 37, 5],
    [182, 295, 12, 6],
    [72, 1120, 20, 7],
    [587, 1174, 13, 8],
  ];
  for (const [bx, by, br, idx] of bubbles) {
    const ax = bx + 12 * sinTau(time / 4 + idx * 0.27);
    const ay = by + 29 * sinTau(time / 2 + idx * 0.42);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.arc(ax, ay, br, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ax - br * 0.32, ay - br * 0.44, br * 0.18, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Generates a crisp die-cut sticker outline canvas around any transparent sprite
 * using 24-angle radial alpha dilation.
 */
export function createStickerSprite(source, strokeWidth = 13, strokeColor = '#ffffff') {
  const width = source.width || source.naturalWidth || 512;
  const height = source.height || source.naturalHeight || 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  for (let i = 0; i < 24; i++) {
    const theta = (i * Math.PI) / 12;
    ctx.drawImage(source, strokeWidth * Math.sin(theta), strokeWidth * Math.cos(theta), width, height);
  }
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = strokeColor;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

function drawVectorCharacter(kind, size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const s = size / 512;
  ctx.save();
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const ink = '#17181d';
  const stroke = 14;

  if (kind === 0) {
    // Beat Cat — coral vinyl toy cat wearing studio monitor headphones
    ctx.strokeStyle = ink;
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(256, 250, 174, Math.PI * 1.06, Math.PI * 1.94);
    ctx.stroke();

    // Ears
    ctx.fillStyle = '#f26b4e';
    ctx.lineWidth = stroke;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(256 + dir * 116, 178);
      ctx.lineTo(256 + dir * 144, 82);
      ctx.lineTo(256 + dir * 48, 134);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffd0bf';
      ctx.beginPath();
      ctx.moveTo(256 + dir * 108, 162);
      ctx.lineTo(256 + dir * 126, 108);
      ctx.lineTo(256 + dir * 68, 138);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f26b4e';
    }

    // Head
    ctx.fillStyle = '#f26b4e';
    ctx.beginPath();
    ctx.ellipse(256, 276, 152, 134, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();

    // Soft forehead highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.ellipse(226, 190, 56, 22, -0.22, 0, TAU);
    ctx.fill();

    // Headphone earcups
    for (const dir of [-1, 1]) {
      ctx.fillStyle = '#252831';
      traceRoundedRect(ctx, 256 + dir * 150 - 24, 214, 48, 114, 22);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e8452c';
      traceRoundedRect(ctx, 256 + dir * 164 - 9, 238, 18, 66, 9);
      ctx.fill();
    }

    // Eyes & cheeks
    ctx.fillStyle = '#ff9d87';
    ctx.beginPath();
    ctx.ellipse(174, 304, 22, 12, 0, 0, TAU);
    ctx.ellipse(338, 304, 22, 12, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = ink;
    for (const ex of [200, 312]) {
      ctx.beginPath();
      ctx.arc(ex, 266, 20, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 6, 259, 6.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = ink;
    }

    // Nose & cat smile
    ctx.fillStyle = '#252831';
    ctx.beginPath();
    ctx.moveTo(244, 294);
    ctx.lineTo(268, 294);
    ctx.lineTo(256, 309);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = ink;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(236, 315, 20, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(276, 315, 20, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  } else if (kind === 1) {
    // Mint Frog — glossy studio frog with big top eyes
    ctx.fillStyle = '#4ad295';
    ctx.strokeStyle = ink;
    ctx.lineWidth = stroke;

    // Eye domes
    for (const ex of [168, 344]) {
      ctx.beginPath();
      ctx.arc(ex, 168, 60, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }

    // Wide face
    ctx.beginPath();
    ctx.ellipse(256, 286, 174, 128, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();

    // Belly/chin tint
    ctx.fillStyle = '#b4f4d3';
    ctx.beginPath();
    ctx.ellipse(256, 346, 114, 52, 0, 0, TAU);
    ctx.fill();

    // Whites & pupils
    for (const ex of [168, 344]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex, 168, 38, 0, TAU);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(ex + 4, 170, 20, 0, TAU);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 3, 161, 7, 0, TAU);
      ctx.fill();
    }

    // Rosy cheeks & big grin
    ctx.fillStyle = '#ff98b1';
    ctx.beginPath();
    ctx.ellipse(142, 290, 24, 13, 0, 0, TAU);
    ctx.ellipse(370, 290, 24, 13, 0, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = ink;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.arc(256, 266, 78, 0.16 * Math.PI, 0.84 * Math.PI);
    ctx.stroke();
  } else if (kind === 2) {
    // Cobalt Bot — deadpan pocket-synth robot (great for The Serious One!)
    ctx.strokeStyle = ink;
    ctx.lineWidth = stroke;

    // Antenna
    ctx.beginPath();
    ctx.moveTo(256, 144);
    ctx.lineTo(256, 86);
    ctx.stroke();
    ctx.fillStyle = '#e8452c';
    ctx.beginPath();
    ctx.arc(256, 74, 22, 0, TAU);
    ctx.fill();
    ctx.stroke();

    // Side bolts
    ctx.fillStyle = '#9aa4b8';
    traceRoundedRect(ctx, 72, 232, 34, 74, 12);
    ctx.fill();
    ctx.stroke();
    traceRoundedRect(ctx, 406, 232, 34, 74, 12);
    ctx.fill();
    ctx.stroke();

    // Chassis
    ctx.fillStyle = '#6086f6';
    traceRoundedRect(ctx, 102, 144, 308, 256, 54);
    ctx.fill();
    ctx.stroke();

    // Visor screen
    ctx.fillStyle = '#181c26';
    traceRoundedRect(ctx, 138, 194, 236, 108, 26);
    ctx.fill();
    ctx.stroke();

    // LED eyes
    ctx.fillStyle = '#5cf2d6';
    traceRoundedRect(ctx, 178, 228, 44, 40, 12);
    ctx.fill();
    traceRoundedRect(ctx, 290, 228, 44, 40, 12);
    ctx.fill();

    // Straight-face equalizer mouth
    ctx.fillStyle = '#dbe5ff';
    traceRoundedRect(ctx, 184, 330, 144, 32, 14);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 8;
    for (const lx of [220, 256, 292]) {
      ctx.beginPath();
      ctx.moveTo(lx, 332);
      ctx.lineTo(lx, 360);
      ctx.stroke();
    }
  } else {
    // Sunny Duck — golden studio duck with crisp vermilion bill
    ctx.strokeStyle = ink;
    ctx.lineWidth = stroke;

    // Hair tuft
    ctx.fillStyle = '#ffd046';
    ctx.beginPath();
    ctx.moveTo(234, 138);
    ctx.quadraticCurveTo(222, 74, 266, 98);
    ctx.quadraticCurveTo(298, 66, 292, 136);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.fillStyle = '#ffd046';
    ctx.beginPath();
    ctx.arc(256, 272, 152, 0, TAU);
    ctx.fill();
    ctx.stroke();

    // Highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.beginPath();
    ctx.ellipse(208, 186, 48, 20, -0.32, 0, TAU);
    ctx.fill();

    // Eyes
    ctx.fillStyle = ink;
    for (const ex of [196, 316]) {
      ctx.beginPath();
      ctx.arc(ex, 246, 21, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 6, 239, 7, 0, TAU);
      ctx.fill();
      ctx.fillStyle = ink;
    }

    // Bill
    ctx.fillStyle = '#f05a2b';
    ctx.beginPath();
    ctx.ellipse(256, 314, 68, 38, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();

    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(208, 314);
    ctx.quadraticCurveTo(256, 332, 304, 314);
    ctx.stroke();
  }

  ctx.restore();
  return canvas;
}

/**
 * Creates up to 4 procedural studio character sprites (`{ cut, sticker }`) using
 * pure Canvas 2D vector drawing with zero external images.
 */
export function createProceduralSprites(count = 4, size = 512) {
  const n = Math.max(1, Math.min(4, Math.floor(count)));
  const list = [];
  for (let i = 0; i < n; i++) {
    const cut = drawVectorCharacter(i, size);
    const sticker = createStickerSprite(cut, Math.round(size * 0.025), '#ffffff');
    list.push({ id: ['cat', 'frog', 'bot', 'duck'][i], cut, sticker });
  }
  return list;
}

function resolveBackground(bg) {
  if (typeof bg === 'number') {
    return STAGE_BACKGROUNDS[Math.max(0, Math.min(STAGE_BACKGROUNDS.length - 1, bg))];
  }
  const found = STAGE_BACKGROUNDS.find((item) => item.id === bg);
  if (found) return found;
  if (typeof bg === 'string' && bg.startsWith('#')) {
    return { id: 'custom', name: 'Custom', color: bg, animated: false };
  }
  return STAGE_BACKGROUNDS[0];
}

/**
 * Paints a single deterministic frame onto a Canvas 2D context.
 */
export function renderHeadbopFrame(canvas, seconds, options = {}, sprites = []) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];

  const duration = options.duration ?? LOOP_DURATION;
  const bpm = options.bpm ?? 120;
  const time = wrapTime(seconds, duration);
  const beat = (time * bpm) / 60;
  const bg = resolveBackground(options.background ?? 'noir');
  const accents = options.accents ?? true;
  const stickerBorder = options.stickerBorder ?? true;

  ctx.save();
  ctx.scale(canvas.width / STAGE_WIDTH, canvas.height / STAGE_HEIGHT);

  if (bg.animated && bg.id === 'lagoon') {
    drawLagoonBackdrop(ctx, time, beat, accents);
  } else {
    ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  }

  const activeCount = Math.max(1, Math.min(4, sprites.length || 1));
  const poses = computeHeadbopPoses(
    {
      style: options.style ?? 'classic',
      bpm,
      flip: Boolean(options.flip),
      duration,
    },
    activeCount,
    time
  );

  if (accents && bg.id !== 'lagoon') {
    const blink = 1 + 0.23 * Math.cos(TAU * beat);
    const darkBg = bg.id === 'noir';
    ctx.fillStyle = darkBg ? '#ffda39' : '#17141e';
    const offset = poses.length === 1 ? 0 : 116;
    drawFourPointStar(ctx, 121, 369 - offset, 34 * blink);
    drawFourPointStar(ctx, 619, 895 + offset, 42 * blink);
    drawFourPointStar(ctx, 569, 935 + offset, 16 * blink);
    ctx.fillStyle = darkBg ? '#ff779e' : '#ffffff';
    drawFourPointStar(ctx, 561, 305 - offset, 23 / blink);
    drawFourPointStar(ctx, 161, 972 + offset, 27 / blink);
  }

  for (const pose of poses) {
    if (pose.width <= 0.5 || pose.height <= 0.5) continue;
    const sprite = sprites[pose.source];
    if (!sprite) continue;
    const img = stickerBorder && sprite.sticker ? sprite.sticker : sprite.cut || sprite;
    ctx.save();
    ctx.translate(pose.x, pose.y);
    ctx.rotate(pose.angle);
    ctx.globalAlpha = pose.opacity;
    ctx.drawImage(img, -pose.width / 2, -pose.height / 2, pose.width, pose.height);
    ctx.restore();
  }

  ctx.restore();
  return poses;
}

function normalizeSpriteInput(input) {
  if (!input) return null;
  if (input.cut) {
    return {
      cut: input.cut,
      sticker: input.sticker || createStickerSprite(input.cut),
    };
  }
  return {
    cut: input,
    sticker: createStickerSprite(input),
  };
}

/**
 * Mounts an interactive beat-synced Canvas 2D stage with optional phase-locked
 * Web Audio synthesis playback.
 */
export function mountHeadbopStage(canvas, initialOptions = {}) {
  if (!canvas || typeof canvas.getContext !== 'function') {
    throw new TypeError('mountHeadbopStage requires a valid <canvas> element.');
  }

  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = {
    style: initialOptions.style ?? 'serious',
    track: initialOptions.track ?? 'auto',
    bpm: initialOptions.bpm ?? 120,
    background: initialOptions.background ?? 'noir',
    castCount: Math.max(1, Math.min(4, initialOptions.castCount ?? 4)),
    stickerBorder: initialOptions.stickerBorder ?? true,
    accents: initialOptions.accents ?? true,
    flip: Boolean(initialOptions.flip),
    duration: initialOptions.duration ?? LOOP_DURATION,
    sampleRate: initialOptions.sampleRate ?? DEFAULT_SAMPLE_RATE,
    playing: initialOptions.autoplay ?? !reducedMotion,
    muted: initialOptions.muted ?? true,
    time: initialOptions.initialTime ?? 0,
  };

  const onFrame = typeof initialOptions.onFrame === 'function' ? initialOptions.onFrame : null;
  const onAudioChange = typeof initialOptions.onAudioChange === 'function' ? initialOptions.onAudioChange : null;

  let allSprites = Array.isArray(initialOptions.sprites) && initialOptions.sprites.length
    ? initialOptions.sprites.map(normalizeSpriteInput).filter(Boolean)
    : createProceduralSprites(4);

  let rafId = 0;
  let lastWallTime = 0;
  let destroyed = false;
  let lastPoses = [];

  // Audio synthesis & playback state
  const pcmCache = new Map();
  let audioCtx = null;
  let audioSource = null;
  let audioStartWall = 0;
  let audioStartOffset = 0;
  let currentSamples = null;
  let currentWaveform = null;

  function activeSprites() {
    return allSprites.slice(0, Math.max(1, Math.min(state.castCount, allSprites.length)));
  }

  function synthKey() {
    return `${state.style}|${state.track}|${state.bpm}|${state.castCount}|${state.sampleRate}|${state.duration}`;
  }

  function ensureAudioSamples() {
    const key = synthKey();
    let cached = pcmCache.get(key);
    if (!cached) {
      const samples = synthesizeBeatLoop({
        style: state.style,
        track: state.track,
        bpm: state.bpm,
        castCount: state.castCount,
        sampleRate: state.sampleRate,
        duration: state.duration,
      });
      const waveform = computeWaveformPeaks(samples, 160);
      cached = { samples, waveform };
      if (pcmCache.size > 16) {
        const oldest = pcmCache.keys().next().value;
        pcmCache.delete(oldest);
      }
      pcmCache.set(key, cached);
    }
    const changed = currentSamples !== cached.samples;
    currentSamples = cached.samples;
    currentWaveform = cached.waveform;
    if (changed && onAudioChange) {
      onAudioChange({ samples: currentSamples, waveform: currentWaveform, key });
    }
    return cached;
  }

  function stopAudioNode() {
    if (audioSource) {
      try {
        audioSource.stop();
      } catch {
        // Already stopped
      }
      try {
        audioSource.disconnect();
      } catch {
        // Ignore disconnect error
      }
      audioSource = null;
    }
  }

  function startAudioNode(offsetSec) {
    stopAudioNode();
    if (state.muted || !state.playing || destroyed) return;
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!audioCtx) {
        audioCtx = new AudioCtx();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }

      const { samples } = ensureAudioSamples();
      const buffer = audioCtx.createBuffer(1, samples.length, state.sampleRate);
      buffer.copyToChannel(samples, 0);

      const node = audioCtx.createBufferSource();
      node.buffer = buffer;
      node.loop = true;
      node.loopStart = 0;
      node.loopEnd = state.duration;
      node.connect(audioCtx.destination);

      const wrapped = wrapTime(offsetSec, state.duration);
      node.start(0, wrapped);
      audioSource = node;
      audioStartWall = audioCtx.currentTime;
      audioStartOffset = wrapped;
    } catch {
      stopAudioNode();
    }
  }

  function syncCanvasSize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.max(360, Math.round((rect.width || 360) * dpr));
    const targetH = Math.max(640, Math.round((rect.height || 640) * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }

  function paintNow() {
    syncCanvasSize();
    lastPoses = renderHeadbopFrame(
      canvas,
      state.time,
      {
        style: state.style,
        bpm: state.bpm,
        background: state.background,
        accents: state.accents,
        stickerBorder: state.stickerBorder,
        flip: state.flip,
        duration: state.duration,
      },
      activeSprites()
    );
    if (onFrame) {
      onFrame(getState());
    }
  }

  function tick(now) {
    if (destroyed) return;
    if (state.playing) {
      if (audioSource && audioCtx && audioCtx.state === 'running' && !state.muted) {
        const elapsed = audioCtx.currentTime - audioStartWall;
        state.time = (audioStartOffset + elapsed) % state.duration;
      } else {
        const dt = lastWallTime ? Math.min(0.1, (now - lastWallTime) / 1000) : 0;
        state.time = (state.time + dt) % state.duration;
      }
      lastWallTime = now;
      paintNow();
      rafId = requestAnimationFrame(tick);
    }
  }

  function scheduleLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    lastWallTime = 0;
    if (state.playing && !destroyed) {
      rafId = requestAnimationFrame(tick);
    }
  }

  let resizeObserver = null;
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(() => {
      if (!destroyed) paintNow();
    });
    resizeObserver.observe(canvas);
  }

  function getState() {
    const beat = (state.time * state.bpm) / 60;
    const phase = (state.time / state.duration) * 16;
    return {
      style: state.style,
      styleMeta: HEADBOP_STYLES[state.style],
      track: state.track,
      bpm: state.bpm,
      background: state.background,
      castCount: state.castCount,
      stickerBorder: state.stickerBorder,
      accents: state.accents,
      flip: state.flip,
      duration: state.duration,
      playing: state.playing,
      muted: state.muted,
      time: state.time,
      beat,
      phase,
      poses: lastPoses,
    };
  }

  function resyncAfterAudioParamChange() {
    ensureAudioSamples();
    if (state.playing && !state.muted) {
      startAudioNode(state.time);
    }
    paintNow();
  }

  ensureAudioSamples();
  paintNow();
  if (state.playing) {
    scheduleLoop();
  }

  return {
    play() {
      if (destroyed) return;
      state.playing = true;
      if (!state.muted) startAudioNode(state.time);
      scheduleLoop();
      paintNow();
    },
    pause() {
      if (destroyed) return;
      state.playing = false;
      stopAudioNode();
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      paintNow();
    },
    togglePlay() {
      if (state.playing) this.pause();
      else this.play();
      return state.playing;
    },
    seek(seconds) {
      if (destroyed || !Number.isFinite(seconds)) return;
      state.time = wrapTime(seconds, state.duration);
      if (state.playing && !state.muted) {
        startAudioNode(state.time);
      }
      paintNow();
    },
    setStyle(style) {
      if (!Object.prototype.hasOwnProperty.call(HEADBOP_STYLES, style)) {
        throw new RangeError(`Unknown style "${style}"`);
      }
      state.style = style;
      resyncAfterAudioParamChange();
    },
    setBpm(bpm) {
      const next = Number(bpm);
      if (!Number.isFinite(next) || next <= 0) return;
      state.bpm = next;
      resyncAfterAudioParamChange();
    },
    setTrack(track) {
      state.track = track;
      resyncAfterAudioParamChange();
    },
    setBackground(bg) {
      state.background = bg;
      paintNow();
    },
    setCastCount(count) {
      state.castCount = Math.max(1, Math.min(4, Math.floor(Number(count) || 1)));
      resyncAfterAudioParamChange();
    },
    setSprites(sprites) {
      allSprites =
        Array.isArray(sprites) && sprites.length
          ? sprites.map(normalizeSpriteInput).filter(Boolean)
          : createProceduralSprites(4);
      paintNow();
    },
    setStickerBorder(enabled) {
      state.stickerBorder = Boolean(enabled);
      paintNow();
    },
    setAccents(enabled) {
      state.accents = Boolean(enabled);
      paintNow();
    },
    setFlip(enabled) {
      state.flip = Boolean(enabled);
      paintNow();
    },
    setMuted(muted) {
      state.muted = Boolean(muted);
      if (state.muted) {
        stopAudioNode();
      } else if (state.playing) {
        startAudioNode(state.time);
      }
      paintNow();
      return state.muted;
    },
    getSamples() {
      return ensureAudioSamples().samples;
    },
    getWaveform() {
      return ensureAudioSamples().waveform;
    },
    getState,
    destroy() {
      destroyed = true;
      stopAudioNode();
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      if (resizeObserver) resizeObserver.disconnect();
      if (audioCtx && typeof audioCtx.close === 'function') {
        audioCtx.close().catch(() => {});
        audioCtx = null;
      }
    },
  };
}
