/**
 * Sound effects made on the fly with the Web Audio API: no files to download or license.
 * The audio context starts on the first tap (browsers require a user gesture).
 * A settings screen with a sound switch is planned for later.
 */

import { CHOSEN, renderCall } from './animalSounds';
import { renderDefeat } from './foeSounds';
import type { Foe } from './journey';
import type { Animal } from './kingdom';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Call from a tap handler so later sounds are allowed to play. */
export function unlockAudio() { audio(); }

function noise(c: AudioContext): AudioBuffer {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

/** A gain envelope: quick rise to peak, an optional hold, then an exponential fall to silence. */
function env(c: AudioContext, t: number, peak: number, attack: number, decay: number, hold = 0): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  if (hold) g.gain.setValueAtTime(peak, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + decay);
  g.connect(master!);
  return g;
}

function noiseSource(c: AudioContext, t: number, dur: number): AudioBufferSourceNode {
  const s = c.createBufferSource();
  s.buffer = noise(c);
  s.start(t, Math.random() * 0.5, dur);
  return s;
}

/** A small, quick water splash: a falling burst of filtered noise and a bubble. */
export function splash() {
  const c = audio(); if (!c) return;
  const t = c.currentTime + 0.005;
  const out = env(c, t, 1.4, 0.006, 0.14, 0.03);
  const f = c.createBiquadFilter();
  f.type = 'bandpass'; f.Q.value = 1.2;
  f.frequency.setValueAtTime(3600, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.15);
  noiseSource(c, t, 0.2).connect(f); f.connect(out);
  const bub = c.createOscillator();
  bub.type = 'sine';
  bub.frequency.setValueAtTime(500, t + 0.02); bub.frequency.exponentialRampToValueAtTime(1400, t + 0.08);
  const bg = env(c, t + 0.02, 0.35, 0.005, 0.07);
  bub.connect(bg); bub.start(t + 0.02); bub.stop(t + 0.12);
}

/** A quick bear growl: a low, rough buzz that sags in pitch. */
export function growl() {
  const c = audio(); if (!c) return;
  const t = c.currentTime + 0.005;
  const out = env(c, t, 0.6, 0.03, 0.22, 0.1);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.linearRampToValueAtTime(450, t + 0.3); lp.Q.value = 2;
  const rough = c.createGain();
  rough.gain.value = 0.6;
  const lfo = c.createOscillator();
  lfo.frequency.value = 34;
  const depth = c.createGain(); depth.gain.value = 0.4;
  lfo.connect(depth); depth.connect(rough.gain);
  rough.connect(lp); lp.connect(out);
  for (const [type, mult] of [['sawtooth', 1], ['square', 0.5]] as const) {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(118 * mult, t); o.frequency.exponentialRampToValueAtTime(72 * mult, t + 0.32);
    o.connect(rough); o.start(t); o.stop(t + 0.36);
  }
  const n = noiseSource(c, t, 0.34);
  const ng = c.createGain(); ng.gain.value = 0.25;
  n.connect(ng); ng.connect(lp);
  lfo.start(t); lfo.stop(t + 0.36);
}

/** A snail's tiny, soft crunch. */
export function crunch() {
  const c = audio(); if (!c) return;
  const t0 = c.currentTime + 0.005;
  [0, 0.045, 0.085].forEach((dt, i) => {
    const t = t0 + dt;
    const out = env(c, t, 0.5 - i * 0.1, 0.003, 0.04);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 2200;
    noiseSource(c, t, 0.05).connect(hp); hp.connect(out);
  });
}

/** Two blows of an axe, and leaves coming down. */
export function chop() {
  const c = audio(); if (!c) return;
  const t0 = c.currentTime + 0.005;
  for (const [dt, freq] of [[0, 230], [0.13, 190]]) {
    const t = t0 + dt;
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq * 1.6, t); o.frequency.exponentialRampToValueAtTime(freq, t + 0.03);
    const out = env(c, t, 0.7, 0.002, 0.08);
    o.connect(out); o.start(t); o.stop(t + 0.1);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1800;
    noiseSource(c, t, 0.04).connect(lp); lp.connect(env(c, t, 0.5, 0.001, 0.03));
  }
  const t = t0 + 0.2, bp = c.createBiquadFilter();
  bp.type = 'bandpass'; bp.Q.value = 0.7;
  bp.frequency.setValueAtTime(3600, t); bp.frequency.linearRampToValueAtTime(1500, t + 0.4);
  noiseSource(c, t, 0.45).connect(bp); bp.connect(env(c, t, 0.3, 0.09, 0.32));
}

/** A plant placed: a round little pop. */
export function pop() {
  const c = audio(); if (!c) return;
  const t = c.currentTime + 0.005;
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(380, t); o.frequency.exponentialRampToValueAtTime(980, t + 0.05);
  const out = env(c, t, 0.8, 0.004, 0.09);
  o.connect(out); o.start(t); o.stop(t + 0.1);
}

/** A piano-ish note: a few harmonics with a fast attack and a ringing decay. */
function piano(c: AudioContext, t: number, freq: number, peak: number, decay: number, detune = 0) {
  const out = env(c, t, peak, 0.004, decay);
  [[1, 1], [2, 0.42], [3, 0.18], [4, 0.08]].forEach(([h, g]) => {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq * h;
    o.detune.value = detune;
    const hg = c.createGain(); hg.gain.value = g;
    o.connect(hg); hg.connect(out);
    o.start(t); o.stop(t + decay + 0.05);
  });
}

const NOTE = (semitonesFromA4: number) => 440 * 2 ** (semitonesFromA4 / 12);

/** A wrong drop or a timeout: four quick piano notes, each a half step lower (E, E flat, D, C sharp), sagging slightly flat. */
export function mistake() {
  const c = audio(); if (!c) return;
  const t = c.currentTime + 0.01;
  [7, 6, 5, 4].forEach((st, i) => piano(c, t + i * 0.11, NOTE(st), 0.6, i === 3 ? 0.7 : 0.32, -6 * i));
}

/** The third mistake: the same four notes, then a low final note. */
export function gameOver() {
  const c = audio(); if (!c) return;
  mistake();
  piano(c, c.currentTime + 0.01 + 0.5, NOTE(-20), 0.75, 1.3);
}

/** Every tile placed: a short rising chime. */
export function cleared() {
  const c = audio(); if (!c) return;
  const t = c.currentTime + 0.01;
  [3, 7, 10, 15].forEach((st, i) => piano(c, t + i * 0.09, NOTE(st), 0.5, i === 3 ? 1.1 : 0.5));
}

/** The last three seconds of the tile timer: a dry clock tick each second, and a quieter, lower "tock" between. */
export function tick(tock = false) {
  const c = audio(); if (!c) return;
  const t = c.currentTime + 0.005;
  const out = env(c, t, tock ? 0.3 : 0.5, 0.001, 0.025);
  const hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = tock ? 3300 : 4200; hp.Q.value = 2;
  noiseSource(c, t, 0.04).connect(hp); hp.connect(out);
}

/** Irregular low glottal pulses (vocal fry): ~fryHz with jittered spacing and loudness. */
function fryBuffer(c: AudioContext, seconds: number, fryHz: number, jitter: number): AudioBuffer {
  const sr = c.sampleRate, buf = c.createBuffer(1, Math.ceil(seconds * sr), sr), d = buf.getChannelData(0);
  let i = 0;
  while (i < d.length) {
    const amp = 1 - jitter * 0.6 * Math.random();
    // A sharp spike rings the formant filters like a glottal click.
    const pulseLen = Math.floor(sr * 0.0012);
    for (let k = 0; k < pulseLen && i + k < d.length; k++) d[i + k] += amp * (1 - k / pulseLen) * 1.6;
    i += Math.floor((sr / fryHz) * (1 + jitter * (Math.random() * 2 - 1)));
  }
  return buf;
}

interface QuackOpts {
  /** Voiced part's pitch, start to end (Hz). */
  f0: [number, number];
  voiced: number; fry: number;
  fryHz: number; jitter: number; fryGain: number;
  /** Loudness of the closing "ck" (0 = none). */
  k: number;
  /** Breathy rasp mixed through the whole quack. */
  rasp: number;
  /** How far the pitch sags as the voice hands over to the fry (1 = level). */
  sag?: number;
  /** How long the fry fades in under the voice (s). */
  overlap?: number;
}

/** The duck's quack (Zack's pick, 2.2): a level nasal "wa" into a light vocal-fry crackle and a soft "ck". */
const DUCK: QuackOpts = { f0: [440, 435], voiced: 0.15, fry: 0.1, fryHz: 78, jitter: 0.25, fryGain: 1.7, k: 0.35, rasp: 0, sag: 1 };

/** One quack: a nasal "wa" whose end drops into vocal fry, optionally closed with a "ck". */
function quackWith(o: QuackOpts) {
  const c = audio(); if (!c) return;
  const t = c.currentTime + 0.005, end = t + o.voiced + o.fry;
  const out = c.createGain(); out.gain.value = 0.5; out.connect(master!);
  const formIn = c.createGain();
  const glide = 0.09;
  for (const [from, to, q, g] of [[300, 850, 5, 1], [650, 1250, 6, 0.8], [2500, 2700, 8, 0.45]] as const) {
    const f = c.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + glide);
    f.frequency.setValueAtTime(to, t + o.voiced); f.frequency.linearRampToValueAtTime(to * (o.sag === 1 ? 1 : 0.85), end);
    const fg = c.createGain(); fg.gain.value = g * 3;
    formIn.connect(f); f.connect(fg); fg.connect(out);
  }
  // Voiced part: sawtooth with a reedy flutter, fading as the fry takes over.
  const vg = c.createGain();
  vg.gain.setValueAtTime(0.0001, t); vg.gain.exponentialRampToValueAtTime(1, t + 0.015);
  vg.gain.setValueAtTime(1, t + o.voiced - 0.03); vg.gain.exponentialRampToValueAtTime(0.0001, t + o.voiced + 0.03);
  vg.connect(formIn);
  const src = c.createOscillator(); src.type = 'sawtooth';
  src.frequency.setValueAtTime(o.f0[0], t); src.frequency.exponentialRampToValueAtTime(o.f0[1], t + o.voiced);
  src.frequency.exponentialRampToValueAtTime(o.f0[1] * (o.sag ?? 0.6), t + o.voiced + 0.04);
  const lfo = c.createOscillator(); lfo.frequency.value = 22;
  const ld = c.createGain(); ld.gain.value = 16; lfo.connect(ld); ld.connect(src.frequency);
  src.connect(vg); src.start(t); src.stop(t + o.voiced + 0.06); lfo.start(t); lfo.stop(t + o.voiced + 0.06);
  // Vocal fry tail.
  const ov = o.overlap ?? 0.07;
  const fs = c.createBufferSource(); fs.buffer = fryBuffer(c, o.fry + ov, o.fryHz, o.jitter);
  const fg = c.createGain();
  fg.gain.setValueAtTime(0, t + o.voiced - ov); fg.gain.linearRampToValueAtTime(o.fryGain, t + o.voiced - 0.02);
  fg.gain.setValueAtTime(o.fryGain, end - 0.02); fg.gain.exponentialRampToValueAtTime(0.0001, end + (o.k ? 0.005 : 0.012));
  fs.connect(fg); fg.connect(formIn); fs.start(t + o.voiced - ov);
  // Breathy rasp through the formants.
  if (o.rasp) {
    const r = noiseSource(c, t, o.voiced + o.fry);
    const rg = c.createGain();
    rg.gain.setValueAtTime(0.0001, t); rg.gain.exponentialRampToValueAtTime(o.rasp, t + 0.03);
    rg.gain.setValueAtTime(o.rasp, end - 0.02); rg.gain.exponentialRampToValueAtTime(0.0001, end);
    r.connect(rg); rg.connect(formIn);
  }
  // The closing "ck": a tiny burst just after the voice stops.
  if (o.k) {
    const kt = end + 0.012;
    const kb = c.createBiquadFilter(); kb.type = 'bandpass'; kb.frequency.value = 2300; kb.Q.value = 1.5;
    const kg = env(c, kt, o.k, 0.002, 0.03);
    noiseSource(c, kt, 0.05).connect(kb); kb.connect(kg);
  }
}

/** A duck eats: one quack. */
export function quack() { quackWith(DUCK); }

/** A struck piece of metal: ringing partials [Hz, loudness, decay s] with a noisy contact at the start. */
interface Strike { at: number; partials: [number, number, number][]; contact: number; contactDecay: number; gain: number }

/** A free metal bar rings at about 1 : 2.756 : 5.404 times its lowest pitch. */
const bar = (f: number, decay: number, bright = 1): [number, number, number][] => [
  [f, 1, decay], [f * 1.006, 0.5, decay * 0.9], [f * 2.756, 0.6 * bright, decay * 0.55], [f * 5.404, 0.3 * bright, decay * 0.25],
];

/** Zack's three clinks: light for corners, heavy pipe for straights, snap into place for T and plus pieces. */
const CLINKS = {
  corner: { seconds: 0.7, strikes: [{ at: 0, partials: bar(1650, 0.11), contact: 0.25, contactDecay: 0.002, gain: 1 }] },
  straight: { seconds: 0.9, strikes: [{ at: 0, partials: [...bar(620, 0.14, 1.2), [290, 0.5, 0.06]], contact: 0.4, contactDecay: 0.004, gain: 1 }] },
  junction: {
    seconds: 1, strikes: [
      { at: 0, partials: bar(980, 0.03), contact: 0.5, contactDecay: 0.003, gain: 0.6 },
      { at: 0.085, partials: bar(1240, 0.17), contact: 0.3, contactDecay: 0.002, gain: 1 },
    ],
  },
} satisfies Record<string, { seconds: number; strikes: Strike[] }>;
const clinkBufs = new Map<string, AudioBuffer>();

/** Renders the clink sample by sample once, then replays it. */
function clinkBuffer(c: AudioContext, name: keyof typeof CLINKS): AudioBuffer {
  const made = clinkBufs.get(name);
  if (made) return made;
  const sr = c.sampleRate, buf = c.createBuffer(1, Math.ceil(CLINKS[name].seconds * sr), sr), d = buf.getChannelData(0);
  for (const s of CLINKS[name].strikes as Strike[]) {
    const from = Math.floor(s.at * sr);
    let prev = 0;
    for (let i = from; i < d.length; i++) {
      const t = (i - from) / sr;
      let v = 0;
      for (const [f, g, decay] of s.partials) v += g * Math.exp(-t / decay) * Math.sin(2 * Math.PI * f * t);
      if (t < s.contactDecay * 8) {
        const w = Math.random() * 2 - 1;
        v += (w - prev) * s.contact * Math.exp(-t / s.contactDecay);
        prev = w;
      }
      d[i] += s.gain * Math.min(1, t / 0.0008) * v;
    }
  }
  const peak = d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  for (let i = 0; i < d.length; i++) d[i] *= 0.6 / peak;
  clinkBufs.set(name, buf);
  return buf;
}

/** A pipe piece fits. */
export function clink(kind: 'straight' | 'corner' | 'tee' | 'plus') {
  const c = audio(); if (!c) return;
  const s = c.createBufferSource();
  s.buffer = clinkBuffer(c, kind === 'straight' || kind === 'corner' ? kind : 'junction');
  s.connect(master!);
  s.start();
}

const defeatBufs = new Map<Foe, AudioBuffer>();
function defeatBuffer(c: AudioContext, foe: Foe): AudioBuffer {
  let buf = defeatBufs.get(foe);
  if (!buf) {
    const d = renderDefeat(foe, c.sampleRate);
    buf = c.createBuffer(1, d.length, c.sampleRate);
    buf.getChannelData(0).set(d);
    defeatBufs.set(foe, buf);
  }
  return buf;
}

/** Works out these sounds ahead of time, so that they play right with the blow. */
export function prepareDefeats(foes: Foe[]) {
  const c = audio(); if (!c) return;
  foes.forEach((foe) => defeatBuffer(c, foe));
}

/** A foe is defeated (Hero's Journey). */
export function defeat(foe: Foe) {
  const c = audio(); if (!c) return;
  const s = c.createBufferSource();
  s.buffer = defeatBuffer(c, foe);
  s.connect(master!);
  s.start();
}

const callBufs = new Map<Animal, AudioBuffer>();
function callBuffer(c: AudioContext, animal: Animal): AudioBuffer {
  let buf = callBufs.get(animal);
  if (!buf) {
    const d = renderCall(...CHOSEN[animal], c.sampleRate);
    buf = c.createBuffer(1, d.length, c.sampleRate);
    buf.getChannelData(0).set(d);
    callBufs.set(animal, buf);
  }
  return buf;
}

/** Works out these animals' calls ahead of time, so the first one plays on cue. */
export function prepareCalls(animals: Animal[]) {
  const c = audio(); if (!c) return;
  animals.forEach((a) => callBuffer(c, a));
}

/** Pitches for one call after another, up to about a semitone and a half either way. */
const CALL_PITCH = { low: 0.92, high: 1.09, apart: 0.04 };
let lastPitch = 1;

/** An animal appears (Animal Kingdom). Each call is pitched a little differently, and never close to the one before. */
export function call(animal: Animal) {
  const c = audio(); if (!c) return;
  const s = c.createBufferSource();
  s.buffer = callBuffer(c, animal);
  let pitch = lastPitch;
  while (Math.abs(pitch - lastPitch) < CALL_PITCH.apart) pitch = CALL_PITCH.low + Math.random() * (CALL_PITCH.high - CALL_PITCH.low);
  s.playbackRate.value = lastPitch = pitch;
  s.connect(master!);
  s.start();
}

/** A small bell, for each weapon when a new map opens in Hero's Journey. */
export function chime() {
  const c = audio(); if (!c) return;
  const t = c.currentTime + 0.005;
  for (const [hz, peak, decay] of [[1318.5, 0.32, 0.85], [2637, 0.08, 0.45], [3639, 0.07, 0.3], [7120, 0.03, 0.12]]) {
    const o = c.createOscillator();
    o.frequency.value = hz;
    o.connect(env(c, t, peak, 0.004, decay));
    o.start(t); o.stop(t + decay + 0.05);
  }
}

/** A bell's tones against the note it seems to ring: the hum an octave below, the minor third, the fifth, and so on. The low ones last longest. */
const BELL: [ratio: number, loud: number, lasts: number][] = [[.5, .5, 1], [1, .9, .75], [1.19, .5, .6], [1.5, .28, .45], [2, .75, .4], [2.52, .22, .25], [2.67, .2, .22], [3.01, .28, .2], [4.1, .2, .13], [5.4, .12, .08], [6.8, .08, .05]];
/** One stroke of a church bell, for the axe in his pack when a new map opens. */
export function dong() {
  const c = audio(); if (!c) return;
  const t = c.currentTime + 0.005, note = 262, loud = 0.3, lasts = 3.2;
  for (const [ratio, part, share] of BELL) for (const beat of [-.35, .35]) {
    const o = c.createOscillator();
    o.frequency.value = note * ratio + beat;
    o.connect(env(c, t, loud * part * .5, .006, lasts * share));
    o.start(t); o.stop(t + lasts * share + .1);
  }
  const n = noiseSource(c, t, .05), f = c.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = note * 5; f.Q.value = 1;
  n.connect(f); f.connect(env(c, t, loud * .5, .002, .04));
}

/** The sounds for the end of a map, once they are made, and whether that has begun. */
let victory: { fanfare: AudioBuffer; bang: AudioBuffer } | null = null, victoryBegun = false;
/** Against the other sounds. */
const FANFARE_LOUD = 1.25;

/** Works out the fanfare and the bang of a firework in the background, so that they are ready when he comes home. */
export function prepareFanfare() {
  const c = audio(); if (!c || victoryBegun || typeof Worker === 'undefined') return;
  victoryBegun = true;
  const worker = new Worker(new URL('./fanfare.worker.ts', import.meta.url), { type: 'module' });
  const buffer = (d: Float32Array<ArrayBuffer>) => {
    const buf = c.createBuffer(1, d.length, c.sampleRate);
    buf.copyToChannel(d, 0);
    return buf;
  };
  worker.onmessage = ({ data }) => { victory = { fanfare: buffer(data.fanfare), bang: buffer(data.bang) }; worker.terminate(); };
  // The next map tries again.
  worker.onerror = () => { victoryBegun = false; worker.terminate(); };
  worker.postMessage(c.sampleRate);
}

/** He is home (Hero's Journey): a brass fanfare, or the short chime if it isn't ready. Returns what cuts it off. */
export function fanfare(): () => void {
  const c = audio(); if (!c) return () => {};
  if (!victory) { cleared(); return () => {}; }
  const s = c.createBufferSource(), g = c.createGain();
  s.buffer = victory.fanfare;
  g.gain.value = FANFARE_LOUD;
  s.connect(g); g.connect(master!);
  s.start();
  return () => { g.gain.setTargetAtTime(0, c.currentTime, 0.08); s.stop(c.currentTime + 0.5); };
}

/** A firework bursts, far up. */
export function bang() {
  const c = audio(); if (!c || !victory) return;
  const s = c.createBufferSource(), g = c.createGain();
  s.buffer = victory.bang;
  g.gain.value = FANFARE_LOUD;
  s.connect(g); g.connect(master!);
  s.start();
}
