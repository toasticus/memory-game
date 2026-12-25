/**
 * The brass fanfare when he comes home in Hero's Journey, and the bang of a firework, worked out sample by sample.
 */

const TAU = 2 * Math.PI;

/** A kind of horn: where its sound is strongest, how much edge it gets when played loud, and how fast it speaks. */
interface Horn { peaks: [hz: number, width: number, share: number][]; edge: number; attack: number; players: number }
const TRUMPET: Horn = { peaks: [[1150, 700, 1], [2500, 900, 0.38]], edge: 0.055, attack: 0.028, players: 2 };
const TROMBONE: Horn = { peaks: [[560, 420, 1], [1500, 800, 0.42]], edge: 0.075, attack: 0.036, players: 2 };

/** Notes that sound together: when they start and how long they last in beats, their names, who plays them, how loud. */
type Chord = [at: number, beats: number, notes: string, horn: Horn, loud: number];

/** Seconds. */
const BEAT = 0.46, SECONDS = 5;
const third = 1 / 3;
/** Trumpets, trombones and kettledrums: a call, three chords that climb, and a long last one. */
const CHORDS: Chord[] = [
  [0, third, 'E4 G4 C5', TRUMPET, 0.85], [third, third, 'E4 G4 C5', TRUMPET, 0.85], [2 * third, third, 'E4 G4 C5', TRUMPET, 0.9],
  [1, 0.95, 'G4 C5 E5', TRUMPET, 0.95], [1, 0.95, 'C3 G3 E4', TROMBONE, 0.9],
  [2, 0.95, 'Ab4 C5 Eb5', TRUMPET, 0.95], [2, 0.95, 'Ab2 Ab3 Eb4', TROMBONE, 0.95],
  [3, 0.95, 'Bb4 D5 F5', TRUMPET, 1], [3, 0.95, 'Bb2 Bb3 F4', TROMBONE, 0.95],
  [4, 3.3, 'C5 E5 G5', TRUMPET, 1], [4, 3.3, 'C3 G3 C4 G4', TROMBONE, 1],
];
const DRUMS: [at: number, note: string, loud: number][] = [[1, 'C3', 0.5], [2, 'G2', 0.5], [3, 'G2', 0.5], [3.5, 'G2', 0.3], [3.75, 'G2', 0.4], [4, 'C3', 0.6]];
const CYMBAL = { at: 4, loud: 0.3 };
/** When the three fireworks burst, in seconds: one with each of the chords that climb. */
export const BURSTS = [2, 3, 4].map((beat) => beat * BEAT);

const STEPS: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
const pitchOf = (name: string) => 440 * 2 ** ((STEPS[name[0]] + (name[1] === 'b' ? -1 : 0) + 12 * (Number(name[name.length - 1]) - 4)) / 12);

/** One player on one note. A horn gets brighter as it gets louder, so its overtones come in after the note itself. */
function blow(out: Float32Array, rate: number, at: number, seconds: number, hz: number, horn: Horn, loud: number, rand: () => number) {
  const release = 0.09, from = Math.floor(at * rate), count = Math.min(Math.floor((seconds + release * 3) * rate), out.length - from);
  const tones = Math.min(16, Math.floor(Math.min(9000, rate / 2.3) / hz));
  const share = Array.from({ length: tones }, (_, h) => {
    const f = hz * (h + 1);
    return 0.12 / (h + 1) + horn.peaks.reduce((sum, [peak, width, part]) => sum + part * Math.exp(-(((f - peak) / width) ** 2)), 0);
  });
  const total = Math.hypot(...share), tune = 1 + (rand() - 0.5) * 0.005, sway = rand() * TAU, attack = horn.attack * (0.85 + 0.3 * rand());
  let phase = rand();
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    const press = Math.min(1, t / attack) * (t < seconds ? 0.8 + 0.2 * Math.exp(-t / 0.13) : 0.9 * Math.exp(-(t - seconds) / (release / 2)));
    // A long note is struck, falls back, and swells to its end.
    const swell = seconds > 0.9 ? 1 - 0.28 * Math.sin(Math.PI * Math.min(1, t / (0.8 * seconds))) ** 2 + 0.2 * Math.min(1, t / seconds) ** 3 : 1;
    const vibrato = 0.0035 * Math.min(1, Math.max(0, t - 0.25) / 0.4) * Math.sin(TAU * 5.3 * t + sway);
    phase += (hz * tune * (1 + vibrato - 0.02 * Math.exp(-t / 0.018))) / rate;
    const x = TAU * (phase % 1), twice = 2 * Math.cos(x), dim = Math.min(1, press * loud * swell) ** (horn.edge * 14);
    let last = 0, tone = Math.sin(x), part = 1, sum = 0;
    for (let h = 0; h < tones; h++) {
      sum += share[h] * part * tone;
      part *= dim;
      const following = twice * tone - last;
      last = tone; tone = following;
    }
    out[from + i] += (loud * press * swell * sum) / total;
  }
}

/** A large room: four echoes that feed themselves, then two that smear them. */
function hall(dry: Float32Array, rate: number, amount: number, seconds: number) {
  const wet = new Float32Array(dry.length);
  for (const delay of [0.0297, 0.0371, 0.0411, 0.0437]) {
    const gap = Math.floor(delay * rate), keep = 0.001 ** (delay / seconds), line = new Float32Array(dry.length);
    let soft = 0;
    for (let i = gap; i < line.length; i++) { soft += 0.45 * (line[i - gap] - soft); line[i] = dry[i - gap] + keep * soft; wet[i] += line[i] / 4; }
  }
  for (const delay of [0.005, 0.0017]) {
    const gap = Math.floor(delay * rate), was = wet.slice();
    for (let i = gap; i < wet.length; i++) wet[i] = -0.7 * was[i] + was[i - gap] + 0.7 * wet[i - gap];
  }
  for (let i = 0; i < dry.length; i++) dry[i] += amount * wet[i];
}

/** Always the same chance, so that the fanfare sounds the same every time. */
function dice(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }

/** Fades the end, rounds off the loudest moments and brings them to `peak`. */
function finish(out: Float32Array, rate: number, peak: number) {
  let most = 0;
  for (const x of out) most = Math.max(most, Math.abs(x));
  const tail = 0.25 * rate;
  return out.map((x, i) => (Math.tanh((1.5 * x) / most) / Math.tanh(1.5)) * peak * Math.min(1, (out.length - 1 - i) / tail));
}

/** Takes up to a second or two on a phone, so it is made in the background. */
export function renderFanfare(rate: number): Float32Array {
  const out = new Float32Array(Math.ceil(SECONDS * rate)), rand = dice(77);
  for (const [at, beats, notes, horn, loud] of CHORDS) for (const name of notes.split(' ')) for (let n = 0; n < horn.players; n++) {
    // A short gap after every note, so that notes on the same pitch are heard apart.
    blow(out, rate, at * BEAT + 0.012 * rand(), beats * BEAT - 0.045, pitchOf(name), horn, loud / Math.sqrt(horn.players), rand);
  }
  for (const [at, name, loud] of DRUMS) {
    const from = Math.floor(at * BEAT * rate), hz = pitchOf(name);
    for (let i = 0; i < rate * 1.1 && from + i < out.length; i++) {
      const t = i / rate, bend = 1 + 0.12 * Math.exp(-t / 0.03);
      out[from + i] += loud * Math.min(1, t / 0.003) * (2.1 * Math.exp(-t / 0.3) * Math.sin(TAU * hz * bend * t) + 0.9 * Math.exp(-t / 0.18) * Math.sin(TAU * hz * 1.5 * bend * t) + 0.9 * Math.exp(-t / 0.012) * (rand() * 2 - 1));
    }
  }
  let last = 0, before = 0;
  const crash = Math.floor(CYMBAL.at * BEAT * rate);
  for (let i = 0; crash + i < out.length; i++) {
    const t = i / rate, x = rand() * 2 - 1;
    out[crash + i] += CYMBAL.loud * Math.min(1, t / 0.004) * (0.8 * Math.exp(-t / 0.12) + 0.45 * Math.exp(-t / 0.7)) * (x - 2 * last + before) * 0.5;
    before = last; last = x;
  }
  hall(out, rate, 0.55, 1.7);
  return finish(out, rate, 0.62);
}

/** A firework far up: a soft boom, then a crackle. */
export function renderBang(rate: number): Float32Array {
  const out = new Float32Array(Math.ceil(1.3 * rate)), rand = dice(5);
  let low = 0, lower = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    low += 0.05 * (rand() * 2 - 1 - low); lower += 0.05 * (low - lower);
    out[i] = 9 * lower * Math.min(1, t / 0.004) * Math.exp(-t / 0.13) + 0.5 * Math.exp(-t / 0.1) * Math.sin(TAU * 58 * t);
  }
  for (let n = 0; n < 70; n++) {
    const from = Math.floor((0.22 + 0.8 * rand() ** 1.4) * rate), loud = 0.45 * rand() * (1.2 - from / rate);
    let last = 0;
    for (let i = 0; i < 0.006 * rate; i++) { const x = rand() * 2 - 1; out[from + i] += loud * Math.exp(-i / (0.0012 * rate)) * (x - last); last = x; }
  }
  hall(out, rate, 0.3, 0.9);
  return finish(out, rate, 0.3);
}
