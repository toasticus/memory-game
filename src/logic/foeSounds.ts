import type { Foe } from './journey';

/**
 * The sounds of the zombie, the ghost and the vampire being defeated in Hero's Journey, worked out sample by sample.
 * Zack picked them out of three for each.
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
  mix.tone(at, 0.3, slide(pitch * 1.8, pitch, 0.05), env(loud, 0.004, 0.01, 0.07));
  mix.band(at, 0.08, noise, () => pitch * 5, 1.5, env(loud * 0.55, 0.001, 0.004, 0.014));
};
/** The blade cutting through the air. */
const swish = (mix: Mix, at: number, loud: number) =>
  mix.band(at, 0.2, noise, (t) => 900 + 3800 * Math.sin(Math.PI * Math.min(1, t / 0.17)), 3, (t) => loud * Math.sin(Math.PI * Math.min(1, t / 0.18)) ** 2);

/** Speaks a vowel that glides from one set of resonances to another. */
function voice(mix: Mix, at: number, seconds: number, source: () => Draw, from: number[], to: number[], loud: Draw) {
  [1, 0.6, 0.25].forEach((share, n) => mix.band(at, seconds, source(), slide(from[n], to[n], seconds), 7, (t) => share * loud(t)));
}

interface Defeat { seconds: number; /** Brings all three to about the same loudness. */ gain: number; make: (mix: Mix) => void }
const DEFEATS: Record<Foe, Defeat> = {
  /** A swing of the sword, a groan, and a body hitting the floor. */
  zombie: { seconds: 1.25, gain: 0.48, make: (mix) => {
    swish(mix, 0, 0.5);
    const pitch: Draw = (t) => slide(128, 62, 0.62)(t) * (1 + 0.03 * Math.sin(TAU * 6 * t));
    voice(mix, 0.1, 0.7, () => throat(mix, pitch, 1), [620, 1050, 2400], [320, 700, 2200], env(0.34, 0.05, 0.4, 0.09));
    thud(mix, 0.78, 100, 0.68);
    thud(mix, 0.93, 118, 0.27);
  } },
  /** A wail that rises and fades. */
  ghost: { seconds: 1.6, gain: 0.68, make: (mix) => {
    const pitch: Draw = (t) => (t < 0.35 ? slide(330, 690, 0.35)(t) : slide(690, 250, 0.75)(t - 0.35)) * (1 + 0.022 * Math.sin(TAU * 6.5 * t));
    const loud: Draw = (t) => 0.42 * Math.min(1, t / 0.12) * Math.max(0, 1 - t / 1.12) ** 1.1;
    mix.tone(0, 1.15, pitch, loud);
    mix.tone(0, 1.15, (t) => pitch(t) * 2.004, (t) => 0.22 * loud(t));
    mix.band(0, 1.15, noise, (t) => pitch(t) * 2, 9, (t) => 0.3 * loud(t));
    mix.echo(0.5, 0.9);
  } },
  /** A hiss that crumbles into ash. */
  vampire: { seconds: 1.5, gain: 0.5, make: (mix) => {
    const loud = env(0.34, 0.07, 0.3, 0.12);
    mix.band(0, 0.75, noise, slide(4500, 2900, 0.5), 3, loud);
    mix.band(0, 0.75, noise, slide(2300, 1500, 0.5), 4, (t) => 0.5 * loud(t));
    voice(mix, 0.02, 0.6, () => throat(mix, slide(210, 95, 0.45), 1.6), [760, 1500, 2700], [480, 1100, 2400], env(0.17, 0.04, 0.3, 0.09));
    for (let n = 0; n < 130; n++) {
      const at = 0.42 + 0.95 * Math.random() ** 1.6, high = 1400 + Math.random() * 3600;
      mix.band(at, 0.02, noise, () => high, 2.5, env(0.42 * (1.4 - at) * Math.random(), 0.001, 0.001, 0.003));
    }
    mix.band(0.4, 0.9, noise, slide(1500, 450, 0.8), 0.8, (t) => 0.2 * Math.min(1, t / 0.1) * Math.exp(-t / 0.25));
  } },
};

/** A sound as samples between -1 and 1. */
export function renderDefeat(foe: Foe, rate: number): Float32Array {
  const { seconds, gain, make } = DEFEATS[foe], mix = new Mix(rate, seconds);
  make(mix);
  const { out } = mix, tail = Math.floor(rate * 0.03);
  return out.map((x, i) => Math.max(-1, Math.min(1, x * gain * Math.min(1, (out.length - 1 - i) / tail))));
}
