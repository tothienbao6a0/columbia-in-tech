import { describe, expect, it } from 'vitest';
import { validateProp, type Prop } from '../kit';
import { coplanar } from './inspect';
import { ARCH, BRIDGE, EMPIRE_TOP, OFFICE_KINDS, brooklynTower, chryslerBuilding, crownSprings, empireState, flatiron, loftBuilding, officeKind, officeTower, partBounds, washingtonArch } from './new-york';

const top = (p: Prop) => Math.max(...p.parts.map((q) => partBounds(q).max[1]));
const SEEDS = [0, 1, 2, 3, 4, 5, 6, 7, 11, 42, 1234];

type Case = { label: string; make: () => Prop; height: [number, number]; parts: [number, number] };
const cases: Case[] = [
  { label: 'flatiron', make: flatiron, height: [27, 36], parts: [150, 600] },
  { label: 'empireState', make: empireState, height: [43, 46], parts: [120, 600] },
  { label: 'chryslerBuilding', make: chryslerBuilding, height: [38, 44], parts: [150, 600] },
  { label: 'brooklynTower', make: brooklynTower, height: [26, 32], parts: [150, 600] },
  { label: 'washingtonArch', make: washingtonArch, height: [16, 19], parts: [120, 600] },
  ...SEEDS.map((seed): Case => ({ label: `officeTower(${seed})`, make: () => officeTower({ seed }), height: [21, 37], parts: [80, 299] })),
  ...SEEDS.map((seed): Case => ({ label: `loftBuilding(${seed})`, make: () => loftBuilding({ seed }), height: [18, 30], parts: [250, 500] })),
];

describe('new york props', () => {
  for (const c of cases) {
    describe(c.label, () => {
      const p = c.make();

      it('passes validateProp', () => {
        expect(validateProp(p)).toEqual([]);
      });

      it('is deterministic', () => {
        expect(c.make()).toEqual(p);
      });

      it('stands on the ground inside a tight footprint, at a plausible height', () => {
        const b = p.parts.map(partBounds);
        expect(Math.min(...b.map((q) => q.min[1]))).toBeCloseTo(0, 6);
        for (const [k, half] of [[0, p.footprint[0]], [2, p.footprint[1]]] as const) {
          const reach = Math.max(...b.flatMap((q) => [-q.min[k], q.max[k]]));
          expect(reach).toBeLessThanOrEqual(half + 1e-6);
          expect(reach).toBeGreaterThan(half - 0.11);
        }
        expect(top(p)).toBeGreaterThanOrEqual(c.height[0]);
        expect(top(p)).toBeLessThanOrEqual(c.height[1]);
      });

      it('has a lean part count', () => {
        expect(p.parts.length).toBeGreaterThanOrEqual(c.parts[0]);
        expect(p.parts.length).toBeLessThanOrEqual(c.parts[1]);
      });

      it('has no flickering faces', () => {
        expect(coplanar(p.parts, 0.1)).toEqual([]);
      });
    });
  }

  it('narrows the Flatiron to a prow at −z', () => {
    const { parts } = flatiron();
    const widthNear = (z: number) => Math.max(...parts.filter((q) => Math.abs(q.at[2] - z) < 1.2 && q.size[1] > 3).map((q) => Math.abs(q.at[0])));
    expect(widthNear(9)).toBeGreaterThan(widthNear(0) * 1.4);
    expect(widthNear(0)).toBeGreaterThan(widthNear(-9) * 1.8);
    // The prow is round: a stack of cylinders on the axis is the furthest forward thing at street level.
    const prow = parts.filter((q) => q.shape === 'cylinder' && q.at[0] === 0 && q.at[2] < -10 && !q.rot);
    expect(prow.length).toBeGreaterThan(8);
  });

  it('keeps the skyline in order', () => {
    expect(top(empireState())).toBeCloseTo(EMPIRE_TOP, 5);
    expect(top(empireState())).toBeGreaterThan(top(chryslerBuilding()));
    expect(top(chryslerBuilding())).toBeGreaterThan(top(flatiron()) + 5);
    expect(top(flatiron())).toBeGreaterThan(top(washingtonArch()) + 5);
  });

  it('steps the Empire State back as it rises', () => {
    const { parts } = empireState();
    const widthAt = (y: number) => Math.max(...parts.map(partBounds).filter((b) => b.min[1] <= y && b.max[1] >= y).map((b) => b.max[0]));
    const w = [2, 8, 12, 20, 34, 38, 43].map(widthAt);
    for (let i = 1; i < w.length; i++) expect(w[i]!).toBeLessThan(w[i - 1]!);
  });

  it('nests every Chrysler arch inside the one below', () => {
    for (const { half, below } of crownSprings()) expect(half).toBeLessThan(below);
    // Six vaults each way, and the same fan of triangles on all four faces.
    const { parts } = chryslerBuilding();
    expect(parts.filter((q) => q.shape === 'cylinder' && q.rot && q.tone === 'granite')).toHaveLength(12);
    const fans = parts.filter((q) => q.shape === 'pyramid' && q.tone === 'glass').length;
    expect(fans % 4).toBe(0);
    expect(fans).toBeGreaterThan(80);
  });

  /** Is the point inside any box or arch wedge? Enough to prove an opening is open. */
  const blocked = (p: Prop, x: number, y: number) => p.parts.some((q) => {
    if (q.shape !== 'box' || q.size[2] < 1.5 || q.rot?.some(Boolean)) return false;
    const b = partBounds(q);
    return b.min[0] < x && b.max[0] > x && b.min[1] < y && b.max[1] > y;
  });

  it('leaves the arches open', () => {
    const arch = washingtonArch();
    for (const y of [1, 5, ARCH.spring, ARCH.crown - 0.6]) expect(blocked(arch, 0.1, y)).toBe(false);
    expect(blocked(arch, 0.1, ARCH.crown + 0.6)).toBe(true);
    const bridge = brooklynTower();
    for (const x of [-2.85, 2.85]) for (const y of [BRIDGE.deck + 2, BRIDGE.deck + 6, BRIDGE.deck + 10]) expect(blocked(bridge, x, y)).toBe(false);
    expect(blocked(bridge, 0, BRIDGE.deck + 6)).toBe(true);
  });

  it('gives each kind of office tower in any run of four seeds, and varies within a kind', () => {
    expect(new Set([40, 41, 42, 43].map(officeKind)).size).toBe(OFFICE_KINDS.length);
    expect(officeTower({ seed: 1 })).not.toEqual(officeTower({ seed: 5 }));
    expect(loftBuilding({ seed: 1 })).not.toEqual(loftBuilding({ seed: 2 }));
  });
});
