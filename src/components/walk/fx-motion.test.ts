import { describe, expect, it } from 'vitest';
import { POCKET, SCRAPS, SCRAP_LIFE, beaconAt, letterAt, puffSize, ringAt, rushAt, scrapAt, streakAt } from './fx-motion';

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
      }
    expect(streakAt(3, 22, 9, 0, s).w).toBe(0);
  });
  it('rings run outward and fade', () => {
    const a = { r: 0, k: 0 }, b = { r: 0, k: 0 };
    ringAt(0.05, 40, 0.6, a);
    ringAt(0.4, 40, 0.6, b);
    expect(b.r).toBeGreaterThan(a.r);
    expect(b.k).toBeLessThan(a.k);
    expect(ringAt(0.6, 40, 0.6, a).k).toBe(0);
  });
  it('a letter always shows its face: it sways, it never turns edge-on', () => {
    const l = { rise: 0, sway: 0, tilt: 0, size: 0, pull: 0 };
    for (let t = 0; t < 20; t += 0.05) {
      letterAt(t, 1.3, -1, -1, l);
      expect(Math.abs(l.sway)).toBeLessThan(0.6);
      expect(Math.abs(l.tilt)).toBeLessThan(0.3);
    }
  });
  it('a caught letter hops over the back, drops into the bag and is gone', () => {
    const l = { rise: 0, sway: 0, tilt: 0, size: 0, pull: 0 };
    expect(letterAt(3, 0, -1, -1, l).pull).toBe(0);
    const early = { ...letterAt(3, 0, POCKET * 0.4, -1, l) };
    expect(early.pull).toBeGreaterThan(0.7);
    expect(early.size).toBeGreaterThan(0.95);
    expect(early.rise).toBeGreaterThan(0.6);
    letterAt(3, 0, POCKET, -1, l);
    expect(l.pull).toBe(1);
    expect(l.size).toBe(0);
    // Called and then caught, it never jumps back.
    expect(letterAt(3, 0, 0, 0.7, l).pull).toBeGreaterThanOrEqual(letterAt(3, 0, -1, 0.7, l).pull);
  });
  it('scraps fly out all round a catch and are gone before the letter is let go of', () => {
    const s = { x: 0, y: 0, size: 0, turn: 0 };
    let x = 0, y = 0;
    for (let i = 0; i < SCRAPS; i++) {
      scrapAt(i, 0.1, s);
      expect(s.size).toBeGreaterThan(0.1);
      expect(Math.hypot(s.x, s.y)).toBeGreaterThan(0.2);
      (x += s.x), (y += s.y);
      expect(scrapAt(i, SCRAP_LIFE, s).size).toBe(0);
    }
    expect(Math.hypot(x, y) / SCRAPS).toBeLessThan(0.2);
    expect(SCRAP_LIFE).toBeLessThan(0.6); // rush.ts drops a caught letter then
  });
  it('the light opens from nothing', () => {
    const b = { wide: 1, bright: 1 };
    expect(beaconAt(1, 1, 0, b).wide).toBe(0);
    expect(beaconAt(1, 1, 2, b).wide).toBeGreaterThan(0.9);
  });
});
