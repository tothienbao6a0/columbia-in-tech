import { describe, expect, it } from 'vitest';
import { crossings } from './ground';
import { HUB, LANDMARKS, LAUNDRY, TOUR, PARKED, PLAN, isBlocked, outline, overlapping, placedProps, type Rect } from './layout';
import { TRAFFIC } from './life-motion';
import { streetUnder } from './network';
import { K, LOOP, SIDE, SIDE_STREETS, cityAt, groundAt, latitudeAt, onLoop, onSideStreet, sideStreetAt, zoneAt } from './world';

describe('the street plan', () => {
  it('blocks inside a building, but not the far side of the planet from it', () => {
    const truck = PLAN.find((p) => p.prop === 'foodTruck')!;
    expect(isBlocked(onLoop(truck.s, truck.offset).dir)).toBe(true);
    // The antipode projects onto the truck's footprint; it is open ground.
    expect(isBlocked(onLoop(truck.s + LOOP / 2, -truck.offset).dir)).toBe(false);
    const flat = PLAN.find((p) => p.prop === 'flatiron')!;
    expect(isBlocked(onLoop(flat.s, flat.offset).dir)).toBe(true);
    expect(isBlocked(onLoop(flat.s + LOOP / 2, 0).dir)).toBe(false);
  });

  it('keeps every letter and the delivery spot on open ground', () => {
    expect(isBlocked(onLoop(HUB.s, HUB.offset).dir)).toBe(false);
    for (const l of TOUR) expect(isBlocked(onLoop(l.s, l.offset).dir)).toBe(false);
  });
});

const SCENERY = new Set(['planeTree', 'palmTree', 'lampPost', 'puddle', 'hedge', 'laundryLine', 'bench', 'trafficCone', 'sawhorse', 'streetSign', 'trafficLight']);
const lots = placedProps()
  .filter((p) => !p.pl.along && !SCENERY.has(p.pl.prop))
  .map(({ pl, prop, frame }) => ({ pl, lot: { frame, hx: prop.footprint[0] * (frame.scale ?? 1), hz: prop.footprint[1] * (frame.scale ?? 1) } satisfies Rect }));
const buildings = lots.filter(({ lot }) => lot.hx * lot.hz > 12 && lot.hx > 2.5);
const name = (p: { pl: { prop: string; s: number; offset: number } }) => `${p.pl.prop} at ${(p.pl.s / K).toFixed(1)}, ${p.pl.offset.toFixed(1)}`;

describe('two cities, no campus', () => {
  it('stands each city’s landmarks in that city, the skyline’s on the right, on the rim', () => {
    const NY = ['flatiron', 'chryslerBuilding', 'empireState', 'washingtonArch', 'tomsRestaurant'] as const;
    const SF = ['ferryBuilding', 'goldenGate', 'salesforceTower', 'transamerica'] as const;
    for (const n of NY) expect({ n, city: cityAt(LANDMARKS[n].s * K) }).toEqual({ n, city: 'new-york' });
    for (const n of SF) expect({ n, city: cityAt(LANDMARKS[n].s * K) }).toEqual({ n, city: 'san-francisco' });
    for (const n of ['flatiron', 'chryslerBuilding', 'empireState', 'ferryBuilding', 'goldenGate', 'transamerica'] as const) expect(LANDMARKS[n].offset).toBeGreaterThan(0);
    // Every one of them is placed, where it says.
    for (const [prop, at] of Object.entries(LANDMARKS)) expect(PLAN).toContainEqual(expect.objectContaining({ prop, s: at.s * K, offset: at.offset }));
    // The bridge towers and the ferry's pier stand in the bay; everything else on dry ground.
    for (const n of ['brooklynTower', 'goldenGate'] as const) expect(groundAt(LANDMARKS[n].s * K, LANDMARKS[n].offset)).toBe('water');
    for (const n of [...NY, 'salesforceTower', 'transamerica'] as const) expect({ n, wet: groundAt(LANDMARKS[n].s * K, LANDMARKS[n].offset) === 'water' }).toEqual({ n, wet: false });
  });

  it('leaves nothing of the campus standing', () => {
    const gone = /^(low|butler|campusHall|college|thinker|sundial|stPauls|riversideChurch|grants|morningside|stJohn)/;
    expect(PLAN.filter((p) => gone.test(p.prop))).toEqual([]);
  });

  it('fills both streets with their own houses: brownstones only in New York, victorians only in San Francisco', () => {
    for (const p of PLAN) {
      if (p.prop === 'brownstoneRow') expect(cityAt(p.s)).toBe('new-york');
      if (p.prop === 'victorianRow' || p.prop === 'paintedLadies') expect(cityAt(p.s)).toBe('san-francisco');
    }
  });
});

describe('buildings on bent streets', () => {
  it('stands no building in another, on the inside of a bend or round a corner', () => {
    const into: string[] = [];
    for (const [i, a] of buildings.entries()) for (const b of buildings.slice(i + 1)) if (overlapping(a.lot, b.lot)) into.push(`${name(a)} / ${name(b)}`);
    expect(buildings.length).toBeGreaterThan(80);
    expect(into).toEqual([]);
  });

  it('keeps every building off the roads: the loop, the side streets and the avenues', () => {
    const over: string[] = [];
    for (const b of buildings) {
      if (['foodTruck', 'cableCar', 'parkedCar', 'halalCart', 'busShelter', 'subwayEntrance', 'cafeTables', 'bikeDock', 'brooklynTower', 'goldenGate', 'ferryBuilding', 'sloop', 'tugboat', 'sidewalkShed'].includes(b.pl.prop)) continue;
      for (const p of outline(b.lot)) {
        const side = sideStreetAt(p.s, p.offset);
        // Room to walk on the side street's sidewalk (its kerb is at 3.8).
        if (side && Math.abs(side.across) < SIDE.half - 0.4) over.push(`${name(b)} in a side street`);
        if (groundAt(p.s, p.offset) === 'asphalt') over.push(`${name(b)} on the road`);
      }
    }
    expect(over).toEqual([]);
  });

  it('leaves both sidewalks and the crown of every side street open to walk, from end to end', () => {
    const shut: string[] = [];
    for (const x of SIDE_STREETS)
      for (let o = x.from + 1; o < 88; o += 0.5) {
        const at = (m: number) => onLoop(x.s + m / Math.cos(latitudeAt(x.s, x.side * o) / 130), x.side * o).dir;
        if (isBlocked(at(0))) shut.push(`${(x.s / K).toFixed(0)}, ${x.side * o}`);
        for (const m of [1, -1]) if (![4, 5.9].some((w) => !isBlocked(at(m * w)))) shut.push(`${(x.s / K).toFixed(0)}, ${x.side * o} sidewalk`);
      }
    expect(shut).toEqual([]);
  });

  it('puts letters round corners: on the loop, down side streets and on the avenues', () => {
    const kinds = TOUR.map((l) => { const u = streetUnder(l)!; expect({ l, on: !!u }).toEqual({ l, on: true }); return Math.abs(l.offset) < 12 ? 'loop' : onSideStreet(l.s, l.offset) ? 'side' : 'avenue'; });
    for (const k of ['loop', 'side', 'avenue']) expect(kinds.filter((x) => x === k).length).toBeGreaterThanOrEqual(2);
  });

  it('makes the bay solid but for the pier, and no one can walk out over the water', () => {
    expect(isBlocked(onLoop(280 * K, 20).dir)).toBe(true);
    expect(isBlocked(onLoop(280 * K, 5).dir)).toBe(false);
    expect(isBlocked(onLoop(216 * K, 12).dir)).toBe(false);
  });
});

describe('warm details on the street', () => {
  const placed = placedProps();
  const all = placed.filter((p) => p.pl.prop === 'parkedCar');
  /** Those on the loop's own kerbs; the rest stand along the side streets. */
  const cars = all.filter((c) => Math.abs(c.pl.offset) < 6), side = all.filter((c) => Math.abs(c.pl.offset) >= 6);
  const raw = (s: number) => s / K;
  /** World point of a prop-frame point. */
  const world = (f: (typeof placed)[number]['frame'], p: number[]) => [0, 1, 2].map((i) => f.origin[i]! + (f.x[i]! * p[0]! + f.y[i]! * p[1]! + f.z[i]! * p[2]!) * (f.scale ?? 1));
  /** A world point in a prop's own (unscaled) frame. */
  const local = (f: (typeof placed)[number]['frame'], w: number[]) => {
    const d = w.map((v, i) => v - f.origin[i]!), k = f.scale ?? 1;
    return [f.x, f.y, f.z].map((a) => (a[0]! * d[0]! + a[1]! * d[1]! + a[2]! * d[2]!) / k);
  };

  it('parks five cars, one a yellow cab, along the kerbs of the two streets', () => {
    expect(cars.length).toBe(5);
    expect(cars.filter((c) => c.pl.opts?.cab).length).toBe(1);
    expect(PARKED.length).toBe(5);
    for (const c of cars) {
      expect(['broadway', 'hillside']).toContain(zoneAt(c.pl.s));
      // Nose along the road, the kerb side 0.25 m off the kerb at |offset| 6, on asphalt.
      const along = onLoop(c.pl.s, c.pl.offset).forward;
      expect(Math.abs(c.frame.x.reduce((a, v, i) => a + v * along[i]!, 0))).toBeGreaterThan(0.99);
      const outer = Math.abs(c.pl.offset) + c.prop.footprint[1] - 0.1;
      expect(outer).toBeGreaterThan(5.6);
      expect(outer).toBeLessThan(6);
      for (const ds of [-2.3, 0, 2.3]) expect(groundAt(c.pl.s + ds, c.pl.offset)).toBe('asphalt');
    }
  });

  it('parks along the side streets too, at the kerb on asphalt, leaving the crown of the road clear', () => {
    expect(side.length).toBeGreaterThanOrEqual(SIDE_STREETS.length);
    for (const c of side) {
      const st = sideStreetAt(c.pl.s, c.pl.offset)!;
      const out = onLoop(st.street.s, c.pl.offset);
      expect(Math.abs(c.frame.x.reduce((a, v, i) => a + v * out.right[i]!, 0))).toBeGreaterThan(0.99); // nose along the street
      expect(Math.abs(st.across) + c.prop.footprint[1] - 0.1).toBeLessThan(SIDE.road + 0.05);
      expect(Math.abs(st.across) - c.prop.footprint[1]).toBeGreaterThan(1);
      for (const p of outline({ frame: c.frame, hx: c.prop.footprint[0] - 0.3, hz: c.prop.footprint[1] - 0.15 })) expect(groundAt(p.s, p.offset)).toBe('asphalt');
    }
  });

  it('parks nowhere near a crosswalk or a hydrant, and well inside the traffic’s U-turns', () => {
    for (const c of cars) {
      for (const x of crossings()) expect(Math.abs(c.pl.s - x)).toBeGreaterThan(8);
      for (const h of PLAN.filter((p) => p.prop === 'hydrant')) expect(Math.hypot(c.pl.s - h.s, c.pl.offset - h.offset)).toBeGreaterThan(5);
      const track = TRAFFIC.find(({ track: t }) => c.pl.s > t.a && c.pl.s < t.b)!.track;
      expect(Math.min(c.pl.s - track.a, track.b - c.pl.s)).toBeGreaterThan(22);
    }
  });

  it('sets the cones and sawhorse in the parking lane by the sidewalk shed, clear of the sidewalk', () => {
    const shed = PLAN.find((p) => p.prop === 'sidewalkShed')!;
    const works = PLAN.filter((p) => p.prop === 'trafficCone' || p.prop === 'sawhorse');
    expect(works.length).toBe(3);
    for (const w of works) {
      expect(Math.sign(w.offset)).toBe(Math.sign(shed.offset));
      expect(Math.abs(w.s - shed.s)).toBeLessThan((shed.opts!.length! / 2) + 5);
      expect(groundAt(w.s, w.offset + Math.sign(w.offset) * 0.3)).toBe('asphalt');
    }
  });

  it('lays the puddles on the asphalt, apart from the parked cars', () => {
    const puddles = PLAN.filter((p) => p.prop === 'puddle');
    expect(puddles.length).toBe(2);
    for (const p of puddles) {
      for (const [ds, dof] of [[-1, 0], [1, 0], [0, -0.6], [0, 0.6]]) expect(groundAt(p.s + ds, p.offset + dof)).toBe('asphalt');
      for (const c of cars) expect(Math.hypot(p.s - c.pl.s, p.offset - c.pl.offset)).toBeGreaterThan(4);
    }
  });

  it('strings the laundry line from one apartment’s fire escape to the next one’s party wall', () => {
    const line = placed.find((p) => p.pl.prop === 'laundryLine')!;
    expect(raw(line.pl.s)).toBeCloseTo(LAUNDRY.s);
    const { length, height } = LAUNDRY.opts;
    const apt = (s: number) => placed.find((p) => p.pl.prop === 'prewarApartment' && Math.abs(raw(p.pl.s) - s) < 1e-6)!;
    const east = apt(149), west = apt(166.5);
    const ends = [-length / 2, length / 2].map((x) => world(line.frame, [x, height, 0]));
    // One end at the outer rail of the first one's fire escapes (x = −15.3 − 1.15 in its frame), within a landing's length; the other on the second one's party wall (x = 15).
    const [a, b] = [local(east.frame, ends[1]!), local(west.frame, ends[0]!)];
    expect(Math.abs(a[0]! + 16.45)).toBeLessThan(0.2);
    expect(Math.abs(Math.abs(a[2]!) - 4.05)).toBeLessThan(2.4);
    expect(Math.abs(b[0]! - 15)).toBeLessThan(0.2);
    // Below the ghost sign (its foot at y 18 of the building), above the limestone base (8).
    for (const p of [a, b]) {
      expect(p[1]!).toBeGreaterThan(8);
      expect(p[1]!).toBeLessThan(18 - 1.6);
    }
  });

  it('keeps the letters, the hub and the walkers’ ground clear of everything new', () => {
    for (const l of [...TOUR, HUB]) expect(isBlocked(onLoop(l.s, l.offset).dir)).toBe(false);
    for (const c of cars) expect(isBlocked(onLoop(c.pl.s, c.pl.offset).dir)).toBe(true); // a parked car is solid
  });
});
