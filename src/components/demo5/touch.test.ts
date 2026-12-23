import { describe, expect, it } from 'vitest';
import { feel, untouched, type Hand, type Touch } from './touch';

const run = (t: Touch, hand: (s: number) => Hand, seconds: number, dt = 1 / 60) => { for (let s = 0; s < seconds; s += dt) t = feel(t, hand(s), dt); return t; };

describe('a finger on the cloth', () => {
  it('takes hold where it comes down, without a tug', () => {
    const t = feel(untouched(), { x: 0.6, y: -0.3, weight: 1 }, 1 / 60);
    expect([t.x, t.y, t.dx, t.dy]).toEqual([0.6, -0.3, 0, 0]);
  });
  it('draws the cloth along a little way, then slips over it', () => {
    const small = run(untouched(), (s) => ({ x: Math.min(s, 0.04), y: 0, weight: 1 }), 1), far = run(untouched(), (s) => ({ x: s, y: 0, weight: 1 }), 1);
    expect(small.x).toBeCloseTo(0); // still the same threads under it
    expect(small.dx).toBeCloseTo(0.04, 2);
    expect(far.dx).toBeLessThan(0.0701);
    expect(far.x + far.dx).toBeCloseTo(0.98, 1);
  });
  it('slips almost at once over small words, so that a link stays under the pointer', () => expect(run(untouched(), (s) => ({ x: s, y: 0, weight: 1, slick: true }), 1).dx).toBeLessThan(0.014));
  it('holds more when pressed', () => expect(run(untouched(), (s) => ({ x: s, y: 0, weight: 2 }), 1).dx).toBeGreaterThan(0.11));
  it('springs back past where it lay, and comes to rest', () => {
    let t = run(untouched(), (s) => ({ x: s, y: 0, weight: 1 }), 0.5), least = 0;
    for (let i = 0; i < 200; i++) { t = feel(t, { x: 9, y: 9, weight: 0 }, 1 / 60); least = Math.min(least, t.dx); }
    expect(least).toBeLessThan(-0.005);
    expect(Math.abs(t.dx)).toBeLessThan(1e-3);
    expect(t.press).toBe(0);
  });
  it('stays calm through a slow frame', () => expect(Math.abs(run({ ...untouched(), press: 1, dx: 0.1 }, () => ({ x: 0, y: 0, weight: 0 }), 4, 0.05).dx)).toBeLessThan(1e-3));
});
