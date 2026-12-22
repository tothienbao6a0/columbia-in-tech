import { describe, expect, it } from 'vitest';
import type { Part, Prop, Tone } from '../kit';
import { brownstoneRow, prewarApartment, storefronts } from './broadway';
import { SIDES, areaOf, blankSquare, coplanar, type Side } from './inspect';
import { brooklynTower, chryslerBuilding, empireState, flatiron, loftBuilding, officeTower, partBounds, washingtonArch } from './new-york';
import { ferryBuilding, goldenGate, paintedLadies, salesforceTower, transamerica, victorianRow } from './san-francisco';

/**
 * Every side of every hand-made building is walked past at eye level, so every
 * side is held to the same rules: it has openings, no part of it is a blank
 * slab, and nothing on it flickers. The footprints are what layout.ts packs.
 */
type Case = {
  name: string;
  make: (seed: number) => Prop;
  seeds?: number;
  footprint?: [number, number];
  /** Least glass and doors on each side below 9 m, m². */
  openings: number;
  /** The biggest square of a wall that one part may fill, m. */
  blank: number;
  /** Most parts. */
  budget: number;
};

const cases: Case[] = [
  { name: 'flatiron', make: flatiron, footprint: [8, 11.3], openings: 20, blank: 2.5, budget: 600 },
  { name: 'empireState', make: empireState, footprint: [9.3, 7.8], openings: 25, blank: 2.5, budget: 300 },
  { name: 'chryslerBuilding', make: chryslerBuilding, footprint: [7.2, 6.9], openings: 25, blank: 2.5, budget: 400 },
  { name: 'transamerica', make: transamerica, openings: 15, blank: 10, budget: 200 }, // its wings are blank in life
  { name: 'ferryBuilding', make: ferryBuilding, openings: 25, blank: 4, budget: 600 },
  { name: 'salesforceTower', make: salesforceTower, openings: 40, blank: 2.5, budget: 500 },
  { name: 'officeTower', make: (seed) => officeTower({ seed }), seeds: 16, openings: 20, blank: 3.25, budget: 200 },
  { name: 'loftBuilding', make: (seed) => loftBuilding({ seed }), seeds: 16, openings: 9, blank: 3.5, budget: 500 },
  { name: 'prewarApartment', make: (seed) => prewarApartment({ seed }), seeds: 6, openings: 9, blank: 5.25, budget: 1200 },
  { name: 'brownstoneRow', make: (seed) => brownstoneRow({ seed, houses: 5 }), seeds: 12, openings: 9, blank: 5, budget: 1200 },
  { name: 'storefronts', make: (seed) => storefronts({ seed, shops: 5 }), seeds: 12, openings: 6, blank: 5, budget: 700 },
  { name: 'paintedLadies', make: (seed) => paintedLadies({ seed }), seeds: 12, openings: 9, blank: 4, budget: 600 },
  { name: 'victorianRow', make: (seed) => victorianRow({ seed }), seeds: 12, openings: 12, blank: 4, budget: 600 },
];

const OPEN: readonly Tone[] = ['glass'];
/** The prewar's painted sign is a blank on purpose: the lettering is drawn on it (signs.ts). */
const painted = (q: Part) => q.tone === 'cream' && q.size[1] === 6;
const each = (c: Case) => Array.from({ length: c.seeds ?? 1 }, (_, seed) => ({ seed, p: c.make(seed) }));

describe('every side of every building', () => {
  for (const c of cases)
    describe(c.name, () => {
      const all = each(c);
      it('stands on the ground, inside its footprint and its budget', () => {
        for (const { seed, p } of all) {
          const b = p.parts.map(partBounds);
          const low = Math.min(...b.map((q) => q.min[1])); // the ferry building's pier goes down into the bay
          expect(low, `seed ${seed}`).toBeLessThanOrEqual(0);
          expect(low, `seed ${seed}`).toBeGreaterThan(c.name === 'ferryBuilding' ? -1.01 : -0.05);
          for (const [k, half] of [[0, p.footprint[0]], [2, p.footprint[1]]] as const) expect(Math.max(...b.flatMap((q) => [-q.min[k], q.max[k]])), `seed ${seed}`).toBeLessThanOrEqual(half + 0.5);
          expect(p.parts.length, `seed ${seed}`).toBeLessThanOrEqual(c.budget);
        }
      });
      it('has glass on all four sides at street level', () => {
        for (const { seed, p } of all) for (const side of SIDES) expect(areaOf(p, side, OPEN, 9), `seed ${seed} ${side}`).toBeGreaterThan(c.openings);
      });
      it('has no blank wall', () => {
        for (const { seed, p } of all)
          for (const side of SIDES) {
            const b = blankSquare(p, side, painted);
            expect(b.size, `seed ${seed} ${side}: ${b.part?.tone} at ${b.y} m`).toBeLessThanOrEqual(c.blank);
          }
      });
      it('has no flickering faces', () => {
        for (const { seed, p } of all.slice(0, 4)) {
          const c0 = coplanar(p.parts, 0.12);
          expect(c0.length, `seed ${seed}: ${c0.slice(0, 4).join('; ')}`).toBeLessThanOrEqual(0);
        }
      }, 30_000);
    });

  it('dresses the ends of the arch, and keeps the bridges open', () => {
    for (const side of ['left', 'right'] as Side[]) expect(blankSquare(washingtonArch(), side).size).toBeLessThanOrEqual(2.5);
    for (const side of SIDES) expect(blankSquare(brooklynTower(), side).size).toBeLessThanOrEqual(3.25);
    expect(goldenGate().parts.length).toBeLessThanOrEqual(320);
  });

  it('gives neighbours of one kind different walls', () => {
    for (const c of cases.filter((k) => k.seeds)) {
      const looks = new Set(each(c).map(({ p }) => p.parts.map((q) => q.tone).join()));
      expect(looks.size, c.name).toBeGreaterThanOrEqual(c.seeds! - 1);
    }
  });
});
