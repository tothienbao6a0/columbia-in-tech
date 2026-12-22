import { describe, expect, it } from 'vitest';
import { CULL, LOD, countAtLeast, emptyPlan, enclose, insidePlanes, nearAt, overHorizon, packRuns, planHolds, planTiles, tileOf, type Tiles, type View } from './cull';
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
    const n = packRuns([runs[0], { start: 2, count: 0 }, runs[2]], [{ src, dst, stride: 2 }, { src: ids, dst: idDst, stride: 1 }]);
    expect(n).toBe(5);
    expect([...idDst.subarray(0, n)]).toEqual([0, 1, 3, 4, 5]);
    expect([...dst.subarray(0, n * 2)]).toEqual([0, 0, 1, 1, 3, 3, 4, 4, 5, 5]);
  });

  it('packs nothing when nothing shows, and everything when all does', () => {
    const dst = new Float32Array(12);
    expect(packRuns([], [{ src, dst, stride: 2 }])).toBe(0);
    expect(packRuns(runs, [{ src, dst, stride: 2 }])).toBe(6);
    expect([...dst]).toEqual([...src]);
  });
});

describe('countAtLeast', () => {
  it('counts the big ones at the front of a run', () => {
    const radii = [99, 5, 3, 3, 1, 99];
    expect(countAtLeast(radii, 1, 4, 3)).toBe(3);
    expect(countAtLeast(radii, 1, 4, 0)).toBe(4);
    expect(countAtLeast(radii, 1, 4, 6)).toBe(0);
    expect(countAtLeast(radii, 1, 0, 0)).toBe(0);
  });
});

describe('planTiles', () => {
  const eye = at([0, 1, 0], 2.3);
  // A box of a frustum: x within `half` of the eye, everything else far away.
  const slab = (half: number) => Float32Array.from([1, 0, 0, half, -1, 0, 0, half]);
  const nowhere = Float32Array.from([1, 0, 0, -1e6]);
  const view = (over: Partial<View> = {}): View => ({ planes: slab(1000), sun: nowhere, focal: 1000, ...over });
  // One tile, 100 m along x and high enough to clear the limb, with radii from 2 m to 1 cm.
  const radii = [2, 1, 0.4, 0.3, 0.1, 0.05, 0.01];
  const tiles = (x: number, coarse = true): Tiles => ({ runs: [{ start: 0, count: radii.length }], spheres: [x, R + 60, 0, 10], radii, coarse });
  const plan = (t: Tiles, v: View | null) => {
    const need = emptyPlan(1), ahead = emptyPlan(1);
    planTiles(t, eye, v, R, need, ahead);
    return { need, ahead, holds: (n = need, a = ahead) => planHolds(ahead, n, a) };
  };

  it('drops what is under a pixel and nothing bigger, the more the further', () => {
    const near = plan(tiles(20), view()).need, far = plan(tiles(100), view()).need;
    expect(far.drawn[0]).toBeLessThan(near.drawn[0]);
    const pixel = (Math.hypot(100, 60 - 2.3) - 10) / 1000;
    radii.forEach((r, i) => expect(i < far.drawn[0], `${r} m`).toBe(r >= LOD.drop * pixel));
    expect(far.full[0]).toBeLessThan(far.drawn[0]);
    expect(far.full[0]).toBe(radii.filter((r) => r >= LOD.round * pixel).length);
  });

  it('draws in full what has no coarser mesh, and everything where the eye is inside the tile', () => {
    const boxes = plan(tiles(100, false), view()).need;
    expect(boxes.full[0]).toBe(boxes.drawn[0]);
    const here = plan({ ...tiles(0), spheres: [0, R + 5, 0, 10] }, view()).need;
    expect([here.drawn[0], here.full[0]]).toEqual([radii.length, radii.length]);
  });

  it('leaves out what is outside the view, unless it casts a shadow into it', () => {
    const narrow = view({ planes: slab(40) });
    expect(plan(tiles(100), narrow).need.drawn[0]).toBe(0);
    const lit = plan(tiles(100), { ...narrow, sun: slab(200) }).need;
    expect(lit.drawn[0]).toBeGreaterThan(0);
    expect(lit.casts[0]).toBe(1);
    expect(plan(tiles(100), view()).need.casts[0]).toBe(0);
  });

  it('draws everything over the horizon without a view', () => {
    const all = plan(tiles(100), null).need;
    expect([all.drawn[0], all.full[0], all.casts[0]]).toEqual([radii.length, radii.length, 1]);
  });

  it('packs ahead of need: it holds for a little movement, and not for a lot', () => {
    const v = view();
    for (const x of [-100, 20, 60, 100]) {
      const p = plan(tiles(x), v);
      expect(p.holds(), `${x}`).toBe(true);
    }
    const p = plan(tiles(100), v), nearer = plan(tiles(97), v), close = plan(tiles(20), v);
    expect(p.holds(nearer.need, nearer.ahead)).toBe(true);
    expect(p.holds(close.need, close.ahead)).toBe(false);
    // And it lets go of far more than it needs.
    expect(planHolds({ ...p.ahead, total: p.ahead.total * 2 }, p.need, p.ahead)).toBe(false);
  });
});

describe('insidePlanes', () => {
  it('is the distance to the nearest plane, negative outside', () => {
    const planes = [1, 0, 0, 5, -1, 0, 0, 5];
    expect(insidePlanes(planes, 0, 9, 9)).toBe(5);
    expect(insidePlanes(planes, 4, 0, 0)).toBe(1);
    expect(insidePlanes(planes, 8, 0, 0)).toBe(-3);
  });
});

describe('nearAt', () => {
  /** What a 24-bit depth buffer can tell apart at the ground, seen from `alt` (far is much further than near). */
  const step = (alt: number) => alt ** 2 / nearAt(alt) / 2 ** 24;

  it('leaves the street alone', () => {
    for (const alt of [0, 2.3, 30, 110]) expect(nearAt(alt)).toBe(0.1);
  });

  it('tells the layers of a facade (5 cm) apart from anywhere on the way up, and cuts nothing off', () => {
    for (const alt of [2, 20, 60, 90, 200, 400, 700, 2000]) expect(step(alt), `${alt} m`).toBeLessThan(0.05 / 4);
    for (const alt of [121, 200, 700]) expect(nearAt(alt)).toBeLessThan(alt - 90); // the tallest spire is under 90 m
  });
});
