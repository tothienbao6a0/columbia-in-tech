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

/** The building masses: boxes at least `min` metres across in both x and z (body, penthouse, each house or shop). */
const masses = (p: Prop, min: number) => p.parts.filter((q) => q.shape === 'box' && !q.rot && q.size[0] >= min && q.size[2] >= min);

/** Houses in a brownstone row: the 6 × 14 m bodies standing on the ground. */
const houses = (p: Prop) => p.parts.filter((q) => q.shape === 'box' && q.at[1] === 0 && q.size[0] === 6 && q.size[2] === 14);
/** Shops in a storefront row: the 6 × 12 m bodies standing on the ground. */
const shops = (p: Prop) => p.parts.filter((q) => q.shape === 'box' && q.at[1] === 0 && q.size[0] === 6 && q.size[2] === 12);

// The footprints layout.ts was spaced for, before the props were enriched.
const STOOP = 7 + 8 * 0.34 + 1.4; // half-depth plus the stoop's reach
const rowFootprint = (p: Prop): [number, number] => [3 * houses(p).length + 0.2, STOOP + 0.3];
const shopFootprint = (p: Prop): [number, number] => [3 * shops(p).length + 0.2, 8.5];

type Case = { label: string; make: (seed: number) => Prop; height: [number, number]; footprint: (p: Prop) => [number, number] };

// Heights include the rooftop clutter: water towers on brownstones and apartments, bulkheads and aerials on shops.
const cases: Case[] = [
  { label: 'brownstoneRow (3)', make: (seed) => brownstoneRow({ seed, houses: 3 }), height: [14, 24], footprint: rowFootprint },
  { label: 'brownstoneRow (5)', make: (seed) => brownstoneRow({ seed, houses: 5 }), height: [14, 24], footprint: rowFootprint },
  { label: 'brownstoneRow (auto)', make: (seed) => brownstoneRow({ seed }), height: [14, 24], footprint: rowFootprint },
  { label: 'prewarApartment', make: (seed) => prewarApartment({ seed }), height: [32, 50], footprint: () => [16.4, 14.7] },
  { label: 'storefronts (auto)', make: (seed) => storefronts({ seed }), height: [4, 12.5], footprint: shopFootprint },
  { label: 'storefronts (2)', make: (seed) => storefronts({ seed, shops: 2 }), height: [4, 12.5], footprint: shopFootprint },
  { label: 'storefronts (6)', make: (seed) => storefronts({ seed, shops: 6 }), height: [4, 12.5], footprint: shopFootprint },
  { label: 'riversideEdge (30)', make: () => riversideEdge(30), height: [4, 7], footprint: () => [14.2, 30] },
  { label: 'riversideEdge (44)', make: () => riversideEdge(44), height: [4, 7], footprint: () => [14.2, 44] },
];

describe('broadway props', () => {
  for (const c of cases) {
    for (const seed of [1, 7, 2024]) {
      describe(`${c.label} seed ${seed}`, () => {
        const p = c.make(seed);
        it('validates', () => expect(validateProp(p)).toEqual([]));
        it('is deterministic', () => expect(JSON.stringify(c.make(seed))).toBe(JSON.stringify(p)));
        it('stays within its footprint (+1 m)', () => expect(outsideFootprint(p).map((q) => q.at)).toEqual([]));
        it('keeps the footprint layout.ts was spaced for (±0.5 m)', () => {
          const [fx, fz] = c.footprint(p);
          expect(Math.abs(p.footprint[0] - fx)).toBeLessThanOrEqual(0.5);
          expect(Math.abs(p.footprint[1] - fz)).toBeLessThanOrEqual(0.5);
        });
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

  /** Water tanks: the conical caps, the only cones over 2.5 m across. */
  const tanks = (p: Prop) => p.parts.filter((q) => q.shape === 'cone' && q.size[0] > 2.5);

  it('puts a water tower on one or two brownstone roofs, hooped in iron', () => {
    for (const seed of [1, 7, 2024, 99]) {
      const p = brownstoneRow({ seed, houses: 5 });
      expect(tanks(p).length).toBeGreaterThanOrEqual(1);
      expect(tanks(p).length).toBeLessThanOrEqual(2);
      expect(p.parts.filter((q) => q.shape === 'torus' && q.size[0] > 3).length).toBeGreaterThanOrEqual(3);
    }
  });

  it('gives every brownstone a chimney with pots on its own roof', () => {
    for (let seed = 0; seed < 30; seed++) {
      const p = brownstoneRow({ seed, houses: 5 });
      const hs = houses(p);
      expect(hs).toHaveLength(5);
      for (const h of hs) {
        const roof = h.size[1];
        const onRoof = (q: Part) => Math.abs(q.at[0] - h.at[0]) <= 3 && Math.abs(q.at[1] - roof) < 0.01;
        const stacks = p.parts.filter((q) => q.shape === 'box' && q.tone === 'brick' && q.size[0] < 1 && q.size[1] >= 1 && onRoof(q));
        expect(stacks.length).toBeGreaterThanOrEqual(1);
        for (const st of stacks) {
          const pots = p.parts.filter((q) => q.shape === 'cylinder' && q.tone === 'brownstone' && Math.abs(q.at[0] - st.at[0]) < 0.05 && q.at[1] > roof + st.size[1]);
          expect(pots.length).toBeGreaterThanOrEqual(1);
        }
      }
    }
  });

  it('breaks every apartment roofline with something above its parapet', () => {
    for (let seed = 0; seed < 60; seed++) {
      const p = prewarApartment({ seed });
      const wallTop = Math.max(...masses(p, 10).map((q) => q.at[1] + q.size[1]));
      // The penthouse parapet and coping rise 0.92 m: count what stands well clear of them.
      const clutter = p.parts.filter((q) => bounds(q).lo[1]! >= wallTop - 0.01 && bounds(q).hi[1]! >= wallTop + 1.2);
      expect(clutter.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('crowns most apartments with a water tower', () => {
    let towers = 0;
    for (let seed = 0; seed < 60; seed++) towers += tanks(prewarApartment({ seed })).length;
    expect(towers).toBeGreaterThanOrEqual(36);
    expect(towers).toBeLessThan(60);
    // The two placed on Broadway in layout.ts.
    expect(tanks(prewarApartment({ seed: 1 }))).toHaveLength(1);
  });

  it('sets the apartment windows back behind their sills', () => {
    const p = prewarApartment({ seed: 1 });
    const front = -11; // the brick body's front plane
    const glass = p.parts.filter((q) => q.tone === 'glass' && q.at[1] > 8 && q.at[1] < 32 && q.size[0] > 20);
    const sills = p.parts.filter((q) => q.tone === 'limestone' && q.size[1] === 0.12 && q.at[1] > 8 && q.at[1] < 32 && bounds(q).hi[0]! < 15 && bounds(q).lo[2]! < front - 0.3);
    expect(glass.length).toBeGreaterThanOrEqual(1);
    expect(sills.length).toBe(11 * 8); // one per front window
    const glassFront = Math.min(...glass.map((q) => bounds(q).lo[2]!));
    for (const s of sills) expect(bounds(s).lo[2]!).toBeLessThan(glassFront - 0.3);
  });

  it('puts one produce stand on one storefront in each row', () => {
    for (let seed = 0; seed < 30; seed++) {
      const p = storefronts({ seed, shops: 4 });
      const stands = p.parts.filter((q) => q.shape === 'box' && q.tone === 'leafDeep' && q.at[1] === 0 && q.size[1] > 0.5 && q.size[1] < 1);
      expect(stands).toHaveLength(2); // the two tiers
      expect(new Set(stands.map((q) => q.at[0])).size).toBe(1);
    }
  });

  it('gives every shop a rooftop condenser and varies the awnings', () => {
    const colours = new Set<string>();
    for (let seed = 0; seed < 20; seed++) {
      const p = storefronts({ seed, shops: 6 });
      for (const sh of shops(p)) {
        const roof = sh.size[1];
        const fans = p.parts.filter((q) => q.shape === 'cylinder' && q.tone === 'iron' && Math.abs(q.at[0] - sh.at[0]) <= 3 && q.at[1] > roof && q.size[0] > 0.6);
        expect(fans.length).toBeGreaterThanOrEqual(1);
      }
      for (const q of p.parts) if (q.rot && q.size[0] === 5.4) colours.add(q.tone);
    }
    expect(colours.size).toBeGreaterThanOrEqual(4);
  });

  it('uses red on at most one awning per row', () => {
    for (let seed = 0; seed < 40; seed++) {
      const reds = storefronts({ seed, shops: 6 }).parts.filter((q) => q.tone === 'red' && q.rot);
      expect(reds.length).toBeLessThanOrEqual(1);
    }
  });

  it('keeps the promenade’s paving for walking: nothing taller than a kerb between the hedge’s fence and the benches', () => {
    for (const q of riversideEdge(40).parts) {
      const { lo, hi } = bounds(q);
      if (hi[1]! > 0.2 && lo[1]! < 3) expect(hi[0]! < -6.2 || lo[0]! > -2.2, `${q.shape} ${q.tone} at x ${q.at[0]}`).toBe(true);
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
