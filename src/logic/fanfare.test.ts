import { describe, expect, it } from 'vitest';
import { BURSTS, renderBang, renderFanfare } from './fanfare';

const RATE = 22050;
const peak = (d: Float32Array) => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

describe('the end of a map', () => {
  const fanfare = renderFanfare(RATE);
  it('has a fanfare that is audible, never clips and ends in silence', () => {
    expect(fanfare.every(Number.isFinite)).toBe(true);
    expect(peak(fanfare)).toBeGreaterThan(0.5);
    expect(peak(fanfare)).toBeLessThan(0.7);
    expect(peak(fanfare.slice(-50))).toBeLessThan(0.01);
  });
  it('has three fireworks, one after the other while it plays', () => {
    expect(BURSTS).toHaveLength(3);
    expect([...BURSTS].sort((a, b) => a - b)).toEqual(BURSTS);
    expect(BURSTS[2]).toBeLessThan(fanfare.length / RATE);
  });
  it('has a bang that is softer than the fanfare', () => {
    const bang = renderBang(RATE);
    expect(peak(bang)).toBeGreaterThan(0.15);
    expect(peak(bang)).toBeLessThan(peak(fanfare));
  });
  it('sounds the same every time', () => expect(renderFanfare(RATE)).toEqual(fanfare));
});
