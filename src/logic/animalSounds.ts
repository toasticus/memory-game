import type { Animal } from './kingdom';

/**
 * Animal Kingdom's animal calls, worked out sample by sample: a buzzing or hissing source shaped by resonances,
 * the way a throat shapes a voice. Every animal has three versions; CHOSEN holds Zack's picks, which the game plays.
 */
export type Take = 'A' | 'B' | 'C';
export const CHOSEN: Record<Animal, [from: Animal, take: Take]> = {
  mouse: ['mouse', 'A'], snake: ['snake', 'B'], goat: ['goat', 'A'], hippo: ['hippo', 'C'],
  orangutan: ['orangutan', 'B'], giraffe: ['giraffe', 'C'],
  // The zebra borrows the giraffe's soft snort.
  zebra: ['giraffe', 'B'],
};

/** A value over time: points of [seconds, value], joined by straight lines. */
type Curve = [number, number][];
const along = (c: Curve, t: number) => {
  if (t <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) {
    if (t < c[i][0]) {
      const [t0, v0] = c[i - 1], [t1, v1] = c[i];
      return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
    }
  }
  return c[c.length - 1][1];
};

/** A resonance: center (Hz, may move), width (Hz) and loudness. */
interface Formant { hz: number | Curve; width: number; gain: number }

interface Sound {
  /** Seconds from the start of the call. */
  at?: number;
  /** Loudness over the sound's own time; its last point ends the sound. */
  amp: Curve;
  /** Pitch of the voice (Hz). Leave out for breath alone. */
  pitch?: Curve;
  /** 'reed' buzzes like a throat, 'pure' whistles. */
  voice?: 'reed' | 'pure';
  /** Hiss mixed with the voice. */
  breath?: number;
  /** Pitch wobble: rate (Hz) and depth (share of the pitch). */
  vibrato?: [number, number];
  /** Loudness wobble: rate (Hz) and depth (0 to 1). */
  tremolo?: [number, number];
  /** Random unevenness from one voice pulse to the next (0 to 1). */
  rough?: number;
  formants?: Formant[];
}

function render(sounds: Sound[], sr: number): Float32Array {
  const seconds = Math.max(...sounds.map((s) => (s.at ?? 0) + s.amp[s.amp.length - 1][0]));
  const out = new Float32Array(Math.ceil((seconds + 0.03) * sr));
  for (const s of sounds) {
    const from = Math.floor((s.at ?? 0) * sr), n = Math.floor(s.amp[s.amp.length - 1][0] * sr);
    const state = (s.formants ?? []).map(() => [0, 0, 0, 0]);
    let phase = 0, pulse = 1, skew = 1, lowNoise = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let x = 0;
      if (s.pitch) {
        const hz = along(s.pitch, t) * skew * (1 + (s.vibrato ? s.vibrato[1] * Math.sin(2 * Math.PI * s.vibrato[0] * t) : 0));
        phase += hz / sr;
        if (phase >= 1) {
          phase -= 1;
          pulse = 1 - (s.rough ?? 0) * Math.random();
          skew = 1 + (s.rough ?? 0) * 0.12 * (Math.random() - 0.5);
        }
        // The reed opens slowly and snaps shut, which is what gives a voice its buzz.
        x = s.voice === 'pure'
          ? Math.sin(2 * Math.PI * phase) + 0.18 * Math.sin(4 * Math.PI * phase)
          : pulse * (phase < 0.6 ? Math.sin((Math.PI * phase) / 1.2) ** 2 : Math.max(0, 1 - (phase - 0.6) * 14)) - 0.33;
      }
      if (s.breath) {
        const white = Math.random() * 2 - 1;
        lowNoise += 0.5 * (white - lowNoise);
        x += s.breath * (s.formants ? white : lowNoise);
      }
      if (s.formants) {
        let y = 0;
        s.formants.forEach((f, k) => {
          // A band-pass filter whose center may move.
          const w = (2 * Math.PI * Math.min(typeof f.hz === 'number' ? f.hz : along(f.hz, t), sr * 0.45)) / sr;
          const a = Math.sin(w) / (2 * ((w * sr) / (2 * Math.PI) / f.width));
          const z = state[k];
          const v = (a * (x - z[1]) + 2 * Math.cos(w) * z[2] - (1 - a) * z[3]) / (1 + a);
          z[1] = z[0]; z[0] = x; z[3] = z[2]; z[2] = v;
          y += f.gain * v;
        });
        x = y;
      }
      const wobble = s.tremolo ? 1 - s.tremolo[1] * (0.5 + 0.5 * Math.sin(2 * Math.PI * s.tremolo[0] * t)) : 1;
      out[from + i] += x * along(s.amp, t) * wobble;
    }
  }
  return out;
}

const F = (...xs: [number | Curve, number, number][]): Formant[] => xs.map(([hz, width, gain]) => ({ hz, width, gain }));
/** Quick start, steady middle, quick end. */
const held = (seconds: number, peak = 1, attack = 0.02, release = 0.06): Curve => [[0, 0], [attack, peak], [seconds - release, peak * 0.85], [seconds, 0]];
/** A sharp hit that dies away. */
const hit = (seconds: number, peak = 1): Curve => [[0, 0], [0.002, peak], [seconds * 0.35, peak * 0.3], [seconds, 0]];

const squeak = (at: number, seconds: number, from: number, top: number, end: number, peak = 1): Sound => ({
  at, amp: held(seconds, peak, 0.008, seconds * 0.4), voice: 'pure', breath: 0.05, vibrato: [38, 0.02],
  pitch: [[0, from], [seconds * 0.4, top], [seconds, end]],
});
/** A throat saying "eh". */
const BLEAT = (up = 1) => F([[[0, 350 * up], [0.07, 720 * up]], 130, 1], [1750 * up, 200, 0.8], [2700 * up, 260, 0.55], [3600 * up, 350, 0.25]);
const OOH = (open: Curve) => F([open, 110, 1], [open.map(([t, v]) => [t, v * 2.1] as [number, number]), 160, 0.5], [2500, 300, 0.12]);
const HUFF = F([330, 130, 1], [720, 180, 0.8], [1500, 300, 0.35], [2400, 400, 0.15]);
const hoof = (at: number, hz: number, peak: number): Sound[] => [
  { at, amp: hit(0.07, peak), breath: 1, formants: F([hz, 130, 1.6], [hz * 2.3, 300, 0.7]) },
  { at, amp: hit(0.05, peak * 0.5), voice: 'pure', pitch: [[0, hz], [0.05, hz * 0.8]] },
];

export const CALLS: Record<Animal, Record<Take, { name: string; sounds: () => Sound[] }>> = {
  mouse: {
    A: { name: 'one squeak', sounds: () => [squeak(0, 0.15, 2300, 3300, 2500)] },
    B: { name: 'two squeaks', sounds: () => [squeak(0, 0.09, 2500, 3300, 2900, 0.8), squeak(0.13, 0.14, 2700, 3900, 2600)] },
    C: { name: 'fast chitter', sounds: () => [0, 1, 2, 3, 4].map((k) => squeak(k * 0.068, 0.045, 3400 - k * 130, 3700 - k * 130, 2800 - k * 130, 1 - k * 0.12)) },
  },
  snake: {
    A: { name: 'long hiss', sounds: () => [{ amp: [[0, 0], [0.07, 1], [0.3, 0.8], [0.6, 0]], breath: 1, formants: F([5200, 2600, 1], [7800, 3000, 0.8], [3000, 900, 0.2]) }] },
    B: { name: 'rattle', sounds: () => Array.from({ length: 15 }, (_, k): Sound => ({ at: k * 0.036, amp: hit(0.03, Math.sin((Math.PI * (k + 1.5)) / 17)), breath: 1, formants: F([4300, 1200, 1], [6900, 1600, 0.7]) })) },
    C: { name: 'flick, flick, hiss', sounds: () => [
      ...[0, 0.1].map((at): Sound => ({ at, amp: hit(0.05, 0.8), breath: 1, formants: F([3600, 1200, 1], [6000, 2000, 0.6]) })),
      { at: 0.2, amp: [[0, 0], [0.03, 1], [0.12, 0.7], [0.34, 0]], breath: 1, formants: F([[[0, 6800], [0.34, 4800]], 2600, 1], [8200, 3000, 0.6]) },
    ] },
  },
  goat: {
    A: { name: 'bleat', sounds: () => [{ amp: held(0.62, 1, 0.03, 0.14), pitch: [[0, 300], [0.08, 345], [0.62, 290]], tremolo: [9.5, 0.75], vibrato: [9.5, 0.035], rough: 0.25, breath: 0.08, formants: BLEAT() }] },
    B: { name: 'baby goat', sounds: () => [{ amp: held(0.42, 1, 0.02, 0.1), pitch: [[0, 500], [0.1, 610], [0.42, 510]], tremolo: [12, 0.6], vibrato: [12, 0.04], rough: 0.15, breath: 0.06, formants: BLEAT(1.25) }] },
    C: { name: 'grumpy old goat', sounds: () => [{ amp: held(0.55, 1, 0.05, 0.1), pitch: [[0, 185], [0.1, 215], [0.55, 165]], tremolo: [7.5, 0.7], vibrato: [7.5, 0.03], rough: 0.6, breath: 0.15, formants: BLEAT(0.85) }] },
  },
  hippo: {
    A: { name: 'deep grunt', sounds: () => [{ amp: held(0.45, 1, 0.03, 0.2), pitch: [[0, 85], [0.1, 100], [0.45, 62]], rough: 0.6, breath: 0.15, formants: HUFF }] },
    B: { name: 'laughing grunts', sounds: () => [0, 0.19, 0.36].map((at, k): Sound => ({ at, amp: held(0.15, 1 - k * 0.15, 0.015, 0.07), pitch: [[0, 125 - k * 12], [0.15, 88 - k * 10]], rough: 0.45, breath: 0.2, formants: HUFF })) },
    C: { name: 'snort and bubbles', sounds: () => [
      { amp: [[0, 0], [0.03, 1], [0.12, 0.6], [0.24, 0]], breath: 1.2, tremolo: [32, 0.6], formants: F([480, 300, 1], [1200, 500, 0.6]) },
      // Three bubbles rise through the snort.
      ...[[0.02, 300, 640], [0.11, 437, 851], [0.2, 384, 802]].map(([at, from, to]): Sound => ({ at, amp: hit(0.09, 0.5), voice: 'pure', pitch: [[0, from], [0.085, to]] })),
    ] },
  },
  orangutan: {
    A: { name: 'rising hoot', sounds: () => [{ amp: held(0.46, 1, 0.06, 0.14), pitch: [[0, 210], [0.28, 400], [0.46, 330]], rough: 0.1, breath: 0.06, formants: OOH([[0, 330], [0.3, 520], [0.46, 420]]) }] },
    B: { name: 'ooh ooh ah', sounds: () => [
      { amp: held(0.12, 0.75, 0.02, 0.05), pitch: [[0, 270], [0.12, 310]], breath: 0.08, formants: OOH([[0, 350], [0.12, 430]]) },
      { at: 0.18, amp: held(0.12, 0.85, 0.02, 0.05), pitch: [[0, 300], [0.12, 345]], breath: 0.08, formants: OOH([[0, 360], [0.12, 450]]) },
      { at: 0.36, amp: held(0.26, 1, 0.02, 0.12), pitch: [[0, 400], [0.08, 480], [0.26, 330]], rough: 0.3, breath: 0.12, formants: F([850, 150, 1], [1350, 180, 0.8], [2700, 300, 0.3]) },
    ] },
    C: { name: 'kiss squeak', sounds: () => [
      { amp: [[0, 0], [0.05, 0.6], [0.15, 1], [0.17, 0]], voice: 'pure', breath: 0.5, pitch: [[0, 950], [0.17, 2300]], formants: F([[[0, 1000], [0.17, 2300]], 500, 1]) },
      { at: 0.172, amp: hit(0.05, 1.3), breath: 1, formants: F([1300, 500, 1.3], [2600, 900, 0.7]) },
    ] },
  },
  giraffe: {
    A: { name: 'low hum', sounds: () => [{ amp: held(0.62, 1, 0.1, 0.2), pitch: [[0, 120], [0.3, 140], [0.62, 112]], vibrato: [5, 0.02], rough: 0.08, formants: F([260, 100, 1], [520, 140, 0.6], [900, 200, 0.2]) }] },
    B: { name: 'soft snort', sounds: () => [{ amp: [[0, 0], [0.025, 1], [0.12, 0.55], [0.36, 0]], breath: 1, tremolo: [27, 0.65], formants: F([[[0, 1100], [0.36, 650]], 500, 1], [2300, 900, 0.4]) }] },
    C: { name: 'munching leaves', sounds: () => [0, 0.21, 0.42].flatMap((at, k) => [0, 0.022, 0.05, 0.075].map((d, j): Sound => ({
      at: at + d, amp: hit(0.05, (1 - j * 0.18) * (1 - k * 0.12)), breath: 1, formants: F([1500 + ((j * 700 + k * 300) % 1100), 700, 1], [3900, 1500, 0.55]),
    }))) },
  },
  zebra: {
    A: { name: 'yapping bray', sounds: () => [0, 0.21, 0.42].flatMap((at, k): Sound[] => [
      { at, amp: held(0.1, 1 - k * 0.1, 0.012, 0.05), pitch: [[0, 520 - k * 25], [0.04, 700 - k * 30], [0.1, 500 - k * 25]], rough: 0.3, breath: 0.1, formants: F([900, 180, 1], [1600, 220, 0.8], [2900, 350, 0.4]) },
      { at: at + 0.105, amp: held(0.08, 0.4, 0.02, 0.04), breath: 1, pitch: [[0, 250], [0.08, 280]], formants: F([700, 250, 1], [1500, 400, 0.5]) },
    ]) },
    B: { name: 'whinny', sounds: () => [{ amp: held(0.68, 1, 0.03, 0.25), pitch: [[0, 700], [0.09, 1050], [0.68, 480]], vibrato: [13, 0.07], tremolo: [13, 0.5], rough: 0.2, breath: 0.08, formants: F([1000, 260, 1], [1900, 320, 0.8], [3100, 450, 0.45]) }] },
    C: { name: 'galloping hooves', sounds: () => [...hoof(0, 620, 0.8), ...hoof(0.11, 760, 0.7), ...hoof(0.22, 540, 1), ...hoof(0.42, 620, 0.7), ...hoof(0.53, 760, 0.6), ...hoof(0.64, 540, 0.85)] },
  },
};

/** One call as samples, evened out so every call sounds about equally loud. */
export function renderCall(animal: Animal, take: Take, sr: number): Float32Array {
  const d = render(CALLS[animal][take].sounds(), sr);
  // Loudness of the loudest 50 ms, leaving out the low notes that ears and phone speakers mostly miss.
  const win = Math.floor(sr * 0.05), keep = Math.exp((-2 * Math.PI * 400) / sr);
  let sum = 0, loudest = 0, peak = 0, high = 0;
  const power = new Float32Array(d.length);
  for (let i = 1; i < d.length; i++) {
    high = keep * (high + d[i] - d[i - 1]);
    power[i] = high * high;
    sum += power[i] - (i > win ? power[i - win] : 0);
    loudest = Math.max(loudest, sum / win);
    peak = Math.max(peak, Math.abs(d[i]));
  }
  const gain = Math.min(0.2 / Math.sqrt(loudest), 0.85 / peak);
  for (let i = 0; i < d.length; i++) d[i] *= gain;
  return d;
}
