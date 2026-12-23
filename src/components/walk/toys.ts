/*
 * The city's playthings, pure: crates and cones and bins that go flying and
 * settle again, a beach ball, and hydrants that burst when he comes down on
 * them and throw him over the rooftops. Where they stand, how they tumble,
 * and how each goes back to its place when nobody is looking. Nothing here
 * keeps count, and nothing is ever used up. toys-view.ts draws them.
 */
import { floorOf } from './climb';
import { overWater } from './ground';
import { isBlocked, placedProps } from './layout';
import { box, cone, cylinder, dome, sphere, torus, type Part, type Tone } from './kit';
import { cross } from './navigation';
import { force, passed, type Shock } from './roar';
import { LANDINGS } from './stage';
import type { Terrain } from './terrain';
import { K, LOOP, R, loopGap, onLoop, toStreet, wrap, zoneAt, type Vec3 } from './world';

/* ── What there is ────────────────────────────────────────────────── */

export type Kind = 'crate' | 'melon' | 'cone' | 'bin' | 'box' | 'ball';
export type Make = {
  /** Half-sizes, metres: what it stands on whichever way up it ends. Round things roll on the first. */
  half: Vec3;
  round?: boolean;
  bounce: number;
  /** How quickly the ground stops it, 1/s. */
  drag: number;
  /** How far a given blow sends it: light things fly. */
  light: number;
  gravity: number;
  /** Its parts, in its own frame, middle at the origin. */
  parts: Part[];
  /** A ball in coloured panels, pole to pole, for its first part: the caps are the first part's own tone. */
  panels?: Tone[];
  /** Too big to run through: he stands on it, climbs it, shoves it (a car, a cart). */
  solid?: boolean;
};
const slats = (y: number, d: number): Part[] => [box(0, y, -d, 0.72, 0.13, 0.03, 'cream'), box(0, y, d, 0.72, 0.13, 0.03, 'cream'), box(-0.355, y, 0, 0.02, 0.13, 0.58, 'cream'), box(0.355, y, 0, 0.02, 0.13, 0.58, 'cream')];
export const KINDS: Record<Kind, Make> = {
  crate: { half: [0.36, 0.28, 0.3], bounce: 0.34, drag: 3.2, light: 0.95, gravity: 21, parts: [box(0, -0.28, 0, 0.7, 0.56, 0.58, 'brick'), ...slats(-0.24, 0.29), ...slats(-0.05, 0.29), ...slats(0.14, 0.29)] },
  melon: { half: [0.17, 0.17, 0.17], round: true, bounce: 0.5, drag: 0.9, light: 1.15, gravity: 19, parts: [sphere(0, -0.17, 0, 0.34, 'leafDeep'), torus(0, 0, 0, 0.35, 0.05, 'leaf')] },
  cone: { half: [0.2, 0.36, 0.2], bounce: 0.42, drag: 2.6, light: 1.2, gravity: 19, parts: [box(0, -0.36, 0, 0.44, 0.06, 0.44, 'red'), cone(0, -0.3, 0, 0.36, 0.66, 'red'), cylinder(0, -0.1, 0, 0.27, 0.12, 'cream')] },
  bin: { half: [0.32, 0.46, 0.32], bounce: 0.3, drag: 1.5, light: 0.85, gravity: 21, parts: [cylinder(0, -0.46, 0, 0.6, 0.8, 'columbia'), cylinder(0, 0.3, 0, 0.66, 0.07, 'iron'), dome(0, 0.36, 0, 0.6, 'iron', 0.4)] },
  box: { half: [0.42, 0.34, 0.42], bounce: 0.2, drag: 4, light: 1.25, gravity: 17, parts: [box(0, -0.34, 0, 0.84, 0.68, 0.84, 'limestone'), box(0, -0.342, 0, 0.14, 0.686, 0.846, 'cream')] },
  ball: { half: [0.8, 0.8, 0.8], round: true, bounce: 0.74, drag: 0.35, light: 1.35, gravity: 9.5, parts: [sphere(0, -0.8, 0, 1.6, 'cream')], panels: ['red', 'cream', 'columbia', 'cream', 'leaf', 'cream'] },
};

export type Quat = [number, number, number, number];
export type Toy = {
  /** One of the kinds laid out here (toys-view.ts draws those), or the name of something knocked loose (play/loose.ts). */
  kind: string;
  make: Make;
  /** Which heap it belongs to: knock one and the rest feel it. */
  heap: number;
  home: { dir: Vec3; alt: number; q: Quat };
  /** Where its middle is: over which point, how high; how fast over the ground (a tangent, m/s) and up; how it is turned and turning. */
  dir: Vec3;
  alt: number;
  v: Vec3;
  up: number;
  q: Quat;
  spin: Vec3;
  awake: boolean;
  /** It is in the bay, bobbing. */
  afloat?: boolean;
  /** Seconds it has lain still, away from home; and seconds before he can strike it again. */
  still: number;
  spared: number;
  /** Seconds left in which it still flies by his doing: what it hits then, he has hit. */
  hot: number;
};

/** Something new to send flying, standing at rest at a place. */
export const newToy = (kind: string, make: Make, dir: Vec3, alt: number, q: Quat, heap = -1): Toy => ({ kind, make, heap, home: { dir, alt, q }, dir: [...dir], alt, v: [0, 0, 0], up: 0, q: [...q], spin: [0, 0, 0], awake: false, still: 0, spared: 0, hot: 0 });
export type Hydrant = { dir: Vec3; s: number; offset: number; /** Is it one of the plan's own (drawn with the city), or stood here for the player? */ ours: boolean; /** Seconds since it burst, or −1. */ t: number };

export const GEYSER = {
  /** How near he sets one off, metres, going at least this fast or coming down on it. */
  near: 1.15,
  from: 6,
  /** How wide the water is, how high it stands, and how long, seconds. */
  wide: 1.25,
  tall: 8,
  lasts: 6.5,
  rise: 0.28,
  /** What it throws him up at, m/s. */
  throw: 21,
} as const;

/** How high the water stands `t` seconds after it burst, metres. */
export function waterAt(t: number): number {
  if (t < 0 || t >= GEYSER.lasts) return 0;
  const up = Math.min(1, t / GEYSER.rise), down = Math.min(1, (GEYSER.lasts - t) / 1.1);
  return GEYSER.tall * (1 + 0.35 * Math.sin(Math.PI * Math.min(1, t / 0.7)) * (t < 0.7 ? 1 : 0)) * (1 - (1 - up) ** 3) * down * down * (3 - 2 * down);
}

/* ── Turning things ───────────────────────────────────────────────── */

export const mul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Axis `i` of a thing turned by q, in the world. */
export function axisOf(q: Quat, i: number): Vec3 {
  const [x, y, z, w] = q;
  if (i === 0) return [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)];
  if (i === 1) return [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)];
  return [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)];
}
/** Standing on `up`, turned `yaw` about it. */
export function standing(up: Vec3, yaw: number): Quat {
  // The shortest turn from +y to up, after the yaw about +y.
  const w = 1 + up[1], q: Quat = w < 1e-6 ? [1, 0, 0, 0] : [up[2], 0, -up[0], w], l = Math.hypot(...q);
  return mul([q[0] / l, q[1] / l, q[2] / l, q[3] / l], [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]);
}
/** How far its lowest point is under its middle, as it is turned. */
export function reachDown(t: Pick<Toy, 'make' | 'q'>, up: Vec3): number {
  const { half, round } = t.make;
  if (round) return half[0];
  return half[0] * Math.abs(dot(axisOf(t.q, 0), up)) + half[1] * Math.abs(dot(axisOf(t.q, 1), up)) + half[2] * Math.abs(dot(axisOf(t.q, 2), up));
}

/* ── Where they stand ─────────────────────────────────────────────── */

type Item = [kind: Kind, along: number, across: number, up: number];
/** The heaps: each thing's place in it, metres (along the street, across it, and its middle's height). */
const HEAPS: Record<'market' | 'boxes' | 'cones' | 'bins' | 'ball', Item[]> = {
  market: [
    ...[-0.8, 0, 0.8].map((x): Item => ['crate', x, 0, 0.28]), ...[-0.4, 0.4].map((x): Item => ['crate', x, 0, 0.84]), ['crate', 0, 0, 1.4],
    ['melon', 0, 0, 1.85], ['melon', -0.62, 0.02, 1.29], ['melon', 0.62, -0.02, 1.29], ['melon', -0.2, 0.62, 0.17], ['melon', 0.4, 0.7, 0.17], ['melon', 0.85, 0.55, 0.17],
  ],
  boxes: [...[-0.9, 0, 0.9].map((x): Item => ['box', x, 0, 0.34]), ...[-0.45, 0.45].map((x): Item => ['box', x, 0, 1.02]), ['box', 0, 0, 1.7]],
  cones: [-4.4, -2.2, 0, 2.2, 4.4].map((x): Item => ['cone', x, 0, 0.36]),
  bins: [['bin', -0.8, 0, 0.46], ['bin', 0.1, 0.1, 0.46], ['box', 1.2, 0, 0.34]],
  ball: [['ball', 0, 0, 0.8]],
};
type Heap = keyof typeof HEAPS;
/** Room each needs clear round its middle, metres. */
const ROOM: Record<Heap | 'hydrant', number> = { market: 1.7, boxes: 1.7, cones: 1.1, bins: 1.6, ball: 1.4, hydrant: 1 };

/** What comes along the loop, one after another; and how far apart, metres. */
const ROUND = ['market', 'hydrant', 'cones', 'boxes', 'hydrant', 'bins'] as const;
const EVERY = 19;
/** Right ahead of every landing, so the first thing anyone runs into is worth running into: metres on, and across from where he stands. */
const WELCOME: { what: Heap | 'hydrant'; on: number; across: number }[] = [
  { what: 'market', on: 17, across: 0 },
  { what: 'ball', on: 25, across: 3 },
  { what: 'hydrant', on: 34, across: 0 },
  { what: 'boxes', on: 44, across: -2 },
];

type Taken = { s: number; offset: number; r: number };
/** Street furniture and everything else that stands, as circles to keep clear of. */
function furniture(): Taken[] {
  return placedProps()
    .filter(({ pl }) => !pl.along && pl.prop !== 'puddle' && pl.prop !== 'laundryLine')
    .map(({ pl, prop }) => ({ s: pl.s, offset: pl.offset, r: pl.prop.endsWith('Tree') ? 0.9 : Math.min(6, Math.hypot(...prop.footprint) * (pl.scale ?? 1)) }));
}
const clear = (s: number, offset: number, r: number, taken: readonly Taken[], terrain: Terrain) => {
  for (const t of taken) if (Math.hypot(loopGap(t.s, s), t.offset - offset) < t.r + r) return false;
  return [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => {
    const { dir } = onLoop(wrap(s + a), offset + b);
    return !isBlocked(dir) && terrain.spansAt(dir, 0.4).every((w) => w.top < 0.4 || w.bottom > 2.6);
  });
};
/** The traffic keeps between ±4.6 of the middle on a street with cars; the square and the promenade have none. */
const lanes = (s: number) => (['broadway', 'hillside'].includes(zoneAt(wrap(s))) ? 6.9 : 0);

export type Playground = {
  toys: Toy[];
  hydrants: Hydrant[];
  /** Those that tumble by the same rules but are somebody (people, machines): play/ throws them and draws them. */
  bodies?: Toy[];
};

/** Lay it all out on the open ground `terrain` leaves. */
export function layToys(terrain: Terrain): Playground {
  const taken = furniture(), toys: Toy[] = [], hydrants: Hydrant[] = [];
  for (const { pl } of placedProps()) if (pl.prop === 'hydrant') hydrants.push({ dir: onLoop(pl.s, pl.offset).dir, s: pl.s, offset: pl.offset, ours: false, t: -1 });
  let heaps = 0;
  const put = (what: Heap | 'hydrant', s: number, want: number): boolean => {
    const r = ROOM[what], keep = lanes(s);
    // The nearest free spot to where it is wanted, a little on or back, a little to either side.
    for (let d = 0; d <= 7; d += 0.5)
      for (const ds of [0, 1.5, -1.5, 3, -3])
        for (const side of d ? [1, -1] : [1]) {
          const o = want + side * d, at = wrap(s + ds);
          if (Math.abs(o) < keep || Math.abs(o) > 10.4 || !clear(at, o, r, taken, terrain)) continue;
          taken.push({ s: at, offset: o, r });
          if (what === 'hydrant') return void hydrants.push({ dir: onLoop(at, o).dir, s: at, offset: o, ours: true, t: -1 }), true;
          const heap = heaps++;
          for (const [i, [kind, along, across, alt]] of HEAPS[what].entries()) {
            const dir = onLoop(wrap(at + along), o + across).dir, turn = 0.35 * Math.sin(i * 2.7 + s);
            const f = onLoop(at, o).forward, yaw = Math.atan2(-f[2], f[0]) + (kind === 'cone' || KINDS[kind].round ? 0 : turn * 0.4);
            const q = standing(dir, yaw);
            toys.push(newToy(kind, KINDS[kind], dir, alt, q, heap));
          }
          return true;
        }
    return false;
  };
  for (const l of LANDINGS) for (const w of WELCOME) put(w.what, wrap(l.s * K + w.on), l.offset + w.across);
  for (let s = 6, i = 0; s < LOOP; s += EVERY, i++) {
    const side = i % 2 ? 1 : -1;
    if (LANDINGS.some((l) => loopGap(wrap(s), l.s * K) > 8 && loopGap(wrap(s), l.s * K) < 50)) continue; // the landings have theirs
    put(ROUND[i % ROUND.length], wrap(s), side * (lanes(s) || 5));
  }
  return { toys, hydrants };
}

/* ── How they move ────────────────────────────────────────────────── */

export type Player = {
  dir: Vec3;
  alt: number;
  /** Over the ground, m/s, a tangent; and up. */
  v: Vec3;
  up: number;
  /** He came down this frame, from this fast. */
  landed: number;
};
export type Knock = { kind: string; dir: Vec3; hard: number };
/** Something fell in the bay: where, and how hard. */
export type Plop = { dir: Vec3; hard: number };

const lay = (v: Vec3, dir: Vec3): Vec3 => {
  const d = dot(v, dir);
  return [v[0] - d * dir[0], v[1] - d * dir[1], v[2] - d * dir[2]];
};
/** From one point to another over the ground, metres. */
const over = (a: Vec3, b: Vec3): Vec3 => lay([(b[0] - a[0]) * R, (b[1] - a[1]) * R, (b[2] - a[2]) * R], a);

/** Send it off: `v` over the ground and `up`, m/s, end over end by `twist`. */
export function hit(t: Toy, v: Vec3, up: number, twist: number) {
  const k = t.make.light;
  t.awake = true;
  t.still = 0;
  t.v = [t.v[0] * 0.3 + v[0] * k, t.v[1] * 0.3 + v[1] * k, t.v[2] * 0.3 + v[2] * k];
  t.up = Math.max(t.up, up * k);
  // End over end, the way it is going.
  const axis = cross(t.dir, t.v), n = twist * k;
  t.spin = [axis[0] * n + t.dir[0] * n * 2, axis[1] * n + t.dir[1] * n * 2, axis[2] * n + t.dir[2] * n * 2];
}

export const TOY = {
  /** The lion's half-width and height, metres. */
  body: 0.75,
  tall: 1.7,
  /** Nothing goes faster than this, m/s. */
  most: 24,
  /** It goes home once it has lain this long, seconds, further off than this, metres (or nobody is looking: the host says). */
  lie: 7,
  far: 30,
} as const;

const pushed: Vec3 = [0, 0, 0];

/** One frame of everything loose. `seen` says whether a spot can be seen just now. What was struck is left in `knocks`, what fell in the water in `plops`. */
export function stepToys(p: Playground, lion: Player, shock: Shock, terrain: Terrain, seen: (dir: Vec3) => boolean, knocks: Knock[], dt: number, plops: Plop[] = []) {
  knocks.length = plops.length = 0;
  const speed = Math.hypot(...lion.v);
  for (const t of p.toys) {
    if (t.spared > 0) t.spared -= dt;
    const near = dot(t.dir, lion.dir) > 0.985; // within ~22 m
    if (t.hot > 0) t.hot -= dt;
    const { half, solid } = t.make;
    if (near && !solid) {
      const off = over(lion.dir, t.dir), d = Math.hypot(...off), r = TOY.body + half[0];
      const level = t.alt + half[1] > lion.alt - 0.2 && t.alt - half[1] < lion.alt + TOY.tall;
      if (d < r && level && (speed > 1.5 || Math.abs(lion.up) > 3)) {
        // Struck: off with his speed, out from under him, and up.
        const out = 2 + 0.22 * speed, l = d || 1;
        if (t.spared <= 0) {
          t.spared = 0.35;
          for (let i = 0; i < 3; i++) pushed[i] = lion.v[i] * 1.12 + (off[i] / l) * out;
          hit(t, pushed, 2.4 + 0.26 * speed, 0.85);
          t.hot = 1.2;
          knocks.push({ kind: t.kind, dir: t.dir, hard: Math.min(1, speed / 16) });
          for (const o of p.toys)
            if (o.heap === t.heap && o !== t && !o.awake) {
              const s = 0.35 + 0.5 * Math.abs(Math.sin(o.alt * 9 + o.dir[0] * 700));
              for (let i = 0; i < 3; i++) pushed[i] = lion.v[i] * s + (off[i] / l) * out * 0.5;
              hit(o, pushed, 1.2 + 2.6 * s + 1.4 * o.alt, 0.7);
            }
        }
      } else if (lion.landed > 9 && d < 7) {
        // A heavy landing: everything jumps.
        const k = (1 - d / 7) * Math.min(1, lion.landed / 26), l = d || 1;
        for (let i = 0; i < 3; i++) pushed[i] = (off[i] / l) * 9 * k;
        hit(t, pushed, 2 + 8 * k, 0.9);
      }
    }
    if (shock.age >= 0) {
      const st = toStreet(t.dir), ds = loopGap(st.s, shock.s), dO = st.offset - shock.o, d = Math.hypot(ds, dO), at = passed(shock.age, d, shock.reach);
      if (at > 0 && at - dt <= 0 && !(solid && force(d, shock.reach) * shock.k < 0.75)) {
        const k = (solid ? 0.6 : 1) * force(d, shock.reach) * shock.k, f = onLoop(st.s, st.offset), l = d || 1;
        for (let i = 0; i < 3; i++) pushed[i] = ((f.forward[i] * ds + f.right[i] * dO) / l) * 9.5 * k;
        hit(t, pushed, 5.2 * k, 0.8);
        t.hot = 1;
        if (d < 14) knocks.push({ kind: t.kind, dir: t.dir, hard: 0.4 * k });
      }
    }
    if (t.awake) tumble(t, terrain, dt, plops, knocks);
    else if (t.still > 0) {
      t.still += dt;
      const away = dot(t.dir, lion.dir) < Math.cos(TOY.far / R) && dot(t.home.dir, lion.dir) < Math.cos(TOY.far / R);
      if (t.still > TOY.lie && away && !seen(t.dir) && !seen(t.home.dir)) goHome(t);
    }
  }
}

export function goHome(t: Toy) {
  Object.assign(t, { dir: [...t.home.dir], alt: t.home.alt, q: [...t.home.q], v: [0, 0, 0], up: 0, spin: [0, 0, 0], awake: false, afloat: false, still: 0 });
}

/** Things float with this much of themselves under, and the water stops them this many times quicker than the street. */
export const FLOAT = { sunk: 0.55, drag: 2.2 } as const;

const next: Vec3 = [0, 0, 0], ahead: Vec3 = [0, 0, 0], ax: Vec3 = [0, 0, 0], roll: Vec3 = [0, 0, 0];
const flat = (v: Vec3, dir: Vec3) => {
  const d = v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2];
  v[0] -= d * dir[0], v[1] -= d * dir[1], v[2] -= d * dir[2];
};
const times = (v: Vec3, k: number) => void ((v[0] *= k), (v[1] *= k), (v[2] *= k));
const crossTo = (a: Vec3, b: Vec3, out: Vec3) => {
  const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0];
  (out[0] = x), (out[1] = y), (out[2] = z);
};
/** Turn q by `w` rad/s for `dt`, in place. */
export function spinBy(q: Quat, w: Vec3, dt: number) {
  const a = Math.hypot(w[0], w[1], w[2]) * dt;
  if (a < 1e-7) return;
  const k = (Math.sin(a / 2) * dt) / a, x = w[0] * k, y = w[1] * k, z = w[2] * k, c = Math.cos(a / 2);
  const p = c * q[0] + x * q[3] + y * q[2] - z * q[1], r = c * q[1] - x * q[2] + y * q[3] + z * q[0], s = c * q[2] + x * q[1] - y * q[0] + z * q[3], t = c * q[3] - x * q[0] - y * q[1] - z * q[2];
  const l = Math.hypot(p, r, s, t);
  (q[0] = p / l), (q[1] = r / l), (q[2] = s / l), (q[3] = t / l);
}
/** `axisOf` into `out`. */
export function axisTo(q: Quat, i: number, out: Vec3): Vec3 {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  if (i === 0) (out[0] = 1 - 2 * (y * y + z * z)), (out[1] = 2 * (x * y + z * w)), (out[2] = 2 * (x * z - y * w));
  else if (i === 1) (out[0] = 2 * (x * y - z * w)), (out[1] = 1 - 2 * (x * x + z * z)), (out[2] = 2 * (y * z + x * w));
  else (out[0] = 2 * (x * z + y * w)), (out[1] = 2 * (y * z - x * w)), (out[2] = 1 - 2 * (x * x + y * y));
  return out;
}
const under = (t: Toy, up: Vec3) => {
  const { half, round } = t.make;
  if (round) return half[0];
  let d = 0;
  for (let i = 0; i < 3; i++) d += half[i] * Math.abs(dot(axisTo(t.q, i, ax), up));
  return d;
};

/** Which one is being moved: it is not in its own way (play/play.ts puts the big loose ones in the terrain). */
export const moving = { toy: null as Toy | null };
/** One frame of something flying, bouncing, rolling to a stop: the one set of rules for all of it. Allocates nothing. */
export function tumble(t: Toy, terrain: Terrain, dt: number, plops: Plop[], knocks?: Knock[]) {
  moving.toy = t;
  fly(t, terrain, dt, plops, knocks);
  moving.toy = null;
}
function fly(t: Toy, terrain: Terrain, dt: number, plops: Plop[], knocks?: Knock[]) {
  const m = t.make, n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
  for (let s = 0; s < n; s++) {
    const speed = Math.hypot(t.v[0], t.v[1], t.v[2]);
    if (speed > TOY.most) times(t.v, TOY.most / speed);
    for (let i = 0; i < 3; i++) next[i] = t.dir[i] + (t.v[i] * h) / R;
    times(next, 1 / Math.hypot(next[0], next[1], next[2]));
    let down = under(t, next);
    // What is too long to be a point feels for walls with the end that goes first.
    let reach = 0;
    if (m.solid && speed > 0.3) for (let i = 0; i < 3; i++) reach += (m.half[i] * Math.abs(dot(axisTo(t.q, i, ax), t.v))) / speed;
    let walled = false;
    if (reach > 0) {
      for (let i = 0; i < 3; i++) ahead[i] = next[i] + (t.v[i] / speed) * ((reach * 0.9) / R);
      times(ahead, 1 / Math.hypot(ahead[0], ahead[1], ahead[2]));
      for (const w of terrain.spansAt(ahead, 0)) walled ||= w.bottom < t.alt && w.top > t.alt - down + 0.5;
    }
    for (const w of terrain.spansAt(next, m.half[0] * (m.solid ? 0.1 : 0.5))) walled ||= w.bottom < t.alt && w.top > t.alt - down + 0.35;
    if (walled) {
      // Off a wall, back the way it came.
      if (speed > 5 && knocks) knocks.push({ kind: t.kind, dir: t.dir, hard: Math.min(1, speed / 16) });
      times(t.v, -0.45);
      times(t.spin, -0.5);
    } else {
      (t.dir[0] = next[0]), (t.dir[1] = next[1]), (t.dir[2] = next[2]);
      flat(t.v, next);
    }
    t.up -= m.gravity * h;
    t.alt += t.up * h;
    spinBy(t.q, t.spin, h);
    down = under(t, t.dir);
    let floor = floorOf(terrain.spansAt(t.dir), Math.max(0, t.alt - down));
    const wet = floor <= 0 && t.alt < 3 && overWater(t.dir);
    if (wet) floor = -down * FLOAT.sunk;
    if (t.alt - down > floor) continue;
    t.alt = floor + down;
    if (t.up > 0) continue; // a corner brushing the ground on the way up
    const fell = -t.up;
    if (wet && fell > 2) plops.push({ dir: t.dir, hard: Math.min(1, (fell / 14) * (0.5 + m.half[0])) });
    t.afloat = wet;
    t.up = fell > 1.4 ? fell * m.bounce * (wet ? 0.6 : 1) : 0;
    times(t.v, Math.exp(-m.drag * (wet ? FLOAT.drag : 1) * h) * (fell > 1.4 ? 0.82 : 1));
    if (m.round) crossTo(t.dir, t.v, t.spin), times(t.spin, 1 / m.half[0]);
    else {
      // It comes down on whichever side is nearest under it.
      let best = 0, lean = 0;
      for (let i = 0; i < 3; i++) {
        const c = dot(axisTo(t.q, i, ax), t.dir);
        if (Math.abs(c) > Math.abs(lean)) (best = i), (lean = c);
      }
      axisTo(t.q, best, ax);
      if (lean < 0) times(ax, -1);
      crossTo(ax, t.dir, roll);
      times(t.spin, Math.exp(-7 * h));
      for (let i = 0; i < 3; i++) t.spin[i] += roll[i] * 26 * h * 6;
    }
    if (Math.hypot(t.v[0], t.v[1], t.v[2]) < 0.12 && !t.up && (m.round || Math.hypot(t.spin[0], t.spin[1], t.spin[2]) < 0.25)) {
      times(t.v, 0), times(t.spin, 0);
      (t.awake = false), (t.still = h);
      return;
    }
  }
}

/** One frame of the hydrants: which burst just now goes into `burst`. */
export function stepHydrants(p: Playground, lion: Player, burst: Hydrant[], dt: number) {
  burst.length = 0;
  const speed = Math.hypot(...lion.v);
  for (const h of p.hydrants) {
    if (h.t >= 0 && (h.t += dt) >= GEYSER.lasts) h.t = -1;
    if (h.t >= 0 || dot(h.dir, lion.dir) < 0.9995) continue;
    if (Math.hypot(...over(lion.dir, h.dir)) < GEYSER.near && lion.alt < 1.6 && (speed > GEYSER.from || lion.landed > 0 || lion.up < -2)) {
      h.t = 0;
      burst.push(h);
    }
  }
  // What he has sent flying sets them off as well, and what is over one goes up with the water.
  for (const list of [p.toys, p.bodies ?? []])
    for (const t of list) {
      if (!t.awake) continue;
      for (const h of p.hydrants) {
        if (dot(h.dir, t.dir) < 0.9994) continue;
        const d = Math.hypot(...over(t.dir, h.dir));
        if (h.t < 0 && t.hot > 0 && t.alt < 2 && d < GEYSER.near + t.make.half[0] * 0.6 && Math.hypot(t.v[0], t.v[1], t.v[2]) > 5) (h.t = 0), burst.push(h);
        if (h.t >= 0 && d < GEYSER.wide + 0.4 * t.make.half[0] && t.alt < waterAt(h.t) * 0.7 && t.up < 9) (t.up = GEYSER.throw * 0.72), (t.hot = Math.max(t.hot, 1));
      }
    }
}

/** How hard the water throws up something at `p`, `alt` metres up: m/s, or 0 out of it. */
export function liftAt(p: Playground, at: Vec3, alt: number): number {
  for (const h of p.hydrants) if (h.t >= 0 && dot(h.dir, at) > 0.9995 && alt < waterAt(h.t) * 0.7 && Math.hypot(...over(at, h.dir)) < GEYSER.wide) return GEYSER.throw;
  return 0;
}

/** The trees that shed when he roars or shakes the street: where they stand, how high the middle of the crown is, and how wide. */
export type Shedder = { dir: Vec3; s: number; offset: number; h: number; wide: number };
export const shedders = (): Shedder[] =>
  placedProps()
    .filter(({ pl }) => pl.prop === 'planeTree')
    .map(({ pl }) => ({ dir: onLoop(pl.s, pl.offset).dir, s: pl.s, offset: pl.offset, h: 6.2 * (pl.scale ?? 1), wide: 6 * (pl.scale ?? 1) }));
