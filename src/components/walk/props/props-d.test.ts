import { describe, expect, it } from 'vitest';
import { validateProp, type Part, type Prop } from '../kit';
import { brownstoneRow, prewarApartment, riversideEdge, storefronts } from './broadway';

/** World-space AABB of a part: its unit-shape box, scaled, rotated (XYZ) about the base point. */
function bounds(p: Part) {
  const [sx, sy, sz] = p.size;
  const [rx, ry, rz] = p.rot ?? [0, 0, 0];
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const cx of [-0.5, 0.5]) for (const cy of [0, 1]) for (const cz of [-0.5, 0.5]) {
    let x = cx * sx, y = cy * sy, z = cz * sz;
    // Euler XYZ: v' = Rx · Ry · Rz · v
    [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
    [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
    [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
    const v = [x + p.at[0], y + p.at[1], z + p.at[2]];
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, v[k]!); hi[k] = Math.max(hi[k]!, v[k]!); }
  }
  return { lo, hi };
}

const top = (p: Prop) => Math.max(...p.parts.map((q) => bounds(q).hi[1]!));

function outsideFootprint(p: Prop, slack = 1) {
  return p.parts.filter((q) => {
    const { lo, hi } = bounds(q);
    return Math.max(-lo[0]!, hi[0]!) > p.footprint[0] + slack || Math.max(-lo[2]!, hi[2]!) > p.footprint[1] + slack;
  });
}

type Case = { label: string; make: (seed: number) => Prop; height: [number, number] };

const cases: Case[] = [
  { label: 'brownstoneRow (3)', make: (seed) => brownstoneRow({ seed, houses: 3 }), height: [14, 24] },
  { label: 'brownstoneRow (5)', make: (seed) => brownstoneRow({ seed, houses: 5 }), height: [14, 24] },
  { label: 'brownstoneRow (auto)', make: (seed) => brownstoneRow({ seed }), height: [14, 24] },
  { label: 'prewarApartment', make: (seed) => prewarApartment({ seed }), height: [32, 50] },
  { label: 'storefronts (auto)', make: (seed) => storefronts({ seed }), height: [4, 10] },
  { label: 'storefronts (2)', make: (seed) => storefronts({ seed, shops: 2 }), height: [4, 10] },
  { label: 'storefronts (6)', make: (seed) => storefronts({ seed, shops: 6 }), height: [4, 10] },
  { label: 'riversideEdge (30)', make: () => riversideEdge(30), height: [4, 7] },
  { label: 'riversideEdge (44)', make: () => riversideEdge(44), height: [4, 7] },
];

describe('broadway props', () => {
  for (const c of cases) {
    for (const seed of [1, 7, 2024]) {
      describe(`${c.label} seed ${seed}`, () => {
        const p = c.make(seed);
        it('validates', () => expect(validateProp(p)).toEqual([]));
        it('is deterministic', () => expect(JSON.stringify(c.make(seed))).toBe(JSON.stringify(p)));
        it('stays within its footprint (+1 m)', () => expect(outsideFootprint(p).map((q) => q.at)).toEqual([]));
        it('has a plausible height', () => {
          const h = top(p);
          expect(h).toBeGreaterThanOrEqual(c.height[0]);
          expect(h).toBeLessThanOrEqual(c.height[1]);
        });
        it('has 60–1200 parts', () => {
          expect(p.parts.length).toBeGreaterThanOrEqual(60);
          expect(p.parts.length).toBeLessThanOrEqual(1200);
        });
      });
    }
  }

  it('varies with the seed', () => {
    expect(JSON.stringify(brownstoneRow({ seed: 1, houses: 4 }))).not.toBe(JSON.stringify(brownstoneRow({ seed: 2, houses: 4 })));
    expect(JSON.stringify(storefronts({ seed: 1, shops: 4 }))).not.toBe(JSON.stringify(storefronts({ seed: 2, shops: 4 })));
  });

  it('holds the part budget and validation across many seeds', () => {
    for (let seed = 0; seed < 60; seed++) {
      for (const p of [prewarApartment({ seed }), brownstoneRow({ seed, houses: 5 }), storefronts({ seed, shops: 6 })]) {
        expect(validateProp(p)).toEqual([]);
        expect(outsideFootprint(p)).toEqual([]);
      }
    }
  });

  it('puts a water tower on one or two brownstone roofs', () => {
    for (const seed of [1, 7, 2024, 99]) {
      const p = brownstoneRow({ seed, houses: 5 });
      const tanks = p.parts.filter((q) => q.shape === 'cone' && q.tone === 'bark');
      expect(tanks.length).toBeGreaterThanOrEqual(1);
      expect(tanks.length).toBeLessThanOrEqual(2);
    }
  });

  it('uses red on at most one awning per row', () => {
    for (let seed = 0; seed < 40; seed++) {
      const reds = storefronts({ seed, shops: 6 }).parts.filter((q) => q.tone === 'red' && q.rot);
      expect(reds.length).toBeLessThanOrEqual(1);
    }
  });

  it('keeps the river surface between y = -1 and 0', () => {
    const water = riversideEdge(40).parts.filter((q) => q.tone === 'water');
    expect(water.length).toBeGreaterThan(0);
    for (const w of water) {
      expect(w.at[1]).toBeGreaterThanOrEqual(-1);
      expect(w.at[1] + w.size[1]).toBeLessThanOrEqual(0);
      expect(w.at[0] - w.size[0] / 2).toBeGreaterThan(0.8); // beyond the wall, toward +x
    }
  });
});

if (process.env.PROPS_REPORT) {
  for (const c of cases) {
    const p = c.make(1);
    console.log(`${c.label}: ${p.parts.length} parts, top ${top(p).toFixed(2)} m, footprint ${p.footprint.map((v) => v.toFixed(1)).join(' × ')}`);
  }
}
