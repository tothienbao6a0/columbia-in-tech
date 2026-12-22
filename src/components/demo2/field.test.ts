import { MARK } from '@/components/Logo';
import { describe, expect, it } from 'vitest';
import { DOOR, approach, closing, leave, nameInk, wordInk, signedDistance } from './field';

describe('signedDistance', () => {
  it('measures a disc: negative inside, positive outside, right to half a pixel', () => {
    const n = 64, r = 20, c = 32;
    const cover = Float32Array.from({ length: n * n }, (_, i) => {
      const d = Math.hypot((i % n) - c, Math.floor(i / n) - c) - r;
      return Math.min(1, Math.max(0, 0.5 - d));
    });
    const sd = signedDistance(cover, n, n);
    for (const x of [5, 12, 20, 32, 45, 52, 60]) expect(Math.abs(sd[c * n + x]! - (Math.abs(x - c) - r))).toBeLessThan(0.75);
  });
});

describe('approach', () => {
  for (const [w, h] of [[1440, 900], [390, 844], [2560, 1080]] as const) {
    it(`ends with the whole ${w}×${h} screen inside the door`, () => {
      const c = approach(1, w, h);
      expect(Math.abs(c.x - DOOR.x) + w / 2 / c.scale).toBeLessThan(DOOR.hw);
      expect(Math.abs(c.y - DOOR.y) + h / 2 / c.scale).toBeLessThan(DOOR.hh);
    });
    it(`keeps the door on a ${w}×${h} screen and only moves closer`, () => {
      let last = 0;
      for (let t = 0; t <= 1; t += 0.05) {
        const c = approach(t, w, h);
        expect(Math.abs(DOOR.x - c.x) * c.scale).toBeLessThan(w / 2);
        expect(c.scale).toBeGreaterThanOrEqual(last);
        last = c.scale;
      }
    });
  }
});

describe('nameInk', () => {
  it('is gone by the header and strongest in the middle', () => {
    expect(nameInk(0)).toBeCloseTo(0.3);
    expect(nameInk(-0.42)).toBe(0);
  });
});

describe('the way out', () => {
  // Words measured at each size. 1215 × 1280 is the one that once ran them into the mark.
  for (const [w, h, ww, wh, foot] of [[1440, 900, 480, 350, 75], [1215, 1280, 405, 311, 75], [1215, 903, 405, 311, 75], [820, 1180, 283, 241, 100], [900, 700, 300, 255, 100], [390, 844, 245, 210, 130], [844, 390, 245, 225, 60]] as const)
    it(`keeps the mark clear of the words, header and footer at ${w}×${h}, and leaves by the same door`, () => {
      const edge = 21, bar = 70;
      const f = closing({ w, h, words: { width: ww, height: wh }, bar, foot, edge });
      const c = approach(0, w, h, f);
      const [cx, cy, hw, hh] = [w / 2 - c.x * c.scale, h / 2 - c.y * c.scale, (c.scale * MARK.width) / MARK.height / 2, c.scale / 2];
      expect(cy - hh).toBeGreaterThanOrEqual(bar - 1);
      expect(cy + hh).toBeLessThanOrEqual(h - foot);
      expect(cx + hw).toBeLessThanOrEqual(w - edge + 1);
      if (f.stack) expect(cy + hh).toBeLessThan(h - foot - wh - 24);
      else expect(cx - hw).toBeGreaterThan(edge + ww + 24);
      expect(c.scale).toBeGreaterThan(Math.min(w, h) * 0.4);
      const [a, b] = [approach(1, w, h, f), approach(1, w, h)];
      for (const k of ['x', 'y', 'scale'] as const) expect(a[k]).toBeCloseTo(b[k], 6);
    });
  it('still has a camera in a window too small for the mark', () => {
    const f = closing({ w: 420, h: 260, words: { width: 380, height: 240 }, bar: 70, foot: 90, edge: 21 });
    for (const t of [0, 0.5, 1]) expect(Object.values(approach(t, 420, 260, f)).every(Number.isFinite)).toBe(true);
  });
  it('brings the words once the mark is nearly at rest', () => {
    expect(leave(0)).toEqual({ back: 0, words: 0 });
    expect(leave(1).back).toBeCloseTo(1);
    expect(leave(1).words).toBe(1);
    for (let p = 0; p < 1; p += 0.01) expect(leave(p + 0.01).back).toBeGreaterThanOrEqual(leave(p).back);
    expect(leave(0.66).words).toBe(0);
  });
});

describe('wordInk', () => {
  it('starts dim, ends lit, and lights in order', () => {
    expect(wordInk(0, 0, 20)).toBeCloseTo(0.2);
    expect(wordInk(1, 19, 20)).toBeCloseTo(1);
    expect(wordInk(0.5, 3, 20)).toBeGreaterThan(wordInk(0.5, 12, 20));
  });
});
