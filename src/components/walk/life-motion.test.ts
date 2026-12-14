import { describe, expect, it, vi } from 'vitest';

// layout.ts imports '@/data/site'; vitest has no '@' alias configured, so point it at the real file.
vi.mock('@/data/site', () => import('../../data/site'));

import { buildWorld, isBlocked } from './layout';
import {
  FLOCKS,
  LAWNS,
  LOW_FLIGHT,
  PIGEON,
  PIGEON_FLY,
  PIGEON_IDLE,
  SITTERS,
  STANDERS,
  TAU,
  TRAFFIC,
  WALKERS,
  createPigeon,
  createSquirrel,
  crosswalkDistance,
  follow,
  gait,
  idle,
  keepOutOf,
  laneAt,
  laneObstacle,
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
  stairTop,
  stepPigeon,
  stepSquirrel,
  stepTraffic,
  streetFrame,
  streetOf,
  stroll,
  targetSpeed,
  trackLength,
  trackPoint,
  wrapDelta,
  type Car,
  type Stroll,
  type Track,
} from './life-motion';
import { lowLibrary } from './props/low-library';
import { LOOP, R, groundAt, onLoop, toStreet, zoneAt } from './world';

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

describe("Low Library's steps", () => {
  // Treads of the first flight and the landing, from the prop itself (x = −10 is clear of Alma Mater).
  const treadTop = (z: number) => {
    let top = 0;
    for (const p of lowLibrary().parts) {
      if (p.shape !== 'box' || p.rot?.some((v) => v !== 0)) continue;
      const [x, y, pz] = p.at, [w, h, d] = p.size;
      if (Math.abs(-10 - x) <= w / 2 && Math.abs(z - pz) <= d / 2 && y + h < 2) top = Math.max(top, y + h);
    }
    return top;
  };

  it('knows the tread height under any point of the first flight and landing', () => {
    for (let z = -30; z < -19; z += 0.13) expect(stairTop(z, LOW_FLIGHT)).toBeCloseTo(treadTop(z), 6);
  });

  it('seats every student on a tread of the first flight, clear of Alma Mater and the cheek walls', () => {
    for (const st of SITTERS) {
      expect(st.step).toBeGreaterThanOrEqual(2);
      expect(st.step).toBeLessThan(LOW_FLIGHT.n);
      expect(Math.abs(st.x)).toBeGreaterThan(6);
      expect(Math.abs(st.x)).toBeLessThan(23);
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
  const track: Track = { a: 114.5, b: 301.5, lane: 3 };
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
      expect(['broadway', 'morningside']).toContain(z);
      for (let u = 0; u < trackLength(t); u += 1) {
        trackPoint(t, u, tp);
        expect(zoneAt(tp.s)).toBe(z);
        expect(groundAt(tp.s, tp.o)).toBe('asphalt');
      }
    }
  });

  it('knows where the crosswalks are and slows for them', () => {
    expect(crosswalkDistance(140)).toBe(0);
    expect(crosswalkDistance(160)).toBe(20);
    expect(crosswalkDistance(150)).toBe(10);
    expect(crosswalkDistance(-20)).toBe(0);
    const atCrossing = targetSpeed(track, 140 - track.a, 7);
    const midBlock = targetSpeed(track, 160 - track.a, 7);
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

  const fleet = (): Car[] => [
    { u: 0, v: 0, cruise: 7.5, length: 4.5, distance: 0 },
    { u: 30, v: 0, cruise: 5, length: 9, distance: 0 },
    { u: 200, v: 0, cruise: 7, length: 4.3, distance: 0 },
  ];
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

  it('stops for the lion standing in its lane, and drives on when it leaves', () => {
    const cars: Car[] = [{ u: 10, v: 7, cruise: 7, length: 4.3, distance: 0 }];
    const obstacle = laneObstacle(track, 160, 2.6);
    expect(obstacle).toBeCloseTo(160 - track.a);
    expect(laneObstacle(track, 160, 8.6)).toBeNaN(); // on the sidewalk: no
    expect(laneObstacle(track, 160, -3)).toBeCloseTo(trackLength(track) - (160 - track.a) - Math.PI * 3); // the other lane
    for (let i = 0; i < 60 * 20; i++) stepTraffic(cars, track, 1 / 60, obstacle);
    expect(cars[0].v).toBeLessThan(0.05);
    const gap = obstacle - cars[0].u - cars[0].length / 2;
    expect(gap).toBeGreaterThan(0.4);
    expect(gap).toBeLessThan(5);
    for (let i = 0; i < 60 * 5; i++) stepTraffic(cars, track, 1 / 60);
    expect(cars[0].v).toBeGreaterThan(2);
  });
});

/* ── The cast against the map ─────────────────────────────────────── */

/** Every part of the world that stands between ankle and head height, as a box in its prop's frame. */
function bodyHeightSolids() {
  const out: { toLocal: (s: number, o: number) => [number, number]; lo: number[]; hi: number[] }[] = [];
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
    out.push({ toLocal, lo, hi });
  }
  return out;
}

describe('the cast', () => {
  const solids = bodyHeightSolids();
  /** Nothing at body height within `r` metres of (s, o)? */
  const clear = (s: number, o: number, r: number) =>
    solids.every(({ toLocal, lo, hi }) => {
      const [x, z] = toLocal(s, o);
      return x < lo[0] - r || x > hi[0] + r || z < lo[2] - r || z > hi[2] + r;
    });

  it('walks every beat clear of lamps, bins, stoops and walls', () => {
    const blocked: string[] = [];
    for (const w of WALKERS) {
      const { s0, s1, o } = w.route;
      const a = Math.min(s0, s1), b = Math.max(s0, s1);
      for (let s = a; s <= b; s += 0.5) if (!clear(s, o, 0.22)) blocked.push(`${s.toFixed(1)}, ${o}`);
      if (w.dog) for (let s = a; s <= b; s += 0.5) if (!clear(s, o - 0.75, 0.15)) blocked.push(`dog ${s.toFixed(1)}`);
    }
    for (const st of STANDERS) if (!clear(st.s, st.o, 0.22)) blocked.push(`stander ${st.s}, ${st.o}`);
    expect(blocked).toEqual([]);
  }, 30_000); // samples every beat against the whole world: ~5 s locally, slower in CI

  it('keeps walkers on paving and sidewalks, out of the road, and inside their sidestep bounds', () => {
    for (const w of WALKERS) {
      expect(w.route.o).toBeGreaterThanOrEqual(w.lo);
      expect(w.route.o).toBeLessThanOrEqual(w.hi);
      for (const s of [w.route.s0, (w.route.s0 + w.route.s1) / 2, w.route.s1])
        for (const o of [w.lo, w.hi]) expect(['paving', 'sidewalk']).toContain(groundAt(s, o));
    }
  });

  it('never sends two walkers down the same strip of pavement toward each other', () => {
    const span = (w: (typeof WALKERS)[number]) => [Math.min(w.route.s0, w.route.s1), Math.max(w.route.s0, w.route.s1)];
    const bands = (w: (typeof WALKERS)[number]) => (w.dog ? [[w.lo, w.hi], [w.route.o - 0.9, w.route.o - 0.6]] : [[w.lo, w.hi]]);
    for (const [i, a] of WALKERS.entries())
      for (const b of WALKERS.slice(i + 1)) {
        const [a0, a1] = span(a), [b0, b1] = span(b);
        if (a1 < b0 || b1 < a0) continue;
        for (const [l0, h0] of bands(a)) for (const [l1, h1] of bands(b)) expect(h0 + 0.3 < l1 || h1 + 0.3 < l0).toBe(true);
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
