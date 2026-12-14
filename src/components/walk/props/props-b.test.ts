import { describe, expect, it } from 'vitest';
import { type Part, type Prop, validateProp } from '../kit';
import { campusHall } from './campus-hall';
import { collegeGate } from './college-gate';
import { collegeWalk } from './college-walk';

/** World-space bounds of one part: its local box, rotated in three.js Euler XYZ order, offset by its base point. */
function bounds(p: Part) {
  const yRange: Record<Part['shape'], [number, number]> = { box: [0, 1], cylinder: [0, 1], cone: [0, 1], sphere: [0, 1], dome: [0, 0.5], pyramid: [0, 1], wedge: [0, 1], torus: [-0.1, 0.1] };
  const [rx, ry, rz] = p.rot ?? [0, 0, 0];
  const out = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const cx of [-0.5, 0.5])
    for (const cy of yRange[p.shape])
      for (const cz of [-0.5, 0.5]) {
        let [x, y, z] = [cx * p.size[0], cy * p.size[1], cz * p.size[2]];
        [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
        [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
        [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
        out.minX = Math.min(out.minX, x + p.at[0]);
        out.maxX = Math.max(out.maxX, x + p.at[0]);
        out.minY = Math.min(out.minY, y + p.at[1]);
        out.maxY = Math.max(out.maxY, y + p.at[1]);
        out.minZ = Math.min(out.minZ, z + p.at[2]);
        out.maxZ = Math.max(out.maxZ, z + p.at[2]);
      }
  return out;
}

const top = (parts: Part[]) => Math.max(...parts.map((p) => bounds(p).maxY));

type Case = { label: string; make: () => Prop; height: [number, number]; z?: [number, number] };

const cases: Case[] = [
  { label: 'campusHall(seed 1)', make: () => campusHall({ seed: 1 }), height: [24, 32] },
  { label: 'campusHall(seed 2)', make: () => campusHall({ seed: 2 }), height: [24, 32] },
  { label: 'campusHall(seed 3, 7 bays, 4 storeys)', make: () => campusHall({ seed: 3, bays: 7, storeys: 4 }), height: [20, 29] },
  { label: 'campusHall(seed 4, 13 bays, 6 storeys)', make: () => campusHall({ seed: 4, bays: 13, storeys: 6 }), height: [27, 36] },
  { label: 'collegeGate()', make: () => collegeGate(), height: [9, 11.5] },
  { label: 'collegeWalk(24, seed 1)', make: () => collegeWalk({ length: 24, seed: 1 }), height: [4.5, 5.5], z: [0, 24] },
  { label: 'collegeWalk(40, seed 5)', make: () => collegeWalk({ length: 40, seed: 5 }), height: [4.5, 5.5], z: [0, 40] },
  { label: 'collegeWalk(12, seed 9)', make: () => collegeWalk({ length: 12, seed: 9 }), height: [4.5, 5.5], z: [0, 12] },
];

describe('props-b: campus hall, College Walk gate, College Walk', () => {
  for (const c of cases) {
    describe(c.label, () => {
      const prop = c.make();

      it('passes validateProp', () => {
        expect(validateProp(prop)).toEqual([]);
      });

      it('is deterministic', () => {
        expect(c.make()).toEqual(prop);
      });

      it('spends 60–1200 parts', () => {
        expect(prop.parts.length).toBeGreaterThanOrEqual(60);
        expect(prop.parts.length).toBeLessThanOrEqual(1200);
      });

      it('stays within its footprint (+1 m)', () => {
        const [fx, fz] = prop.footprint;
        for (const p of prop.parts) {
          const b = bounds(p);
          expect(Math.max(Math.abs(b.minX), Math.abs(b.maxX))).toBeLessThanOrEqual(fx + 1);
          expect(Math.max(Math.abs(b.minZ), Math.abs(b.maxZ))).toBeLessThanOrEqual(fz + 1);
        }
      });

      it('stands a plausible height', () => {
        const h = top(prop.parts);
        expect(h).toBeGreaterThanOrEqual(c.height[0]);
        expect(h).toBeLessThanOrEqual(c.height[1]);
      });

      if (c.z) {
        const [z0, z1] = c.z;
        it('runs from z = 0 to its length', () => {
          for (const p of prop.parts) {
            const b = bounds(p);
            expect(b.minZ).toBeGreaterThanOrEqual(z0 - 0.5);
            expect(b.maxZ).toBeLessThanOrEqual(z1 + 0.5);
          }
        });
      }
    });
  }

  it('campusHall varies with the seed and honours bays/storeys', () => {
    expect(campusHall({ seed: 1 })).not.toEqual(campusHall({ seed: 2 }));
    const narrow = campusHall({ seed: 1, bays: 7 });
    const wide = campusHall({ seed: 1, bays: 13 });
    expect(wide.footprint[0]).toBeGreaterThan(narrow.footprint[0] + 8);
    expect(top(campusHall({ seed: 1, storeys: 6 }).parts)).toBeGreaterThan(top(campusHall({ seed: 1, storeys: 3 }).parts) + 8);
  });

  it('campusHall defaults to ~40 m wide, front facing −z', () => {
    const hall = campusHall({ seed: 1 });
    expect(hall.footprint[0] * 2).toBeGreaterThan(38);
    expect(hall.footprint[0] * 2).toBeLessThan(44);
    // The entrance steps reach out toward −z, nothing comparable behind.
    const minZ = Math.min(...hall.parts.map((p) => bounds(p).minZ));
    const maxZ = Math.max(...hall.parts.map((p) => bounds(p).maxZ));
    expect(-minZ).toBeGreaterThan(maxZ + 2);
  });

  it('collegeWalk puts lamps every ~12 m on both sides, with banners', () => {
    const walk = collegeWalk({ length: 36, seed: 2 });
    const banners = walk.parts.filter((p) => p.tone === 'columbia');
    expect(banners.length).toBe(6);
    expect(banners.filter((p) => p.at[0] < 0).length).toBe(3);
  });
});
