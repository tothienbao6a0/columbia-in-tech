import { describe, expect, it } from 'vitest';
import { CULL, enclose, overHorizon, packRuns, tileOf } from './cull';
import { R, norm, onLoop, type Vec3 } from './world';

const at = (dir: Vec3, alt: number): Vec3 => norm(dir).map((v) => v * (R + alt)) as Vec3;

describe('tileOf', () => {
  const n = CULL.tiles;

  it('covers every tile and nothing past them', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 20000; i++) {
      // A deterministic spiral over the sphere.
      const y = 1 - (2 * (i + 0.5)) / 20000, r = Math.sqrt(1 - y * y), a = i * 2.399963;
      const t = tileOf([r * Math.cos(a), y, r * Math.sin(a)]);
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t).toBeLessThan(6 * n * n);
      seen.add(t);
    }
    expect(seen.size).toBe(6 * n * n);
  });

  it('keeps neighbours together and ignores length', () => {
    const d = onLoop(120, 4).dir;
    expect(tileOf(d)).toBe(tileOf(d.map((v) => v * 137) as Vec3));
    expect(tileOf(d)).toBe(tileOf(onLoop(120.5, 4).dir));
  });

  it('puts opposite points in different tiles, and survives the axes and zero', () => {
    expect(tileOf([1, 0, 0])).not.toBe(tileOf([-1, 0, 0]));
    expect(tileOf([0, 1, 0])).not.toBe(tileOf([0, -1, 0]));
    expect(tileOf([0, 0, 0])).toBe(0);
    expect(tileOf([1, 1, 1])).toBeGreaterThanOrEqual(0);
  });
});

describe('overHorizon', () => {
  const eye = at([0, 1, 0], 2.3); // eye height on the street
  const ground = (deg: number, alt = 0, r = 0.5) => [at([Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180), 0], alt), r] as const;
  const arc = (m: number) => (m / R) * (180 / Math.PI);

  it('sees what stands near, and what is tall enough to clear the limb', () => {
    expect(overHorizon(eye, ...ground(arc(10)), R)).toBe(true);
    // From 2.3 m the ground's own horizon is √(2 · 130 · 2.3) ≈ 24 m off; a 40 m tower shows to ~126 m.
    expect(overHorizon(eye, ...ground(arc(20)), R)).toBe(true);
    expect(overHorizon(eye, ...ground(arc(100), 20, 20), R)).toBe(true);
  });

  it('hides what the planet stands in front of', () => {
    expect(overHorizon(eye, ...ground(arc(60)), R)).toBe(false);
    expect(overHorizon(eye, ...ground(180, 30, 30), R)).toBe(false);
  });

  it('never hides a point that a ray from the eye reaches over the planet', () => {
    // Brute force: march sight lines; any point they reach above the surface must pass.
    for (let a = 0; a < 360; a += 7) {
      const t = (a * Math.PI) / 180;
      for (let k = 0; k < 200; k++) {
        const target = at([Math.sin(t), Math.cos(t), (k % 9) * 0.05], (k % 13) * 4);
        const d = target.map((v, i) => v - eye[i]);
        let clear = true;
        for (let s = 0.02; s < 1 && clear; s += 0.02) clear = Math.hypot(...eye.map((v, i) => v + d[i] * s)) > R;
        if (clear) expect(overHorizon(eye, target, 0, R), `${a}° ${k}`).toBe(true);
      }
    }
  });

  it('sees about half the planet from orbit, and everything from inside it', () => {
    const far: Vec3 = [0, 0, 600];
    expect(overHorizon(far, at([0, 0, 1], 0), 1, R)).toBe(true);
    expect(overHorizon(far, at([0, 0, -1], 0), 1, R)).toBe(false);
    expect(overHorizon([0, 0, 10], at([0, 0, -1], 0), 1, R)).toBe(true);
    expect(overHorizon(eye, [0, 0, 0], 5, R)).toBe(true);
  });
});

describe('enclose', () => {
  it('holds every sphere it was given', () => {
    const c = [0, 0, 0, 10, 0, 0, 3, 7, -2];
    const r = [1, 2, 0.5];
    const s = enclose(c, r);
    for (let i = 0; i < r.length; i++) expect(Math.hypot(c[i * 3] - s.centre[0], c[i * 3 + 1] - s.centre[1], c[i * 3 + 2] - s.centre[2]) + r[i]).toBeLessThanOrEqual(s.radius + 1e-9);
    expect(s.radius).toBeLessThan(10);
  });

  it('is the sphere itself for one, and nothing for none', () => {
    expect(enclose([1, 2, 3], [4])).toEqual({ centre: [1, 2, 3], radius: 4 });
    expect(enclose([], []).radius).toBe(0);
  });
});

describe('packRuns', () => {
  const runs = [{ start: 0, count: 2 }, { start: 2, count: 1 }, { start: 3, count: 3 }];
  const src = Float32Array.from([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]); // item i is [i, i]
  const ids = Float32Array.from([0, 1, 2, 3, 4, 5]);

  it('packs the visible runs to the front of every stream, in order', () => {
    const dst = new Float32Array(12).fill(-1), idDst = new Float32Array(6).fill(-1);
    const n = packRuns(runs, [true, false, true], [{ src, dst, stride: 2 }, { src: ids, dst: idDst, stride: 1 }]);
    expect(n).toBe(5);
    expect([...idDst.subarray(0, n)]).toEqual([0, 1, 3, 4, 5]);
    expect([...dst.subarray(0, n * 2)]).toEqual([0, 0, 1, 1, 3, 3, 4, 4, 5, 5]);
  });

  it('packs nothing when nothing shows, and everything when all does', () => {
    const dst = new Float32Array(12);
    expect(packRuns(runs, [0, 0, 0], [{ src, dst, stride: 2 }])).toBe(0);
    expect(packRuns(runs, [1, 1, 1], [{ src, dst, stride: 2 }])).toBe(6);
    expect([...dst]).toEqual([...src]);
  });
});
