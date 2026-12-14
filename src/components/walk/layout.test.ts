import { describe, expect, it } from 'vitest';
import { crossings } from './ground';
import { HALLS, HUB, LANDMARK_SPOTS, LAUNDRY, LETTERS, PARKED, PLAN, isBlocked, placedProps } from './layout';
import { TRAFFIC } from './life-motion';
import * as LANDMARKS from './props/landmarks';
import { K, LOOP, groundAt, onLoop, zoneAt } from './world';

describe('Morningside layout', () => {
  it('blocks inside a building, but not the far side of the planet from it', () => {
    const truck = PLAN.find((p) => p.prop === 'foodTruck')!;
    expect(isBlocked(onLoop(truck.s, truck.offset).dir)).toBe(true);
    // The antipode projects onto the truck's footprint; it is open road on Morningside.
    expect(isBlocked(onLoop(truck.s + LOOP / 2, -truck.offset).dir)).toBe(false);
    const low = PLAN.find((p) => p.prop === 'lowLibrary')!;
    expect(isBlocked(onLoop(low.s + LOOP / 2, -low.offset).dir)).toBe(false);
  });

  it('keeps every letter and the delivery spot on open ground', () => {
    expect(isBlocked(onLoop(HUB.s, HUB.offset).dir)).toBe(false);
    for (const l of LETTERS) expect(isBlocked(onLoop(l.s, l.offset).dir)).toBe(false);
  });
});

/** Raw plan s (before the K stretch) of the first placement of a prop. */
const rawS = (prop: string) => PLAN.find((p) => p.prop === prop)!.s / K;
const centred = (s: number) => (s > LOOP / K / 2 ? s - LOOP / K : s);

describe('the campus as an alum knows it', () => {
  // s grows west (toward Broadway); offset + is north (Low's side), − south (Butler's).
  const H = HALLS;
  const gates = PLAN.filter((p) => p.prop === 'collegeGate').map((p) => centred(p.s / K));
  const broadwayGate = Math.max(...gates), amsterdamGate = Math.min(...gates);

  it('puts Low north and Butler south on one axis, College Walk between the gates', () => {
    const low = PLAN.find((p) => p.prop === 'lowLibrary')!, butler = PLAN.find((p) => p.prop === 'butlerLibrary')!;
    expect(low.s).toBe(butler.s);
    expect(low.offset).toBeGreaterThan(0);
    expect(butler.offset).toBeLessThan(0);
    expect(amsterdamGate).toBeLessThan(0);
    expect(broadwayGate).toBeGreaterThan(0);
  });

  it('stands every hall on its side of the walk and its end of campus', () => {
    for (const h of [H.philosophy, H.kent, H.earl, H.dodge]) expect(h.offset).toBeGreaterThan(0);
    for (const h of [H.hamilton, H.johnJay, H.hartleyWallach, H.journalism]) expect(h.offset).toBeLessThan(0);
    // East (Amsterdam) halls at s < 0, west (Broadway) halls at s > 0, all between the gates.
    for (const h of [H.philosophy, H.kent, H.hamilton, H.johnJay, H.hartleyWallach]) expect(h.s).toBeLessThan(0);
    for (const h of [H.earl, H.dodge, H.journalism]) expect(h.s).toBeGreaterThan(0);
    for (const h of [H.philosophy, H.kent, H.earl, H.dodge, H.hamilton, H.johnJay, H.hartleyWallach, H.journalism]) {
      expect(h.s).toBeGreaterThan(amsterdamGate);
      expect(h.s).toBeLessThan(broadwayGate);
      expect(PLAN).toContainEqual(expect.objectContaining({ prop: 'campusHall', seed: h.seed, s: h.s * K, offset: h.offset }));
    }
    expect(H.philosophy.s).toBeLessThan(H.kent.s); // Philosophy by Amsterdam, Kent nearer Low
    expect(H.earl.offset).toBeGreaterThan(H.dodge.offset); // Earl up at Low Plaza's corner, Dodge on the walk
    expect(H.earl.s).toBeLessThan(H.dodge.s);
    expect(H.johnJay.offset).toBeLessThan(H.hamilton.offset); // John Jay south of Hamilton
  });

  it('keeps the sundial in the walk by the axis and The Thinker by Philosophy Hall', () => {
    const sundial = PLAN.find((p) => p.prop === 'sundial')!;
    expect(zoneAt(sundial.s)).toBe('college-walk');
    expect(Math.abs(sundial.offset)).toBeLessThan(7);
    expect(Math.abs(centred(sundial.s / K)) * K).toBeLessThan(12);
    const thinker = PLAN.find((p) => p.prop === 'thinker')!;
    expect(thinker.offset).toBeGreaterThan(0);
    expect(Math.abs(thinker.s / K - H.philosophy.s) * K).toBeLessThan(25);
  });

  it('puts the neighbourhood round the right corners: Barnard north past Broadway, the Hudson beyond Riverside', () => {
    expect(zoneAt(H.barnard.s * K)).toBe('broadway');
    expect(H.barnard.offset).toBeGreaterThan(0);
    expect(rawS('subwayEntrance')).toBeGreaterThan(broadwayGate);
    expect(zoneAt(H.presidentsHouse.s * K)).toBe('morningside');
    expect(H.presidentsHouse.offset).toBeGreaterThan(0);
  });
});

describe('landmark spots', () => {
  const names = Object.keys(LANDMARK_SPOTS);

  it('stands each landmark on dry ground, its scaled footprint inside its box', () => {
    for (const [name, { s, offset, scale, box }] of Object.entries(LANDMARK_SPOTS)) {
      expect({ name, inside: s >= box.s0 && s <= box.s1 && offset >= box.o0 && offset <= box.o1 }).toEqual({ name, inside: true });
      const placed = PLAN.find((p) => p.prop === name);
      expect({ name, placed: placed && [+(placed.s / K).toFixed(6), placed.offset, placed.scale] }).toEqual({ name, placed: [s, offset, scale] });
      // The prop's own footprint (x along the road, z away from it), scaled, with a metre of slack.
      const parts = LANDMARKS[name as keyof typeof LANDMARKS]().parts;
      const half = (i: 0 | 2) => Math.max(...parts.map((q) => Math.abs(q.at[i]) + q.size[i] / 2)) * scale;
      const alongRaw = (half(0) - 1) / K, across = half(2) - 1;
      expect({ name, fits: s - alongRaw >= box.s0 && s + alongRaw <= box.s1 && offset - across >= box.o0 && offset + across <= box.o1 }).toEqual({ name, fits: true });
      const wet: string[] = [];
      for (let rs = box.s0; rs <= box.s1; rs += 1)
        for (let o = box.o0; o <= box.o1; o += 1) if (groundAt(rs * K, o) === 'water') wet.push(`${name} ${rs}, ${o}`);
      expect(wet).toEqual([]);
    }
  });

  it('keeps the letters and the hub clear of the landmarks', () => {
    for (const l of [...LETTERS, HUB]) expect(isBlocked(onLoop(l.s, l.offset).dir)).toBe(false);
  });

  it('places nothing else in a spot, soft props and trees included', () => {
    for (const p of PLAN) {
      if (names.includes(p.prop) || p.along) continue;
      const rs = p.s / K;
      for (const [name, { box }] of Object.entries(LANDMARK_SPOTS))
        expect({ name, prop: p.prop, inside: rs >= box.s0 && rs <= box.s1 && p.offset >= box.o0 && p.offset <= box.o1 }).toEqual({ name, prop: p.prop, inside: false });
    }
  });

  it('puts each landmark on its real side of 116th', () => {
    const L = LANDMARK_SPOTS;
    expect(L.stPaulsChapel.offset).toBeGreaterThan(0);
    expect(L.stPaulsChapel.s).toBeLessThan(0); // north-east of Low
    expect(L.tomsRestaurant.offset).toBeLessThan(0);
    expect(zoneAt(L.tomsRestaurant.s * K)).toBe('broadway');
    for (const l of [L.riversideChurch, L.grantsTomb]) {
      expect(l.offset).toBeGreaterThan(0);
      expect(zoneAt(l.s * K)).toBe('broadway'); // up the drive from the corner where the loop turns south
    }
    expect(L.grantsTomb.offset).toBeGreaterThan(L.riversideChurch.offset); // 122nd, north of the church
    expect(zoneAt(L.morningsideStairs.s * K)).toBe('morningside');
    expect(zoneAt(L.stJohnTheDivine.s * K)).toBe('morningside');
    expect(L.stJohnTheDivine.offset).toBeLessThan(0);
  });
});

describe('warm details on the street', () => {
  const placed = placedProps();
  const cars = placed.filter((p) => p.pl.prop === 'parkedCar');
  const raw = (s: number) => s / K;
  /** World point of a prop-frame point. */
  const world = (f: (typeof placed)[number]['frame'], p: number[]) => [0, 1, 2].map((i) => f.origin[i]! + (f.x[i]! * p[0]! + f.y[i]! * p[1]! + f.z[i]! * p[2]!) * (f.scale ?? 1));
  /** A world point in a prop's own (unscaled) frame. */
  const local = (f: (typeof placed)[number]['frame'], w: number[]) => {
    const d = w.map((v, i) => v - f.origin[i]!), k = f.scale ?? 1;
    return [f.x, f.y, f.z].map((a) => (a[0]! * d[0]! + a[1]! * d[1]! + a[2]! * d[2]!) / k);
  };

  it('parks five cars, one a yellow cab, along the kerbs of Broadway’s and Amsterdam’s blocks', () => {
    expect(cars.length).toBe(5);
    expect(cars.filter((c) => c.pl.opts?.cab).length).toBe(1);
    expect(PARKED.length).toBe(5);
    for (const c of cars) {
      expect(['broadway', 'morningside']).toContain(zoneAt(c.pl.s));
      // Nose along the road, the kerb side 0.25 m off the kerb at |offset| 6, on asphalt.
      const along = onLoop(c.pl.s, c.pl.offset).forward;
      expect(Math.abs(c.frame.x.reduce((a, v, i) => a + v * along[i]!, 0))).toBeGreaterThan(0.99);
      const outer = Math.abs(c.pl.offset) + c.prop.footprint[1] - 0.1;
      expect(outer).toBeGreaterThan(5.6);
      expect(outer).toBeLessThan(6);
      for (const ds of [-2.3, 0, 2.3]) expect(groundAt(c.pl.s + ds, c.pl.offset)).toBe('asphalt');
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
    const apt = (s: number) => placed.find((p) => p.pl.prop === 'prewarApartment' && Math.abs(raw(p.pl.s) - s) < 1e-6)!;
    const east = apt(138), west = apt(157);
    const ends = [-LAUNDRY.length / 2, LAUNDRY.length / 2].map((x) => world(line.frame, [x, LAUNDRY.height, 0]));
    // One end at the outer rail of 138's fire escapes (x = −15.3 − 1.15 in its frame), within a landing's length; the other on 157's party wall (x = 15).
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
    for (const l of [...LETTERS, HUB]) expect(isBlocked(onLoop(l.s, l.offset).dir)).toBe(false);
    for (const c of cars) expect(isBlocked(onLoop(c.pl.s, c.pl.offset).dir)).toBe(true); // a parked car is solid
  });
});
