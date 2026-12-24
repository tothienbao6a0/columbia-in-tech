/*
 * About's arithmetic: one flight over the lion's planet, and it never cuts.
 * Low Library stands at a pole; from its steps the way goes over the dome and
 * the roofs of New York to brunch on Broadway, up until both coasts are in
 * sight, down to the bay, and out to a ship being built over all of it.
 * Distances are in screens of scroll. No DOM, no three.js.
 */
import { POLE } from '../walk/fabric';
import { K, R, norm, onLoop, type Vec3 } from '../walk/world';

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Screens of scroll in all. */
export const TOTAL = 8.95;
/** When each stop's words come and go, in the order of `journey`. The first are up from the start, the last stay. */
export const WORDS: readonly (readonly [from: number, to: number])[] = [[-1, 0.55], [2.1, 3.05], [4.5, 5.35], [6.15, 7.05], [8.3, Infinity]];
const FADE = 0.16;
/** How far a stop's words are shown. No two are ever up together. */
export function wordAt(stop: number, s: number): number {
  const [from, to] = WORDS[stop]!;
  return smooth(from, from + FADE, s) * (to === Infinity ? 1 : 1 - smooth(to - FADE, to, s));
}
/** Where a stop is best seen: its picture is taken here. */
export const REST = [0.12, 2.55, 4.9, 6.6, TOTAL] as const;
/** The stop whose picture stands for this point of the scroll, where nothing flies. */
export function stopAt(s: number): number {
  let i = 0;
  while (i < REST.length - 1 && s > (WORDS[i]![1] + WORDS[i + 1]![0]) / 2) i++;
  return i;
}

/** How far out of the air we have climbed, 0–1. */
export const spaceAt = (s: number) => smooth(7.25, 8.05, s);
/** What the words and the header stand on: the morning's pale sky, or the dark over it. */
export const toneAt = (s: number): 'dark' | 'light' => (spaceAt(s) < 0.45 ? 'dark' : 'light');

// ── Places ───────────────────────────────────────────────────────────

/** A level place to build on: an origin and three unit axes (y up), in planet space, and the scale of what is on it. */
export type Site = { origin: Vec3; x: Vec3; y: Vec3; z: Vec3; scale: number };
export const inSite = (f: Site, x: number, y: number, z: number): Vec3 => [0, 1, 2].map((i) => f.origin[i]! + (f.x[i]! * x + f.y[i]! * y + f.z[i]! * z) * f.scale) as Vec3;
/** A place at s (raw plan units), `offset` metres right of the road, `alt` over it; its z runs along the road, its x to the left of that. */
export function siteAt(s: number, offset: number, alt = 0): Site {
  const f = onLoop(s * K, offset);
  return { origin: f.dir.map((v) => v * (R + alt)) as Vec3, x: cross(f.dir, f.forward), y: f.dir, z: f.forward, scale: 1 };
}
const over = (s: number, offset: number, alt: number) => siteAt(s, offset, alt).origin;

/** The campus: at the pole New York and San Francisco share, Low's back to Broadway, so that over the dome is the way there. */
export const CAMPUS: Site = (() => {
  const y = onLoop(0, -POLE).dir, z = onLoop(70 * K, 0).dir;
  return { origin: y.map((v) => v * (R + 1.6)) as Vec3, x: cross(y, z), y, z, scale: 0.56 };
})();
/** What the town has where something of the flight's own stands: around the pole, and the house in front of the diner, on the corner brunch is at. */
const CLEARED: readonly (readonly [centre: Vec3, metres: number])[] = [[CAMPUS.y, 52], [onLoop(77 * K, -14.9).dir, 2.5]];
export const isCleared = (p: Vec3) => CLEARED.some(([centre, metres]) => dot(norm(p), centre) > Math.cos(metres / R));

// ── The camera ───────────────────────────────────────────────────────

export type Quat = [number, number, number, number];
/** The turn that looks along `to` (a camera looks down its −z) with `up` as near up as it can be. */
export function looking(to: Vec3, up: Vec3): Quat {
  const z = norm([-to[0], -to[1], -to[2]]), x = norm(cross(up, z)), y = cross(z, x);
  const [a, b, c] = [x[0], y[1], z[2]], t = a + b + c;
  let q: Quat;
  if (t > 0) q = [y[2] - z[1], z[0] - x[2], x[1] - y[0], 1 + t];
  else if (a > b && a > c) q = [1 + a - b - c, x[1] + y[0], z[0] + x[2], y[2] - z[1]];
  else if (b > c) q = [x[1] + y[0], 1 + b - a - c, y[2] + z[1], z[0] - x[2]];
  else q = [z[0] + x[2], y[2] + z[1], 1 + c - a - b, x[1] - y[0]];
  const l = Math.hypot(...q);
  return q.map((v) => v / l) as Quat;
}
/** The ways a turned camera looks, and its up and right. */
export function axes([x, y, z, w]: Quat): { to: Vec3; up: Vec3; right: Vec3 } {
  return {
    right: [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
    up: [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
    to: [-2 * (x * z + y * w), -2 * (y * z - x * w), -(1 - 2 * (x * x + y * y))],
  };
}

type Key = { s: number; eye: Vec3; aim: Vec3; up?: Vec3 };
const c = (x: number, y: number, z: number) => inSite(CAMPUS, x, y, z);
const SEAM = 213;
const KEYS: readonly Key[] = [
  // Up the steps to Low, and over its dome.
  { s: 0, eye: c(0, 10, -116), aim: c(0, 17, 0) },
  { s: 0.6, eye: c(0, 13, -100), aim: c(0, 19, 0) },
  { s: 1.14, eye: c(6, 66, -48), aim: c(0, 30, 60) },
  // Over the roofs, and round the diner down to its corner of Broadway.
  { s: 1.64, eye: over(98, -74, 50), aim: over(76, -16, 0) },
  { s: 1.99, eye: over(97, -14, 25), aim: over(75, -17, 2) },
  { s: 2.2, eye: over(85, 1.5, 6.6), aim: over(74, -15, 3) },
  { s: 3, eye: over(83.6, 1, 5.6), aim: over(74, -15, 3) },
  // Up, until both coasts are in sight.
  { s: 3.65, eye: over(122, 4, 74), aim: over(92, -14, 0) },
  { s: 4.6, eye: over(SEAM - 6, -84, 262), aim: over(SEAM - 2, 0, -62), up: onLoop(SEAM * K, 0).dir },
  { s: 5.3, eye: over(SEAM + 6, -80, 250), aim: over(SEAM + 2, 0, -62), up: onLoop(SEAM * K, 0).dir },
  // Down to the bay, clear of its towers.
  { s: 5.8, eye: over(203, -52, 74), aim: over(238, 14, 2) },
  { s: 6.15, eye: over(217, -22, 21), aim: over(243, 20, 3) },
  { s: 7.05, eye: over(219.5, -18, 17), aim: over(245, 20, 4) },
  // And out.
  { s: 7.65, eye: over(252, 4, 48), aim: over(300, 60, 40) },
  { s: 8.35, eye: over(300, 14, 78), aim: over(334, 66, 30) },
  { s: TOTAL, eye: over(303, 16, 80), aim: over(336, 67, 31) },
];

/** One number through its keys: smooth, and never past them (Fritsch and Carlson's monotone cubic). */
function through(at: readonly number[], v: readonly number[]): (s: number) => number {
  const n = at.length, d = v.slice(1).map((y, i) => (y - v[i]!) / (at[i + 1]! - at[i]!));
  const m = v.map((_, i) => {
    if (i === 0 || i === n - 1) return 0;
    const a = d[i - 1]!, b = d[i]!, h = at[i]! - at[i - 1]!, k = at[i + 1]! - at[i]!;
    return a * b <= 0 ? 0 : (3 * (h + k)) / ((2 * k + h) / a + (k + 2 * h) / b);
  });
  return (s) => {
    let i = 0;
    while (i < n - 2 && s >= at[i + 1]!) i++;
    const h = at[i + 1]! - at[i]!, t = clamp((s - at[i]!) / h), u = 1 - t;
    return v[i]! * (1 + 2 * t) * u * u + m[i]! * h * t * u * u + v[i + 1]! * t * t * (3 - 2 * t) - m[i + 1]! * h * t * t * u;
  };
}
const path = (() => {
  const at = KEYS.map((k) => k.s), dirs = KEYS.map((k) => norm(k.eye)), highs = KEYS.map((k) => Math.log(Math.hypot(...k.eye) - R));
  const turns = KEYS.map((k) => looking([0, 1, 2].map((i) => k.aim[i]! - k.eye[i]!) as Vec3, k.up ?? norm(k.eye)));
  // q and −q are the same turn: keep each on the side of the last.
  for (let i = 1; i < turns.length; i++) if (turns[i]!.reduce((sum, v, j) => sum + v * turns[i - 1]![j]!, 0) < 0) turns[i] = turns[i]!.map((v) => -v) as Quat;
  return { dir: [0, 1, 2].map((i) => through(at, dirs.map((d) => d[i]!))), high: through(at, highs), turn: [0, 1, 2, 3].map((i) => through(at, turns.map((q) => q[i]!))) };
})();

export type Pose = { eye: Vec3; turn: Quat; /** Metres over the ground. */ alt: number };
/** Where the camera is at a point of the scroll, and how it is turned. */
export function poseAt(s: number): Pose {
  const x = clamp(s, 0, TOTAL), alt = Math.exp(path.high(x)), d = norm(path.dir.map((f) => f(x)) as Vec3), q = path.turn.map((f) => f(x)), l = Math.hypot(...q);
  return { eye: d.map((v) => v * (R + alt)) as Vec3, turn: q.map((v) => v / l) as Quat, alt };
}

/** The ship: ahead of where the flight ends, across the view and a little toward us. */
export const SHIP: Site = (() => {
  const { eye, turn } = poseAt(TOTAL), { to, up, right } = axes(turn), a = 0.5, tip = 0.16;
  const x = norm([0, 1, 2].map((i) => right[i]! * Math.cos(a) - to[i]! * Math.sin(a) + up[i]! * tip) as Vec3), z = norm(cross(x, up)), y = cross(z, x);
  return { origin: [0, 1, 2].map((i) => eye[i]! + to[i]! * 74 + right[i]! * -3) as Vec3, x, y, z, scale: 1 };
})();

// ── The window ───────────────────────────────────────────────────────

/** The lens for a window of this shape: never narrower than what a stop is about. */
export function lensFor(aspect: number): number {
  const across = Math.tan((17.5 * Math.PI) / 180);
  return Math.min(74, Math.max(40, (Math.atan(across / aspect) * 360) / Math.PI));
}
/** Where on the window the camera's middle goes, as fractions from its own middle: the words have the top left, or on a tall screen the top. */
export const shiftFor = (aspect: number): [x: number, y: number] => [0.17 * smooth(0.9, 1.5, aspect), 0.12 + 0.05 * (1 - smooth(0.7, 1.3, aspect))];
