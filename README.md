# canvas-headbop

[![CI](https://github.com/seekflare/canvas-headbop/actions/workflows/ci.yml/badge.svg)](https://github.com/seekflare/canvas-headbop/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Zero-dependency beat-synced 2D Canvas headbop choreography engine and pure-math 48 kHz procedural PCM beat synthesizer. Runs directly in modern browsers (`<canvas>` + Web Audio) and Node.js (`>=20`) for deterministic pose keyframe sampling, waveform analysis, and WAV export, with full TypeScript declarations.

## Live Demo & Production Context

- **Interactive Workbench (GitHub Pages):** [seekflare.github.io/canvas-headbop](https://seekflare.github.io/canvas-headbop/) — audition all 11 beat-synced choreographies with synthesized 48 kHz audio, scrub the real-time PCM waveform and 16-beat step sequencer (including beat-12 punchline drops and freeze holds), download synthesized `.wav` loops, and inspect live pose JSON.
- **Origin & Production App:** Extracted and adapted from the motion and procedural audio core built for [**HeadBop Online**](https://headboponline.com/), a free browser-based headbop animation maker where users turn 1–4 photos into 8-second music videos or looping GIFs locally with no sign-up or watermark.

## Why this architecture?

- **Shared musical clock (animation + sound never drift):** Every choreography move is parameterized by `(beat, phase16)` on the exact same 8-second timeline as the synthesizer. Musical rests—such as `freeze` holding silent from step `9.75` to `12` or `serious` pausing on step `11`—hit the exact millisecond the sprites hold and snap into the beat-12 punchline.
- **Zero-asset 48 kHz procedural synthesis:** Kick drums, hi-hats, snares/claps, woodblocks, basslines, 12 melodic voices (`uke`, `pizz`, `bell`, `bar`, `pop`, `boing`, `reed`, `kazoo`, `whistle`, `chip`, `wah`, `key`, `brass`), and pitch glides are synthesized directly into a deterministic mono `Float32Array` with soft-clipping RMS normalization. No MP3/WAV samples or audio libraries required.
- **Isomorphic math + Node.js WAV export:** Import `./choreography` or `./synth` in Node.js with zero DOM globals to compute frame-accurate sprite transforms (for Canvas, SVG, CSS, or WebGL) or write playable 16-bit RIFF/WAVE files with `encodeWavPcm16()`.

## Usage

### Browser (`<canvas>` + Web Audio)

```html
<canvas id="bop-stage" width="540" height="960" style="width: 270px; height: 480px;"></canvas>
<script type="module">
  import { mountHeadbopStage } from './src/index.js';

  const stage = mountHeadbopStage(document.getElementById('bop-stage'), {
    style: 'serious',
    bpm: 120,
    castCount: 4,
    background: 'noir',
    muted: true,
  });

  // Unlock synthesized Web Audio on a user gesture
  document.getElementById('sound-btn').addEventListener('click', () => {
    stage.setMuted(!stage.getState().muted);
  });
</script>
```

### Node.js (Choreography Math & WAV Synthesis)

```js
import { writeFileSync } from 'node:fs';
import { computeHeadbopPoses, sampleChoreographyTimeline } from './src/choreography.js';
import { synthesizeBeatLoop, encodeWavPcm16 } from './src/synth.js';

// Sample deterministic sprite transforms at the beat-12 punchline drop (t = 6.25s)
const poses = computeHeadbopPoses({ style: 'serious', bpm: 120 }, 4, 6.25);
console.log(poses);

// Sample an entire 8-second loop at 30 fps
const frames = sampleChoreographyTimeline({ style: 'freeze', bpm: 120 }, 2, { fps: 30 });
console.log('Sampled frames:', frames.length);

// Synthesize 48 kHz mono PCM and write a standard 16-bit WAV file
const pcm = synthesizeBeatLoop({ style: 'serious', bpm: 120, castCount: 4 });
writeFileSync('serious-120bpm.wav', encodeWavPcm16(pcm, 48000));
```

## API

| Export | Module | Description |
| --- | --- | --- |
| `mountHeadbopStage(canvas, options?)` | `.` | Mounts an interactive Canvas 2D stage with phase-locked Web Audio synthesis and returns `{ play, pause, togglePlay, seek, setStyle, setBpm, setTrack, setBackground, setCastCount, setSprites, setStickerBorder, setAccents, setFlip, setMuted, getSamples, getWaveform, getState, destroy }`. |
| `renderHeadbopFrame(canvas, seconds, options?, sprites?)` | `.` | Stateless single-frame Canvas 2D renderer (background, beat-reactive accents, and transformed sprites). |
| `createProceduralSprites(count?, size?)` | `.` | Generates up to 4 zero-asset geometric vector character canvases (`{ cut, sticker }`). |
| `createStickerSprite(source, strokeWidth?, color?)` | `.` | Builds a die-cut sticker outline around any transparent sprite using 24-angle radial alpha dilation. |
| `computeHeadbopPoses(options?, castCount?, seconds?)` | `.`, `./choreography` | Pure deterministic pose solver for all 11 choreography styles (`classic`, `four`, `squad`, `battle`, `echo`, `pet`, `character`, `serious`, `wrong`, `guest`, `freeze`). |
| `sampleChoreographyTimeline(options?, castCount?, sampling?)` | `.`, `./choreography` | Samples an entire loop at a fixed frame rate for offline rendering or keyframe export. |
| `synthesizeBeatLoop(options?)` | `.`, `./synth` | Synthesizes a deterministic mono `Float32Array` PCM beat loop for any choreography arrangement or backing track (`pocket-pop`, `bass-taxi`, `sugar-rush`). |
| `createSynthEnsemble(sampleRate?, bpm?, duration?)` | `.`, `./synth` | Low-level beat-scheduled procedural synth primitives (`kick`, `hat`, `snare`, `wood`, `bass`, `note`, `glide`, `sweep`, `splash`, `rest`, `finish`). |
| `computeWaveformPeaks(samples, buckets?)` | `.`, `./synth` | Downsamples a PCM buffer into peak amplitudes for oscilloscope/timeline visualizations. |
| `encodeWavPcm16(samples, sampleRate?)` | `.`, `./synth` | Encodes mono `Float32Array` samples into a standard 16-bit RIFF/WAVE `Uint8Array`. |

Full TypeScript declarations live in [`src/index.d.ts`](src/index.d.ts), [`src/choreography.d.ts`](src/choreography.d.ts), and [`src/synth.d.ts`](src/synth.d.ts).

## Development & Tests

```bash
npm test
```

Runs the built-in Node.js test runner (`node --test`) across Node 20, 22, and 24 in CI with zero external dependencies, verifying pose bounds across all 11 styles, comedy timing invariants, synthesizer determinism, silence/drop envelopes, WAV encoding headers, and `docs/lib` bundle parity.

## Scope & Independence

`canvas-headbop` is a standalone MIT-licensed choreography math, Canvas 2D rendering, and procedural audio library. It contains no external images, audio files, segmentation models, video muxers, user data, or backend services.

## License

[MIT](LICENSE)
