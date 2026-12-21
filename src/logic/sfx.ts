/**
 * Sound effects made on the fly with the Web Audio API: no files to download or license.
 * The audio context starts on the first tap (browsers require a user gesture).
 * A settings screen with a sound switch is planned for later.
 */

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

/** A duck's quack: a nasal sawtooth falling in pitch through a narrow formant. */
export function quack() {
  const c = audio(); if (!c) return;
  const t = c.currentTime + 0.005;
  const out = env(c, t, 1.6, 0.012, 0.12, 0.09);
  const formant = c.createBiquadFilter();
  formant.type = 'bandpass'; formant.frequency.setValueAtTime(1300, t); formant.frequency.linearRampToValueAtTime(900, t + 0.16); formant.Q.value = 3.5;
  const body = c.createBiquadFilter();
  body.type = 'lowpass'; body.frequency.value = 2600;
  formant.connect(body); body.connect(out);
  for (const detune of [0, 14]) {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(560, t); o.frequency.exponentialRampToValueAtTime(380, t + 0.16);
    o.detune.value = detune;
    o.connect(formant);
    o.start(t); o.stop(t + 0.24);
  }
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
