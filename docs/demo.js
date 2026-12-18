import {
  BPM_PRESETS,
  encodeWavPcm16,
  HEADBOP_STYLE_IDS,
  HEADBOP_STYLES,
  LOOP_DURATION,
  mountHeadbopStage,
  STAGE_BACKGROUNDS,
} from './lib/index.js';

const SNIPPETS = {
  browser: `import { mountHeadbopStage } from './src/index.js';

const stage = mountHeadbopStage(document.querySelector('#bop-stage'), {
  style: 'serious',
  bpm: 120,
  castCount: 4,
  background: 'noir',
  muted: true,
});

// Unlock synthesized Web Audio playback on a user click
soundButton.addEventListener('click', () => {
  stage.setMuted(!stage.getState().muted);
});`,
  node: `import { writeFileSync } from 'node:fs';
import { computeHeadbopPoses } from './src/choreography.js';
import { synthesizeBeatLoop, encodeWavPcm16 } from './src/synth.js';

// 1. Sample pose keyframes at the beat-12 punchline drop (t = 6.25s)
const poses = computeHeadbopPoses({ style: 'serious', bpm: 120 }, 4, 6.25);
console.log('Active sprites:', poses.length, poses[3]);

// 2. Render pure-math 48 kHz mono PCM loop directly to a WAV file
const pcm = synthesizeBeatLoop({ style: 'serious', bpm: 120, castCount: 4 });
writeFileSync('serious-120bpm.wav', encodeWavPcm16(pcm, 48000));`,
};

const stageCanvas = document.getElementById('bop-stage');
const stageFrame = stageCanvas.closest('.stage-frame');
const stageHit = document.getElementById('stage-hit');
const stageHint = document.getElementById('stage-hint');
const beatLed = document.getElementById('beat-led');
const stageStyleName = document.getElementById('stage-style-name');
const stageCue = document.getElementById('stage-cue');
const stageClock = document.getElementById('stage-clock');

const waveformWrap = document.getElementById('waveform-wrap');
const waveformCanvas = document.getElementById('waveform-canvas');
const waveCtx = waveformCanvas.getContext('2d');
const beatGrid = document.getElementById('beat-grid');

const btnPlay = document.getElementById('btn-play');
const icoPlay = document.getElementById('ico-play');
const playLabel = document.getElementById('play-label');
const btnAudio = document.getElementById('btn-audio');
const icoAudio = document.getElementById('ico-audio');
const audioLabel = document.getElementById('audio-label');
const audioNote = document.getElementById('audio-note');
const btnWav = document.getElementById('btn-wav');

const styleGrid = document.getElementById('style-grid');
const styleDesc = document.getElementById('style-desc');
const bpmGrid = document.getElementById('bpm-grid');
const bpmReadout = document.getElementById('bpm-readout');
const trackSelect = document.getElementById('track-select');
const castGrid = document.getElementById('cast-grid');
const castReadout = document.getElementById('cast-readout');
const swatchRow = document.getElementById('swatch-row');
const bgReadout = document.getElementById('bg-readout');

const toggleSticker = document.getElementById('toggle-sticker');
const toggleAccents = document.getElementById('toggle-accents');
const toggleFlip = document.getElementById('toggle-flip');

const jsonDrawer = document.getElementById('json-drawer');
const jsonOutput = document.getElementById('json-output');
const jsonCaption = document.getElementById('json-caption');
const copyJsonBtn = document.getElementById('copy-json');

const snippetEl = document.getElementById('usage-snippet').querySelector('code');
const copySnippetBtn = document.getElementById('copy-snippet');
const codeTabs = [...document.querySelectorAll('.code-tab')];

// Order styles so the most dramatic comedy moves appear first in the 11-move grid
const STYLE_ORDER = [
  'serious',
  'freeze',
  'wrong',
  'classic',
  'four',
  'battle',
  'squad',
  'echo',
  'pet',
  'character',
  'guest',
];

let beatPads = [];
let cachedWaveform = new Float32Array(160);
let lastRenderedStep = -1;
let lastJsonUpdate = 0;
let activeSnippetTab = 'browser';

function setSnippet(tab) {
  activeSnippetTab = tab;
  snippetEl.textContent = SNIPPETS[tab];
  for (const el of codeTabs) {
    const active = el.dataset.tab === tab;
    el.classList.toggle('is-active', active);
    el.setAttribute('aria-selected', String(active));
  }
}

function buildBeatPads() {
  beatGrid.replaceChildren();
  beatPads = [];
  for (let i = 0; i < 16; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'beat-pad';
    if (i % 4 === 0) btn.classList.add('is-bar-start');
    btn.dataset.step = String(i);
    btn.textContent = String(i + 1).padStart(2, '0');
    btn.title = `Jump to step ${i + 1} / 16`;
    btn.addEventListener('click', () => {
      stage.seek((i / 16) * LOOP_DURATION + 0.001);
    });
    beatGrid.appendChild(btn);
    beatPads.push(btn);
  }
}

function updateStepMarkers(styleMeta) {
  const rest = styleMeta.restWindow;
  const dropStart = styleMeta.punchlineBeat;
  for (let i = 0; i < beatPads.length; i++) {
    const inRest = Boolean(rest && i + 0.5 >= rest[0] && i < rest[1]);
    const inDrop = i >= dropStart;
    beatPads[i].classList.toggle('is-rest-zone', inRest);
    beatPads[i].classList.toggle('is-drop-zone', inDrop);
  }
}

function drawWaveform(peaks, state) {
  const rect = waveformWrap.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(300, Math.round((rect.width || 600) * dpr));
  const h = Math.max(56, Math.round((rect.height || 56) * dpr));
  if (waveformCanvas.width !== w || waveformCanvas.height !== h) {
    waveformCanvas.width = w;
    waveformCanvas.height = h;
  }

  waveCtx.clearRect(0, 0, w, h);

  // Subtle bar divider grid lines (bars 1..4)
  waveCtx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
  waveCtx.lineWidth = Math.max(1, dpr);
  for (let b = 1; b < 4; b++) {
    const bx = Math.round((b / 4) * w) + 0.5;
    waveCtx.beginPath();
    waveCtx.moveTo(bx, 0);
    waveCtx.lineTo(bx, h);
    waveCtx.stroke();
  }

  // Highlight comedy rest / hold window
  const rest = state.styleMeta.restWindow;
  if (rest) {
    const rx0 = (rest[0] / 16) * w;
    const rx1 = (rest[1] / 16) * w;
    waveCtx.fillStyle = 'rgba(226, 148, 38, 0.16)';
    waveCtx.fillRect(rx0, 0, Math.max(2, rx1 - rx0), h);
  }

  // Beat-12 Drop zone tint + crisp marker line
  const dropX = (state.styleMeta.punchlineBeat / 16) * w;
  waveCtx.fillStyle = 'rgba(224, 67, 40, 0.09)';
  waveCtx.fillRect(dropX, 0, w - dropX, h);
  waveCtx.strokeStyle = 'rgba(224, 67, 40, 0.55)';
  waveCtx.beginPath();
  waveCtx.moveTo(Math.round(dropX) + 0.5, 0);
  waveCtx.lineTo(Math.round(dropX) + 0.5, h);
  waveCtx.stroke();

  // PCM bars
  const progress = state.time / state.duration;
  const barCount = peaks.length;
  const stepX = w / barCount;
  const barW = Math.max(1.2 * dpr, stepX * 0.62);
  const midY = h / 2;
  const maxBarH = h * 0.8;

  for (let i = 0; i < barCount; i++) {
    const amp = Math.max(0.04, Math.min(1, peaks[i] * 1.12));
    const bh = amp * maxBarH;
    const x = i * stepX + (stepX - barW) * 0.5;
    const fracPos = (i + 0.5) / barCount;
    waveCtx.fillStyle = fracPos <= progress ? '#e04328' : '#4a5061';
    waveCtx.fillRect(x, midY - bh / 2, barW, bh);
  }

  // Live playhead cursor
  const playX = Math.max(1, Math.min(w - 1, progress * w));
  waveCtx.fillStyle = '#ffffff';
  waveCtx.fillRect(playX - 1 * dpr, 0, 2 * dpr, h);
}

function formatPoseJson(state) {
  return JSON.stringify(
    {
      style: state.style,
      bpm: state.bpm,
      timeSec: Number(state.time.toFixed(3)),
      beat: Number(state.beat.toFixed(2)),
      phase16: Number(state.phase.toFixed(2)),
      poses: state.poses.map((p) => ({
        source: p.source,
        x: Number(p.x.toFixed(1)),
        y: Number(p.y.toFixed(1)),
        width: Number(p.width.toFixed(1)),
        height: Number(p.height.toFixed(1)),
        angleRad: Number(p.angle.toFixed(3)),
        opacity: Number(p.opacity.toFixed(2)),
      })),
    },
    null,
    2
  );
}

function updatePlaybackChrome(state) {
  stageFrame.classList.toggle('is-paused', !state.playing);
  beatLed.classList.toggle('is-paused', !state.playing);
  btnPlay.setAttribute('aria-pressed', String(state.playing));
  playLabel.textContent = state.playing ? 'Pause' : 'Play';
  stageHint.textContent = state.playing ? 'Click stage to pause' : 'Paused · Click stage to play';
  icoPlay.innerHTML = state.playing
    ? '<path fill="currentColor" d="M4.2 3.2h2.6v9.6H4.2zm5 0h2.6v9.6H9.2z"/>'
    : '<path fill="currentColor" d="M4.5 2.8 13 8l-8.5 5.2z"/>';

  const soundOn = !state.muted;
  btnAudio.classList.toggle('is-unmuted', soundOn);
  btnAudio.setAttribute('aria-pressed', String(soundOn));
  audioLabel.textContent = soundOn ? 'Sound On' : 'Sound Off';
  icoAudio.innerHTML = soundOn
    ? '<path fill="currentColor" d="M2.2 6.2h2.4l3.3-2.9v9.4L4.6 9.8H2.2zm7.4-.9a4 4 0 0 1 0 5.4l1 1a5.4 5.4 0 0 0 0-7.4zm2-2a6.8 6.8 0 0 1 0 9.4l1 1a8.2 8.2 0 0 0 0-11.4z"/>'
    : '<path fill="currentColor" d="M2.5 6.2h2.4l3.3-2.9v9.4L4.9 9.8H2.5zm7.8.2 1.2-1.2 1.4 1.4 1.4-1.4 1.2 1.2-1.4 1.4 1.4 1.4-1.2 1.2-1.4-1.4-1.4 1.4-1.2-1.2 1.4-1.4z"/>';

  audioNote.innerHTML = soundOn
    ? 'Playing real-time synthesized 48 kHz mono PCM locked to the animation clock.'
    : 'Starts muted per browser policy. Click <strong>Sound Off</strong> to hear the synthesized beat.';
}

function updateTelemetry(state) {
  const stepIndex = Math.min(15, Math.max(0, Math.floor(state.phase)));
  const beatFrac = state.beat - Math.floor(state.beat);

  beatLed.classList.toggle('is-beat', state.playing && beatFrac < 0.22);
  stageStyleName.textContent = state.styleMeta.name;
  stageClock.textContent = `STEP ${String(stepIndex + 1).padStart(2, '0')} / 16 · ${state.time.toFixed(2).padStart(5, '0')}s · ${state.bpm} BPM`;

  const rest = state.styleMeta.restWindow;
  const inRest = Boolean(rest && state.phase >= rest[0] && state.phase < rest[1]);
  const inDrop = state.phase >= state.styleMeta.punchlineBeat;

  stageCue.classList.toggle('is-rest', inRest);
  stageCue.classList.toggle('is-drop', !inRest && inDrop);
  stageCue.textContent = inRest ? 'HOLD / SILENCE' : inDrop ? 'PUNCHLINE DROP' : 'SETUP GROOVE';

  waveformWrap.setAttribute('aria-valuenow', state.time.toFixed(2));
  drawWaveform(cachedWaveform, state);

  if (stepIndex !== lastRenderedStep) {
    if (lastRenderedStep >= 0 && beatPads[lastRenderedStep]) {
      beatPads[lastRenderedStep].classList.remove('is-current');
    }
    if (beatPads[stepIndex]) {
      beatPads[stepIndex].classList.add('is-current');
    }
    lastRenderedStep = stepIndex;
  }

  if (jsonDrawer.open) {
    const now = performance.now();
    if (!state.playing || now - lastJsonUpdate > 140) {
      lastJsonUpdate = now;
      jsonCaption.textContent = `t=${state.time.toFixed(2)}s · ${state.poses.length} pose(s)`;
      jsonOutput.textContent = formatPoseJson(state);
    }
  }
}

buildBeatPads();
setSnippet('browser');

const stage = mountHeadbopStage(stageCanvas, {
  style: 'serious',
  bpm: 120,
  track: 'auto',
  castCount: 4,
  background: 'noir',
  stickerBorder: true,
  accents: true,
  flip: false,
  muted: true,
  onAudioChange({ waveform }) {
    cachedWaveform = waveform;
  },
  onFrame(state) {
    updateTelemetry(state);
  },
});

cachedWaveform = stage.getWaveform();

// Populate 11 choreography buttons
for (const id of STYLE_ORDER) {
  if (!HEADBOP_STYLE_IDS.includes(id)) continue;
  const meta = HEADBOP_STYLES[id];
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'style-btn';
  btn.dataset.style = id;
  btn.textContent = meta.shortName;
  btn.title = meta.name;
  btn.addEventListener('click', () => {
    stage.setStyle(id);
    syncControls();
  });
  styleGrid.appendChild(btn);
}

// Populate BPM presets
for (const bpm of BPM_PRESETS) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'seg-btn';
  btn.dataset.bpm = String(bpm);
  btn.textContent = String(bpm);
  btn.addEventListener('click', () => {
    stage.setBpm(bpm);
    syncControls();
  });
  bpmGrid.appendChild(btn);
}

// Populate Cast 1..4
for (const count of [1, 2, 3, 4]) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'seg-btn';
  btn.dataset.cast = String(count);
  btn.textContent = String(count);
  btn.addEventListener('click', () => {
    stage.setCastCount(count);
    syncControls();
  });
  castGrid.appendChild(btn);
}

// Populate Backdrop swatches
for (const bg of STAGE_BACKGROUNDS) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'swatch-btn';
  if (bg.id === 'lagoon') btn.classList.add('is-lagoon');
  else btn.style.backgroundColor = bg.color;
  btn.dataset.bg = bg.id;
  btn.title = bg.name;
  btn.setAttribute('aria-label', bg.name);
  btn.addEventListener('click', () => {
    stage.setBackground(bg.id);
    syncControls();
  });
  swatchRow.appendChild(btn);
}

function syncControls() {
  const st = stage.getState();
  updatePlaybackChrome(st);
  updateStepMarkers(st.styleMeta);
  styleDesc.textContent = st.styleMeta.description;
  bpmReadout.textContent = `${st.bpm} BPM`;
  castReadout.textContent = String(st.castCount);
  const bgObj = STAGE_BACKGROUNDS.find((b) => b.id === st.background) || STAGE_BACKGROUNDS[0];
  bgReadout.textContent = bgObj.name;
  trackSelect.value = String(st.track);

  for (const btn of styleGrid.querySelectorAll('.style-btn')) {
    const active = btn.dataset.style === st.style;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  for (const btn of bpmGrid.querySelectorAll('.seg-btn')) {
    const active = Number(btn.dataset.bpm) === st.bpm;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  for (const btn of castGrid.querySelectorAll('.seg-btn')) {
    const active = Number(btn.dataset.cast) === st.castCount;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  for (const btn of swatchRow.querySelectorAll('.swatch-btn')) {
    const active = btn.dataset.bg === st.background;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  }

  updateTelemetry(st);
}

// Transport & stage click
btnPlay.addEventListener('click', () => {
  stage.togglePlay();
  syncControls();
});

stageHit.addEventListener('click', () => {
  stage.togglePlay();
  syncControls();
});

btnAudio.addEventListener('click', () => {
  const st = stage.getState();
  if (st.muted && !st.playing) {
    stage.setMuted(false);
    stage.play();
  } else {
    stage.setMuted(!st.muted);
  }
  syncControls();
});

btnWav.addEventListener('click', () => {
  const st = stage.getState();
  const wav = encodeWavPcm16(stage.getSamples(), 48000);
  const blob = new Blob([wav], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `headbop-${st.style}-${st.bpm}bpm.wav`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

trackSelect.addEventListener('change', () => {
  stage.setTrack(trackSelect.value);
  syncControls();
});

toggleSticker.addEventListener('change', () => stage.setStickerBorder(toggleSticker.checked));
toggleAccents.addEventListener('change', () => stage.setAccents(toggleAccents.checked));
toggleFlip.addEventListener('change', () => stage.setFlip(toggleFlip.checked));

// Waveform pointer scrubbing + keyboard scrub
let scrubbing = false;
function scrubFromClientX(clientX) {
  const rect = waveformWrap.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(0.9995, (clientX - rect.left) / rect.width));
  stage.seek(ratio * LOOP_DURATION);
}

waveformWrap.addEventListener('pointerdown', (e) => {
  scrubbing = true;
  waveformWrap.setPointerCapture(e.pointerId);
  scrubFromClientX(e.clientX);
});

waveformWrap.addEventListener('pointermove', (e) => {
  if (!scrubbing) return;
  scrubFromClientX(e.clientX);
});

waveformWrap.addEventListener('pointerup', (e) => {
  if (!scrubbing) return;
  scrubbing = false;
  waveformWrap.releasePointerCapture(e.pointerId);
});

waveformWrap.addEventListener('keydown', (e) => {
  const stepSec = LOOP_DURATION / 16;
  if (e.key === 'ArrowRight') {
    e.preventDefault();
    stage.seek(stage.getState().time + stepSec);
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    stage.seek(stage.getState().time - stepSec);
  } else if (e.key === ' ') {
    e.preventDefault();
    stage.togglePlay();
    syncControls();
  }
});

// JSON inspector + copy helpers
jsonDrawer.addEventListener('toggle', () => {
  if (jsonDrawer.open) {
    lastJsonUpdate = 0;
    updateTelemetry(stage.getState());
  }
});

async function copyText(button, text) {
  const original = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Failed';
  }
  setTimeout(() => {
    button.textContent = original;
  }, 1400);
}

copyJsonBtn.addEventListener('click', () => {
  copyText(copyJsonBtn, formatPoseJson(stage.getState()));
});

copySnippetBtn.addEventListener('click', () => {
  copyText(copySnippetBtn, SNIPPETS[activeSnippetTab]);
});

for (const tab of codeTabs) {
  tab.addEventListener('click', () => setSnippet(tab.dataset.tab));
}

window.addEventListener('resize', () => {
  drawWaveform(cachedWaveform, stage.getState());
});

syncControls();
