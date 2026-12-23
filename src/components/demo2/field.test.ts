import { MARK } from '@/components/Logo';
import { describe, expect, it } from 'vitest';
import { CENTRED, FOCUS, type Shot, closing, outline, outside, restScale, sharpen, signedDistance } from './field';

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

/** Where a point of the wall's front falls on the screen, from its middle, in pixels; and pixels per mark height there. */
const onScreen = (c: Shot, x: number, y: number, h: number) => {
  const scale = (FOCUS * h) / -c.z;
  return { x: (x - c.x) * scale + c.shift[0] * FOCUS * h, y: (y - c.y) * scale + c.shift[1] * FOCUS * h, scale };
};

describe('sharpen', () => {
  it('takes the edge from the drawing, not the pixels', () => {
    // A circle of quadratic arcs, centre 32, radius 20, over a field that is up to half a pixel wrong.
    const n = 64, r = 20, c = 32, arcs = 16;
    let path = `M${c + r} ${c}`;
    for (let i = 0; i < arcs; i++) {
      const [a, b] = [((i + 0.5) / arcs) * 2 * Math.PI, ((i + 1) / arcs) * 2 * Math.PI], k = r / Math.cos(Math.PI / arcs);
      path += `Q${(c + k * Math.cos(a)).toFixed(4)} ${(c + k * Math.sin(a)).toFixed(4)} ${(c + r * Math.cos(b)).toFixed(4)} ${(c + r * Math.sin(b)).toFixed(4)}`;
    }
    const exact = (i: number) => Math.hypot((i % n) + 0.5 - c, Math.floor(i / n) + 0.5 - c) - r;
    const rough = Float32Array.from({ length: n * n }, (_, i) => exact(i) + 0.5 * Math.sin(i));
    const f = sharpen(rough, n, n, outline(`${path}Z`));
    f.forEach((v, i) => void (Math.abs(exact(i)) < 4.5 && expect(Math.abs(v - exact(i))).toBeLessThan(0.03)));
  });
});

describe('the wall', () => {
  for (const [w, h] of [[1440, 900], [390, 844], [2560, 1080]] as const)
    it(`has the mark where it is framed at ${w}×${h}`, () => {
      const front = { x: 0.2, y: -0.02, size: 1.1 }, shot = outside(w, h, front), m = onScreen(shot, 0, 0, h);
      expect(shot.z).toBeLessThan(0);
      expect(m.x).toBeCloseTo(front.x * w, 3);
      expect(m.y).toBeCloseTo(front.y * h, 3);
      expect(m.scale).toBeCloseTo(restScale(w, h) * 1.1, 3);
      expect(onScreen(outside(w, h), 0, 0, h).x).toBeCloseTo(CENTRED.x, 3);
    });
  // Words measured at each size. 1215 × 1280 is the one that once ran them into the mark.
  for (const [w, h, ww, wh, foot] of [[1440, 900, 480, 350, 75], [1215, 1280, 405, 311, 75], [1215, 903, 405, 311, 75], [820, 1180, 283, 241, 100], [900, 700, 300, 255, 100], [390, 844, 245, 210, 130], [844, 390, 245, 225, 60]] as const)
    it(`keeps the mark clear of the words, header and footer at ${w}×${h}`, () => {
      const edge = 21, bar = 70;
      const f = closing({ w, h, words: { width: ww, height: wh }, bar, foot, edge });
      const c = onScreen(outside(w, h, f), 0, 0, h);
      const [cx, cy, hw, hh] = [w / 2 + c.x, h / 2 + c.y, (c.scale * MARK.width) / MARK.height / 2, c.scale / 2];
      expect(cy - hh).toBeGreaterThanOrEqual(bar - 1);
      expect(cy + hh).toBeLessThanOrEqual(h - foot);
      expect(cx + hw).toBeLessThanOrEqual(w - edge + 1);
      if (f.stack) expect(cy + hh).toBeLessThan(h - foot - wh - 24);
      else expect(cx - hw).toBeGreaterThan(edge + ww + 24);
      expect(c.scale).toBeGreaterThan(Math.min(w, h) * 0.4);
    });
  it('still has a camera in a window too small for the mark', () => {
    const f = closing({ w: 420, h: 260, words: { width: 380, height: 240 }, bar: 70, foot: 90, edge: 21 });
    expect(Object.values(outside(420, 260, f)).flat().every(Number.isFinite)).toBe(true);
  });
});
