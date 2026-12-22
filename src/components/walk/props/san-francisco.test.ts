import { describe, expect, it } from 'vitest';
import { validateProp, type Part, type Prop } from '../kit';
import { partBounds } from '../life-motion';
import { CABLE_CAR, GATE, HOUSE_PAINTS, PYRAMID, SALESFORCE, cableCar, ferryBuilding, gateCableY, goldenGate, paintedLadies, palmTree, pyramidHalf, salesforceHalf, salesforceTower, transamerica, victorianRow } from './san-francisco';

const extent = (parts: Part[]) => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const q of parts) {
    const [a, b] = partBounds(q);
    for (let i = 0; i < 3; i++) (lo[i] = Math.min(lo[i]!, a[i]!)), (hi[i] = Math.max(hi[i]!, b[i]!));
  }
  return { lo, hi };
};
const tones = (p: Prop) => new Set(p.parts.map((q) => q.tone));

type Case = { label: string; make: () => Prop; height: [number, number]; budget: number };
const seeded = (label: string, make: (o: { seed: number }) => Prop, height: [number, number]): Case[] => [1, 2, 3, 4, 5].map((seed) => ({ label: `${label} (seed ${seed})`, make: () => make({ seed }), height, budget: label === 'palmTree' ? 340 : 600 }));
const cases: Case[] = [
  { label: 'goldenGate', make: goldenGate, height: [44, 46], budget: 500 },
  { label: 'transamerica', make: transamerica, height: [44, 45.5], budget: 500 },
  { label: 'ferryBuilding', make: ferryBuilding, height: [40, 42], budget: 600 },
  { label: 'salesforceTower', make: salesforceTower, height: [44, 46], budget: 500 },
  ...seeded('paintedLadies', paintedLadies, [13, 14.5]),
  ...seeded('victorianRow', victorianRow, [11.5, 14]),
  { label: 'cableCar', make: cableCar, height: [3.3, 3.7], budget: 300 },
  ...seeded('palmTree', palmTree, [8, 12]),
];

describe('San Francisco', () => {
  for (const c of cases) {
    describe(c.label, () => {
      const p = c.make();
      const { lo, hi } = extent(p.parts);
      it('validates within its part budget', () => {
        expect(validateProp(p)).toEqual([]);
        expect(p.parts.length).toBeLessThanOrEqual(c.budget);
        for (const q of p.parts) for (const v of [...q.at, ...q.size, ...(q.rot ?? [])]) expect(Number.isFinite(v)).toBe(true);
      });
      it('is deterministic', () => expect(JSON.stringify(c.make())).toBe(JSON.stringify(p)));
      it('stands on the ground at a plausible height', () => {
        expect(lo[1]).toBeLessThanOrEqual(0.01);
        expect(hi[1]).toBeGreaterThanOrEqual(c.height[0]);
        expect(hi[1]).toBeLessThanOrEqual(c.height[1]);
      });
      // A palm's footprint is its trunk: you walk under the fronds.
      if (p.name !== 'palm-tree')
        it('stays inside its footprint (+0.4 m of eaves)', () => {
          expect(Math.max(-lo[0]!, hi[0]!)).toBeLessThanOrEqual(p.footprint[0] + 0.4);
          expect(Math.max(-lo[2]!, hi[2]!)).toBeLessThanOrEqual(p.footprint[1] + 0.4);
        });
    });
  }

  it('sweeps the bridge cables down both ways in one unbroken curve that lands on the span ends', () => {
    const p = goldenGate();
    const cables = p.parts.filter((q) => q.shape === 'cylinder' && q.tone === 'red');
    expect(new Set(cables.map((q) => q.at[2]))).toEqual(new Set([-GATE.cableZ, GATE.cableZ]));
    const { lo, hi } = extent(cables);
    expect(hi[1]).toBeGreaterThan(GATE.top - 1);
    expect(-lo[0]!).toBeCloseTo(hi[0]!, 1);
    expect(hi[0]).toBeGreaterThan(GATE.span - 0.5);
    for (let x = 0; x < GATE.span; x += 2) {
      expect(gateCableY(x + 2)).toBeLessThan(gateCableY(x));
      expect(gateCableY(-x)).toBe(gateCableY(x));
    }
    expect(gateCableY(GATE.span)).toBeGreaterThan(GATE.deck);
    // Each run really ends where the next begins: the rotation points the part along the curve.
    const run = cables.filter((q) => q.at[2] > 0 && q.at[0] >= 0 && partBounds(q)[1][0]! > 0.5).sort((a, b) => a.at[0] - b.at[0]);
    for (let i = 1; i < run.length; i++) expect(Math.abs(partBounds(run[i - 1]!)[1][0]! - run[i]!.at[0])).toBeLessThan(0.3);
  });

  it('hangs every suspender from the cable to the deck, and steps the tower legs in as they rise', () => {
    const p = goldenGate();
    const hangers = p.parts.filter((q) => q.shape === 'box' && q.tone === 'red' && q.size[0] === 0.13);
    expect(hangers.length).toBe(40);
    for (const h of hangers) {
      expect(h.at[1]).toBe(GATE.deck);
      expect(h.at[1] + h.size[1]).toBeCloseTo(gateCableY(h.at[0]), 6);
    }
    const width = (y: number) => {
      const { lo, hi } = extent(p.parts.filter((q) => q.tone === 'red' && q.shape === 'box' && !q.rot && q.at[0] === 0 && q.at[2] === GATE.cableZ && q.at[1] <= y && q.at[1] + q.size[1] >= y));
      return hi[0]! - lo[0]!;
    };
    const w = [8, 20, 28, 35, 41].map(width);
    for (let i = 1; i < w.length; i++) expect(w[i]!).toBeLessThan(w[i - 1]!);
  });

  it('tapers the pyramid to a point, with plumb wings standing clear of the leaning walls', () => {
    expect(pyramidHalf(PYRAMID.tip)).toBe(0);
    const p = transamerica();
    const body = p.parts.find((q) => q.shape === 'pyramid')!;
    expect(body.at[1] + body.size[1]).toBeCloseTo(PYRAMID.tip, 6);
    const wings = p.parts.filter((q) => q.shape === 'box' && q.tone === 'cream' && !q.rot && q.size[1] > 10);
    expect(wings.length).toBe(2);
    expect(wings[0]!.at[0]).toBe(-wings[1]!.at[0]);
    for (const w of wings) expect(Math.abs(w.at[0]) + w.size[0] / 2).toBeGreaterThan(pyramidHalf(w.at[1] + w.size[1]) + 1);
    // Ribbon windows shrink floor by floor.
    const ribbons = p.parts.filter((q) => q.tone === 'glass' && q.size[1] === 0.82 && q.size[0] > q.size[2]);
    expect(ribbons.length).toBeGreaterThanOrEqual(15);
    for (let i = 1; i < ribbons.length; i++) expect(ribbons[i]!.size[0]).toBeLessThan(ribbons[i - 1]!.size[0]);
  });

  it('runs a long arcade on both sides of a tower with a clock on all four faces', () => {
    const p = ferryBuilding();
    const arches = p.parts.filter((q) => q.shape === 'cylinder' && q.tone === 'glass' && q.rot && q.size[0] === 2.1 && q.at[2] < -6 && Math.abs(q.at[0]) < 30);
    expect(arches.filter((q) => q.at[0] < 0).length).toBe(8);
    expect(arches.filter((q) => q.at[0] > 0).length).toBe(8);
    const dials = p.parts.filter((q) => q.shape === 'cylinder' && q.tone === 'cream' && q.size[0] === 3.7);
    expect(dials.length).toBe(4);
    expect(new Set(dials.map((q) => q.at[1])).size).toBe(1);
    expect(p.footprint[0]).toBeGreaterThan(p.footprint[1] * 3.5);
  });

  it('narrows Salesforce Tower without a step back out, slowly and then fast', () => {
    for (let y = 0; y < SALESFORCE.top; y++) expect(salesforceHalf(y + 1)).toBeLessThanOrEqual(salesforceHalf(y));
    const third = SALESFORCE.top / 3;
    expect(salesforceHalf(0) - salesforceHalf(third)).toBeLessThan((salesforceHalf(2 * third) - salesforceHalf(3 * third)) / 2);
    const floors = salesforceTower().parts.filter((q) => q.shape === 'cylinder' && q.tone === 'glass' && q.at[0] > 0 && q.at[2] > 0);
    expect(floors.length).toBeGreaterThanOrEqual(15); // rounded corners all the way up
  });

  it('paints every house in a row differently, and never in masonry', () => {
    for (const t of ['brick', 'brownstone', 'glass']) expect(HOUSE_PAINTS).not.toContain(t);
    for (let seed = 0; seed < 20; seed++)
      for (const make of [paintedLadies, victorianRow]) {
        const bodies = make({ seed }).parts.filter((q) => q.shape === 'box' && q.at[1] === 0 && q.size[2] === 12);
        expect(bodies.length).toBeGreaterThanOrEqual(3);
        expect(bodies.length).toBeLessThanOrEqual(4);
        expect(new Set(bodies.map((q) => q.tone)).size).toBe(bodies.length);
        for (const b of bodies) expect(HOUSE_PAINTS).toContain(b.tone);
      }
    expect(JSON.stringify(paintedLadies({ seed: 1 }))).not.toBe(JSON.stringify(paintedLadies({ seed: 2 })));
    expect(JSON.stringify(victorianRow({ seed: 1 }))).not.toBe(JSON.stringify(victorianRow({ seed: 2 })));
  });

  it('gives each Painted Lady a gable and a stoop, each flat front a garage', () => {
    const ladies = paintedLadies({ seed: 3 });
    const houses = ladies.parts.filter((q) => q.shape === 'box' && q.at[1] === 0 && q.size[2] === 12);
    for (const h of houses) {
      const gable = ladies.parts.filter((q) => q.shape === 'wedge' && q.tone === h.tone && q.size[0] > 11 && Math.abs(q.at[0] - h.at[0]) < 3.2);
      expect(gable.length).toBe(2);
      const treads = ladies.parts.filter((q) => q.shape === 'box' && q.tone === 'limestone' && q.size[0] === 1.7 && Math.abs(q.at[0] - h.at[0]) < 3.2);
      expect(treads.length).toBe(8);
    }
    const doors = victorianRow({ seed: 3 }).parts.filter((q) => q.shape === 'box' && q.size[0] === 2.7 && q.size[1] === 2.2 && q.at[1] === 0);
    expect(doors.length).toBe(4);
  });

  it('leaves the cable car open at both ends, on eight wheels, under a clerestory', () => {
    const p = cableCar();
    const { L, W, floor, roof } = CABLE_CAR;
    const wheels = p.parts.filter((q) => q.shape === 'cylinder' && q.tone === 'iron' && q.size[0] === 0.58);
    expect(wheels.length).toBe(8);
    for (const w of wheels) expect(partBounds(w)[0][1]).toBeCloseTo(0, 6);
    // Above seat-back height, nothing wider than a post stands on the open platforms.
    const y = floor + 1.6;
    for (const q of p.parts) {
      const [a, b] = partBounds(q);
      if (a[1]! < y && b[1]! > y && Math.abs(q.at[0]) > 1.4) expect(b[0]! - a[0]!).toBeLessThan(0.3);
    }
    expect(extent(p.parts.filter((q) => q.tone === 'glass')).hi[1]).toBeGreaterThan(roof);
    const boards = p.parts.filter((q) => q.tone === 'bark' && q.size[0] > 7 && Math.abs(q.at[2]) > 1);
    expect(boards.length).toBe(2);
    expect(L).toBeGreaterThan(3 * W);
  });

  it('holds the palm\'s crown at the top of a bare trunk', () => {
    const p = palmTree({ seed: 7 });
    expect(tones(p)).toContain('leaf');
    const fronds = p.parts.filter((q) => (q.tone === 'leaf' || q.tone === 'leafDeep') && q.shape !== 'sphere');
    const { lo, hi } = extent(fronds);
    expect(lo[1]).toBeGreaterThan(4);
    expect(hi[0]! - lo[0]!).toBeGreaterThan(5);
    expect(fronds.filter((q) => q.shape === 'cone').length * 3).toBe(fronds.length); // every frond ends in a point
  });
});
