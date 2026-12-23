import { describe, expect, it } from 'vitest';
import { DUST, EDGE, LEAF, edgeAt, edgeFor, puffSize, ringAt, rushAt, shedAt, streakAt } from './fx-motion';

describe('what flies about a running lion', () => {
  it('puffs burst, hang and go, starting and ending at nothing', () => {
    expect(puffSize(0)).toBe(0);
    expect(puffSize(1)).toBe(0);
    expect(puffSize(0.22)).toBeCloseTo(1, 5);
    for (let u = 0.02; u < 1; u += 0.02) expect(puffSize(u)).toBeGreaterThan(0);
  });
  it('shows no speed lines at a run and never one across the lion or the road ahead', () => {
    expect(rushAt(10.5)).toBe(0);
    expect(rushAt(20)).toBe(1);
    const s = { x: 0, y: 0, z: 0, len: 0, w: 0 };
    for (let i = 0; i < 22; i++)
      for (let g = 0; g < 80; g += 0.7) {
        streakAt(i, 22, g, 1, s);
        expect(Math.abs(s.x)).toBeGreaterThan(2.5);
        expect(s.w).toBeGreaterThanOrEqual(0);
        expect(s.y).toBeLessThan(1.3); // beside him, never in the sky
      }
    expect(streakAt(3, 22, 9, 0, s).w).toBe(0);
  });
  it('the edge of the frame rushes only flat out, never flickers, and a burst fills it', () => {
    expect(edgeFor(12, 1, 0)).toBe(0);
    expect(edgeFor(20, 1, 0)).toBeGreaterThan(2 * edgeFor(20, 0, 0));
    expect(edgeFor(0, 0, 1)).toBe(1);
    for (let i = 0; i < EDGE.strokes; i++)
      for (let t = 0; t < 2; t += 1 / 60) {
        const k = edgeAt(i, t, 1);
        expect(k).toBeGreaterThan(0);
        expect(k).toBeLessThanOrEqual(1);
        expect(Math.abs(edgeAt(i, t + 1 / 60, 1) - k)).toBeLessThan(0.05);
      }
  });
  it('rings run outward and fade', () => {
    const a = { r: 0, k: 0 }, b = { r: 0, k: 0 };
    ringAt(0.05, 40, 0.6, a);
    ringAt(0.4, 40, 0.6, b);
    expect(b.r).toBeGreaterThan(a.r);
    expect(b.k).toBeLessThan(a.k);
    expect(ringAt(0.6, 40, 0.6, a).k).toBe(0);
  });
  it('a leaf comes down swinging, lies where it lands and is gone', () => {
    const l = { down: 0, swing: 0, turn: 0, size: 0 };
    let last = 0;
    for (let t = 0; t < 4; t += 0.05) {
      shedAt(t, 0.4, 6, l);
      expect(l.down).toBeGreaterThanOrEqual(last);
      expect(l.down).toBeLessThanOrEqual(6);
      last = l.down;
    }
    expect(shedAt(-0.1, 0.4, 6, l).size).toBe(0);
    expect(shedAt(6 / (LEAF.fall * 0.75) + LEAF.lie, 0, 6, l)).toMatchObject({ down: 6, size: 0 });
  });
});
