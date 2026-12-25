import { useEffect, useRef } from 'preact/hooks';

/** Three fireworks over the board when he comes home. Every spark's way is a formula, so nothing has to be kept between pictures. */

/** Where they burst, across and down the board, how far they reach, and their colors, from the heart to the tips. */
const SPOTS = [
  { x: 0.27, y: 0.33, reach: 0.27, colors: ['#FFF3C4', '#FFC93C', '#FF9A1F'] },
  { x: 0.74, y: 0.26, reach: 0.25, colors: ['#FFE3DC', '#FF5B4A', '#FF8FA3'] },
  { x: 0.54, y: 0.63, reach: 0.31, colors: ['#E8F6FF', '#5CC0FF', '#8E8BFF'] },
];
const SPARKS = 132, LASTS = 1.75, RISE = 0.5;

interface Spark { vx: number; vy: number; life: number; color: string; wide: number; blink: number }
const sparksOf = (colors: string[]): Spark[] => Array.from({ length: SPARKS }, (_, n) => {
  // Two shells of sparks, spread evenly over a ball that is seen from the front.
  const inner = n % 3 === 0, tilt = 1 - (2 * (n + 0.5)) / SPARKS, ring = Math.sqrt(1 - tilt * tilt), turn = n * 2.39996 + Math.random() * 0.25;
  const speed = (inner ? 0.55 : 1) * (0.92 + 0.16 * Math.random());
  return { vx: Math.cos(turn) * ring * speed, vy: (Math.random() < 0.5 ? tilt : Math.sin(turn) * ring) * speed, life: 0.7 + 0.3 * Math.random(), color: colors[inner ? 0 : 1 + (n % 2)], wide: inner ? 0.8 : 1, blink: Math.random() * 6 };
});

/** `bursts` says when each one goes off, in seconds. */
export function Fireworks({ bursts, onBurst }: { bursts: number[]; onBurst?: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!, c = el.getContext('2d')!, side = el.clientWidth, scale = Math.min(2, devicePixelRatio || 1);
    el.width = el.height = Math.round(side * scale);
    const show = SPOTS.map((spot, n) => ({ ...spot, at: bursts[n], sparks: sparksOf(spot.colors), told: false }));
    const began = performance.now();
    let frame = 0;
    const paint = (now: number) => {
      const t = (now - began) / 1000;
      c.setTransform(scale * side, 0, 0, scale * side, 0, 0);
      c.clearRect(0, 0, 1, 1);
      c.globalCompositeOperation = 'lighter';
      c.lineCap = 'round';
      for (const s of show) {
        const after = t - s.at;
        if (after < 0) {
          if (after > -RISE) rocket(c, s, 1 + after / RISE);
          continue;
        }
        if (!s.told) { s.told = true; onBurst?.(); }
        if (after < LASTS) burst(c, s, after);
      }
      if (t < Math.max(...bursts) + LASTS) frame = requestAnimationFrame(paint); else c.clearRect(0, 0, 1, 1);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas ref={canvas} class="hj-fireworks" aria-hidden="true" />;
}

type Spot = (typeof SPOTS)[number] & { sparks: Spark[] };
/** On its way up from the lower edge. `way` goes from 0 to 1. */
function rocket(c: CanvasRenderingContext2D, { x, y, colors }: Spot, way: number) {
  const at = (w: number): [number, number] => { const up = 1 - (1 - Math.max(0, w)) ** 2; return [x + 0.05 * (1 - up) * (x < 0.5 ? 1 : -1), 1 + (y - 1) * up]; };
  for (let n = 0; n < 9; n++) {
    const [ax, ay] = at(way - n * 0.028), [bx, by] = at(way - (n + 1) * 0.028);
    c.globalAlpha = 0.9 * (1 - n / 9);
    c.strokeStyle = n < 2 ? '#FFF7DC' : colors[1];
    c.lineWidth = 0.011 * (1 - n / 12);
    c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
  }
}
function burst(c: CanvasRenderingContext2D, { x, y, reach, colors, sparks }: Spot, t: number) {
  if (t < 0.28) {
    const glow = c.createRadialGradient(x, y, 0, x, y, reach * 0.9);
    glow.addColorStop(0, '#FFFFFF'); glow.addColorStop(0.25, colors[1]); glow.addColorStop(1, `${colors[1]}00`);
    c.globalAlpha = 0.85 * (1 - t / 0.28); c.fillStyle = glow;
    c.fillRect(0, 0, 1, 1);
  }
  /** The air slows every spark, and then it sinks. */
  const out = (s: number) => 1 - Math.exp(-4.2 * s), sink = (s: number) => 0.075 * s * s;
  for (const { vx, vy, life, color, wide, blink } of sparks) {
    const age = t / (LASTS * life);
    if (age >= 1) continue;
    const tail = Math.max(0, t - 0.13 - 0.12 * age);
    const px = x + reach * vx * out(t), py = y + reach * vy * out(t) + sink(t);
    c.globalAlpha = Math.min(1, 1.5 * (1 - age)) * (age > 0.55 ? 0.6 + 0.4 * Math.sin(t * 38 + blink) : 1);
    c.strokeStyle = color; c.lineWidth = 0.0085 * wide * (1 - 0.5 * age);
    c.beginPath(); c.moveTo(x + reach * vx * out(tail), y + reach * vy * out(tail) + sink(tail)); c.lineTo(px, py); c.stroke();
    c.fillStyle = '#FFFFFF'; c.globalAlpha *= 0.8 * (1 - age);
    c.beginPath(); c.arc(px, py, 0.0046 * wide, 0, 7); c.fill();
  }
}
