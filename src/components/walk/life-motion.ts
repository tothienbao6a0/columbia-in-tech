/**
 * Street life, pure: how the people, pigeons, squirrels and traffic
 * of the hero world move. No three.js here; life.ts turns these numbers into
 * instanced, toon-shaded bodies.
 *
 * Everything moves in street coordinates (world.ts): s metres along the loop,
 * o metres to its right. Over the few metres a creature covers, (s, o) is
 * flat enough to treat as a plane; streetFrame() stands the result back up
 * on the sphere. Headings are angles in that plane: 0 runs along +s, π/2
 * toward +o. Functions that run every frame write into an `out` object
 * instead of returning a new one.
 */
import type { Part } from './kit';
import type { Who } from './person';
import type { PlacedPart } from './render';
import { CROSSWALKS, LOOP, R, latitudeAt, latitudeSlope, offsetAt, zoneAt } from './world';

export const TAU = Math.PI * 2;

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
/** Hermite ease from 0 at e0 to 1 at e1 (either order). */
export function smoothstep(e0: number, e1: number, x: number) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
/** Frame-rate independent ease toward a target. */
export const approach = (cur: number, target: number, rate: number, dt: number) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

/** The shortest signed distance along the loop from one s to another. */
export function wrapDelta(ds: number) {
  return ((((ds + LOOP / 2) % LOOP) + LOOP) % LOOP) - LOOP / 2;
}

/** A small seeded generator (mulberry32), so the same seed populates the same world. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ── Street ↔ planet ─────────────────────────────────────────────── */

export type StreetPoint = { s: number; o: number };

/** Where a planet direction lies on the street plan (world.toStreet, without allocating). */
export function streetOf(x: number, y: number, z: number, out: StreetPoint): StreetPoint {
  const l = Math.hypot(x, y, z) || 1;
  out.s = (Math.atan2(x, z) * R + LOOP) % LOOP;
  out.o = offsetAt(out.s, -Math.asin(clamp(y / l, -1, 1)) * R);
  return out;
}

/**
 * The frame of something standing at (s, o) and facing `heading`, written
 * into out[0..8]: up (the unit direction of the point, so its position is
 * up × (R + height)), facing, and side = up × facing. (side, up, facing) is
 * right-handed, ready for Matrix4.makeBasis.
 */
export function streetFrame(s: number, o: number, heading: number, out: { [i: number]: number }) {
  const a = s / R, b = latitudeAt(s, o) / R, rise = latitudeSlope(s, o);
  const sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b);
  const ux = sa * cb, uy = -sb, uz = ca * cb; // world.onLoop's dir
  // The road's forward (x of it along the parallel, y toward +o) and its right, turned by the heading.
  const e = Math.hypot(cb, rise) || 1, x = cb / e, y = rise / e;
  const ch = Math.cos(heading), sh = Math.sin(heading);
  const p = x * ch - y * sh, q = y * ch + x * sh;
  const fx = ca * p - sa * sb * q, fy = -cb * q, fz = -sa * p - ca * sb * q;
  out[0] = ux; out[1] = uy; out[2] = uz;
  out[3] = fx; out[4] = fy; out[5] = fz;
  out[6] = uy * fz - uz * fy; out[7] = uz * fx - ux * fz; out[8] = ux * fy - uy * fx;
}

/* ── People ──────────────────────────────────────────────────────── */

/** A walker's beat: back and forth between s0 and s1 at offset o, pausing at each end. */
export type Route = { s0: number; s1: number; o: number; speed: number; pause: number; phase: number };
export type Stroll = { s: number; o: number; heading: number; distance: number; k: number };

/** Seconds to ease into and out of a stride, so legs settle at the ends. */
const SETTLE = 0.35;
/** Seconds to turn round at the end of a beat. */
const TURN = 0.9;

/**
 * Where a walker is at time t: position, facing, how far they have walked
 * in total (drives the walk cycle, so feet never slide) and k, how much of
 * a stride they are in (0 standing, 1 walking).
 */
export function stroll(r: Route, t: number, out: Stroll): Stroll {
  const L = Math.abs(r.s1 - r.s0), dir = r.s1 >= r.s0 ? 1 : -1;
  const walk = L / r.speed, P = 2 * (walk + r.pause);
  const T = t + r.phase;
  const n = Math.floor(T / P), tau = T - n * P;
  let u: number, h: number, d: number, k: number;
  if (tau < walk) {
    u = r.speed * tau; h = 0; d = u; k = Math.min(1, tau / SETTLE, (walk - tau) / SETTLE);
  } else if (tau < walk + r.pause) {
    u = L; h = Math.PI * smoothstep(0, Math.min(r.pause, TURN), tau - walk); d = L; k = 0;
  } else if (tau < 2 * walk + r.pause) {
    const w = tau - walk - r.pause;
    u = L - r.speed * w; h = Math.PI; d = L + r.speed * w; k = Math.min(1, w / SETTLE, (walk - w) / SETTLE);
  } else {
    u = 0; h = Math.PI + Math.PI * smoothstep(0, Math.min(r.pause, TURN), tau - 2 * walk - r.pause); d = 2 * L; k = 0;
  }
  out.s = r.s0 + dir * u;
  out.o = r.o;
  out.heading = h + (dir < 0 ? Math.PI : 0);
  out.distance = n * 2 * L + d;
  out.k = k;
  return out;
}

/**
 * A body's joint angles, radians. hip/arm > 0 swings the limb forward; knee
 * and elbow > 0 bend it (the shin folds back, the forearm forward). bob
 * lifts the body, metres; sway rolls the pelvis (> 0 raises its left side);
 * twist turns it (> 0 to its left); shift moves it sideways over the feet,
 * metres (> 0 to its left).
 */
export type Pose = {
  hipL: number;
  hipR: number;
  kneeL: number;
  kneeR: number;
  armL: number;
  armR: number;
  elbowL: number;
  elbowR: number;
  bob: number;
  sway: number;
  twist: number;
  shift: number;
};

export const newPose = (): Pose => ({ hipL: 0, hipR: 0, kneeL: 0, kneeR: 0, armL: 0, armR: 0, elbowL: 0, elbowR: 0, bob: 0, sway: 0, twist: 0, shift: 0 });

/**
 * The walk cycle at phase φ (one full cycle = two steps) and stride amount
 * k: legs swing in opposition, each knee folds while its leg swings
 * through, arms counter-swing with the elbow bending as each comes
 * forward, the body rises over each planted foot and shifts toward it, the
 * pelvis drops on the swinging side and turns with the leg going forward
 * (the shoulders, in the rig, turn against it).
 */
export function gait(phase: number, k: number, out: Pose): Pose {
  const sn = Math.sin(phase), cs = Math.cos(phase);
  out.hipL = 0.42 * k * sn;
  out.hipR = -0.42 * k * sn;
  // A leg swings forward while cos φ > 0 (left) or < 0 (right); that is when its knee folds.
  out.kneeL = 0.75 * k * Math.max(0, cs) ** 1.5 + 0.06 * k;
  out.kneeR = 0.75 * k * Math.max(0, -cs) ** 1.5 + 0.06 * k;
  out.armL = -0.34 * k * sn;
  out.armR = 0.34 * k * sn;
  out.elbowL = k * (0.2 + 0.32 * Math.max(0, -sn));
  out.elbowR = k * (0.2 + 0.32 * Math.max(0, sn));
  out.bob = 0.032 * k * Math.abs(cs);
  out.sway = -0.05 * k * cs; // the swinging leg's side drops
  out.twist = -0.12 * k * sn; // the hip of the leg going forward comes forward
  out.shift = -0.014 * k * cs; // over the standing foot
  return out;
}

/** Metres a person covers per full walk cycle, by height (1.75 m: 1.4 m). */
export const strideLength = (height: number) => 1.4 * (height / 1.75);

/**
 * Two-bone leg IK in the body's side plane: hip and knee angles (as in Pose)
 * that put the ankle `forward` metres ahead of and `down` metres below the
 * hip, knee forward. Out of reach, the leg points straight at the target.
 */
export function legIK(thigh: number, shin: number, forward: number, down: number, out: { hip: number; knee: number }) {
  const D = clamp(Math.hypot(forward, down), Math.abs(thigh - shin) + 1e-6, thigh + shin - 1e-6);
  const toTarget = Math.atan2(forward, down); // 0 = straight down, > 0 forward
  const alpha = Math.acos(clamp((thigh * thigh + D * D - shin * shin) / (2 * thigh * D), -1, 1));
  const inner = Math.acos(clamp((thigh * thigh + shin * shin - D * D) / (2 * thigh * shin), -1, 1));
  out.hip = toTarget + alpha;
  out.knee = Math.PI - inner;
  return out;
}

/** Where the ankle lands for given hip and knee angles (the inverse of legIK): [forward, down]. */
export function legFK(thigh: number, shin: number, hip: number, knee: number): [number, number] {
  const a = hip - knee; // the shin's angle from straight down
  return [thigh * Math.sin(hip) + shin * Math.sin(a), thigh * Math.cos(hip) + shin * Math.cos(a)];
}

/**
 * How far (metres, along o) a pedestrian steps aside for the lion, given
 * where the lion is relative to them (ds along the loop, dOff across).
 * Nothing beyond `radius`; up to `push` when it is on top of them; always
 * away from the side the lion is on.
 */
export function sidestep(ds: number, dOff: number, radius = 2.6, push = 1.0) {
  const d = Math.hypot(ds, dOff);
  if (d >= radius) return 0;
  return (dOff > 0 ? -1 : 1) * push * smoothstep(radius, radius * 0.35, d);
}

/**
 * Idle life for someone standing or sitting: a slow sway, a nod, when they
 * talk (and gesture) and when they glance up. Deterministic in t and seed;
 * partners with seeds π apart take turns talking.
 */
export type Idle = { sway: number; nod: number; talk: number; glance: number };
export function idle(t: number, seed: number, out: Idle): Idle {
  out.sway = 0.03 * Math.sin(t * 0.7 + seed * 5.1) + 0.012 * Math.sin(t * 1.9 + seed);
  out.talk = smoothstep(0.1, 0.5, Math.sin(t * 0.55 + seed));
  out.nod = out.talk * 0.06 * Math.sin(t * 5.3 + seed * 2) + (1 - out.talk) * 0.04 * Math.sin(t * 1.3 + seed * 3);
  out.glance = smoothstep(0.75, 0.95, Math.sin(t * 0.31 + seed * 7.3) * Math.sin(t * 0.17 + seed * 2.9 + 1));
  return out;
}

/**
 * Something on a lead (or chasing anything): eases toward a target at up to
 * maxSpeed, turning to face the way it moves. Returns its speed.
 */
export type Mover = { s: number; o: number; heading: number; distance: number };
export function follow(m: Mover, ts: number, to: number, dt: number, rate: number, maxSpeed: number) {
  if (dt <= 0) return 0;
  let ds = wrapDelta(ts - m.s) * (1 - Math.exp(-rate * dt));
  let dO = (to - m.o) * (1 - Math.exp(-rate * dt));
  const len = Math.hypot(ds, dO), cap = maxSpeed * dt;
  if (len > cap) {
    ds *= cap / len;
    dO *= cap / len;
  }
  const step = Math.min(len, cap);
  m.s += ds;
  m.o += dO;
  m.distance += step;
  if (step / dt > 0.2) m.heading = Math.atan2(dO, ds);
  return step / dt;
}

/* ── Pigeons ─────────────────────────────────────────────────────── */

export const PIGEON = {
  /** The lion this close (metres) startles them. */
  scare: 5,
  /** A flight covers this far (metres). */
  hopMin: 3,
  hopMax: 6,
  /** The farthest they drift from home before flying back. */
  homeRadius: 6,
  /** Waddling speed, m/s. */
  waddle: 0.45,
} as const;

export const PIGEON_IDLE = 0, PIGEON_WALK = 1, PIGEON_FLY = 2;

export type Pigeon = {
  s: number;
  o: number;
  heading: number;
  mode: number;
  /** The move in progress: start, displacement, clock, duration, peak height. */
  fs: number;
  fo: number;
  dS: number;
  dO: number;
  t: number;
  dur: number;
  peak: number;
  /** Seconds until a startled pigeon takes off (−1: not startled). */
  alarm: number;
  /** Seconds since it last flew, and how long it waits before heading home. */
  calm: number;
  returnAt: number;
  /** Seconds until its next little shuffle. */
  shuffle: number;
  homeS: number;
  homeO: number;
  oMin: number;
  oMax: number;
};

export function createPigeon(homeS: number, homeO: number, oMin: number, oMax: number, rand: () => number): Pigeon {
  return {
    s: homeS, o: homeO, heading: rand() * TAU, mode: PIGEON_IDLE,
    fs: homeS, fo: homeO, dS: 0, dO: 0, t: 0, dur: 1, peak: 0,
    alarm: -1, calm: 0, returnAt: 5 + rand() * 6, shuffle: rand() * 3,
    homeS, homeO, oMin, oMax,
  };
}

function startMove(p: Pigeon, ts: number, to: number, mode: number, dur: number, peak: number) {
  p.fs = p.s;
  p.fo = p.o;
  p.dS = wrapDelta(ts - p.s);
  p.dO = to - p.o;
  p.t = 0;
  p.dur = dur;
  p.peak = peak;
  p.mode = mode;
  if (Math.abs(p.dS) + Math.abs(p.dO) > 1e-4) p.heading = Math.atan2(p.dO, p.dS);
}

/**
 * Where a startled pigeon lands: away from the lion with some scatter,
 * pulled toward home if it has strayed, kept on its own ground (oMin..oMax),
 * and never back inside the lion's scare radius.
 */
export function fleeTarget(p: Pigeon, lionS: number, lionO: number, rand: () => number, out: StreetPoint): StreetPoint {
  let ax = -wrapDelta(lionS - p.s), ay = p.o - lionO;
  const d = Math.hypot(ax, ay);
  if (d < 1e-3) {
    const a = rand() * TAU;
    ax = Math.cos(a);
    ay = Math.sin(a);
  } else {
    ax /= d;
    ay /= d;
  }
  const spin = (rand() - 0.5) * 1.2, c = Math.cos(spin), sn = Math.sin(spin);
  let dx = ax * c - ay * sn, dy = ax * sn + ay * c;
  const hx = wrapDelta(p.homeS - p.s), hy = p.homeO - p.o, hd = Math.hypot(hx, hy);
  if (hd > PIGEON.homeRadius) {
    dx = dx * 0.5 + (hx / hd) * 0.5;
    dy = dy * 0.5 + (hy / hd) * 0.5;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
  }
  const dist = PIGEON.hopMin + rand() * (PIGEON.hopMax - PIGEON.hopMin);
  let ts = p.s + dx * dist;
  const to = clamp(p.o + dy * dist, p.oMin, p.oMax);
  // Squeezed against the edge of its ground and still near the lion: go further along the loop instead.
  const clear = PIGEON.scare + 0.5, across = to - lionO;
  if (Math.hypot(wrapDelta(ts - lionS), across) < clear) {
    const side = wrapDelta(ts - lionS) || dx || 1;
    ts = lionS + Math.sign(side) * Math.sqrt(Math.max(0, clear * clear - across * across));
  }
  out.s = ts;
  out.o = to;
  return out;
}

/** Height of a pigeon above the ground, metres: a parabola through its flight, a tiny hop as it waddles. */
export function pigeonHeight(p: Pigeon) {
  const u = clamp(p.t / p.dur, 0, 1);
  if (p.mode === PIGEON_FLY) return 4 * p.peak * u * (1 - u);
  if (p.mode === PIGEON_WALK) return 0.025 * Math.abs(Math.sin(u * Math.PI * 3));
  return 0;
}

const target: StreetPoint = { s: 0, o: 0 };

/**
 * One tick of a pigeon's day. Idle: peck and shuffle about. The lion within
 * `scare` metres (PIGEON.scare, further for a roar or a charge): a beat of alarm (staggered so the flock bursts, not blinks),
 * then a short flight away. Calm for a while and far from home: fly back.
 */
export function stepPigeon(p: Pigeon, dt: number, lionS: number, lionO: number, rand: () => number, scare: number = PIGEON.scare) {
  if (p.mode !== PIGEON_IDLE) {
    p.t += dt;
    const u = clamp(p.t / p.dur, 0, 1);
    const e = p.mode === PIGEON_FLY ? u * u * (3 - 2 * u) : u;
    p.s = p.fs + p.dS * e;
    p.o = p.fo + p.dO * e;
    if (u >= 1) {
      if (p.mode === PIGEON_FLY) {
        p.calm = 0;
        p.shuffle = 0.8 + rand() * 1.5;
      }
      p.mode = PIGEON_IDLE;
    }
    return;
  }
  const d = Math.hypot(wrapDelta(lionS - p.s), lionO - p.o);
  if (p.alarm >= 0) {
    p.alarm -= dt;
    if (p.alarm < 0) {
      fleeTarget(p, lionS, lionO, rand, target);
      const dist = Math.hypot(wrapDelta(target.s - p.s), target.o - p.o);
      startMove(p, target.s, target.o, PIGEON_FLY, 0.45 + dist * 0.11, 0.5 + dist * 0.2);
    }
    return;
  }
  if (d < scare) {
    p.alarm = rand() * 0.3;
    return;
  }
  p.calm += dt;
  const hx = wrapDelta(p.homeS - p.s), hy = p.homeO - p.o, hd = Math.hypot(hx, hy);
  if (hd > 4 && p.calm > p.returnAt && d > 2 * PIGEON.scare) {
    const a = rand() * TAU, j = rand() * 1.5;
    const ts = p.homeS + Math.cos(a) * j, to = clamp(p.homeO + Math.sin(a) * j, p.oMin, p.oMax);
    const dist = Math.hypot(wrapDelta(ts - p.s), to - p.o);
    startMove(p, ts, to, PIGEON_FLY, 0.5 + dist * 0.09, 0.6 + Math.min(dist, 10) * 0.15);
    p.returnAt = 5 + rand() * 6;
    return;
  }
  p.shuffle -= dt;
  if (p.shuffle <= 0) {
    p.shuffle = 1.2 + rand() * 3;
    let a = rand() * TAU;
    // Waddle homeward if strayed, but never back toward a lion that is still about.
    if (d < 2 * PIGEON.scare) a = Math.atan2(p.o - lionO, -wrapDelta(lionS - p.s)) + (rand() - 0.5) * 1.2;
    else if (hd > 2) a = Math.atan2(hy, hx) + (rand() - 0.5) * 1.5;
    const step = 0.15 + rand() * 0.45;
    startMove(p, p.s + Math.cos(a) * step, clamp(p.o + Math.sin(a) * step, p.oMin, p.oMax), PIGEON_WALK, step / PIGEON.waddle, 0);
  }
}

/** How far a pigeon's head dips to peck, 0..1: bursts of pecks, then a look about. */
export function peck(t: number, seed: number) {
  const burst = smoothstep(0.2, 0.6, Math.sin(t * 0.9 + seed * 4.7));
  return burst * Math.max(0, Math.sin(t * 9 + seed)) ** 2;
}

/* ── Squirrels ───────────────────────────────────────────────────── */

export type Lawn = { s0: number; s1: number; o0: number; o1: number };

export type Squirrel = {
  s: number;
  o: number;
  heading: number;
  dashing: boolean;
  fs: number;
  fo: number;
  dS: number;
  dO: number;
  t: number;
  dur: number;
  wait: number;
  lawn: Lawn;
};

export const SQUIRREL = { speed: 4.2, scare: 4, sitMin: 0.8, sitMax: 4 } as const;

export function createSquirrel(lawn: Lawn, rand: () => number): Squirrel {
  const s = lawn.s0 + rand() * (lawn.s1 - lawn.s0), o = lawn.o0 + rand() * (lawn.o1 - lawn.o0);
  return { s, o, heading: rand() * TAU, dashing: false, fs: s, fo: o, dS: 0, dO: 0, t: 0, dur: 1, wait: rand() * 2, lawn };
}

const onLawn = (l: Lawn, s: number, o: number) => s >= l.s0 && s <= l.s1 && o >= l.o0 && o <= l.o1;

/** Hop height of a dashing squirrel: quick low bounds. */
export function squirrelHop(q: Squirrel) {
  if (!q.dashing) return 0;
  const dist = Math.hypot(q.dS, q.dO);
  return 0.09 * Math.abs(Math.sin((q.t / q.dur) * Math.PI * Math.max(1, Math.round(dist / 0.55))));
}

/**
 * One tick of a squirrel: sit still a moment, then dart to another spot on
 * its lawn (`free` rules out trunks and walls); the lion close by sends it
 * darting away.
 */
export function stepSquirrel(q: Squirrel, dt: number, lionS: number, lionO: number, rand: () => number, free: (s: number, o: number) => boolean = () => true) {
  if (q.dashing) {
    q.t += dt;
    const u = clamp(q.t / q.dur, 0, 1);
    q.s = q.fs + q.dS * u;
    q.o = q.fo + q.dO * u;
    if (u >= 1) {
      q.dashing = false;
      q.wait = SQUIRREL.sitMin + rand() * (SQUIRREL.sitMax - SQUIRREL.sitMin);
    }
    return;
  }
  const ls = wrapDelta(lionS - q.s), lo = lionO - q.o, d = Math.hypot(ls, lo);
  const scared = d < SQUIRREL.scare;
  q.wait -= dt;
  if (!scared && q.wait > 0) return;
  for (let tries = 0; tries < 8; tries++) {
    let a = rand() * TAU;
    if (scared) a = Math.atan2(-lo, -ls) + (rand() - 0.5) * 1.4;
    const dist = 2 + rand() * 4;
    const ts = q.s + Math.cos(a) * dist, to = q.o + Math.sin(a) * dist;
    if (!onLawn(q.lawn, ts, to) || !free(ts, to)) continue;
    q.fs = q.s;
    q.fo = q.o;
    q.dS = ts - q.s;
    q.dO = to - q.o;
    q.t = 0;
    q.dur = dist / SQUIRREL.speed;
    q.heading = Math.atan2(q.dO, q.dS);
    q.dashing = true;
    return;
  }
  q.wait = 0.5;
}

/* ── Traffic ─────────────────────────────────────────────────────── */

/**
 * A closed lane loop inside one street zone: along +s at offset +lane (the
 * right-hand lane) from a to b, a U-turn round to −lane, back to a, and a
 * U-turn again. Vehicles never leave their zone and never pop. Anything
 * standing in the road (a parked food truck, a steam stack) is a KeepOut:
 * the lane eases toward the centre line to pass it with `half` metres of
 * body plus margin, the way a driver swings round a double-parked van.
 */
export type KeepOut = { s0: number; s1: number; inner: number };
export type Track = { a: number; b: number; lane: number; keep?: KeepOut[]; half?: number };
export type TrackPoint = { s: number; o: number; heading: number };

export const trackLength = (t: Track) => 2 * (t.b - t.a) + TAU * t.lane;

/** Metres over which a lane eases aside before a keep-out (and back after it). */
const SWERVE = 14;

/**
 * How far the lane on `side` (+1 right, −1 left) moves toward the centre at
 * s to clear the keep-outs on that side. Zero at the ends of the straight,
 * so the U-turns join on.
 */
export function laneShift(t: Track, s: number, side: number) {
  if (!t.keep?.length) return 0;
  const half = t.half ?? 1.5;
  let need = 0;
  for (let i = 0; i < t.keep.length; i++) {
    const k = t.keep[i];
    if ((k.inner > 0 ? 1 : -1) !== side) continue;
    const want = t.lane + half - Math.abs(k.inner);
    if (want <= 0) continue;
    const d = s < k.s0 ? k.s0 - s : s > k.s1 ? s - k.s1 : 0;
    need = Math.max(need, want * smoothstep(SWERVE, 0, d));
  }
  const ends = smoothstep(0, 6, Math.min(s - t.a, t.b - s));
  return Math.min(need, t.lane - 0.8) * ends;
}

/** The lane's offset at s on `side`. */
export const laneAt = (t: Track, s: number, side: number) => side * (t.lane - laneShift(t, s, side));

/** Position and heading u metres round a track. */
export function trackPoint(t: Track, u: number, out: TrackPoint): TrackPoint {
  const L = t.b - t.a, arc = Math.PI * t.lane, len = trackLength(t);
  let v = ((u % len) + len) % len;
  if (v < L) {
    const s = t.a + v;
    out.s = s; out.o = laneAt(t, s, 1); out.heading = Math.atan2(laneAt(t, s + 0.5, 1) - laneAt(t, s - 0.5, 1), 1);
  } else if ((v -= L) < arc) {
    const f = v / t.lane;
    out.s = t.b + t.lane * Math.sin(f); out.o = t.lane * Math.cos(f); out.heading = -f;
  } else if ((v -= arc) < L) {
    const s = t.b - v;
    out.s = s; out.o = laneAt(t, s, -1); out.heading = Math.atan2(laneAt(t, s - 0.5, -1) - laneAt(t, s + 0.5, -1), -1);
  } else {
    const f = (v - L) / t.lane;
    out.s = t.a - t.lane * Math.sin(f); out.o = -t.lane * Math.cos(f); out.heading = Math.PI - f;
  }
  return out;
}

/**
 * The keep-out a solid thing standing in the road makes, from points on its
 * outline (street coordinates): the stretch of s it covers and its edge
 * nearest the centre line. Null if it stands clear of the lanes.
 */
export function keepOutOf(points: readonly StreetPoint[], roadHalf = 6): KeepOut | null {
  if (!points.length) return null;
  let s0 = Infinity, s1 = -Infinity, mean = 0;
  for (const p of points) mean += p.o / points.length;
  const side = mean >= 0 ? 1 : -1;
  let inner = Infinity;
  for (const p of points) {
    s0 = Math.min(s0, p.s);
    s1 = Math.max(s1, p.s);
    inner = Math.min(inner, Math.max(0, side * p.o));
  }
  if (inner >= roadHalf) return null;
  return { s0, s1, inner: side * Math.max(inner, 1e-3) };
}

/** Metres from s to the nearest painted crosswalk (world.ts CROSSWALKS). */
export function crosswalkDistance(s: number) {
  let d = Infinity;
  for (const c of CROSSWALKS) d = Math.min(d, Math.abs(wrapDelta(s - c)));
  return d;
}

/** The speed a vehicle wants at u: cruise, easing off for crosswalks and the U-turns. */
export function targetSpeed(t: Track, u: number, cruise: number) {
  const L = t.b - t.a, arc = Math.PI * t.lane, len = trackLength(t);
  const v = ((u % len) + len) % len;
  // Distance to the next U-turn (0 inside one) and the s it is at.
  let toTurn = 0, s = t.a;
  if (v < L) {
    toTurn = L - v;
    s = t.a + v;
  } else if (v < L + arc) {
    s = t.b;
  } else if (v < 2 * L + arc) {
    toTurn = 2 * L + arc - v;
    s = t.b - (v - L - arc);
  }
  const turn = 0.35 + 0.65 * smoothstep(0, 14, toTurn);
  const crossing = 0.45 + 0.55 * smoothstep(3, 12, crosswalkDistance(s));
  return cruise * Math.min(turn, crossing);
}

/** The box a part fills in its prop's frame (rotation included), scaled by k: [lo, hi] corners. */
export function partBounds(part: Part, k = 1): [number[], number[]] {
  const yr = part.shape === 'torus' ? [-0.1, 0.1] : part.shape === 'dome' ? [0, 0.5] : [0, 1];
  let m: number[][] | null = null;
  if (part.rot && (part.rot[0] || part.rot[1] || part.rot[2])) {
    // three.js Euler XYZ: R = Rx · Ry · Rz.
    const [a, b, c] = part.rot;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
    m = [
      [cb * cc, -cb * sc, sb],
      [ca * sc + sa * sb * cc, ca * cc - sa * sb * sc, -sa * cb],
      [sa * sc - ca * sb * cc, sa * cc + ca * sb * sc, ca * cb],
    ];
  }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const x of [-0.5, 0.5])
    for (const y of yr)
      for (const z of [-0.5, 0.5]) {
        let v = [x * part.size[0], y * part.size[1], z * part.size[2]];
        if (m) v = m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
        for (let i = 0; i < 3; i++) {
          const w = (v[i] + part.at[i]) * k;
          lo[i] = Math.min(lo[i], w);
          hi[i] = Math.max(hi[i], w);
        }
      }
  return [lo, hi];
}

/**
 * Keep-outs for a track from the placed world: every rigid prop standing in
 * that zone's road (a food truck, a steam stack), outlined by its parts
 * between wheel and roof height. Run once, at build time.
 */
export function roadKeepOuts(placed: readonly PlacedPart[], t: Track): KeepOut[] {
  const zone = zoneAt((t.a + t.b) / 2);
  const byFrame = new Map<PlacedPart['frame'], [number[], number[]]>();
  for (const { frame, part } of placed) {
    if (frame.bent) continue;
    const k = frame.scale ?? 1;
    const [lo, hi] = partBounds(part, k);
    if (hi[1] < 0.1 || lo[1] > 3.2) continue;
    const box = byFrame.get(frame);
    if (!box) byFrame.set(frame, [lo, hi]);
    else for (let i = 0; i < 3; i++) (box[0][i] = Math.min(box[0][i], lo[i])), (box[1][i] = Math.max(box[1][i], hi[i]));
  }
  const out: KeepOut[] = [];
  const at = { s: 0, o: 0 };
  for (const [f, [lo, hi]] of byFrame) {
    const home = streetOf(f.origin[0], f.origin[1], f.origin[2], { s: 0, o: 0 });
    if (Math.abs(home.o) > 7 || zoneAt(home.s) !== zone) continue;
    const pts: StreetPoint[] = [];
    for (const x of [lo[0], hi[0]])
      for (const z of [lo[2], hi[2]]) {
        const p = [0, 1, 2].map((i) => f.origin[i] + f.x[i] * x + f.z[i] * z);
        streetOf(p[0], p[1], p[2], at);
        pts.push({ s: home.s + wrapDelta(at.s - home.s), o: at.o });
      }
    const k = keepOutOf(pts);
    if (k) out.push(k);
  }
  return out;
}

/** Body widths by kind, metres (life.ts draws them this wide). */
export const VEHICLE_WIDTH = { sedan: 1.76, taxi: 1.76, bus: 2.45 } as const;

/** u: track distance of the body's centre; v speed, m/s; a acceleration, m/s²; width and length of the body. */
export type Car = { u: number; v: number; a: number; cruise: number; length: number; width: number; distance: number };

/**
 * The lion as traffic sees it: where it stands, which way it faces (street
 * heading) and its body's half-extents (Walk.tsx draws it 1.6× its rig:
 * ~2.2 m nose to tail, ~1.2 m across).
 */
export type Obstacle = { s: number; o: number; heading: number; half: number; halfWidth: number };
export const LION_BODY = { half: 1.1, halfWidth: 0.6 } as const;

/** Gap kept to the car ahead when stopped, metres; most braking and pull-away a car does, m/s². */
const MIN_GAP = 2.2, ACCEL = 2.2, BRAKE = 7;

/**
 * How drivers yield to the lion. They watch `look` metres of their own path
 * (lane swerves and U-turns included); a lion whose body comes within `side`
 * of the car's flank somewhere ahead is in the way, and the car brakes to stop
 * with `stop` metres of air in front of it, at `comfort` m/s² at most, its last
 * metres a creep with time constant `settle`. A lion close beside the path
 * (within `near` more) has drivers easing off to `wary` of their cruise.
 */
export const YIELD = { look: 28, side: 0.25, stop: 1.8, comfort: 2.4, settle: 0.8, near: 1.4, wary: 0.5, sample: 0.5 } as const;

/** Acceleration tracking: gain from speed error to wanted acceleration (1/s), and how fast acceleration itself follows (1/s). */
const GAIN = 2.5, JERK = 7;

/**
 * The fastest a car may go and still stop within d metres, braking at most
 * `a` and settling into the stop with time constant τ (v ≈ d/τ near the end,
 * √(2ad) far off), so the deceleration fades to nothing as it halts.
 */
export function stopSpeed(d: number, a = YIELD.comfort, tau = YIELD.settle) {
  if (!(d > 0)) return 0;
  return Math.sqrt(2 * a * d + a * a * tau * tau) - a * tau;
}

export type Yield = { gap: number; near: boolean };
const yp: TrackPoint = { s: 0, o: 0, heading: 0 };

/**
 * Where the lion stands in a car's way. gap: metres the car's front can still
 * cover before it is YIELD.stop from the lion's body (Infinity if the lion is
 * not in its path within YIELD.look; zero or less if it is already alongside
 * the front half, when the car must hold). near: the lion is close beside the
 * path ahead. Walks the car's own path, so lane swerves and U-turns count.
 */
export function yieldTo(t: Track, c: Car, lion: Obstacle, out: Yield): Yield {
  out.gap = Infinity;
  out.near = false;
  const reachO = t.lane + c.width / 2 + lion.half + YIELD.side + YIELD.near;
  if (Math.abs(lion.o) > reachO) return out;
  trackPoint(t, c.u, yp);
  if (Math.abs(wrapDelta(lion.s - yp.s)) > YIELD.look + c.length + t.lane + lion.half) return out;
  const h = YIELD.sample / 2;
  for (let d = 0; d <= YIELD.look + c.length / 2; d += YIELD.sample) {
    trackPoint(t, c.u + d, yp);
    const ch = Math.cos(yp.heading), sh = Math.sin(yp.heading);
    const ds = wrapDelta(lion.s - yp.s), dO = lion.o - yp.o;
    const along = ch * ds + sh * dO, lat = ch * dO - sh * ds;
    // Round a U-turn the samples fan apart on the outside: widen each one's slice to match.
    const slice = h * (1 + Math.abs(lat) / t.lane);
    if (along < -slice || along > slice) continue;
    const rel = lion.heading - yp.heading;
    const cr = Math.abs(Math.cos(rel)), sr = Math.abs(Math.sin(rel));
    const extLat = sr * lion.half + cr * lion.halfWidth;
    const clear = Math.abs(lat) - c.width / 2 - extLat;
    if (clear < YIELD.side) {
      const extAlong = cr * lion.half + sr * lion.halfWidth;
      out.gap = d + along - extAlong - c.length / 2 - YIELD.stop;
      out.near = false;
      return out;
    }
    if (clear < YIELD.side + YIELD.near) out.near = true;
  }
  return out;
}

const yv: Yield = { gap: Infinity, near: false };

/**
 * Advance every vehicle on a track by dt. Each drives toward its target speed
 * (targetSpeed), never closer to the car ahead than it could stop behind, and
 * yields to the lion if it is given one: slowing, stopping short of it,
 * pulling away once it is clear. Acceleration is itself eased, so nothing
 * snaps; a last check keeps every car out of the one ahead whatever happens.
 * Deterministic and allocation-free; cars are few (≤ 4 per track).
 */
export function stepTraffic(cars: Car[], t: Track, dt: number, lion?: Obstacle) {
  const len = trackLength(t);
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    let gap = Infinity, lead = 0;
    for (let j = 0; j < cars.length; j++) {
      if (j === i) continue;
      const g = ((((cars[j].u - c.u) % len) + len) % len) - (c.length + cars[j].length) / 2;
      if (g < gap) (gap = g), (lead = cars[j].v);
    }
    // Following: stop behind the car ahead even if it braked as hard as this one would.
    let want = Math.min(targetSpeed(t, c.u, c.cruise), stopSpeed(gap - MIN_GAP + (lead * lead) / (2 * YIELD.comfort)));
    let hold = Infinity;
    if (lion) {
      yieldTo(t, c, lion, yv);
      if (yv.gap < Infinity) {
        want = Math.min(want, stopSpeed(yv.gap));
        hold = yv.gap + YIELD.stop - 0.3;
      } else if (yv.near) want = Math.min(want, YIELD.wary * c.cruise);
    }
    want = Math.max(0, want);
    c.a = approach(c.a, clamp((want - c.v) * GAIN, -BRAKE, ACCEL), JERK, dt);
    c.v += c.a * dt;
    if (c.v <= 0) {
      c.v = 0;
      if (c.a < 0) c.a = 0;
    }
    let step = c.v * dt;
    const room = Math.max(0, Math.min(gap - 0.4, hold));
    if (step > room) {
      // Last resort (the lion leapt out under its bumper): stop here rather than drive into it.
      step = room;
      c.v = dt > 0 ? room / dt : 0;
      c.a = 0;
    }
    c.u = (c.u + step) % len;
    c.distance += step;
  }
}

/** The street heading (0 along +s, π/2 toward +o) of a tangent direction at a planet point. */
export function streetHeading(pos: readonly number[], tangent: readonly number[]) {
  const s = Math.atan2(pos[0], pos[2]), l = Math.hypot(pos[0], pos[1], pos[2]) || 1;
  const b = -Math.asin(clamp(pos[1] / l, -1, 1));
  const sa = Math.sin(s), ca = Math.cos(s), sb = Math.sin(b), cb = Math.cos(b);
  const along = tangent[0] * ca - tangent[2] * sa;
  const across = -tangent[0] * sa * sb - tangent[1] * cb - tangent[2] * ca * sb;
  return Math.atan2(across, along) - Math.atan2(latitudeSlope(s * R, offsetAt(s * R, b * R)), cb);
}

/* ── Café seats ──────────────────────────────────────────────────── */

/** A chair at a café table, in the prop's own frame: the seat's centre and top, and the way it faces (a unit vector to its table's centre). */
export type Seat = { table: number; x: number; y: number; z: number; fx: number; fz: number };

/**
 * The chairs of a café (props/extra.ts cafeTables), read off its parts so a
 * sitter is always on the seat that is drawn, facing its own table. In
 * table order, two to a table.
 */
export function cafeSeats(parts: readonly Part[]): Seat[] {
  const round = (p: Part, d: number) => p.shape === 'cylinder' && Math.abs(p.size[0] - d) < 0.01 && p.size[1] < 0.06;
  const tops = parts.filter((p) => round(p, 0.62) && p.at[1] > 0.6);
  const out: Seat[] = [];
  for (const p of parts) {
    if (!round(p, 0.42) || p.at[1] < 0.3) continue;
    let table = -1, best = 1;
    for (let i = 0; i < tops.length; i++) {
      const d = Math.hypot(tops[i].at[0] - p.at[0], tops[i].at[2] - p.at[2]);
      if (d < best) (best = d), (table = i);
    }
    if (table < 0) continue;
    out.push({ table, x: p.at[0], y: p.at[1] + p.size[1], z: p.at[2], fx: (tops[table].at[0] - p.at[0]) / best, fz: (tops[table].at[2] - p.at[2]) / best });
  }
  return out.sort((a, b) => a.table - b.table);
}

/* ── Who is where ────────────────────────────────────────────────── */

/**
 * The cast, as street-plan data (s, o in metres; layout.ts is the map they
 * avoid, and life-motion.test.ts checks every beat against it). `small`
 * marks the members kept on phones, `who` one of person.ts's regulars
 * (anyone else is dealt a seeded look).
 *
 * Lanes. The square's walk is clear for |o| ≤ ~4.3 (its lamp posts stand at
 * ±4.95, benches at ±6.15). Broadway's right sidewalk is walkable under the
 * awnings at +8.6 (lamps at +7.6; the subway stairs at s ≈ 121 and 139 and the
 * bus shelter at s ≈ 193–199 sit between beats), its left only by the kerb,
 * −6.3 (hydrant, bins and news box at −7 to −7.6). On the Embarcadero
 * a hedge runs down the middle and soul.ts has a jogger at ±2.6 and a big dog
 * out to −3.5, so walkers take the strip by the water, +4 to +5. On San Francisco's street the ladies'
 * sidewalk is open to +9.6 as far as the hydrant (s ≈ 587); past the cable car
 * (s ≈ 611–619) it is clear at +6.6, and the left kerb at −6.4 all the way.
 * Every beat keeps to its own block, out of the side streets' mouths (world.ts SIDE_STREETS).
 * Narrow sidewalks get one walker per stretch, so nobody walks through anybody.
 */
export type Walker = {
  route: Route;
  lo: number;
  hi: number;
  small?: boolean;
  who?: Who;
  /** Walking a dog, pushing a stroller, or on a call the whole way. */
  dog?: boolean;
  stroller?: boolean;
  call?: boolean;
  /** Someone walking with them, this far to +o, the two of them talking. */
  beside?: { o: number; who?: Who };
};
export const WALKERS: Walker[] = [
  // New York: the square
  { route: { s0: -6, s1: 60, o: -4.0, speed: 1.25, pause: 3, phase: 0 }, lo: -4.3, hi: -3.5, who: 'oliveCoat' },
  { route: { s0: -88, s1: -28, o: -4.0, speed: 1.15, pause: 3.5, phase: 18 }, lo: -4.3, hi: -3.5, who: 'navyBlazer', call: true },
  { route: { s0: -50, s1: 70, o: -1.9, speed: 1.0, pause: 4, phase: 40 }, lo: -2.2, hi: -1.5, small: true, who: 'greenCoat', dog: true },
  { route: { s0: -88, s1: 10, o: 1.4, speed: 1.35, pause: 2, phase: 25 }, lo: 1.1, hi: 1.7, small: true, who: 'camelCoat' },
  { route: { s0: -40, s1: 85, o: 2.7, speed: 1.1, pause: 3.5, phase: 70 }, lo: 2.45, hi: 3.0, small: true, who: 'greyCoat', beside: { o: 0.85, who: 'sageBlazer' } },
  // New York: Broadway
  { route: { s0: 142, s1: 172, o: 8.6, speed: 1.3, pause: 3, phase: 30 }, lo: 8.45, hi: 8.75, who: 'rustDress' },
  { route: { s0: 278, s1: 231, o: 8.6, speed: 1.2, pause: 2.5, phase: 60 }, lo: 8.45, hi: 8.75, small: true, who: 'rolledShirt' },
  { route: { s0: 196, s1: 142, o: -6.3, speed: 1.1, pause: 4, phase: 9 }, lo: -6.45, hi: -6.2, who: 'plumKnit' },
  { route: { s0: 218, s1: 278, o: -6.3, speed: 1.35, pause: 3, phase: 95 }, lo: -6.45, hi: -6.2, small: true },
  // San Francisco: the Embarcadero
  { route: { s0: 312, s1: 484, o: 3.85, speed: 1.1, pause: 4, phase: 15 }, lo: 3.7, hi: 4.1, small: true, who: 'navyDress', beside: { o: 0.85, who: 'tealShirt' } },
  // San Francisco: the painted ladies' street
  { route: { s0: 516, s1: 574, o: 6.9, speed: 1.1, pause: 3, phase: 20 }, lo: 6.7, hi: 7.1, small: true, who: 'newParent', stroller: true },
  { route: { s0: 662, s1: 620, o: 6.6, speed: 1.05, pause: 4, phase: 50 }, lo: 6.45, hi: 6.75, who: 'creamKnit' },
  { route: { s0: 580, s1: 492, o: -6.4, speed: 1.3, pause: 2, phase: 33 }, lo: -6.6, hi: -6.25 },
  { route: { s0: 601, s1: 662, o: -6.4, speed: 1.15, pause: 3, phase: 77 }, lo: -6.6, hi: -6.25, small: true, who: 'charcoalBlazer', call: true },
];

/** Someone standing in a group (or alone, on the phone): everyone in one shares its number. */
export type Stander = { s: number; o: number; heading: number; seed: number; group: number; who?: Who; small?: boolean; glass?: boolean; call?: boolean };
/** People standing round (s, o) at `r` metres, facing in, taking turns to talk; `turn` spins the ring. */
export function gather(group: number, s: number, o: number, r: number, turn: number, people: readonly Pick<Stander, 'who' | 'small' | 'glass'>[]): Stander[] {
  return people.map((p, i) => {
    const a = turn + (i * TAU) / people.length;
    return { ...p, group, s: s + r * Math.cos(a), o: o + r * Math.sin(a), heading: a + Math.PI, seed: group * 1.3 + (i * TAU) / people.length };
  });
}
export const STANDERS: Stander[] = [
  // In the square, two catching up and four with drinks; two waiting on lunch at the halal cart; three by the Ferry Building; three outside the ladies.
  ...gather(0, -60, 3.6, 0.58, 0, [{ who: 'navyDress', small: true }, { who: 'tealShirt', small: true }]),
  ...gather(1, 31, -0.2, 0.86, 0.5, [{ who: 'creamKnit', glass: true, small: true }, { who: 'charcoalBlazer', glass: true, small: true }, { who: 'rustDress', glass: true, small: true }, { who: 'stoneBlazer', glass: true }]),
  ...gather(2, 174.5, 7.5, 0.58, 0.2, [{ who: 'oliveCoat' }, { who: 'sageBlazer' }]),
  ...gather(3, 355, 10.2, 0.72, 0.9, [{ who: 'wineCoat', glass: true, small: true }, { who: 'greyCoat', glass: true, small: true }, { who: 'creamKnit', glass: true }]),
  // Two on a brownstone street, two on one of the victorians'.
  ...gather(5, 208 + 5, -44, 0.55, 0.4, [{ who: 'creamKnit' }, { who: 'greenCoat' }]),
  ...gather(6, 590.3 - 5.2, 34, 0.55, 1.2, [{ who: 'tealShirt', small: true }, { who: 'plumKnit', small: true }]),
  ...gather(4, 545, 8.9, 0.7, 0.3, [{ who: 'rolledShirt' }, { who: 'navyBlazer' }, { who: 'camelCoat' }]),
];

/** Two people at a table of the nth café along the plan (life.ts finds the chairs in the built world; a café that is not there seats nobody). */
export type Table = { cafe: number; table: number; who: readonly [Who, Who]; seed: number; small?: boolean };
export const TABLES: Table[] = [
  { cafe: 0, table: 1, who: ['plumKnit', 'slateKnit'], seed: 0.4, small: true },
  { cafe: 1, table: 0, who: ['navyBlazer', 'rolledShirt'], seed: 1.9, small: true },
  { cafe: 1, table: 2, who: ['stoneBlazer', 'slateKnit'], seed: 3.1 },
];

/** Pigeons: a flock in the square, a few by the halal cart. Home spread and the ground they keep to. */
export type Flock = { s: number; o: number; spreadS: number; spreadO: number; oMin: number; oMax: number; n: number; nSmall: number };
export const FLOCKS: Flock[] = [
  { s: 20, o: 0, spreadS: 6, spreadO: 0.9, oMin: -4.4, oMax: 4.4, n: 10, nSmall: 7 },
  { s: 170.5, o: 6.7, spreadS: 1.5, spreadO: 0.3, oMin: 6.3, oMax: 7.1, n: 3, nSmall: 2 },
];

/** Squirrels' lawns beside the square's walk, clear of the hedges at ±8.5. */
export const LAWNS: (Lawn & { small?: boolean })[] = [
  { s0: -46, s1: -14, o0: -17, o1: -9.6, small: true },
  { s0: 20, s1: 50, o0: 9.6, o1: 13.5, small: true },
  { s0: 10, s1: 52, o0: -18, o1: -9.6 },
];

/** Traffic: one lane loop per street zone (world.ZONES), U-turning just inside each end. */
export type Vehicle = { kind: 'sedan' | 'taxi' | 'bus'; length: number; cruise: number; color: number; small?: boolean };
export const TRAFFIC: { track: Track; cars: Vehicle[] }[] = [
  {
    // Broadway: 110.1 → 305.9
    track: { a: 114.5, b: 301.5, lane: 3 },
    cars: [
      { kind: 'taxi', length: 4.5, cruise: 7.5, color: 0, small: true },
      { kind: 'sedan', length: 4.3, cruise: 6.8, color: 1 },
      { kind: 'bus', length: 9, cruise: 5.6, color: 0, small: true },
    ],
  },
  {
    // San Francisco's street: 489.4 → 691.3
    track: { a: 493.8, b: 687, lane: 3 },
    cars: [
      { kind: 'sedan', length: 4.3, cruise: 7, color: 2, small: true },
      { kind: 'sedan', length: 4.1, cruise: 6.4, color: 3, small: true },
      { kind: 'sedan', length: 4.3, cruise: 7.2, color: 4 },
    ],
  },
];
