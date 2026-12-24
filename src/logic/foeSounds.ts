import type { Foe } from './journey';

/**
 * The sounds of the zombie, the ghost and the vampire being defeated in Hero's Journey, worked out sample by sample.
 * There are three takes on each to choose from.
 */

const TAU = 2 * Math.PI;
type Draw = (t: number) => number;

/** Adds sounds to a stretch of samples. Times are in seconds. */
class Mix {
  readonly out: Float32Array;
  constructor(readonly rate: number, seconds: number) { this.out = new Float32Array(Math.ceil(rate * seconds)); }
  add(at: number, seconds: number, draw: Draw) {
    const from = Math.floor(at * this.rate), count = Math.min(Math.floor(seconds * this.rate), this.out.length - from);
    for (let i = 0; i < count; i++) this.out[from + i] += draw(i / this.rate);
  }
  /** A tone whose pitch and loudness change over time. `shape` turns a phase from 0 to 1 into a wave. */
  tone(at: number, seconds: number, pitch: Draw, loud: Draw, shape: (phase: number) => number = (p) => Math.sin(TAU * p)) {
    let phase = 0;
    this.add(at, seconds, (t) => { phase += pitch(t) / this.rate; return loud(t) * shape(phase % 1); });
  }
  /** Any source through a resonant filter whose center moves. */
  band(at: number, seconds: number, source: Draw, center: Draw, sharp: number, loud: Draw) {
    let low = 0, mid = 0;
    this.add(at, seconds, (t) => {
      const f = 2 * Math.sin((Math.PI * Math.min(center(t), this.rate / 7)) / this.rate);
      low += f * mid;
      mid += f * (source(t) - low - mid / sharp);
      return loud(t) * mid;
    });
  }
  /** Adds a soft, dark echo, like in a crypt. */
  echo(amount: number, seconds: number) {
    const dry = this.out.slice();
    for (const [delay, share] of [[0.031, 0.8], [0.047, 0.7], [0.071, 0.6], [0.097, 0.5]]) {
      const gap = Math.floor(delay * this.rate), keep = 0.001 ** (delay / seconds), line = new Float32Array(this.out.length);
      let soft = 0;
      for (let i = gap; i < line.length; i++) {
        soft += 0.35 * (dry[i - gap] + line[i - gap] * keep - soft);
        line[i] = soft;
        this.out[i] += amount * share * soft;
      }
    }
  }
}

const noise = () => Math.random() * 2 - 1;
const saw = (p: number) => 2 * p - 1;
/** Rises over `attack` seconds, holds until `hold` and dies away after that. */
const env = (peak: number, attack: number, hold: number, decay: number): Draw =>
  (t) => peak * Math.min(1, t / attack) * (t < hold ? 1 : Math.exp(-(t - hold) / decay));
/** From one value to another over some seconds, in even steps for the ear. */
const slide = (from: number, to: number, seconds: number): Draw => (t) => from * (to / from) ** Math.min(1, t / seconds);
/** A buzz like that of a throat, a little unsteady. */
const throat = (mix: Mix, pitch: Draw, rough: number): Draw => {
  let phase = 0, wobble = 0;
  return (t) => { wobble += 0.002 * (noise() - wobble); phase += (pitch(t) * (1 + rough * 6 * wobble)) / mix.rate; return saw(phase % 1) + 0.15 * noise(); };
};
/** A dull knock, like a body or a bone hitting the floor. */
const thud = (mix: Mix, at: number, pitch: number, loud: number) => {
  mix.tone(at, 0.3, slide(pitch * 1.8, pitch, 0.05), env(loud, 0.002, 0.01, 0.07));
  mix.band(at, 0.08, noise, () => pitch * 6, 1.5, env(loud * 0.7, 0.001, 0.004, 0.014));
};
const bell = (mix: Mix, at: number, pitch: number, loud: number, decay: number) => {
  for (const [h, g] of [[1, 1], [2.76, 0.4], [5.4, 0.15]]) mix.tone(at, decay * 5, () => pitch * h, env(loud * g, 0.002, 0, decay / h ** 0.6));
};
/** The blade cutting through the air. */
const swish = (mix: Mix, at: number, loud: number) =>
  mix.band(at, 0.2, noise, (t) => 900 + 3800 * Math.sin(Math.PI * Math.min(1, t / 0.17)), 3, (t) => loud * Math.sin(Math.PI * Math.min(1, t / 0.18)) ** 2);

/** Speaks a vowel that glides from one set of resonances to another. */
function voice(mix: Mix, at: number, seconds: number, source: () => Draw, from: number[], to: number[], loud: Draw) {
  [1, 0.6, 0.25].forEach((share, n) => mix.band(at, seconds, source(), slide(from[n], to[n], seconds), 7, (t) => share * loud(t)));
}

type Take = { name: string; seconds: number; make: (mix: Mix) => void };
export const TAKES: Record<Foe, Take[]> = {
  zombie: [
    { name: 'Groan and thud', seconds: 1.25, make: (mix) => {
      swish(mix, 0, 0.5);
      const pitch: Draw = (t) => slide(128, 62, 0.62)(t) * (1 + 0.03 * Math.sin(TAU * 6 * t));
      voice(mix, 0.1, 0.7, () => throat(mix, pitch, 1), [620, 1050, 2400], [320, 700, 2200], env(0.34, 0.05, 0.4, 0.09));
      thud(mix, 0.78, 100, 1);
      thud(mix, 0.93, 118, 0.4);
    } },
    { name: 'Slash and squelch', seconds: 0.95, make: (mix) => {
      swish(mix, 0, 0.85);
      for (let n = 0; n < 9; n++) {
        const at = 0.15 + n * 0.032 + Math.random() * 0.012, low = 260 + Math.random() * 260;
        mix.band(at, 0.09, noise, slide(low, low * 2.6, 0.05), 6, env(0.5 - n * 0.035, 0.004, 0.012, 0.015));
        mix.tone(at, 0.07, slide(low * 0.6, low * 1.5, 0.05), env(0.24, 0.004, 0.01, 0.014));
      }
      voice(mix, 0.26, 0.42, () => throat(mix, slide(120, 70, 0.3), 1.4), [560, 950, 2300], [380, 760, 2200], env(0.26, 0.02, 0.16, 0.07));
      thud(mix, 0.56, 95, 0.8);
    } },
    { name: 'Falls to pieces', seconds: 1.35, make: (mix) => {
      swish(mix, 0, 0.6);
      voice(mix, 0.08, 0.3, () => throat(mix, slide(135, 85, 0.26), 1.2), [640, 1100, 2400], [420, 800, 2300], env(0.28, 0.02, 0.13, 0.05));
      let at = 0.33;
      for (let n = 0; n < 9; n++) {
        const pitch = 420 + Math.random() * 620;
        for (const [h, g] of [[1, 1], [2.4, 0.5]]) mix.tone(at, 0.09, () => pitch * h, env((0.42 - n * 0.02) * g, 0.001, 0, 0.012));
        mix.band(at, 0.03, noise, () => 2600, 2, env(0.3, 0.001, 0, 0.003));
        at += 0.045 + n * 0.0095;
      }
      thud(mix, 0.44, 110, 0.7);
    } },
  ],
  ghost: [
    { name: 'Fading wail', seconds: 1.6, make: (mix) => {
      const pitch: Draw = (t) => (t < 0.35 ? slide(330, 690, 0.35)(t) : slide(690, 250, 0.75)(t - 0.35)) * (1 + 0.022 * Math.sin(TAU * 6.5 * t));
      const loud: Draw = (t) => 0.42 * Math.min(1, t / 0.12) * Math.max(0, 1 - t / 1.12) ** 1.1;
      mix.tone(0, 1.15, pitch, loud);
      mix.tone(0, 1.15, (t) => pitch(t) * 2.004, (t) => 0.22 * loud(t));
      mix.band(0, 1.15, noise, (t) => pitch(t) * 2, 9, (t) => 0.3 * loud(t));
      mix.echo(0.5, 0.9);
    } },
    { name: 'Blown out by the spell', seconds: 1.5, make: (mix) => {
      [659, 880, 1109, 1319, 1760].forEach((f, n) => bell(mix, n * 0.055, f, 0.24, 0.16));
      mix.band(0.24, 0.6, noise, slide(2400, 380, 0.5), 1.6, (t) => 0.75 * Math.min(1, t / 0.05) * Math.exp(-t / 0.15));
      mix.tone(0.24, 0.7, (t) => slide(560, 210, 0.6)(t) * (1 + 0.03 * Math.sin(TAU * 8 * t)), env(0.2, 0.04, 0.15, 0.14));
      mix.echo(0.4, 0.7);
    } },
    { name: 'Pops into sparkles', seconds: 1.4, make: (mix) => {
      mix.tone(0, 0.27, (t) => slide(260, 1250, 0.26)(t) * (1 + 0.03 * Math.sin(TAU * 11 * t)), (t) => 0.4 * Math.min(1, t / 0.03) * Math.min(1, (0.27 - t) / 0.01));
      mix.band(0.27, 0.25, noise, slide(1800, 420, 0.12), 1.4, env(0.9, 0.002, 0.015, 0.045));
      mix.tone(0.27, 0.12, slide(420, 130, 0.07), env(0.5, 0.002, 0.01, 0.03));
      [2637, 2093, 2349, 1760, 1976, 1568, 1319].forEach((f, n) => bell(mix, 0.33 + n * 0.062, f, 0.17 * (1 - n * 0.09), 0.1));
      mix.echo(0.3, 0.5);
    } },
  ],
  vampire: [
    { name: 'Hiss and turn to ash', seconds: 1.5, make: (mix) => {
      const loud = env(0.6, 0.03, 0.34, 0.1);
      mix.band(0, 0.75, noise, slide(5200, 3300, 0.5), 3, loud);
      mix.band(0, 0.75, noise, slide(2300, 1500, 0.5), 4, (t) => 0.5 * loud(t));
      voice(mix, 0.02, 0.6, () => throat(mix, slide(210, 95, 0.45), 1.6), [760, 1500, 2700], [480, 1100, 2400], env(0.17, 0.04, 0.3, 0.09));
      for (let n = 0; n < 130; n++) {
        const at = 0.42 + 0.95 * Math.random() ** 1.6, high = 1400 + Math.random() * 3600;
        mix.band(at, 0.02, noise, () => high, 2.5, env(0.42 * (1.4 - at) * Math.random(), 0.001, 0.001, 0.003));
      }
      mix.band(0.4, 0.9, noise, slide(1500, 450, 0.8), 0.8, (t) => 0.2 * Math.min(1, t / 0.1) * Math.exp(-t / 0.25));
    } },
    { name: 'Bursts into bats', seconds: 1.45, make: (mix) => {
      voice(mix, 0, 0.42, () => throat(mix, slide(520, 260, 0.36), 0.8), [900, 1700, 3000], [600, 1300, 2700], env(0.26, 0.015, 0.2, 0.06));
      mix.band(0.26, 0.2, noise, slide(1500, 350, 0.1), 1.3, env(0.8, 0.002, 0.012, 0.04));
      for (const [start, rate, high] of [[0.3, 15, 700], [0.34, 18.5, 950], [0.4, 13, 540]]) {
        mix.band(start, 1.05, noise, () => high, 1.3, (t) => 0.62 * Math.max(0, Math.sin(TAU * rate * t)) ** 3 * Math.exp(-t / 0.33));
      }
      for (let n = 0; n < 7; n++) {
        const high = 3300 + Math.random() * 1500;
        mix.tone(0.36 + n * 0.115 + Math.random() * 0.04, 0.045, slide(high * 1.2, high * 0.85, 0.04), (t) => 0.13 * (1 - n * 0.1) * Math.sin(Math.PI * Math.min(1, t / 0.045)));
      }
    } },
    { name: 'Organ and poof', seconds: 1.5, make: (mix) => {
      const organ = (at: number, seconds: number, notes: number[]) => notes.forEach((f) => [[0.5, 0.5], [1, 1], [2, 0.6], [3, 0.3], [4, 0.25], [6, 0.12]].forEach(([h, g]) =>
        mix.tone(at, seconds + 0.12, () => f * h, (t) => 0.075 * g * Math.min(1, t / 0.012) * (t < seconds ? 1 : Math.max(0, 1 - (t - seconds) / 0.12)))));
      organ(0, 0.17, [220, 261.6, 311.1, 370]);
      organ(0.24, 0.42, [110, 207.7, 246.9, 293.7, 349.2]);
      mix.band(0.68, 0.5, noise, slide(2600, 300, 0.25), 1.2, env(0.95, 0.003, 0.03, 0.08));
      mix.tone(0.68, 0.3, slide(210, 55, 0.12), env(0.6, 0.003, 0.02, 0.06));
      mix.echo(0.4, 0.8);
    } },
  ],
};

/** The takes the game plays. */
export const CHOSEN: Record<Foe, number> = { zombie: 0, ghost: 0, vampire: 0 };

/** One take as samples between -1 and 1, all about equally loud. */
export function renderDefeat(foe: Foe, rate: number, take = CHOSEN[foe]): Float32Array {
  const { seconds, make } = TAKES[foe][take], mix = new Mix(rate, seconds);
  make(mix);
  const { out } = mix, tail = Math.floor(rate * 0.03);
  for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail;
  // Loudness over the loudest tenth of a second, without letting any peak clip.
  const span = Math.floor(rate / 10);
  let sum = 0, most = 0, peak = 0;
  for (let i = 0; i < out.length; i++) {
    sum += out[i] ** 2 - (i >= span ? out[i - span] ** 2 : 0);
    most = Math.max(most, sum);
    peak = Math.max(peak, Math.abs(out[i]));
  }
  const gain = Math.min(0.22 / Math.sqrt(most / span), 0.95 / peak);
  return out.map((x) => x * gain);
}
