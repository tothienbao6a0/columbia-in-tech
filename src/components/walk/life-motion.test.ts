import { describe, expect, it, vi } from 'vitest';

// layout.ts imports '@/data/site'; vitest has no '@' alias configured, so point it at the real file.
vi.mock('@/data/site', () => import('../../data/site'));

import { buildWorld, isBlocked, placedProps } from './layout';
import {
  FLOCKS,
  LAWNS,
  LION_BODY,
  PIGEON,
  PIGEON_FLY,
  PIGEON_IDLE,
  STANDERS,
  TABLES,
  TAU,
  TRAFFIC,
  VEHICLE_WIDTH,
  YIELD,
  WALKERS,
  cafeSeats,
  createPigeon,
  createSquirrel,
  crosswalkDistance,
  follow,
  gait,
  gather,
  idle,
  keepOutOf,
  laneAt,
  laneShift,
  legFK,
  legIK,
  newPose,
  partBounds,
  peck,
  pigeonHeight,
  rng,
  roadKeepOuts,
  sidestep,
  stepPigeon,
  stepSquirrel,
  stepTraffic,
  stopSpeed,
  streetFrame,
  streetHeading,
  streetOf,
  stroll,
  yieldTo,
  targetSpeed,
  trackLength,
  trackPoint,
  wrapDelta,
  type Car,
  type Obstacle,
  type Stroll,
  type Track,
} from './life-motion';
import { cafeTables } from './props/extra';
import { crossings } from './ground';
import { CROSSWALKS, LOOP, R, groundAt, onLoop, toStreet, zoneAt } from './world';

const dot = (a: ArrayLike<number>, b: ArrayLike<number>, i = 0, j = 0) => a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2];

describe('street frame', () => {
  it('matches world.onLoop and stands up a right-handed frame for any heading', () => {
    const out = new Float64Array(9);
    for (const [s, o] of [[0, 0], [37, 4], [211, -8.6], [600, 6.8], [-40, 2]]) {
      const f = onLoop(s, o);
      streetFrame(s, o, 0, out);
      for (let k = 0; k < 3; k++) {
        expect(out[k]).toBeCloseTo(f.up[k], 9);
        expect(out[3 + k]).toBeCloseTo(f.forward[k], 9);
      }
      streetFrame(s, o, Math.PI / 2, out);
      for (let k = 0; k < 3; k++) expect(out[3 + k]).toBeCloseTo(f.right[k], 9);
      streetFrame(s, o, 1.1, out);
      expect(dot(out, out, 0, 3)).toBeCloseTo(0, 9);
      expect(dot(out, out, 0, 6)).toBeCloseTo(0, 9);
      expect(dot(out, out, 3, 6)).toBeCloseTo(0, 9);
      // side × up = facing, so (side, up, facing) is right-handed.
      const [x0, x1, x2, u0, u1, u2] = [out[6], out[7], out[8], out[0], out[1], out[2]];
      expect(x1 * u2 - x2 * u1).toBeCloseTo(out[3], 9);
      expect(x2 * u0 - x0 * u2).toBeCloseTo(out[4], 9);
      expect(x0 * u1 - x1 * u0).toBeCloseTo(out[5], 9);
    }
  });

  it('reads street coordinates back from a planet direction, like world.toStreet', () => {
    const p = { s: 0, o: 0 };
    for (const [s, o] of [[10, 0], [150, -12], [300, 20], [800, 3]]) {
      const d = onLoop(s, o).dir;
      streetOf(d[0] * 3, d[1] * 3, d[2] * 3, p);
      const want = toStreet(d);
      expect(p.s).toBeCloseTo(want.s, 6);
      expect(p.o).toBeCloseTo(want.offset, 6);
    }
  });

  it('measures along the loop the short way round', () => {
    expect(wrapDelta(5)).toBeCloseTo(5);
    expect(wrapDelta(LOOP - 5)).toBeCloseTo(-5);
    expect(wrapDelta(-LOOP - 3)).toBeCloseTo(-3);
  });
});

describe('walkers', () => {
  const route = { s0: 10, s1: 40, o: 2, speed: 1.2, pause: 3, phase: 0 };
  const st: Stroll = { s: 0, o: 0, heading: 0, distance: 0, k: 0 };

  it('walks back and forth inside its beat, never jumping, distance only growing', () => {
    let prev = { ...stroll(route, 0, st) };
    for (let t = 0.05; t < 200; t += 0.05) {
      stroll(route, t, st);
      expect(st.s).toBeGreaterThanOrEqual(10 - 1e-9);
      expect(st.s).toBeLessThanOrEqual(40 + 1e-9);
      expect(Math.abs(st.s - prev.s)).toBeLessThanOrEqual(route.speed * 0.05 + 1e-9);
      expect(st.distance).toBeGreaterThanOrEqual(prev.distance - 1e-9);
      prev = { ...st };
    }
  });

  it('faces the way it walks, stands still and turns round at each end', () => {
    stroll(route, 5, st);
    expect(Math.cos(st.heading)).toBeCloseTo(1);
    expect(st.k).toBe(1);
    const walk = 30 / 1.2;
    stroll(route, walk + 2, st); // pausing at the far end, turned
    expect(st.s).toBeCloseTo(40);
    expect(st.k).toBe(0);
    expect(Math.cos(st.heading)).toBeCloseTo(-1);
    stroll(route, walk + 3 + 5, st); // walking back
    expect(Math.cos(st.heading)).toBeCloseTo(-1);
    expect(st.s).toBeCloseTo(40 - 6);
    // A beat laid the other way round starts facing −s.
    stroll({ ...route, s0: 40, s1: 10 }, 1, st);
    expect(Math.cos(st.heading)).toBeCloseTo(-1);
  });

  it('swings legs and arms in opposition, knees only bend, and stands straight at k = 0', () => {
    const p = newPose();
    for (let ph = 0; ph < 7; ph += 0.3) {
      gait(ph, 1, p);
      expect(p.hipL).toBeCloseTo(-p.hipR);
      expect(Math.sign(p.armL) || 0).toBe(Math.sign(p.hipR) || 0);
      expect(p.kneeL).toBeGreaterThanOrEqual(0);
      expect(p.kneeR).toBeGreaterThanOrEqual(0);
      expect(p.bob).toBeGreaterThanOrEqual(0);
    }
    gait(1.3, 0, p);
    for (const v of Object.values(p)) expect(Math.abs(v)).toBeLessThan(1e-12);
  });

  it('walks with elbows bending on the forward swing, hips turning against the stride, the swinging side dropping', () => {
    const p = newPose();
    for (let ph = 0; ph < TAU; ph += 0.2) {
      gait(ph, 1, p);
      expect(p.elbowL).toBeGreaterThanOrEqual(0.2);
      expect(p.elbowR).toBeGreaterThanOrEqual(0.2);
      if (p.armL > 0.1) expect(p.elbowL).toBeGreaterThan(p.elbowR);
      if (Math.abs(p.hipL) > 0.05) expect(Math.sign(p.twist)).toBe(-Math.sign(p.hipL)); // the left leg forward turns the pelvis right
      expect(Math.abs(p.shift)).toBeLessThan(0.02);
    }
    gait(0, 1, p); // left leg swinging through: its side drops, the body over the right foot
    expect(p.sway).toBeLessThan(0);
    expect(p.shift).toBeLessThan(0);
  });

  it('folds the knee of the leg that is swinging forward', () => {
    const p = newPose();
    gait(0.01, 1, p); // left leg passing under, swinging forward
    expect(p.kneeL).toBeGreaterThan(p.kneeR + 0.5);
  });

  it('solves a two-bone leg so the ankle lands on the target, knee forward', () => {
    const r = { hip: 0, knee: 0 };
    for (const [f, d] of [[0.5, 0.28], [0.2, 0.7], [0.45, 0.1], [0, 0.6]]) {
      legIK(0.42, 0.38, f, d, r);
      const [ff, dd] = legFK(0.42, 0.38, r.hip, r.knee);
      expect(ff).toBeCloseTo(f, 6);
      expect(dd).toBeCloseTo(d, 6);
      expect(r.knee).toBeGreaterThanOrEqual(0);
      expect(r.hip).toBeGreaterThanOrEqual(Math.atan2(f, d));
    }
    legIK(0.42, 0.38, 3, 0, r); // out of reach: straight, pointing at it
    expect(r.knee).toBeLessThan(0.01);
    expect(r.hip).toBeCloseTo(Math.PI / 2, 2);
  });

  it('steps aside for the lion, away from the side it is on, only when it is close', () => {
    expect(sidestep(3, 0.5)).toBe(0);
    expect(sidestep(0.5, 0.4)).toBeLessThan(0);
    expect(sidestep(0.5, -0.4)).toBeGreaterThan(0);
    expect(Math.abs(sidestep(0.3, 0.1))).toBeGreaterThan(Math.abs(sidestep(1.5, 0.1)));
    expect(Math.abs(sidestep(0, 0.01))).toBeLessThanOrEqual(1);
  });

  it('keeps idle sway, nods and glances small and in range', () => {
    const out = { sway: 0, nod: 0, talk: 0, glance: 0 };
    for (let t = 0; t < 120; t += 0.37) {
      idle(t, 2.1, out);
      expect(Math.abs(out.sway)).toBeLessThan(0.05);
      expect(Math.abs(out.nod)).toBeLessThan(0.07);
      expect(out.talk).toBeGreaterThanOrEqual(0);
      expect(out.talk).toBeLessThanOrEqual(1);
      expect(out.glance).toBeGreaterThanOrEqual(0);
      expect(out.glance).toBeLessThanOrEqual(1);
    }
  });

  it('brings a dog along at no more than its top speed', () => {
    const dog = { s: 0, o: 0, heading: 0, distance: 0 };
    for (let i = 0; i < 300; i++) {
      const v = follow(dog, 10, 1, 1 / 60, 3, 2.5);
      expect(v).toBeLessThanOrEqual(2.5 + 1e-9);
    }
    expect(dog.s).toBeCloseTo(10, 1);
    expect(dog.o).toBeCloseTo(1, 1);
    expect(dog.distance).toBeGreaterThan(9.9);
  });
});

describe('groups and tables', () => {
  it('stands a group in a ring facing in, taking turns to talk', () => {
    const ring = gather(3, 50, 1, 0.8, 0.4, [{}, {}, {}, {}]);
    for (const p of ring) {
      expect(Math.hypot(p.s - 50, p.o - 1)).toBeCloseTo(0.8);
      expect(p.s + 0.8 * Math.cos(p.heading)).toBeCloseTo(50);
      expect(p.o + 0.8 * Math.sin(p.heading)).toBeCloseTo(1);
    }
    const mood = { sway: 0, nod: 0, talk: 0, glance: 0 };
    for (let t = 0; t < 40; t += 0.5) expect(ring.filter((p) => idle(t, p.seed, mood).talk > 0.5).length).toBeLessThanOrEqual(2);
  });

  it('finds two chairs at every café table, on the seats, facing the table', () => {
    const seats = cafeSeats(cafeTables(3).parts);
    expect(seats.map((s) => s.table)).toEqual([0, 0, 1, 1, 2, 2]);
    for (const s of seats) {
      expect(s.y).toBeGreaterThan(0.45);
      expect(s.y).toBeLessThan(0.6);
      expect(Math.hypot(s.fx, s.fz)).toBeCloseTo(1);
    }
    expect(seats[0].fx * seats[1].fx + seats[0].fz * seats[1].fz).toBeLessThan(-0.6); // across from each other
  });

  it('has a café with that table for everyone sitting down', () => {
    const cafes = placedProps().filter((p) => p.pl.prop === 'cafeTables');
    for (const t of TABLES) {
      expect(cafes[t.cafe]).toBeDefined();
      expect(cafeSeats(cafes[t.cafe].prop.parts).filter((c) => c.table === t.table)).toHaveLength(2);
    }
  });

  it('seats nobody inside a building', () => {
    const placed = placedProps(), cafes = placed.filter((p) => p.pl.prop === 'cafeTables');
    for (const t of TABLES) {
      const { frame, prop } = cafes[t.cafe];
      for (const c of cafeSeats(prop.parts).filter((q) => q.table === t.table)) {
        const at = [0, 1, 2].map((i) => frame.origin[i] + frame.x[i] * c.x + frame.z[i] * c.z);
        const inside = placed.filter((p) => {
          if (p === cafes[t.cafe] || p.frame.bent) return false;
          const d = [0, 1, 2].map((i) => at[i] - p.frame.origin[i]), k = p.frame.scale ?? 1;
          return Math.abs(dot(d, p.frame.y)) < 12 && Math.abs(dot(d, p.frame.x)) < p.prop.footprint[0] * k && Math.abs(dot(d, p.frame.z)) < p.prop.footprint[1] * k;
        });
        expect(inside.map((p) => p.pl.prop)).toEqual([]);
      }
    }
  });
});

describe('pigeons', () => {
  const far = { s: 400, o: 0 };
  const flock = (n: number, seed = 1) => {
    const r = rng(seed);
    return { r, birds: Array.from({ length: n }, () => createPigeon(20 + (r() - 0.5) * 6, (r() - 0.5) * 1.6, -4.4, 4.4, r)) };
  };

  it('peck about near home while the lion is away, on the ground', () => {
    const { r, birds } = flock(10);
    for (let i = 0; i < 60 * 60; i++) for (const b of birds) stepPigeon(b, 1 / 60, far.s, far.o, r);
    for (const b of birds) {
      expect(Math.hypot(wrapDelta(b.s - b.homeS), b.o - b.homeO)).toBeLessThan(PIGEON.homeRadius);
      expect(b.o).toBeGreaterThanOrEqual(-4.4);
      expect(b.o).toBeLessThanOrEqual(4.4);
      expect(b.mode).not.toBe(PIGEON_FLY);
    }
  });

  it('burst up in a staggered flutter when the lion comes close, and land clear of it', () => {
    const { r, birds } = flock(10, 7);
    const lion = { s: 18, o: -0.5 };
    let tookOff = 0, maxH = 0;
    const startedAt: number[] = [];
    for (let i = 0; i < 90; i++) {
      for (const [k, b] of birds.entries()) {
        const before = b.mode;
        stepPigeon(b, 1 / 60, lion.s, lion.o, r);
        if (before !== PIGEON_FLY && b.mode === PIGEON_FLY) {
          tookOff++;
          startedAt[k] ??= i;
          // Where it is heading lands outside the scare radius.
          expect(Math.hypot(wrapDelta(b.fs + b.dS - lion.s), b.fo + b.dO - lion.o)).toBeGreaterThanOrEqual(PIGEON.scare - 1e-6);
          expect(b.fo + b.dO).toBeGreaterThanOrEqual(-4.4);
          expect(b.fo + b.dO).toBeLessThanOrEqual(4.4);
        }
        maxH = Math.max(maxH, pigeonHeight(b));
      }
    }
    const close = birds.filter((b) => Math.hypot(wrapDelta(b.homeS - lion.s), b.homeO - lion.o) < PIGEON.scare);
    expect(close.length).toBeGreaterThan(3);
    expect(tookOff).toBeGreaterThanOrEqual(close.length);
    expect(new Set(startedAt.filter((x) => x !== undefined)).size).toBeGreaterThan(1); // not all on the same frame
    expect(maxH).toBeGreaterThan(0.8);
    // A few seconds later everyone is down again, out of reach.
    for (let i = 0; i < 60 * 4; i++) for (const b of birds) stepPigeon(b, 1 / 60, lion.s, lion.o, r);
    for (const b of birds) {
      expect(pigeonHeight(b)).toBeLessThan(0.05);
      expect(Math.hypot(wrapDelta(b.s - lion.s), b.o - lion.o)).toBeGreaterThan(PIGEON.scare - 0.6);
    }
  });

  it('fly home once the lion has gone', () => {
    const { r, birds } = flock(6, 3);
    for (const b of birds) {
      b.s += 12;
      b.mode = PIGEON_IDLE;
    }
    for (let i = 0; i < 60 * 30; i++) for (const b of birds) stepPigeon(b, 1 / 60, far.s, far.o, r);
    for (const b of birds) expect(Math.hypot(wrapDelta(b.s - b.homeS), b.o - b.homeO)).toBeLessThan(4.5);
  });

  it('peck in bursts, the head dip between 0 and 1', () => {
    let lo = 1, hi = 0;
    for (let t = 0; t < 30; t += 0.01) {
      const v = peck(t, 1.7);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    expect(lo).toBeGreaterThanOrEqual(0);
    expect(hi).toBeLessThanOrEqual(1);
    expect(hi).toBeGreaterThan(0.8);
  });
});

describe('squirrels', () => {
  const lawn = { s0: 20, s1: 50, o0: 9.6, o1: 13.5 };

  it('dart about their lawn, never off it, and avoid what is not free', () => {
    const r = rng(5);
    const q = createSquirrel(lawn, r);
    const trunk = (s: number, o: number) => Math.hypot(s - 35, o - 11.5) > 1.5;
    let dashes = 0;
    for (let i = 0; i < 60 * 120; i++) {
      const was = q.dashing;
      stepSquirrel(q, 1 / 60, 400, 0, r, trunk);
      if (!was && q.dashing) {
        dashes++;
        expect(trunk(q.fs + q.dS, q.fo + q.dO)).toBe(true);
      }
      expect(q.s).toBeGreaterThanOrEqual(lawn.s0 - 1e-6);
      expect(q.s).toBeLessThanOrEqual(lawn.s1 + 1e-6);
      expect(q.o).toBeGreaterThanOrEqual(lawn.o0 - 1e-6);
      expect(q.o).toBeLessThanOrEqual(lawn.o1 + 1e-6);
    }
    expect(dashes).toBeGreaterThan(20);
  });

  it('bolt away from the lion', () => {
    const r = rng(9);
    const q = createSquirrel(lawn, r);
    q.s = 35;
    q.o = 11.5;
    q.wait = 99;
    const lion = { s: 34, o: 11 };
    const before = Math.hypot(q.s - lion.s, q.o - lion.o);
    stepSquirrel(q, 1 / 60, lion.s, lion.o, r);
    expect(q.dashing).toBe(true);
    expect(Math.hypot(q.fs + q.dS - lion.s, q.fo + q.dO - lion.o)).toBeGreaterThan(before);
  });
});

describe('traffic', () => {
  /** Largest change in acceleration a car makes in one 60 Hz frame. */
  const JERK_STEP = 1.1;
  const track: Track = { a: 114.5, b: 301.5, lane: 3 };
  /** The crosswalk before the junction at raw 136, and the middle of the block before it. */
  const cross = CROSSWALKS[2]!, mid = 169;
  const tp = { s: 0, o: 0, heading: 0 };

  it('closes its lane loop smoothly, U-turning inside the zone', () => {
    const len = trackLength(track);
    let prev = { ...trackPoint(track, 0, tp) };
    for (let u = 0.25; u <= len + 1e-9; u += 0.25) {
      trackPoint(track, u, tp);
      const step = Math.hypot(tp.s - prev.s, tp.o - prev.o);
      expect(step).toBeLessThan(0.26);
      // Heading points the way it moves.
      expect((Math.cos(prev.heading) * (tp.s - prev.s) + Math.sin(prev.heading) * (tp.o - prev.o)) / step).toBeGreaterThan(0.99);
      expect(Math.abs(tp.o)).toBeLessThanOrEqual(track.lane + 1e-9);
      expect(groundAt(tp.s, tp.o)).toBe('asphalt');
      prev = { ...tp };
    }
    trackPoint(track, len, tp);
    expect(tp.s).toBeCloseTo(track.a);
    expect(tp.o).toBeCloseTo(track.lane);
    // Drives on the right: +s in the +o lane, −s in the −o lane.
    trackPoint(track, 50, tp);
    expect([tp.o, Math.cos(tp.heading)]).toEqual([3, 1]);
  });

  it('keeps every fleet inside its own street zone, on asphalt', () => {
    for (const { track: t } of TRAFFIC) {
      const z = zoneAt(t.a);
      for (let u = 0; u < trackLength(t); u += 1) {
        trackPoint(t, u, tp);
        expect(zoneAt(tp.s)).toBe(z);
        expect(groundAt(tp.s, tp.o)).toBe('asphalt');
      }
    }
  });

  it('knows where the crosswalks are and slows for them', () => {
    for (const c of CROSSWALKS) expect([crosswalkDistance(c), crosswalkDistance(c + 5), crosswalkDistance(c - 5)].map((d) => +d.toFixed(6))).toEqual([0, 5, 5]);
    expect(CROSSWALKS).toEqual(crossings()); // where ground.ts paints them
    expect(crosswalkDistance(mid)).toBeGreaterThan(20);
    const atCrossing = targetSpeed(track, cross - track.a, 7);
    const midBlock = targetSpeed(track, mid - track.a, 7);
    expect(midBlock).toBeCloseTo(7);
    expect(atCrossing).toBeLessThan(0.5 * 7);
    expect(targetSpeed(track, track.b - track.a + 2, 7)).toBeLessThan(0.4 * 7); // in the U-turn
  });

  it('swings round anything standing in its lane, and back, without a kink', () => {
    const keep = keepOutOf([{ s: 150, o: 3.5 }, { s: 156, o: 3.5 }, { s: 150, o: 5.7 }, { s: 156, o: 5.7 }])!;
    expect(keep).toEqual({ s0: 150, s1: 156, inner: 3.5 });
    expect(keepOutOf([{ s: 150, o: 7 }, { s: 151, o: 7.6 }])).toBeNull(); // on the sidewalk
    const t: Track = { ...track, keep: [keep], half: 1.5 };
    expect(laneShift(t, 153, 1)).toBeCloseTo(1);
    expect(laneAt(t, 153, 1)).toBeCloseTo(2);
    expect(laneAt(t, 153, -1)).toBeCloseTo(-3); // the other lane is untouched
    expect(laneAt(t, 120, 1)).toBeCloseTo(3);
    expect(laneShift(t, t.a, 1)).toBe(0);
    let prev = { ...trackPoint(t, 0, tp) };
    for (let u = 0.25; u < trackLength(t); u += 0.25) {
      trackPoint(t, u, tp);
      const step = Math.hypot(tp.s - prev.s, tp.o - prev.o);
      expect(step).toBeLessThan(0.27);
      expect((Math.cos(prev.heading) * (tp.s - prev.s) + Math.sin(prev.heading) * (tp.o - prev.o)) / step).toBeGreaterThan(0.99);
      prev = { ...tp };
    }
  });

  it('gives the food truck, the steam stack and anything else in the road a wide berth', () => {
    const placed = buildWorld();
    for (const { track: t, cars } of TRAFFIC) {
      const keep = roadKeepOuts(placed, t);
      const widest = Math.max(...cars.map((c) => (c.kind === 'bus' ? 1.25 : 0.9)));
      const tk: Track = { ...t, keep, half: 1.5 };
      for (const k of keep) {
        const side = Math.sign(k.inner);
        for (let s = k.s0; s <= k.s1; s += 0.25) expect(Math.abs(laneAt(tk, s, side)) + widest).toBeLessThan(Math.abs(k.inner));
      }
    }
  });

  const car = (u: number, v: number, cruise: number, length: number, width: number = VEHICLE_WIDTH.sedan): Car => ({ u, v, a: 0, cruise, length, width, distance: 0 });
  const fleet = (): Car[] => [car(0, 0, 7.5, 4.5), car(30, 0, 5, 9, VEHICLE_WIDTH.bus), car(200, 0, 7, 4.3)];
  const gaps = (cars: Car[], len: number) => {
    let min = Infinity;
    for (const a of cars)
      for (const b of cars) {
        if (a === b) continue;
        min = Math.min(min, (((b.u - a.u) % len) + len) % len - (a.length + b.length) / 2);
      }
    return min;
  };

  it('never lets one vehicle drive into another, however fast the others want to go', () => {
    const cars = fleet(), len = trackLength(track);
    for (let i = 0; i < 60 * 240; i++) {
      stepTraffic(cars, track, 1 / 60);
      expect(gaps(cars, len)).toBeGreaterThan(0);
      for (const c of cars) {
        expect(c.u).toBeGreaterThanOrEqual(0);
        expect(c.u).toBeLessThan(len);
      }
    }
    expect(Math.min(...cars.map((c) => c.distance))).toBeGreaterThan(400); // all of them went round
  });

  it('brakes into a stop that fades to nothing: never faster than it can stop, and the last metres a creep', () => {
    expect(stopSpeed(0)).toBe(0);
    expect(stopSpeed(-3)).toBe(0);
    let prev = 0;
    for (let d = 0.1; d < 60; d += 0.1) {
      const v = stopSpeed(d);
      expect(v).toBeGreaterThan(prev);
      expect(v * v).toBeLessThanOrEqual(2 * YIELD.comfort * d + 1e-9); // stoppable at comfort braking
      prev = v;
    }
    expect(stopSpeed(0.05) / 0.05).toBeCloseTo(1 / YIELD.settle, 1); // v ≈ d / τ at the end
  });

  /* The lion, its body as an oriented rectangle in street coordinates. */
  const lionAt = (s: number, o: number, heading = 0): Obstacle => ({ s, o, heading, ...LION_BODY });
  const tp2 = { s: 0, o: 0, heading: 0 };
  /** Metres of clear road between a car's body and the lion's (negative: they overlap), by separating axes. */
  const clearance = (t: Track, c: Car, l: Obstacle) => {
    trackPoint(t, c.u, tp2);
    const boxes = [
      { s: tp2.s, o: tp2.o, h: tp2.heading, a: c.length / 2, b: c.width / 2 },
      { s: l.s, o: l.o, h: l.heading, a: l.half, b: l.halfWidth },
    ];
    const ds = wrapDelta(boxes[1].s - boxes[0].s), dO = boxes[1].o - boxes[0].o;
    let sep = -Infinity;
    for (const bx of boxes)
      for (const ax of [bx.h, bx.h + Math.PI / 2]) {
        const ux = Math.cos(ax), uy = Math.sin(ax);
        const r = boxes.reduce((n, q) => n + q.a * Math.abs(Math.cos(q.h) * ux + Math.sin(q.h) * uy) + q.b * Math.abs(-Math.sin(q.h) * ux + Math.cos(q.h) * uy), 0);
        sep = Math.max(sep, Math.abs(ds * ux + dO * uy) - r);
      }
    return sep;
  };
  /** Run a car against a lion that moves by `lionAt(t)`, checking every frame. */
  const drive = (t: Track, cars: Car[], seconds: number, lion: (time: number) => Obstacle | undefined, each?: (c: Car[], l: Obstacle | undefined, time: number) => void) => {
    const dt = 1 / 60;
    for (let i = 0; i < seconds * 60; i++) {
      const l = lion(i * dt);
      stepTraffic(cars, t, dt, l);
      each?.(cars, l, i * dt);
    }
  };

  it('sees the lion in its own path: in the lane ahead, round a U-turn, alongside, but not on the sidewalk or behind', () => {
    const y = { gap: 0, near: false };
    const c = car(160 - track.a - 20, 7, 7, 4.3); // 20 m short of s = 160, in the +s lane
    expect(yieldTo(track, c, lionAt(160, 3), y).gap).toBeCloseTo(20 - LION_BODY.half - 4.3 / 2 - YIELD.stop, 0);
    expect(yieldTo(track, c, lionAt(160, 8.6), y).gap).toBe(Infinity); // on the sidewalk
    expect(yieldTo(track, c, lionAt(160, -3), y).gap).toBe(Infinity); // the other lane
    expect(yieldTo(track, c, lionAt(125, 3), y).gap).toBe(Infinity); // behind it
    expect(yieldTo(track, c, lionAt(160 + YIELD.look + 5, 3), y).gap).toBe(Infinity); // too far ahead to matter yet
    expect(yieldTo(track, c, lionAt(141 + 1, 3 + 1.5), y).gap).toBeLessThanOrEqual(0); // at its front wing: hold
    // At the courier's keep-right line (1.2 m off the centre), walking straight: a car passes, warily; turned toward the traffic it is in the way.
    yieldTo(track, car(10, 7, 7, 4.3), lionAt(140, 1.2, 0), y);
    expect(y.gap).toBe(Infinity);
    expect(y.near).toBe(true);
    expect(yieldTo(track, car(10, 7, 7, 4.3), lionAt(140, 1.2, 0.6), y).gap).toBeLessThan(Infinity);
    // The bus is too wide to squeeze past it at all.
    expect(yieldTo(track, car(10, 7, 7, 9, VEHICLE_WIDTH.bus), lionAt(140, 1.2, 0), y).gap).toBeLessThan(Infinity);
    yieldTo(track, car(10, 7, 7, 4.3), lionAt(140, -1.2, 0), y);
    expect(y.gap).toBe(Infinity);
    expect(y.near).toBe(false); // across the road: nothing to do with this lane
    // Standing in the U-turn at the far end.
    const L = track.b - track.a;
    const turning = yieldTo(track, car(L - 12, 4, 7, 4.3), lionAt(track.b + 3, 0.2, Math.PI / 2), y).gap;
    expect(turning).toBeGreaterThan(5);
    expect(turning).toBeLessThan(18);
  });

  it('slows for the lion standing in its lane, stops short of it without a jolt, and pulls away when it leaves', () => {
    const cars = [car(19, 7, 7, 4.3)];
    const lion = lionAt(mid, 3, 0.4);
    let leftAt = 20, away = 0, minClear = Infinity, prevA = 0, prevV = cars[0].v;
    drive(track, cars, 30, (time) => (time < leftAt ? lion : lionAt(mid, 9, 0)), ([c], l, time) => {
      if (time < leftAt) minClear = Math.min(minClear, clearance(track, c, lion));
      expect(Math.abs(c.a - prevA)).toBeLessThan(JERK_STEP); // acceleration eases, never jumps
      expect(c.v - prevV).toBeLessThanOrEqual(2.2 / 60 + 1e-9);
      expect(prevV - c.v).toBeLessThanOrEqual(7 / 60 + 1e-9);
      if (Math.abs(time - (leftAt - 0.02)) < 0.01) {
        expect(c.v).toBeLessThan(0.05); // stopped
        expect(clearance(track, c, lion)).toBeGreaterThan(1);
        expect(clearance(track, c, lion)).toBeLessThan(YIELD.stop + 1);
      }
      if (time > leftAt) away = Math.max(away, c.v);
      prevA = c.a;
      prevV = c.v;
      void l;
    });
    expect(minClear).toBeGreaterThan(1);
    expect(away).toBeGreaterThan(5); // within ten seconds of its leaving: away again (easing off for the next crosswalk)
    leftAt = 0;
  });

  it('never runs the lion down as it crosses in front, and goes on once it is over', () => {
    for (const startU of [-10, 0, 6, 12, 18]) {
      const cars = [car(startU + 140 - track.a - 30, 7, 7, 4.3)];
      // The lion trots across from the kerb to the far side at 3 m/s, 30 m ahead of the car's start.
      const lion = (time: number) => lionAt(140, Math.max(-8, 8 - 3 * time), -Math.PI / 2);
      drive(track, cars, 14, lion, ([c], l) => expect(clearance(track, c, l!)).toBeGreaterThan(0.3));
      expect(cars[0].v).toBeGreaterThan(3);
    }
  });

  it('keeps the bus off the lion as it walks its rounds at the centre line, turned toward the traffic', () => {
    // The courier keeps 1.2 m right of the centre line; a bus's flank is 1.78 m from it.
    const cars = [car(0, 5.6, 5.6, 9, VEHICLE_WIDTH.bus), car(60, 7.5, 7.5, 4.5)];
    let worst = Infinity;
    drive(track, cars, 20, (time) => lionAt(150 + 0.5 * time, 1.2, 0.6 * Math.sin(time)), (cs, l) => {
      for (const c of cs) worst = Math.min(worst, clearance(track, c, l!));
    });
    expect(worst).toBeGreaterThan(0.2);
  });

  it('yields in the U-turn too', () => {
    const L = track.b - track.a;
    const cars = [car(L - 30, 7, 7, 4.3)];
    const lion = lionAt(track.b + 2.4, 1.6, 2.2);
    drive(track, cars, 15, () => lion, ([c]) => expect(clearance(track, c, lion)).toBeGreaterThan(0.5));
    expect(cars[0].v).toBeLessThan(0.05);
  });

  it('is deterministic', () => {
    const run = () => {
      const cars = fleet();
      drive(track, cars, 40, (time) => lionAt(150 + 4 * Math.sin(time * 0.3), 3 * Math.cos(time * 0.2), time));
      return cars;
    };
    expect(run()).toEqual(run());
  });

  it('reads the lion\'s heading off the planet', () => {
    for (const [s, o, h] of [[160, 2, 0], [160, -2, Math.PI / 2], [560, 1, -2.5], [20, 0, 3]]) {
      const f = new Float64Array(9);
      streetFrame(s, o, h, f);
      const pos = onLoop(s, o).dir;
      expect(wrapDelta(streetHeading(pos, [f[3], f[4], f[5]]) - h)).toBeCloseTo(0, 6);
    }
  });
});

/* ── The cast against the map ─────────────────────────────────────── */

/** Every part of the world that stands between ankle and head height, as a box in its prop's frame. */
function bodyHeightSolids() {
  const out: { toLocal: (s: number, o: number) => [number, number]; lo: number[]; hi: number[]; origin: readonly number[]; reach: number }[] = [];
  for (const { frame, part } of buildWorld()) {
    const [lo, hi] = partBounds(part, frame.bent ? 1 : (frame.scale ?? 1));
    if (hi[1] < 0.2 || lo[1] > 1.85) continue; // kerbs and paving underfoot, branches overhead
    const origin = frame.origin, fx = frame.x, fz = frame.z;
    const pos = toStreet(origin as [number, number, number]);
    // Strips laid along the loop follow the curve: their z runs along ±s and x along ±o (reversed pieces flip both).
    const here = onLoop(pos.s, pos.offset);
    const zs = Math.sign(dot(fz, here.forward)), xo = Math.sign(dot(fx, here.right));
    const toLocal = frame.bent
      ? (s: number, o: number): [number, number] => [xo * (o - pos.offset), zs * wrapDelta(s - pos.s)]
      : (s: number, o: number): [number, number] => {
          const d = onLoop(s, o).dir.map((v, i) => v * R - origin[i]);
          // Only the near side of the planet: the far side projects onto the same tangent plane.
          if (Math.hypot(d[0], d[1], d[2]) > 80) return [Infinity, Infinity];
          return [dot(d, fx), dot(d, fz)];
        };
    out.push({ toLocal, lo, hi, origin, reach: Math.hypot(Math.max(-lo[0], hi[0]), Math.max(-lo[2], hi[2])) + 3 });
  }
  return out;
}

describe('the cast', () => {
  const solids = bodyHeightSolids();
  /** Nothing at body height within `r` metres of (s, o)? */
  const clear = (s: number, o: number, r: number) => {
    const at = onLoop(s, o).dir.map((v) => v * R);
    return solids.every(({ toLocal, lo, hi, origin, reach }) => {
      if (Math.hypot(at[0] - origin[0], at[1] - origin[1], at[2] - origin[2]) > reach + r) return true; // too far to reach
      const [x, z] = toLocal(s, o);
      return x < lo[0] - r || x > hi[0] + r || z < lo[2] - r || z > hi[2] + r;
    });
  };

  it('walks every beat clear of lamps, bins, stoops and walls', () => {
    const blocked: string[] = [];
    for (const w of WALKERS) {
      const { s0, s1, o } = w.route;
      const a = Math.min(s0, s1), b = Math.max(s0, s1);
      for (let s = a; s <= b; s += 0.5) if (!clear(s, o, 0.22)) blocked.push(`${s.toFixed(1)}, ${o}`);
      if (w.beside) for (let s = a; s <= b; s += 0.5) if (!clear(s, o + w.beside.o, 0.22)) blocked.push(`beside ${s.toFixed(1)}`);
      // A stroller reaches 1.4 m ahead, and swings round with its parent at each end.
      if (w.stroller) for (const end of [a, b]) for (let q = 0; q < TAU; q += 0.3) if (!clear(end + 1.1 * Math.cos(q), o + 1.1 * Math.sin(q), 0.25)) blocked.push(`stroller ${end}`);
      if (w.dog) for (let s = a; s <= b; s += 0.5) if (!clear(s, o - 0.75, 0.15)) blocked.push(`dog ${s.toFixed(1)}`);
    }
    for (const st of STANDERS) if (!clear(st.s, st.o, 0.22)) blocked.push(`stander ${st.s}, ${st.o}`);
    expect(blocked).toEqual([]);
  }, 30_000);

  it('keeps walkers on paving and sidewalks, out of the road, and inside their sidestep bounds', () => {
    for (const w of WALKERS) {
      expect(w.route.o).toBeGreaterThanOrEqual(w.lo);
      expect(w.route.o).toBeLessThanOrEqual(w.hi);
      for (const s of [w.route.s0, (w.route.s0 + w.route.s1) / 2, w.route.s1])
        for (const o of [w.lo, w.hi, ...(w.beside ? [w.lo + w.beside.o, w.hi + w.beside.o] : [])]) expect(['paving', 'sidewalk']).toContain(groundAt(s, o));
    }
  });

  it('never sends two walkers down the same strip of pavement toward each other', () => {
    const span = (w: (typeof WALKERS)[number]) => [Math.min(w.route.s0, w.route.s1), Math.max(w.route.s0, w.route.s1)];
    const bands = (w: (typeof WALKERS)[number]) => [[w.lo, w.hi], ...(w.dog ? [[w.route.o - 0.9, w.route.o - 0.6]] : []), ...(w.beside ? [[w.lo + w.beside.o, w.hi + w.beside.o]] : [])];
    for (const [i, a] of WALKERS.entries())
      for (const b of WALKERS.slice(i + 1)) {
        const [a0, a1] = span(a), [b0, b1] = span(b);
        if (a1 < b0 || b1 < a0) continue;
        for (const [l0, h0] of bands(a)) for (const [l1, h1] of bands(b)) expect(h0 + 0.3 < l1 || h1 + 0.3 < l0).toBe(true);
      }
  });

  it('never shows the same regular twice at once: everyone who shares a face is over the horizon', () => {
    const cafes = placedProps().filter((p) => p.pl.prop === 'cafeTables');
    const seen: { who: string; a: number; b: number }[] = [];
    const add = (who: string | undefined, a: number, b: number) => who && seen.push({ who, a: Math.min(a, b), b: Math.max(a, b) });
    for (const w of WALKERS) add(w.who, w.route.s0, w.route.s1), add(w.beside?.who, w.route.s0, w.route.s1);
    for (const st of STANDERS) add(st.who, st.s, st.s);
    for (const t of TABLES) for (const who of t.who) add(who, cafes[t.cafe].pl.s, cafes[t.cafe].pl.s);
    for (const [i, p] of seen.entries())
      for (const q of seen.slice(i + 1)) {
        if (p.who !== q.who) continue;
        const between = Math.abs(wrapDelta((p.a + p.b) / 2 - (q.a + q.b) / 2)) - (p.b - p.a + q.b - q.a) / 2;
        expect(between, `${p.who} at ${p.a.toFixed(0)} and ${q.a.toFixed(0)}`).toBeGreaterThan(60);
      }
  });

  it('keeps every standing group out of the walkers\u2019 way', () => {
    for (const st of STANDERS)
      for (const w of WALKERS) {
        const a = Math.min(w.route.s0, w.route.s1), b = Math.max(w.route.s0, w.route.s1);
        if (st.s < a - 0.3 || st.s > b + 0.3) continue;
        for (const [l, h] of [[w.lo, w.hi], ...(w.beside ? [[w.lo + w.beside.o, w.hi + w.beside.o]] : [])]) expect(st.o < l - 0.4 || st.o > h + 0.4, `stander ${st.s.toFixed(1)}, ${st.o.toFixed(2)} in the lane at ${w.route.o}`).toBe(true);
      }
  });

  it('puts pigeons on open ground and squirrels on open lawns', () => {
    for (const f of FLOCKS) {
      expect(isBlocked(onLoop(f.s, f.o).dir)).toBe(false);
      expect(f.o - f.spreadO).toBeGreaterThanOrEqual(f.oMin);
      expect(f.o + f.spreadO).toBeLessThanOrEqual(f.oMax);
    }
    for (const l of LAWNS)
      for (const s of [l.s0, (l.s0 + l.s1) / 2, l.s1])
        for (const o of [l.o0, l.o1]) {
          expect(groundAt(s, o)).toBe('lawn');
          expect(isBlocked(onLoop(s, o).dir)).toBe(false);
        }
  });
});
