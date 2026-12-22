import { describe, expect, it } from 'vitest';
import { validateProp, type Part, type Prop } from '../kit';
import { partBounds } from '../life-motion';
import { backing } from '../signs';
import type { SignedProp } from '../signs-atlas';
import { CAR, CAR_PAINTS, SLOOP, laundryLine, parkedCar, puddle, sawhorse, sloop, trafficCone, tugboat } from './details';
import { lampPost } from './street';
import { prewarApartment, storefronts } from './broadway';

const box = (p: Prop) => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const q of p.parts) {
    const [a, b] = partBounds(q);
    for (let i = 0; i < 3; i++) (lo[i] = Math.min(lo[i]!, a[i]!)), (hi[i] = Math.max(hi[i]!, b[i]!));
  }
  return { lo, hi };
};

type Case = { label: string; make: () => Prop; height: [number, number] };
const cases: Case[] = [
  { label: 'parkedCar', make: () => parkedCar({ paint: 2 }), height: [1.4, 1.6] },
  { label: 'yellow cab', make: () => parkedCar({ cab: true }), height: [1.4, 1.6] },
  { label: 'trafficCone', make: trafficCone, height: [0.65, 0.8] },
  { label: 'sawhorse', make: sawhorse, height: [0.95, 1.1] },
  { label: 'laundryLine', make: () => laundryLine(7.3, 8.8, 2), height: [8.8, 9.3] },
  { label: 'puddle', make: () => puddle(1), height: [0.005, 0.02] },
  { label: 'sloop', make: () => sloop(2), height: [11, 12] },
  { label: 'tugboat', make: tugboat, height: [3.8, 4.5] },
];

describe('warm details', () => {
  for (const c of cases) {
    describe(c.label, () => {
      const p = c.make();
      it('validates', () => expect(validateProp(p)).toEqual([]));
      it('is deterministic', () => expect(JSON.stringify(c.make())).toBe(JSON.stringify(p)));
      it('stays inside its footprint (+0.15 m)', () => {
        const { lo, hi } = box(p);
        expect(Math.max(-lo[0]!, hi[0]!)).toBeLessThanOrEqual(p.footprint[0] + 0.15);
        expect(Math.max(-lo[2]!, hi[2]!)).toBeLessThanOrEqual(p.footprint[1] + 0.15);
      });
      it('has a plausible height', () => {
        const top = box(p).hi[1]!;
        expect(top).toBeGreaterThanOrEqual(c.height[0]);
        expect(top).toBeLessThanOrEqual(c.height[1]);
      });
    });
  }

  it('stands a car on its four wheels, in a muted paint that draws no masonry', () => {
    const car = parkedCar({ paint: 1 });
    const tyres = car.parts.filter((q) => q.tone === 'asphalt');
    expect(tyres.length).toBe(4);
    for (const t of tyres) expect(partBounds(t)[0][1]).toBeCloseTo(0, 6);
    expect(box(car).lo[1]).toBeCloseTo(0, 6);
    for (const paint of CAR_PAINTS) expect(['brick', 'brownstone', 'glass', 'red']).not.toContain(paint);
    expect(car.footprint).toEqual([CAR.L / 2 + 0.1, CAR.W / 2 + 0.1]);
    expect(parkedCar({ paint: 7 }).parts).toEqual(parkedCar({ paint: 2 }).parts); // wraps round the palette
  });

  it('parks a car in the same space whatever stands there: by its paint, its place in either city, or as a cab', () => {
    const places = Array.from({ length: 40 }, (_, spot) => (['new-york', 'san-francisco'] as const).map((city) => parkedCar({ spot, city }))).flat();
    const shapes = new Set<string>();
    for (const car of [parkedCar({ cab: true }), ...places]) {
      expect(validateProp(car)).toEqual([]);
      expect(car.footprint).toEqual([CAR.L / 2 + 0.1, CAR.W / 2 + 0.1]);
      shapes.add(car.parts[0]!.shape);
    }
    expect(shapes.size).toBe(8);
    expect(parkedCar({ cab: true, spot: 3, city: 'san-francisco' }).parts).toEqual(parkedCar({ cab: true }).parts);
  });

  it('bands a red cone in cream and stripes the sawhorse red and cream', () => {
    const cone = trafficCone();
    expect(cone.parts.some((q) => q.shape === 'cone' && q.tone === 'red')).toBe(true);
    expect(cone.parts.filter((q) => q.tone === 'cream').length).toBe(2);
    const board = sawhorse().parts.filter((q) => q.at[1] > 0.8 && (q.tone === 'red' || q.tone === 'cream'));
    expect(new Set(board.map((q) => q.tone))).toEqual(new Set(['red', 'cream']));
  });

  it('hangs the wash from a line that spans its gap, nothing lower than ~1.2 m below the brackets', () => {
    const line = laundryLine(7.3, 8.8, 2);
    const { lo, hi } = box(line);
    expect(hi[0]! - lo[0]!).toBeCloseTo(7.3, 1);
    expect(lo[1]!).toBeGreaterThan(8.8 - 1.7);
    const wash = line.parts.filter((q) => q.tone !== 'iron' && q.tone !== 'bark');
    expect(wash.length).toBeGreaterThanOrEqual(6);
    expect(new Set(wash.map((q) => q.tone)).size).toBeGreaterThanOrEqual(3);
  });

  it('lays a puddle flat on the asphalt as glass, so it reflects the sky, on a wet rim', () => {
    const p = puddle(3);
    expect(p.parts.filter((q) => q.tone === 'glass').length).toBe(3);
    for (const q of p.parts) expect(partBounds(q)[1][1]).toBeLessThan(0.02);
  });
});

describe('signs on the props that carry their boards', () => {
  const backed = (p: SignedProp) => (p.signs ?? []).filter((s) => !backing(p, s)).map((s) => `${s.cell} ${s.facing}`);

  it('backs every sign on a lamp post, a pre-war apartment and a storefront row', () => {
    expect(backed(lampPost())).toEqual([]);
    for (const seed of [1, 3, 5, 6, 7, 10, 13, 2024]) {
      expect(backed(prewarApartment({ seed }))).toEqual([]);
      expect(backed(storefronts({ seed, shops: 2 + (seed % 5) }))).toEqual([]);
    }
  });

  it('boards every shop: four plus the corner on an apartment, one per shop in a row, ghost signs on the ends', () => {
    const apt = prewarApartment({ seed: 5 });
    expect(apt.signs!.filter((s) => s.cell.startsWith('shop:')).length).toBe(5);
    expect(apt.signs!.filter((s) => s.cell === 'ghost:panel').length).toBe(1);
    const row = storefronts({ seed: 4, shops: 4 });
    expect(row.signs!.filter((s) => s.cell.startsWith('shop:')).length).toBe(4);
    expect(row.signs!.filter((s) => s.cell === 'ghost:wall').map((s) => s.facing).sort()).toEqual(['+x', '-x']);
  });

  it('keeps three window boxes of red geraniums on each apartment, within the part budget', () => {
    for (const seed of [1, 3, 5, 6, 7, 10, 13, 2024]) {
      const apt = prewarApartment({ seed });
      const blooms = apt.parts.filter((q: Part) => q.tone === 'red' && q.shape === 'sphere');
      expect(blooms.length).toBe(9);
      expect(apt.parts.length).toBeLessThanOrEqual(1200);
    }
  });

  it('stands a sloop’s sails over its hull, both sides of the mast, tall enough to clear the river wall', () => {
    const b = sloop(1);
    const sails = b.parts.filter((q) => q.shape === 'wedge' && q.size[0] < 0.1);
    expect(sails.length).toBe(2);
    const mast = b.parts.find((q) => q.shape === 'cylinder')!;
    const [lo0, hi0] = partBounds(sails[0]!), [lo1, hi1] = partBounds(sails[1]!);
    // One aft of the mast, one before it, neither past the hull's ends.
    expect(hi0[0]).toBeLessThanOrEqual(mast.at[0] + 0.05);
    expect(lo1[0]).toBeGreaterThanOrEqual(mast.at[0] - 0.05);
    for (const [lo, hi] of [[lo0, hi0], [lo1, hi1]]) expect(Math.max(-lo[0]!, hi[0]!)).toBeLessThanOrEqual(SLOOP.L / 2 + 0.3);
    expect(box(b).hi[1]).toBeGreaterThan(SLOOP.mast);
  });
});

