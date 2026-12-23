/*
 * The bay while he is on it, pure: how a ring opens, how a splash stands up
 * and falls, how the wake spreads behind a sprint, and how long his paws stay
 * wet ashore. He can run on it; it is plainly water all the same.
 * water-view.ts draws it, ground.ts draws the rings in the bay itself.
 */
import type { Vec3 } from './world';

export const WATER = {
  /** How deep his paws go in, metres, and how quickly he sinks to that and rises, 1/s. */
  wade: 0.24,
  ease: 9,
  /** On the water he is no higher than this, metres. */
  touch: 0.3,
  /** Paws put down ashore before they are dry. */
  prints: 14,
  /** Seconds between the rings he makes just standing in it. */
  idle: 0.75,
} as const;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/* ── Rings ────────────────────────────────────────────────────────── */

/** The rings the bay's shader can hold at once; how long one of size k lives (`base` + `more`·k seconds) and how far it opens (`from` + `wide`·k metres). */
export const RIPPLE = { room: 28, base: 0.75, more: 0.4, from: 0.12, wide: 1.5 } as const;
export const rippleLife = (k: number) => RIPPLE.base + RIPPLE.more * k;
/** A ring of size `k` at `age` seconds: its radius, metres, and how strong it still is. Quick at first, then it eases out and thins away. */
export function rippleAt(age: number, k: number): { r: number; strong: number } {
  const u = age / rippleLife(k);
  if (u < 0 || u >= 1 || k <= 0) return { r: 0, strong: 0 };
  return { r: RIPPLE.from + RIPPLE.wide * k * (1 - (1 - u) ** 1.8), strong: 1 - u };
}

/* ── What a splash is made of ─────────────────────────────────────── */

export type Splash = { /** Drops thrown up, and how fast up and out, m/s. */ drops: number; up: number; out: number; /** The crown of water: how high and how wide it stands, metres (0: none). */ crown: number; wide: number; /** Its ring's size. */ ring: number };
/** A paw going in at `speed` m/s: a ring at a walk, a plume at a sprint. */
export function pawSplash(speed: number): Splash {
  const k = clamp01(speed / 18);
  return { drops: 2 + Math.round(9 * k), up: 1.2 + 3.4 * k, out: 0.5 + 1.5 * k, crown: k < 0.2 ? 0 : 0.35 + 0.6 * k, wide: 0.3 + 0.3 * k, ring: 0.45 + 0.6 * k };
}
/** Something landing in it, `hard` 0..1: the whole column. */
export function bigSplash(hard: number): Splash {
  const k = clamp01(hard);
  return { drops: 14 + Math.round(40 * k), up: 3.5 + 6 * k, out: 1.6 + 3 * k, crown: 0.8 + 2 * k, wide: 0.8 + 1.3 * k, ring: 1.4 + 2.4 * k };
}

/** The crown over its life `u` 0..1: up fast, over, and down slower, opening all the while. */
export function crownAt(u: number): { h: number; r: number } {
  if (u <= 0 || u >= 1) return { h: 0, r: 0 };
  return { h: u < 0.3 ? Math.sin((u / 0.3) * (Math.PI / 2)) : 1 - smooth(0.3, 1, u), r: 0.45 + 0.75 * (1 - (1 - u) ** 2) };
}
export const crownLife = (tall: number) => 0.28 + 0.14 * tall;

/* ── The wake ─────────────────────────────────────────────────────── */

export const WAKE = { room: 44, /** Metres between the points it is drawn through. */ every: 0.55, life: 1.5, /** Starts at this speed, whole at that one, m/s. */ from: 7, full: 14, /** How fast each arm moves out, m/s, from this far to his side. */ spread: 1.7, start: 0.35, thick: 0.15 } as const;
export type WakePoint = { dir: Vec3; right: Vec3; k: number; age: number; /** Room for it to spread to his left and right before it meets the shore, metres. */ room: [number, number]; /** Nothing joins it to the point before. */ first: boolean };
/** One arm at a point: how far out from the line he ran, and how thick. */
export function wakeAt(age: number, k: number): { out: number; thick: number } {
  const u = age / WAKE.life;
  if (u < 0 || u >= 1) return { out: 0, thick: 0 };
  return { out: WAKE.start + WAKE.spread * age, thick: WAKE.thick * k * smooth(0, 0.12, u) * (1 - smooth(0.25, 1, u)) };
}
/** Age the wake, drop what has gone, and add a point if he has gone far enough. `room(side)` is asked only for a new one. */
export function stepWake(w: WakePoint[], dir: Vec3, right: Vec3, speed: number, wet: boolean, radius: number, room: (side: -1 | 1) => number, dt: number) {
  for (const p of w) p.age += dt;
  while (w.length && w[0].age >= WAKE.life) w.shift();
  const k = wet ? smooth(WAKE.from, WAKE.full, speed) : 0, last = w[w.length - 1];
  if (k <= 0) return void (last && (last.k *= Math.exp(-12 * dt)));
  const gap = last ? Math.hypot(dir[0] - last.dir[0], dir[1] - last.dir[1], dir[2] - last.dir[2]) * radius : Infinity;
  if (gap < WAKE.every) return;
  w.push({ dir: [...dir], right: [...right], k, age: 0, room: [room(-1), room(1)], first: gap > WAKE.every * 5 });
  if (w.length > WAKE.room) w.shift();
}

/* ── Wet paws ─────────────────────────────────────────────────────── */

/** How big a print the next paw leaves, with `left` still to come: whole at first, small at the last. */
export const printSize = (left: number) => (left <= 0 ? 0 : 0.85 + 0.55 * clamp01(left / WATER.prints));
export const PRINT = { room: 24, lasts: 7 } as const;
/** A print drying: 1 whole, then shrinking to nothing. */
export const printAt = (age: number) => (age < 0 || age >= PRINT.lasts ? 0 : 1 - smooth(0.55, 1, age / PRINT.lasts));
