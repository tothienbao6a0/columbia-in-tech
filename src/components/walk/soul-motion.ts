/**
 * The soul of Morningside, pure: how the busker, the students on South Lawn,
 * the cyclists, the jogger, the big dog, the leaves, the steam, the flags,
 * the banners and the rooftop birds move, and how people react to the lion.
 * No three.js here; soul.ts turns these numbers into instanced, toon-shaded
 * shapes.
 *
 * Street coordinates as in life-motion.ts: s metres along the loop, o metres
 * to its right, headings 0 along +s and π/2 toward +o. Functions that run
 * every frame write into an `out` object instead of returning a new one.
 */
import type { Part } from './kit';
import { TAU, smoothstep, wrapDelta, type Pose } from './life-motion';

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
/** Fractional part, for cheap per-seed variety. */
const frac = (x: number) => x - Math.floor(x);
/** An angle folded into (−π, π]. */
export const wrapAngle = (a: number) => a - TAU * Math.ceil((a - Math.PI) / TAU);

/** A throw's height profile: 0 at both ends, `peak` halfway. */
export const arc = (u: number, peak: number) => 4 * peak * u * (1 - u);

/* ── Cloth: flags and banners ───────────────────────────────────────── */

/**
 * A chain of n equal segments, each turned by angles[i] from the chain's
 * axis: writes the start of segment i into out[2i] (along) and out[2i+1]
 * (across), and returns nothing. The end of the last segment is out[2n],
 * out[2n+1] (out needs 2n + 2 slots).
 */
export function chain(angles: ArrayLike<number>, n: number, seg: number, out: { [i: number]: number }) {
  let a = 0, c = 0;
  for (let i = 0; i < n; i++) {
    out[2 * i] = a;
    out[2 * i + 1] = c;
    a += seg * Math.cos(angles[i]);
    c += seg * Math.sin(angles[i]);
  }
  out[2 * n] = a;
  out[2 * n + 1] = c;
}

/**
 * A flag in a breeze, as n panels hinged one after the other from the
 * hoist: each panel's turn (radians, about the pole's axis). A travelling
 * wave runs from the hoist to the fly and grows toward the free end; a
 * small second ripple keeps it from looking mechanical. The hoist barely
 * moves, the fly snaps.
 */
export const FLAG = { lean: 0.1, base: 0.12, grow: 0.42, speed: 3.1, k: 1.9 } as const;
export function flagAngles(t: number, n: number, seed: number, out: { [i: number]: number }) {
  for (let i = 0; i < n; i++) {
    const v = (i + 0.5) / n;
    out[i] = FLAG.lean + (FLAG.base * 0.3 + FLAG.grow * v) * Math.sin(FLAG.speed * t - FLAG.k * i + seed) + 0.05 * v * Math.sin(7.3 * t - 3.1 * i + seed * 1.7);
  }
}

/**
 * A lamp-post banner hung from its top arm, as n strips one under the
 * other: each strip's swing out of the banner's plane (radians). Much
 * gentler than a flag: a slow sway that lags down the cloth.
 */
export const BANNER = { amp: 0.05, grow: 0.09, speed: 1.25, lag: 0.8 } as const;
export function bannerAngles(t: number, n: number, seed: number, out: { [i: number]: number }) {
  for (let i = 0; i < n; i++) {
    const v = (i + 0.5) / n;
    out[i] = (BANNER.amp + BANNER.grow * v) * Math.sin(BANNER.speed * t + seed - BANNER.lag * i) + 0.025 * Math.sin(2.9 * t + seed * 1.7 - i);
  }
}

/**
 * The swaying banner's trim, after the painted one on the other arm (signs.ts paintBanner): a cream
 * hem at the top and bottom and a three-pointed crown. Each piece is a box riding one strip (`k`, from
 * the top) of a banner `w` × `h` cut into `strips`: `dx` across and `dy` up from that strip's centre,
 * `sw` × `sh` in size, so it swings with its strip and never straddles a seam. The second banner used
 * to carry one cream square on bare blue: next to the painted banner it read as a placeholder.
 */
export type TrimPiece = { k: number; dx: number; dy: number; sw: number; sh: number };
export const BANNER_TRIM = 6;
export function bannerTrim(w: number, h: number, strips: number): TrimPiece[] {
  const seg = h / strips;
  // `down`: the piece's centre as a fraction of the banner's height from its top.
  const at = (down: number, dx: number, sw: number, sh: number): TrimPiece => {
    const y = down * h;
    const k = Math.min(strips - 1, Math.max(0, Math.floor(y / seg)));
    return { k, dx, dy: (k + 0.5) * seg - y, sw, sh };
  };
  return [
    at(0.07, 0, w, 0.03 * h), // top hem
    at(0.86, 0, w, 0.05 * h), // bottom hem
    at(0.56, 0, 0.46 * w, 0.06 * h), // the crown's band
    at(0.48, -0.17 * w, 0.08 * w, 0.1 * h), // its three points, the middle one taller
    at(0.465, 0, 0.08 * w, 0.13 * h),
    at(0.48, 0.17 * w, 0.08 * w, 0.1 * h),
  ];
}

/* ── Steam and leaves ───────────────────────────────────────────────── */

/** A steam puff: seconds it lives, metres it rises and drifts downwind, its largest diameter. */
export const PUFF = { life: 4.6, rise: 4.4, drift: 1.6, size: 1.25, born: 0.35 } as const;
export type Puff = { rise: number; drift: number; side: number; size: number };

/**
 * A puff `age` seconds after it leaves the stack: it rises fast and slows,
 * leans downwind, wobbles, swells, then dissolves (shrinks to nothing; the
 * cel look has no soft alpha, so it goes the way a cartoon puff does).
 * Ages wrap, so one puff can be reused forever.
 */
export function puffAt(age: number, seed: number, out: Puff): Puff {
  const u = frac(age / PUFF.life);
  out.rise = PUFF.rise * (1 - (1 - u) ** 1.7);
  out.drift = PUFF.drift * u ** 1.3;
  out.side = 0.18 * Math.sin(age * 1.9 + seed * 5) * u;
  const swell = PUFF.born + (1 - PUFF.born) * smoothstep(0, 0.45, u);
  out.size = PUFF.size * swell * (1 - smoothstep(0.6, 1, u)) * (0.85 + 0.3 * frac(seed * 3.7));
  return out;
}

/** Seconds a leaf lies on the ground before it fades, and how long the fade takes. */
export const LEAF = { rest: 2.6, fade: 1.2, wind: 0.32 } as const;
export type Leaf = { ds: number; dO: number; h: number; yaw: number; rx: number; rz: number; scale: number; landed: boolean };

/** How fast a leaf of this seed falls (m/s): slow, with variety. */
export const leafFall = (seed: number) => 0.5 + 0.18 * frac(seed * 7.13);

/** A leaf's whole life from `h0` metres up: falling, lying, fading. */
export const leafLife = (h0: number, seed: number) => h0 / leafFall(seed) + LEAF.rest + LEAF.fade;

/**
 * A leaf `age` seconds after it lets go `h0` metres up: it swirls down on a
 * small helix that drifts with the breeze (+s), fluttering as it goes, then
 * lies flat where it landed and fades (shrinks) away. ds, dO are metres from
 * where it let go.
 */
export function leafAt(age: number, h0: number, seed: number, out: Leaf): Leaf {
  const v = leafFall(seed), T = h0 / v;
  const a = clamp(age, 0, T);
  const r = 0.45 + 0.35 * frac(seed * 3.31), w = 1.5 + 0.9 * frac(seed * 5.77), ph = seed * TAU;
  out.ds = LEAF.wind * a + r * (Math.cos(w * a + ph) - Math.cos(ph));
  out.dO = r * (Math.sin(w * a + ph) - Math.sin(ph));
  out.landed = age >= T;
  out.h = out.landed ? 0.015 : h0 - v * a;
  out.yaw = w * a + ph;
  out.rx = out.landed ? 0 : 0.9 * Math.sin(w * a * 1.7 + ph);
  out.rz = out.landed ? 0 : 0.7 * Math.cos(w * a * 1.3 + ph);
  const grow = smoothstep(0, 0.4, age);
  const fade = 1 - smoothstep(T + LEAF.rest, T + LEAF.rest + LEAF.fade, age);
  out.scale = grow * fade;
  return out;
}

/* ── The busker and his crowd ───────────────────────────────────────── */

/** The tune: beats per second, and the length of a phrase (seconds). */
export const TUNE = { beat: 1.45, phrase: 7.2 } as const;
export type Busk = { sway: number; lean: number; bob: number; tilt: number; knee: number };

/**
 * The saxophonist: a side-to-side sway at half the beat, a dip of the knees
 * on every beat, and at the end of each phrase a long note where he leans
 * back and lifts the horn.
 */
export function busk(t: number, out: Busk): Busk {
  const b = t * TUNE.beat * TAU;
  const p = frac(t / TUNE.phrase);
  const held = smoothstep(0.62, 0.74, p) * (1 - smoothstep(0.9, 1, p));
  out.sway = 0.07 * Math.sin(b / 2) * (1 - 0.6 * held);
  out.knee = 0.1 + 0.08 * Math.abs(Math.sin(b / 2)) * (1 - held);
  out.bob = -0.02 * Math.abs(Math.sin(b / 2)) * (1 - held);
  out.lean = 0.05 - 0.2 * held;
  out.tilt = 0.32 * held + 0.04 * Math.sin(b);
  return out;
}

/** A listener's nod in time with the tune (radians, forward), each a little off the beat. */
export function nodBeat(t: number, seed: number) {
  return 0.07 * Math.max(0, Math.sin(t * TUNE.beat * TAU + seed)) ** 2;
}

export const TOSS = { period: 9.5, wind: 0.45, flight: 0.7, peak: 0.55 } as const;
export const TOSS_HAND = 0, TOSS_FLY = 1, TOSS_LANDED = 2;
export type Toss = { phase: number; u: number; arm: number };

/**
 * Someone tossing a coin into the open case every so often: an underhand
 * swing (arm < 0 back, > 0 forward), the release at TOSS.wind seconds, then
 * a short arc (u 0..1) and the coin lies in the case until the next toss.
 */
export function toss(t: number, offset: number, out: Toss): Toss {
  const c = ((t + offset) % TOSS.period + TOSS.period) % TOSS.period;
  const back = smoothstep(0, 0.28, c) * (1 - smoothstep(0.28, 0.5, c));
  const fwd = smoothstep(0.28, 0.5, c) * (1 - smoothstep(0.75, 1.5, c));
  out.arm = -0.45 * back + 1.05 * fwd;
  if (c < TOSS.wind) {
    out.phase = TOSS_HAND;
    out.u = 0;
  } else if (c < TOSS.wind + TOSS.flight) {
    out.phase = TOSS_FLY;
    out.u = (c - TOSS.wind) / TOSS.flight;
  } else {
    out.phase = TOSS_LANDED;
    out.u = 1;
  }
  return out;
}

/* ── Frisbee ────────────────────────────────────────────────────────── */

/** Seconds in the air, seconds held before the throw back, the lift of the arc and its sideways curve (metres). */
export const FRISBEE = { flight: 2.5, hold: 1.7, lift: 1.15, curve: 1.3, hand: 0.4, from: 1.0, to: 1.3 } as const;
export type Frisbee = {
  /** Who threw it (0 or 1); who holds it when it is not flying. */
  from: number;
  flying: boolean;
  /** 0..1 through the flight. */
  u: number;
  /** 0 at player 0, 1 at player 1. */
  along: number;
  /** Metres to the left of the line from player 0 to player 1. */
  side: number;
  h: number;
  bank: number;
  /** Throwing arm per player: −1 wound up, 0 at rest, +1 follow-through. */
  arm: [number, number];
  /** How far each player reaches for the catch (0..1); they lean into it. */
  reach: [number, number];
};
export const newFrisbee = (): Frisbee => ({ from: 0, flying: false, u: 0, along: 0, side: 0, h: 0, bank: 0, arm: [0, 0], reach: [0, 0] });

/**
 * Two people throwing a frisbee back and forth. Each throw leaves the
 * thrower's right hand, floats up in a slow arc that curves left, and comes
 * down into the catcher's right hand; the catcher reaches and leans for it,
 * holds it a moment, winds up and sends it back. Deterministic in t.
 */
export function frisbee(t: number, out: Frisbee): Frisbee {
  const F = FRISBEE.flight, H = FRISBEE.hold, P = F + H;
  const c = ((t % (2 * P)) + 2 * P) % (2 * P);
  const from = c < P ? 0 : 1, to = 1 - from;
  const tau = c - from * P;
  out.from = from;
  out.flying = tau < F;
  out.u = out.flying ? tau / F : 1;
  const u = out.u;
  // In the thrower's frame (left positive): from their right hand to the catcher's right hand, bulging left.
  const lat = -FRISBEE.hand + 2 * FRISBEE.hand * u + FRISBEE.curve * Math.sin(Math.PI * u);
  out.side = from === 0 ? lat : -lat;
  out.along = from === 0 ? u : 1 - u;
  out.h = FRISBEE.from + (FRISBEE.to - FRISBEE.from) * u + FRISBEE.lift * Math.sin(Math.PI * u);
  out.bank = 0.35 * Math.cos(Math.PI * u);
  // The thrower follows through, then rests; the catcher reaches over the last 0.7 s, then lowers it.
  const follow = out.flying ? smoothstep(0, 0.12, tau) * (1 - smoothstep(0.25, 0.9, tau)) : 0;
  const held = out.flying ? 0 : tau - F;
  const windup = out.flying ? 0 : smoothstep(H - 0.55, H - 0.2, held) * (1 - smoothstep(H - 0.12, H, held));
  out.arm[from] = follow;
  out.arm[to] = -windup;
  out.reach[from] = 0;
  out.reach[to] = out.flying ? smoothstep(F - 0.75, F - 0.1, tau) : 1 - smoothstep(0, 0.45, held);
  return out;
}

/* ── Cycling and running ────────────────────────────────────────────── */

/** A bike: wheel radius, gear ratio (wheel turns per crank turn), crank length; bottom bracket below and ahead of the hip, for a 1.75 m rider. */
export const BIKE = { wheel: 0.34, ratio: 2.6, crank: 0.17, bbDown: 0.59, bbFwd: 0.16 } as const;

/** The crank's angle after riding `distance` metres: 0 has the left pedal at the top. */
export const crankAngle = (distance: number) => distance / (BIKE.wheel * BIKE.ratio);
/** The wheels' angle after `distance` metres. */
export const wheelAngle = (distance: number) => distance / BIKE.wheel;

/**
 * Where a foot on the pedal is, relative to the hip, for a rider `scale`
 * times 1.75 m tall: forward and down, metres. side +1 is the left foot
 * (at the top at crank 0), −1 the right (half a turn behind). The pedal at
 * the top moves forward as the crank turns.
 */
export function pedalFoot(crank: number, side: number, scale: number, out: { forward: number; down: number }) {
  const a = crank + (side > 0 ? 0 : Math.PI);
  out.forward = (BIKE.bbFwd + BIKE.crank * Math.sin(a)) * scale;
  out.down = (BIKE.bbDown - BIKE.crank * Math.cos(a)) * scale;
  return out;
}

/** Metres a runner covers per full stride cycle (two steps), by height. */
export const runStride = (height: number) => 2.3 * (height / 1.75);

/**
 * The run cycle at phase φ and effort k: a long leg swing, knees folding
 * high on the way through, both legs a little bent, arms pumping with the
 * elbows bent, hips turning against the shoulders, and a bounce: the body
 * is highest between footfalls.
 */
export function run(phase: number, k: number, out: Pose): Pose {
  const sn = Math.sin(phase), cs = Math.cos(phase);
  out.hipL = 0.62 * k * sn + 0.08 * k;
  out.hipR = -0.62 * k * sn + 0.08 * k;
  out.kneeL = 1.35 * k * Math.max(0, cs) ** 1.2 + 0.28 * k;
  out.kneeR = 1.35 * k * Math.max(0, -cs) ** 1.2 + 0.28 * k;
  out.armL = -0.7 * k * sn + 0.35 * k;
  out.armR = 0.7 * k * sn + 0.35 * k;
  out.elbowL = k * (1.45 + 0.2 * Math.max(0, -sn));
  out.elbowR = k * (1.45 + 0.2 * Math.max(0, sn));
  out.bob = 0.075 * k * Math.abs(sn) - 0.04 * k;
  out.sway = -0.04 * k * cs;
  out.twist = -0.16 * k * sn;
  out.shift = -0.01 * k * cs;
  return out;
}

/* ── Reactions to the lion ──────────────────────────────────────────── */

/**
 * How far someone facing `heading` turns their head (radians, + to their
 * left, as the rigs turn) to look at the lion `ds` along and `dO` across
 * from them: fully within 60% of `radius`, easing out to nothing at it,
 * never further than `max`, and not at all when it is behind them.
 */
export function glance(ds: number, dO: number, heading: number, radius = 7, max = 1.1) {
  const d = Math.hypot(ds, dO);
  if (d >= radius || d < 1e-6) return 0;
  const rel = wrapAngle(Math.atan2(dO, ds) - heading); // + toward +o, their right
  if (Math.abs(rel) > 2.4) return 0;
  return -clamp(rel, -max, max) * smoothstep(radius, radius * 0.6, d);
}

/** A child's wave at strength k (0..1): how high the arm is raised (radians out from the side) and the waggle. */
export function wave(t: number, k: number, out: { raise: number; waggle: number }) {
  out.raise = 2.5 * k;
  out.waggle = 0.4 * k * Math.sin(t * 9);
  return out;
}

/* ── Birds: perching, flying ────────────────────────────────────────── */

export type Hop = { s: number; o: number; h: number; heading: number };

/**
 * A flight from (s0, o0, h0) to (s1, o1, h1) at u 0..1: eased along the
 * ground, rising by `lift` in the middle, facing the way it goes.
 */
export function flightPoint(u: number, s0: number, o0: number, h0: number, s1: number, o1: number, h1: number, lift: number, out: Hop): Hop {
  const e = u * u * (3 - 2 * u);
  const ds = wrapDelta(s1 - s0), dO = o1 - o0;
  out.s = s0 + ds * e;
  out.o = o0 + dO * e;
  out.h = h0 + (h1 - h0) * e + lift * Math.sin(Math.PI * clamp(u, 0, 1));
  if (Math.abs(ds) + Math.abs(dO) > 1e-6) out.heading = Math.atan2(dO, ds);
  return out;
}

/**
 * A perch for a bird (perches holds s, o, h per perch): a random one within
 * `radius` of the lion, not `exclude`; if none is that close, the nearest.
 * −1 only if there are no others at all.
 */
export function pickPerch(perches: ArrayLike<number>, n: number, s: number, o: number, radius: number, exclude: number, rand: () => number) {
  let seen = 0, pick = -1, near = -1, best = Infinity;
  for (let i = 0; i < n; i++) {
    if (i === exclude) continue;
    const d = Math.hypot(wrapDelta(perches[3 * i] - s), perches[3 * i + 1] - o);
    if (d < best) {
      best = d;
      near = i;
    }
    if (d <= radius && rand() * ++seen < 1) pick = i;
  }
  return pick >= 0 ? pick : near;
}

export const BIRD_PERCHED = 0, BIRD_FLYING = 1;
/** Seconds a bird sits (min, extra), flying speed m/s, and the shortest and longest flight (s). */
export const BIRD = { sit: 3.5, sitMore: 8, speed: 7, minFlight: 1.4, maxFlight: 9, radius: 32, scare: 2.4 } as const;
export type Bird = Hop & { mode: number; t: number; dur: number; at: number; to: number; s0: number; o0: number; h0: number };
export const newBird = (): Bird => ({ s: 0, o: 0, h: 0, heading: 0, mode: BIRD_PERCHED, t: 0, dur: 1, at: -1, to: -1, s0: 0, o0: 0, h0: 0 });

/** Sit a bird on perch i. */
export function perchBird(b: Bird, perches: ArrayLike<number>, i: number, dur: number) {
  b.mode = BIRD_PERCHED;
  b.at = i;
  b.t = 0;
  b.dur = dur;
  b.s = perches[3 * i];
  b.o = perches[3 * i + 1];
  b.h = perches[3 * i + 2];
}

/**
 * A rooftop bird: it sits a while, then flies to another perch near the
 * lion (lamp tops, cornices, tree tops), and lands. It leaves early if the
 * lion comes right up to a low perch.
 */
export function stepBird(b: Bird, dt: number, perches: ArrayLike<number>, n: number, lionS: number, lionO: number, rand: () => number) {
  b.t += dt;
  if (b.mode === BIRD_PERCHED) {
    const scared = b.h < 2 && Math.hypot(wrapDelta(lionS - b.s), lionO - b.o) < BIRD.scare;
    if (b.t < b.dur && !scared) return;
    const to = pickPerch(perches, n, lionS, lionO, BIRD.radius, b.at, rand);
    if (to < 0) {
      b.t = 0;
      return;
    }
    b.mode = BIRD_FLYING;
    b.to = to;
    b.s0 = b.s;
    b.o0 = b.o;
    b.h0 = b.h;
    b.t = 0;
    const d = Math.hypot(wrapDelta(perches[3 * to] - b.s), perches[3 * to + 1] - b.o, perches[3 * to + 2] - b.h);
    b.dur = clamp(d / BIRD.speed, BIRD.minFlight, BIRD.maxFlight);
    return;
  }
  const u = Math.min(1, b.t / b.dur);
  const lift = 1.2 + 0.12 * b.dur * BIRD.speed * 0.25;
  flightPoint(u, b.s0, b.o0, b.h0, perches[3 * b.to], perches[3 * b.to + 1], perches[3 * b.to + 2], lift, b);
  if (u >= 1) perchBird(b, perches, b.to, BIRD.sit + rand() * BIRD.sitMore);
}

/* ── The big dog and the pigeons ────────────────────────────────────── */

export const FLUSH_PERCH = 0, FLUSH_LAND = 1, FLUSH_GROUND = 2, FLUSH_LEAVE = 3;
/** Seconds between visits (min, extra), to glide down, at most on the ground, to fly off; how near the dog gets before it bolts; how far ahead they land. */
export const FLUSH = { wait: 7, waitMore: 7, land: 1.8, ground: 8, leave: 1.6, bolt: 3.4, ahead: 5.2, startle: 0.3 } as const;
export type Flush = {
  phase: number;
  t: number;
  wait: number;
  spotS: number;
  spotO: number;
  perchS: number;
  perchO: number;
  perchH: number;
  /** Seconds since the dog lunged, or −1. */
  lunge: number;
};
export const newFlush = (): Flush => ({ phase: FLUSH_PERCH, t: 0, wait: 4, spotS: 0, spotO: 0, perchS: 0, perchO: 0, perchH: 4, lunge: -1 });

/**
 * A few pigeons that keep landing just ahead of a dog on its walk: they
 * glide down from a nearby perch, peck about, and when the dog comes within
 * FLUSH.bolt metres it lunges (lunge starts at 0) and they burst back up to
 * the perch a moment later. If it never comes, they leave anyway. Returns
 * true on the frame the dog lunges. Landing spots keep to [oMin, oMax].
 */
export function stepFlush(
  f: Flush,
  dt: number,
  dogS: number,
  dogO: number,
  dogHeading: number,
  perches: ArrayLike<number>,
  n: number,
  oMin: number,
  oMax: number,
  rand: () => number,
) {
  f.t += dt;
  if (f.lunge >= 0) f.lunge = f.lunge + dt > 1.8 ? -1 : f.lunge + dt;
  let lunged = false;
  switch (f.phase) {
    case FLUSH_PERCH:
      if (f.t >= f.wait) {
        f.spotS = dogS + Math.cos(dogHeading) * FLUSH.ahead;
        f.spotO = clamp(dogO + Math.sin(dogHeading) * FLUSH.ahead + 0.6, oMin, oMax);
        const p = pickPerch(perches, n, f.spotS, f.spotO, 0, -1, rand);
        if (p >= 0) {
          f.perchS = perches[3 * p];
          f.perchO = perches[3 * p + 1];
          f.perchH = perches[3 * p + 2];
        } else {
          f.perchS = f.spotS - 8;
          f.perchO = f.spotO;
          f.perchH = 6;
        }
        f.phase = FLUSH_LAND;
        f.t = 0;
      }
      break;
    case FLUSH_LAND:
      if (f.t >= FLUSH.land) {
        f.phase = FLUSH_GROUND;
        f.t = 0;
      }
      break;
    case FLUSH_GROUND: {
      const near = Math.hypot(wrapDelta(f.spotS - dogS), f.spotO - dogO) < FLUSH.bolt;
      if (near && f.lunge < 0) {
        f.lunge = 0;
        lunged = true;
      }
      if ((f.lunge >= FLUSH.startle && f.lunge < 1.8) || f.t >= FLUSH.ground) {
        f.phase = FLUSH_LEAVE;
        f.t = 0;
      }
      break;
    }
    case FLUSH_LEAVE:
      if (f.t >= FLUSH.leave) {
        f.phase = FLUSH_PERCH;
        f.t = 0;
        f.wait = FLUSH.wait + rand() * FLUSH.waitMore;
      }
      break;
  }
  return lunged;
}

/** Pigeon i (of three) goes a little after the one before, and all arrive together by the end. */
const stagger = (u: number, i: number) => clamp((u - i * 0.06) / (1 - 2 * 0.06), 0, 1);

/** Where pigeon i of a flush is (i spreads them out a little), and whether it is in the air. */
export function flushPoint(f: Flush, i: number, out: Hop & { flying: boolean }) {
  const ox = 0.45 * Math.cos(i * 2.4 + 0.5), oy = 0.4 * Math.sin(i * 2.4 + 0.5);
  const ps = f.perchS + 0.3 * (i - 1), po = f.perchO, ph = f.perchH;
  const gs = f.spotS + ox, go = f.spotO + oy;
  switch (f.phase) {
    case FLUSH_LAND:
      flightPoint(stagger(f.t / FLUSH.land, i), ps, po, ph, gs, go, 0, 0.8, out);
      out.flying = true;
      break;
    case FLUSH_GROUND:
      out.s = gs + 0.25 * Math.sin(f.t * 0.7 + i * 2);
      out.o = go + 0.2 * Math.cos(f.t * 0.6 + i);
      out.h = 0;
      out.heading = i * 2.1 + 0.6 * Math.sin(f.t * 0.5 + i);
      out.flying = false;
      break;
    case FLUSH_LEAVE:
      flightPoint(stagger(f.t / FLUSH.leave, i), gs, go, 0, ps, po, ph, 1.6, out);
      out.flying = true;
      break;
    default:
      out.s = ps;
      out.o = po;
      out.h = ph;
      out.heading = i * 1.7;
      out.flying = false;
  }
  return out;
}

/** How hard the dog is lunging, 0..1, `t` seconds after it started (t < 0: not lunging). */
export function lungeCurve(t: number) {
  if (t < 0) return 0;
  return smoothstep(0, 0.18, t) * (1 - smoothstep(0.7, 1.6, t));
}

/** A target pulled back to within `len` metres of a hand (the lead's reach). */
export function clampToLead(hs: number, ho: number, ts: number, to: number, len: number, out: { s: number; o: number }) {
  const ds = wrapDelta(ts - hs), dO = to - ho, d = Math.hypot(ds, dO);
  const k = d > len ? len / d : 1;
  out.s = hs + ds * k;
  out.o = ho + dO * k;
  return out;
}

/* ── Finding things in the built world ──────────────────────────────── */

/** A lamp post's Columbia-blue banner (College Walk's and the street lamps'), not a flag panel or an awning. */
export function isBanner(part: Part) {
  const [w, h, d] = part.size;
  return part.shape === 'box' && part.tone === 'columbia' && w >= 0.3 && w <= 0.8 && h >= 0.8 && h <= 1.4 && d <= 0.05;
}

/** A lamp post's lantern glass. */
export function isLantern(part: Part) {
  const [w, h, d] = part.size;
  return part.tone === 'glass' && Math.abs(h - 0.48) < 0.02 && w <= 0.4 && d <= 0.4;
}
