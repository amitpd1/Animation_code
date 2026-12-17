/* =============================================================================
   music.mjs — Peppy South Indian Folk-Carnatic 6/8 Cooking Soundtrack
   -----------------------------------------------------------------------------
   100% open-source, deterministic procedural audio synthesis in pure Node.js
   (zero external closed-source libraries, zero copyright/licensing issues).

   Unmistakably South Indian festive kitchen groove:
     - Rhythm: Infectious 6/8 South Indian Tisra-Nadai / Kuthu bounce (128 BPM dotted-quarter feel)
     - Raga:   Carnatic Raga Kalyani (D - E - F# - G# - A - B - C# - D) with
               expressive Prati-Madhyamam (G#) & Carnatic kampita gamaka ornaments
               (zero East Asian pentatonic sound!)
     - Lead:   Warm, joyful South Indian Nadaswaram (formant-filtered double-reed)
               alternating with bright Carnatic Mandolin / Veena rhythmic riffs
     - Drums:  Thavil (booming bass + crisp stick rim-crack), tuned Mridangam,
               Ghatam clay-pot pops & Ilathalam brass cymbals
     - Drone:  Warm Tambura Sa-Pa-Sa (D2 + A2 + D3)

   Usage:
     node music.mjs                              -> assets/audio/cooking_theme.wav
     node music.mjs --out=assets/audio/custom.wav --dur=36
   ========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SR = 44100;
const TAU = Math.PI * 2;

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/);
    return m ? [m[1], m[2] ?? true] : [a, true];
  })
);

const OUT_PATH = path.resolve(ROOT, args.out && args.out !== true ? args.out : 'assets/audio/cooking_theme.wav');
/* 6/8 South Indian Tisra Nadai: 1 bar = 6 eighth-notes (2 dotted-quarter pulses)
   At 116 dotted-quarter BPM -> eighth-note = 60 / (116 * 3) = 0.1724s, 1 bar = 1.034s */
const PULSE_BPM = Number(args.bpm || 114);
const EIGHTH = 60 / (PULSE_BPM * 3);
const BAR_DUR = EIGHTH * 6;
const DUR = Number(args.dur || 36.0);
const N = Math.ceil(DUR * SR);

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function m2f(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/* Carnatic Raga Kalyani (D tonic: Sa=D, Ri2=E, Ga3=F#, Ma2=G#, Pa=A, Da2=B, Ni3=C#, Sa=D)
   The raised Prati Madhyamam (G#) + Ni3 (C#) + kampita gamaka is pure South Indian joy! */
const NOTE = {
  D2: 38, A2: 45,
  D3: 50, E3: 52, Fs3: 54, Gs3: 56, A3: 57, B3: 59, Cs4: 61,
  D4: 62, E4: 64, Fs4: 66, Gs4: 68, A4: 69, B4: 71, Cs5: 73,
  D5: 74, E5: 76, Fs5: 78, Gs5: 80, A5: 81, B5: 83, Cs6: 85, D6: 86,
};

const L = new Float64Array(N);
const R = new Float64Array(N);

function addStereo(startSec, monoBuf, gain, pan = 0) {
  const idx0 = Math.floor(startSec * SR);
  const gl = gain * Math.cos((pan + 1) * Math.PI * 0.25);
  const gr = gain * Math.sin((pan + 1) * Math.PI * 0.25);
  const len = monoBuf.length;
  for (let i = 0; i < len; i++) {
    const idx = idx0 + i;
    if (idx >= 0 && idx < N) {
      L[idx] += monoBuf[i] * gl;
      R[idx] += monoBuf[i] * gr;
    }
  }
}

/* Simple 2-pole resonant biquad bandpass/peak filter for authentic acoustic formants */
function applyBiquad(buf, type, freq, Q) {
  const w0 = (TAU * freq) / SR;
  const alpha = Math.sin(w0) / (2 * Q);
  const cosw = Math.cos(w0);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'bp') {
    b0 = alpha; b1 = 0; b2 = -alpha;
    a0 = 1 + alpha; a1 = -2 * cosw; a2 = 1 - alpha;
  } else {
    /* lowpass */
    b0 = (1 - cosw) / 2; b1 = 1 - cosw; b2 = (1 - cosw) / 2;
    a0 = 1 + alpha; a1 = -2 * cosw; a2 = 1 - alpha;
  }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const out = new Float64Array(buf.length);
  for (let i = 0; i < buf.length; i++) {
    const x0 = buf[i];
    const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x0; y2 = y1; y1 = y0;
    out[i] = y0;
  }
  return out;
}

/* --------------------- 1. Warm Festive South Indian Nadaswaram (Double-Reed) */
function synthNadaswaram(freqStart, freqEnd, durSec, vel = 0.72, gamakaSemi = 0.35) {
  const len = Math.floor(durSec * SR);
  const raw = new Float64Array(len);
  let phase = 0;
  const glideDur = Math.min(0.065, durSec * 0.28);

  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const u = t / durSec;

    /* Carnatic jaru slide into the target note + authentic kampita gamaka oscillation */
    const g = Math.min(1, t / glideDur);
    const sg = g * g * (3 - 2 * g);
    const baseF = freqStart + (freqEnd - freqStart) * sg;
    const gamEnv = Math.min(1, Math.max(0, (t - 0.04) / 0.10)) * (1 - u * 0.25);
    const semiShift = Math.sin(TAU * 6.4 * t) * gamakaSemi * gamEnv;
    const f = baseF * Math.pow(2, semiShift / 12);

    phase += (TAU * f) / SR;

    /* Double-reed harmonic stack (warm nasal reed character, band-limited so never harsh) */
    let s = 0;
    const weights = [0.65, 0.52, 0.44, 0.30, 0.22, 0.14, 0.08, 0.04];
    for (let h = 0; h < weights.length; h++) {
      if (f * (h + 1) < SR * 0.38) {
        s += Math.sin(phase * (h + 1)) * weights[h];
      }
    }

    const atk = Math.min(1, t / 0.025);
    const rel = Math.min(1, (durSec - t) / Math.min(0.065, durSec * 0.28));
    raw[i] = s * atk * rel * vel;
  }

  /* Sculpt through authentic warm Nadaswaram wooden-bore formants (880 Hz + 1850 Hz) + warm LP */
  const f1 = applyBiquad(raw, 'bp', 880, 1.8);
  const f2 = applyBiquad(raw, 'bp', 1850, 2.2);
  const body = applyBiquad(raw, 'lp', 2400, 0.75);
  const out = new Float64Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = body[i] * 0.42 + f1[i] * 0.75 + f2[i] * 0.36;
  }
  return out;
}

/* --------------------- 2. South Indian Carnatic Mandolin / Veena Riff Pluck */
function synthMandolin(freq, durSec, brightness = 0.68, seed = 1) {
  const len = Math.floor(durSec * SR);
  const out = new Float64Array(len);
  const delayLen = Math.max(8, Math.round(SR / freq));
  const ring = new Float64Array(delayLen);
  const rng = makeRng(seed);

  let prev = 0;
  for (let i = 0; i < delayLen; i++) {
    const w = rng() * 2 - 1;
    prev = prev * 0.40 + w * 0.60;
    ring[i] = prev * 0.70 + Math.sin((i / delayLen) * TAU) * 0.30;
  }
  let ptr = 0, lp = 0;
  const damp = 0.992 - (1 - brightness) * 0.005;
  const alpha = 0.34 + brightness * 0.36;
  for (let i = 0; i < len; i++) {
    const nxt = (ptr + 1) % delayLen;
    lp = lp + alpha * (0.5 * (ring[ptr] + ring[nxt]) - lp);
    ring[ptr] = lp * damp;
    ptr = nxt;
    const atk = i < 36 ? i / 36 : 1;
    const rel = i > len - 900 ? Math.max(0, (len - i) / 900) : 1;
    out[i] = ring[ptr] * atk * rel;
  }
  return out;
}

/* --------------------- 3. South Indian Thavil, Mridangam, Ghatam & Ilathalam */

/** Thavil Left-Hand Bass ("DHUM" — booming South Indian folk/temple drum) */
function synthThavilBass(vel = 0.95, pitchLift = 1.0) {
  const dur = 0.32;
  const len = Math.floor(dur * SR);
  const out = new Float64Array(len);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const f = (73.42 * pitchLift) + 68 * Math.exp(-t * 22);
    phase += (TAU * f) / SR;
    const body = Math.sin(phase) * 0.86 + Math.sin(phase * 2.02) * 0.22;
    const thump = Math.sin(TAU * 165 * t) * Math.exp(-t * 55) * 0.35;
    const env = Math.exp(-t * 9.5) * Math.min(1, t / 0.003);
    out[i] = (body * env + thump) * vel;
  }
  return out;
}

/** Thavil Right-Hand Stick Crack ("KAA / TAA" — crisp snappy South Indian kuthu accent!) */
function synthThavilStick(vel = 0.82, seed = 41) {
  const dur = 0.13;
  const len = Math.floor(dur * SR);
  const out = new Float64Array(len);
  const rng = makeRng(seed);
  const f0 = m2f(NOTE.D4);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const rim =
      Math.sin(TAU * f0 * t) * 0.50 +
      Math.sin(TAU * f0 * 1.50 * t) * 0.32 +
      Math.sin(TAU * f0 * 2.12 * t) * 0.18;
    const crack = (rng() * 2 - 1) * Math.exp(-t * 130) * 0.55;
    const env = Math.exp(-t * 24) * Math.min(1, t / 0.0012);
    out[i] = (rim * env + crack) * vel;
  }
  return out;
}

/** Tuned Mridangam "Dhin / Nam" melodic percussion stroke */
function synthMridangam(freq = m2f(NOTE.D4), vel = 0.72, seed = 67) {
  const dur = 0.20;
  const len = Math.floor(dur * SR);
  const out = new Float64Array(len);
  const rng = makeRng(seed);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const tone =
      Math.sin(TAU * freq * t) * 0.62 +
      Math.sin(TAU * freq * 1.50 * t) * 0.28 +
      Math.sin(TAU * freq * 2.02 * t) * 0.14;
    const slap = (rng() * 2 - 1) * Math.exp(-t * 180) * 0.28;
    out[i] = (tone * Math.exp(-t * 15) + slap) * Math.min(1, t / 0.002) * vel;
  }
  return out;
}

/** Ghatam clay-pot hollow pop */
function synthGhatam(vel = 0.48, hi = false, seed = 88) {
  const dur = 0.12;
  const len = Math.floor(dur * SR);
  const out = new Float64Array(len);
  const rng = makeRng(seed);
  const f0 = hi ? 320 : 204;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const pot = Math.sin(TAU * f0 * t) * Math.exp(-t * 28)
      + Math.sin(TAU * (f0 * 2.35) * t) * 0.30 * Math.exp(-t * 52);
    const tap = (rng() * 2 - 1) * Math.exp(-t * 250) * 0.36;
    out[i] = (pot * 0.84 + tap) * Math.min(1, t / 0.0015) * vel;
  }
  return out;
}

/** Ilathalam / Talam (South Indian brass temple cymbals) */
function synthIlathalam(vel = 0.18, open = false) {
  const dur = open ? 0.32 : 0.095;
  const len = Math.floor(dur * SR);
  const out = new Float64Array(len);
  const freqs = [2950, 4410, 6280, 8450];
  const amps = [0.44, 0.30, 0.18, 0.08];
  const dec = open ? 10 : 36;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    let s = 0;
    for (let k = 0; k < freqs.length; k++) s += Math.sin(TAU * freqs[k] * t) * amps[k];
    out[i] = s * Math.exp(-t * dec) * Math.min(1, t / 0.001) * vel;
  }
  return out;
}

/* --------------------- 4. Warm Tambura Sa-Pa-Sa Drone */
function addTambura() {
  const freqs = [m2f(NOTE.D2), m2f(NOTE.A2), m2f(NOTE.D3)];
  const gains = [0.048, 0.036, 0.026];
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.5) * Math.min(1, (DUR - t) / 1.6);
    const breath = 0.84 + 0.16 * Math.sin(TAU * 0.25 * t);
    let sL = 0, sR = 0;
    for (let k = 0; k < freqs.length; k++) {
      const f = freqs[k];
      const w = (Math.sin(TAU * f * t) * 0.75 + Math.sin(TAU * f * 2 * t) * 0.25) * gains[k];
      sL += w * (k % 2 === 0 ? 1.05 : 0.94);
      sR += w * (k % 2 === 0 ? 0.94 : 1.05);
    }
    L[i] += sL * breath * env;
    R[i] += sR * breath * env;
  }
}

/* --------------------- 5. Infectious 6/8 South Indian Folk-Carnatic Groove */
addTambura();

const totalBars = Math.ceil(DUR / BAR_DUR);
const rng = makeRng(108);

/* 4-bar South Indian 6/8 Carnatic Mandolin / Bass chord bounce in Raga Kalyani
   (Dmaj -> E/D Lydian lift with G#! -> F#m7/A -> A7/D turnaround!) */
const MANDOLIN_BARS = [
  [NOTE.D3, NOTE.A3, NOTE.Fs4, NOTE.D4, NOTE.A3, NOTE.Fs4],
  [NOTE.E3, NOTE.B3, NOTE.Gs4, NOTE.E4, NOTE.B3, NOTE.Gs4],  /* Sparkling Prati-Madhyamam G# lift! */
  [NOTE.D3, NOTE.A3, NOTE.Fs4, NOTE.Cs5, NOTE.A4, NOTE.Fs4],
  [NOTE.A2, NOTE.E3, NOTE.Cs4, NOTE.A3, NOTE.Gs4, NOTE.E4],
];

for (let bar = 0; bar < totalBars; bar++) {
  const b0 = bar * BAR_DUR;
  const chords = MANDOLIN_BARS[bar % MANDOLIN_BARS.length];

  /* 1. Bouncy 6/8 Carnatic Mandolin comping (1-2-3, 4-5-6 lilt!) */
  for (let e = 0; e < 6; e++) {
    const t = b0 + e * EIGHTH + (rng() - 0.5) * 0.004;
    if (t >= DUR - 0.3) break;
    const isStrong = e === 0 || e === 3;
    const v = (isStrong ? 0.26 : 0.17) * (0.94 + rng() * 0.12);
    const p = synthMandolin(m2f(chords[e]), isStrong ? 0.85 : 0.52, isStrong ? 0.72 : 0.62, 100 + bar * 11 + e);
    addStereo(t, p, v, e % 2 === 0 ? -0.32 : 0.32);
  }

  /* 2. Classic South Indian 6/8 Thavil + Mridangam + Ghatam + Ilathalam groove!
        6/8 feel:  1     2     3   |  4     5     6
                   DHUM  -     ta  |  KAA   dhum  ka   (infectious South Indian bounce!) */
  const energy = bar === 0 ? 0.88 : 1.0;

  /* Thavil booming bass on 1, 4.5 (pickup!), and 5 */
  const thavilBassHits = [
    [0.0, 0.48, 1.00],
    [2.5, 0.24, 1.08],
    [4.0, 0.38, 0.96],
  ];
  for (const [e, v, lift] of thavilBassHits) {
    const t = b0 + e * EIGHTH;
    if (t < DUR - 0.3) addStereo(t, synthThavilBass(v * energy, lift), 1.0, -0.10);
  }

  /* Thavil snappy stick cracks on 2, 3, 4, 6 (gives that crisp peppy Kuthu snap!) */
  const stickHits = [
    [1.0, 0.18],
    [2.0, 0.28],
    [3.0, 0.42],
    [5.0, 0.30],
  ];
  for (let j = 0; j < stickHits.length; j++) {
    const [e, v] = stickHits[j];
    const t = b0 + e * EIGHTH;
    if (t < DUR - 0.25) addStereo(t, synthThavilStick(v * energy, 200 + bar * 13 + j), 1.0, 0.22);
  }

  /* Tuned Mridangam weaving melodic accents on 1, 3, 4, 5.5 */
  const mridHits = [[0.0, 0.28], [2.0, 0.22], [3.0, 0.30], [5.0, 0.24]];
  for (let j = 0; j < mridHits.length; j++) {
    const [e, v] = mridHits[j];
    const t = b0 + e * EIGHTH;
    if (t < DUR - 0.25) addStereo(t, synthMridangam(m2f(NOTE.D4), v * energy, 400 + bar * 7 + j), 1.0, -0.22);
  }

  /* Ghatam clay-pot playful syncopation + energetic 4-bar South Indian Korvai fill */
  if (bar % 4 === 3) {
    const korvai = [3.0, 3.5, 4.0, 4.5, 5.0, 5.5];
    for (let k = 0; k < korvai.length; k++) {
      const t = b0 + korvai[k] * EIGHTH;
      if (t < DUR - 0.2) addStereo(t, synthGhatam(0.32, k % 2 === 1, 900 + bar * 9 + k), 1.0, 0.28);
    }
  } else {
    const gh = [[1.5, 0.24, true], [4.5, 0.26, false]];
    for (let k = 0; k < gh.length; k++) {
      const [e, v, hi] = gh[k];
      const t = b0 + e * EIGHTH;
      if (t < DUR - 0.2) addStereo(t, synthGhatam(v * energy, hi, 600 + bar * 5 + k), 1.0, 0.26);
    }
  }

  /* Ilathalam temple cymbals on the strong 6/8 pulses (beats 1 and 4) */
  if (b0 < DUR - 0.3) addStereo(b0, synthIlathalam(0.18 * energy, true), 1.0, 0.36);
  if (b0 + 3 * EIGHTH < DUR - 0.3) addStereo(b0 + 3 * EIGHTH, synthIlathalam(0.14 * energy, false), 1.0, -0.34);
}

/* --------------------- 6. Joyful South Indian Nadaswaram Lead in Raga Kalyani
   [startEighth, durEighths, fromMidi, toMidi, vel, gamakaSemi]
   Notice the signature Raga Kalyani phrases: Ga3-Ma2-Pa (F#-G#-A), Ma2-Da2-Ni3-Sa (G#-B-C#-D)! */
const NADASWARAM_MELODY = [
  /* Phrase 1 (Bars 2..5 — iconic sunny Raga Kalyani opening with G# & C#!) */
  [12, 1.0, NOTE.Fs4, NOTE.Gs4, 0.26, 0.30],
  [13, 1.0, NOTE.Gs4, NOTE.A4,  0.28, 0.35],
  [14, 1.0, NOTE.A4,  NOTE.B4,  0.27, 0.30],
  [15, 2.0, NOTE.B4,  NOTE.Cs5, 0.30, 0.42],
  [17, 1.0, NOTE.Cs5, NOTE.D5,  0.30, 0.35],

  [18, 1.5, NOTE.D5,  NOTE.Cs5, 0.28, 0.35],
  [19.5, 1.5, NOTE.Cs5, NOTE.B4, 0.27, 0.35],
  [21, 1.5, NOTE.B4,  NOTE.A4,  0.28, 0.35],
  [22.5, 1.5, NOTE.A4, NOTE.Gs4, 0.29, 0.42], /* That unmistakable South Indian Ma2 bend! */
  [24, 3.0, NOTE.Gs4, NOTE.Fs4, 0.28, 0.38],

  /* Phrase 2 (Bars 5..8 — peppy dancing 6/8 motif) */
  [30, 1.0, NOTE.D4,  NOTE.E4,  0.25, 0.25],
  [31, 1.0, NOTE.E4,  NOTE.Fs4, 0.27, 0.30],
  [32, 1.0, NOTE.Fs4, NOTE.Gs4, 0.28, 0.35],
  [33, 1.5, NOTE.Gs4, NOTE.A4,  0.30, 0.38],
  [34.5, 1.5, NOTE.A4, NOTE.Fs4, 0.27, 0.30],

  [36, 1.0, NOTE.Gs4, NOTE.A4,  0.28, 0.35],
  [37, 1.0, NOTE.A4,  NOTE.B4,  0.29, 0.35],
  [38, 1.0, NOTE.B4,  NOTE.Cs5, 0.30, 0.40],
  [39, 3.0, NOTE.Cs5, NOTE.D5,  0.32, 0.45],

  /* Phrase 3 (Bars 9..13 — energetic sizzling tadka celebration!) */
  [54, 1.0, NOTE.A4,  NOTE.B4,  0.28, 0.35],
  [55, 1.0, NOTE.B4,  NOTE.Cs5, 0.29, 0.35],
  [56, 1.0, NOTE.Cs5, NOTE.D5,  0.31, 0.35],
  [57, 1.5, NOTE.D5,  NOTE.E5,  0.32, 0.42],
  [58.5, 1.5, NOTE.E5, NOTE.D5, 0.29, 0.35],

  [60, 1.0, NOTE.Cs5, NOTE.D5,  0.30, 0.35],
  [61, 1.0, NOTE.D5,  NOTE.Cs5, 0.28, 0.35],
  [62, 1.0, NOTE.Cs5, NOTE.B4,  0.28, 0.35],
  [63, 1.5, NOTE.B4,  NOTE.A4,  0.29, 0.38],
  [64.5, 1.5, NOTE.A4, NOTE.Gs4, 0.30, 0.42],
  [66, 3.0, NOTE.Gs4, NOTE.A4,  0.31, 0.40],

  /* Phrase 4 (Bars 14..18 — brisk joyous Carnatic cascading finish!) */
  [84, 1.0, NOTE.Fs4, NOTE.Gs4, 0.28, 0.35],
  [85, 1.0, NOTE.Gs4, NOTE.A4,  0.29, 0.35],
  [86, 1.0, NOTE.A4,  NOTE.Cs5, 0.30, 0.35],
  [87, 1.5, NOTE.Cs5, NOTE.D5,  0.32, 0.40],
  [88.5, 1.5, NOTE.D5, NOTE.Fs5, 0.33, 0.42],

  [90, 1.0, NOTE.Fs5, NOTE.E5,  0.31, 0.38],
  [91, 1.0, NOTE.E5,  NOTE.D5,  0.30, 0.35],
  [92, 1.0, NOTE.D5,  NOTE.Cs5, 0.29, 0.35],
  [93, 1.5, NOTE.Cs5, NOTE.B4,  0.29, 0.38],
  [94.5, 1.5, NOTE.B4, NOTE.A4, 0.29, 0.38],
  [96, 3.0, NOTE.A4,  NOTE.D5,  0.32, 0.45],

  /* Phrase 5 (Bars 20..26 — grand festive South Indian serve cadence) */
  [120, 1.0, NOTE.D5,  NOTE.E5,  0.30, 0.35],
  [121, 1.0, NOTE.E5,  NOTE.Fs5, 0.31, 0.35],
  [122, 1.0, NOTE.Fs5, NOTE.Gs5, 0.32, 0.42],
  [123, 2.0, NOTE.Gs5, NOTE.A5,  0.33, 0.45],
  [125, 1.0, NOTE.A5,  NOTE.Fs5, 0.30, 0.35],
  [126, 1.5, NOTE.Fs5, NOTE.E5,  0.29, 0.35],
  [127.5, 1.5, NOTE.E5, NOTE.Cs5, 0.29, 0.38],
  [129, 4.5, NOTE.Cs5, NOTE.D5,  0.33, 0.42],
];

for (let i = 0; i < NADASWARAM_MELODY.length; i++) {
  const [se, de, m0, m1, vel, gam] = NADASWARAM_MELODY[i];
  const t = se * EIGHTH;
  if (t >= DUR - 0.5) continue;
  const note = synthNadaswaram(m2f(m0), m2f(m1), de * EIGHTH, vel, gam);
  addStereo(t, note, 1.0, 0.04);
}

/* --------------------- 7. Warm Studio Room Reverb */
function applyRoomReverb(left, right, wet = 0.18) {
  const combDelaysL = [1087, 1171, 1259, 1327];
  const combDelaysR = [1109, 1193, 1283, 1361];
  const fb = 0.64;
  const damp = 0.44;
  function proc(src, delays) {
    const out = new Float64Array(src.length);
    for (const d of delays) {
      const buf = new Float64Array(d);
      let idx = 0, lp = 0;
      for (let i = 0; i < src.length; i++) {
        const y = buf[idx];
        lp = y * (1 - damp) + lp * damp;
        buf[idx] = src[i] + lp * fb;
        idx = (idx + 1) % d;
        out[i] += y * 0.25;
      }
    }
    return out;
  }
  const revL = proc(left, combDelaysL);
  const revR = proc(right, combDelaysR);
  for (let i = 0; i < left.length; i++) {
    left[i] = left[i] * (1 - wet * 0.30) + revL[i] * wet + revR[i] * (wet * 0.22);
    right[i] = right[i] * (1 - wet * 0.30) + revR[i] * wet + revL[i] * (wet * 0.22);
  }
}

applyRoomReverb(L, R, 0.18);

/* --------------------- 8. Punchy Mastering & 16-bit WAV Write */
let peak = 0;
for (let i = 0; i < N; i++) {
  const a = Math.abs(L[i]), b = Math.abs(R[i]);
  if (a > peak) peak = a;
  if (b > peak) peak = b;
}

const normGain = peak > 0 ? 0.85 / peak : 1.0;
const pcm = Buffer.alloc(N * 4);
for (let i = 0; i < N; i++) {
  const sL = Math.tanh(L[i] * normGain * 1.25) / Math.tanh(1.25);
  const sR = Math.tanh(R[i] * normGain * 1.25) / Math.tanh(1.25);
  pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sL * 32767))), i * 4);
  pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sR * 32767))), i * 4 + 2);
}

function writeWav(filePath, pcmBuf, sampleRate, channels) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuf.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * channels * 2, 28);
  header.writeUInt16LE(channels * 2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuf.length, 40);
  fs.writeFileSync(filePath, Buffer.concat([header, pcmBuf]));
}

writeWav(OUT_PATH, pcm, SR, 2);
console.log(`music  -> ${OUT_PATH} (${DUR.toFixed(1)}s, 6/8 South Indian Raga Kalyani @ ${PULSE_BPM} BPM, 44.1kHz stereo)`);
