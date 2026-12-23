/*
 * What the street is made of, once somebody hits it: parked cars, cars that
 * were driving, bins, mailboxes, benches, carts. One rule for all of them:
 * struck, shoved, roared at or landed on, they come loose from the city and
 * tumble by the toys' rules (toys.ts), and what they run into comes loose in
 * its turn. Pure; loose-view.ts draws what is loose, and play.ts takes it out
 * of (and puts it back in) the city's own meshes and terrain.
 */
import type { Prop } from '../kit';
import type { PlacedPart, PropFrame } from '../render';
import type { Span } from '../terrain';
import { newToy, hit, axisTo, type Make, type Quat, type Toy } from '../toys';
import { R, type Vec3 } from '../world';
import type { Mark } from './fight';
import { add, clamp, dot, ease, far, from, fromAxes, len, put, scale, stood } from './vec';

/** How easily each kind goes, how it bounces and drags; and how much noise is worth making over it. */
const KIND: Record<string, { light: number; bounce: number; drag: number; big?: true }> = {
  parkedCar: { light: 0.72, bounce: 0.24, drag: 2.4, big: true },
  driven: { light: 0.72, bounce: 0.24, drag: 2.4, big: true },
  foodTruck: { light: 0.5, bounce: 0.18, drag: 3, big: true },
  halalCart: { light: 0.75, bounce: 0.25, drag: 2.4, big: true },
  trashCan: { light: 1, bounce: 0.34, drag: 1.6 },
  newsBox: { light: 1, bounce: 0.3, drag: 2.6 },
  mailbox: { light: 0.95, bounce: 0.3, drag: 2.4 },
  planter: { light: 0.8, bounce: 0.2, drag: 3.2 },
  bench: { light: 0.95, bounce: 0.25, drag: 2.8 },
  sawhorse: { light: 1.2, bounce: 0.35, drag: 2.6 },
  trafficCone: { light: 1.3, bounce: 0.42, drag: 2.4 },
  bikeRack: { light: 0.9, bounce: 0.3, drag: 2.8 },
};
export const LOOSE = { /** As many as may be loose at once. */ most: 28, /** A driven car lies this long before it goes back to work, seconds. */ lie: 1.5, back: 9, alarm: 7 } as const;

export type Thing = Mark & {
  id: number;
  kind: string;
  big: boolean;
  parts: PlacedPart[];
  frame: PropFrame | null;
  /** Its middle in its own frame, metres. */
  centre: Vec3;
  toy: Toy;
  /** The driving car it is, or −1. */
  car: number;
  out: boolean;
  /** Seconds of alarm left; how squashed the roof is, 0..1; and how far it is back to its lane, 0..1 (−1: not going). */
  alarm: number;
  dent: number;
  back: number;
  from: { dir: Vec3; alt: number; q: Quat };
};

const v: Vec3 = [0, 0, 0], ax: Vec3 = [0, 0, 0];
const made = (kind: string, half: Vec3): Make => ({ half, bounce: KIND[kind].bounce, drag: KIND[kind].drag, light: KIND[kind].light, gravity: 23, solid: true, parts: [] });
const thing = (id: number, kind: string, toy: Toy, rest: Partial<Thing>): Thing => ({
  id, kind, big: !!KIND[kind].big, parts: [], frame: null, centre: [0, 0, 0], toy, car: -1, out: false, alarm: 0, dent: 0, back: -1, from: { dir: [0, 0, 1], alt: 0, q: [0, 0, 0, 1] },
  dir: toy.dir, alt: toy.alt, wide: Math.min(toy.make.half[0], toy.make.half[2]) + 0.25, tall: toy.make.half[1], worth: -1.5, on: true, ...rest,
});

/** The space a prop fills in its own frame: a part's turn is allowed for by its longest side. */
export function bounds(prop: Prop): { centre: Vec3; half: Vec3 } {
  const lo: Vec3 = [Infinity, 0, Infinity], hi: Vec3 = [-Infinity, 0, -Infinity];
  for (const p of prop.parts) {
    const spun = !!p.rot && Math.abs(p.rot[1]) > 0.1 && Math.abs(Math.abs(p.rot[1]) - Math.PI) > 0.1, w = spun ? Math.max(p.size[0], p.size[2]) : 0;
    const half = [(w || p.size[0]) / 2, 0, (w || p.size[2]) / 2];
    for (const i of [0, 2]) (lo[i] = Math.min(lo[i], p.at[i] - half[i])), (hi[i] = Math.max(hi[i], p.at[i] + half[i]));
    hi[1] = Math.max(hi[1], p.at[1] + p.size[1]);
  }
  return { centre: [(lo[0] + hi[0]) / 2, hi[1] / 2, (lo[2] + hi[2]) / 2], half: [(hi[0] - lo[0]) / 2, hi[1] / 2, (hi[2] - lo[2]) / 2] };
}

/** Everything standing that can come loose, and a body for each car that drives. */
export function createThings(placed: readonly { pl: { prop: string }; prop: Prop; frame: PropFrame }[], cars: readonly { size: { L: number; W: number; H: number } }[]): Thing[] {
  const out: Thing[] = [];
  for (const { pl, prop, frame } of placed) {
    if (!KIND[pl.prop] || frame.bent) continue;
    const { centre, half } = bounds(prop), k = frame.scale ?? 1, at: Vec3 = [0, 1, 2].map((i) => frame.origin[i] + (frame.x[i] * centre[0] + frame.y[i] * centre[1] + frame.z[i] * centre[2]) * k) as Vec3, r = len(at);
    const q = fromAxes(...frame.x, ...frame.y, ...frame.z, [0, 0, 0, 1]);
    const toy = newToy(pl.prop, made(pl.prop, scale(half, k)), scale(at, 1 / r), r - R, q, -100 - out.length);
    out.push(thing(out.length, pl.prop, toy, { parts: prop.parts.map((part) => ({ frame, part })), frame, centre }));
  }
  cars.forEach(({ size: s }, car) => out.push(thing(out.length, 'driven', newToy('driven', made('driven', [s.W / 2, s.H / 2, s.L / 2]), [0, 0, 1], s.H / 2, [0, 0, 0, 1], -100 - out.length), { car, centre: [0, s.H / 2, 0] })));
  return out;
}

/** Send one off: `push` m/s over the ground, `up`, and how hard it was hit, 0..1. */
export function knock(t: Thing, push: Vec3, up: number, k: number) {
  const { toy } = t;
  t.out = true;
  t.back = -1;
  if (t.big) (t.alarm = LOOSE.alarm), (t.dent = Math.min(1, t.dent + 0.25 * k));
  hit(toy, push, up, t.big ? 0.2 + 0.25 * k : 0.6);
  if (t.big) scale(toy.spin, up > 7 ? 0.9 : 0.35), add(toy.spin, toy.dir, (t.id % 2 ? 1 : -1) * (0.8 + 1.6 * k));
  toy.hot = 1.4;
  toy.spared = 0.3;
}

/** One frame: where a loose one is, for whoever aims at it. A driven one that has lain long enough goes back to its lane: true when it is there. `lane`: where it should be. */
export function settle(t: Thing, lane: { dir: Vec3; face: Vec3; alt: number } | null, dt: number): boolean {
  const { toy } = t;
  t.alt = toy.alt;
  t.alarm = Math.max(0, t.alarm - dt);
  if (!t.out || !lane) return false;
  if (t.back < 0) {
    if ((toy.awake && !toy.afloat) || (toy.still += dt) < LOOSE.lie) return false;
    t.back = 0;
    put(t.from.dir, toy.dir);
    t.from.alt = toy.alt;
    for (let i = 0; i < 4; i++) t.from.q[i] = toy.q[i];
  }
  // On its wheels again with a hop, and along to where it was going.
  toy.awake = false;
  const d = far(t.from.dir, lane.dir), take = clamp(d / LOOSE.back, 0.7, 5);
  t.back = Math.min(1, t.back + dt / take);
  const e = t.back * t.back * (3 - 2 * t.back), righted = Math.min(1, (t.back * take) / 0.5);
  for (let i = 0; i < 3; i++) toy.dir[i] = t.from.dir[i] + (lane.dir[i] - t.from.dir[i]) * e;
  scale(toy.dir, 1 / len(toy.dir));
  toy.alt = t.from.alt + (lane.alt - t.from.alt) * righted + 1.1 * Math.sin(righted * Math.PI);
  if (d > 1.5 && t.back < 0.85) from(toy.dir, lane.dir, v), stood(toy.dir, scale(v, 1 / (len(v) || 1)), q);
  else stood(toy.dir, lane.face, q);
  ease(toy.q, q, 1 - Math.exp(-9 * dt));
  if (t.back < 1) return false;
  t.out = false;
  t.back = -1;
  t.dent = 0;
  toy.still = 0;
  return true;
}
const q: Quat = [0, 0, 0, 1];

/** What it takes up over a point: is that point over it (widened by `margin`), and from where to where? */
export function spanOf(t: Thing, dir: Vec3, margin: number, out: Span): boolean {
  const { toy } = t, { half } = toy.make;
  if (dot(dir, toy.dir) < 0.9985) return false;
  from(toy.dir, dir, v);
  // Its most upright axis is its height; the other two are its plan.
  let up = 1, lean = 0, tall = 0;
  for (let i = 0; i < 3; i++) {
    const c = Math.abs(dot(axisTo(toy.q, i, ax), toy.dir));
    tall += c * half[i];
    if (c > lean) (lean = c), (up = i);
  }
  for (let i = 0; i < 3; i++) if (i !== up && Math.abs(dot(axisTo(toy.q, i, ax), v)) > half[i] + margin) return false;
  out.bottom = toy.alt - tall;
  out.top = toy.alt + tall * (t.big ? 0.94 : 1);
  out.soft = false;
  return true;
}

/** How far a point is from its sides, metres (0: over it), so a long car is reached at either end. */
export function besides(t: Thing, dir: Vec3): number {
  from(t.toy.dir, dir, v);
  let sum = 0;
  for (let i = 0; i < 3; i++) {
    axisTo(t.toy.q, i, ax);
    if (Math.abs(dot(ax, t.toy.dir)) > 0.7) continue;
    sum += Math.max(0, Math.abs(dot(ax, v)) - t.toy.make.half[i]) ** 2;
  }
  return Math.sqrt(sum);
}

/** What is flying hard runs into what still stands: the next one goes. Calls `loosen` with what it hit and how hard, m/s. */
export function chain(things: readonly Thing[], flying: readonly Toy[], loosen: (t: Thing, by: Toy, speed: number) => void) {
  for (const f of flying) {
    if (!f.awake || f.hot <= 0) continue;
    const speed = Math.hypot(len(f.v), f.up);
    if (speed < 6) continue;
    const r = Math.max(f.make.half[0], f.make.half[2]) * 0.8;
    for (const t of things) {
      if (t.toy === f || t.toy.spared > 0 || !t.on || dot(f.dir, t.toy.dir) < 0.9985) continue;
      if (Math.abs(f.alt - t.toy.alt) > f.make.half[1] + t.toy.make.half[1] || besides(t, f.dir) > r) continue;
      if (t.big && r < 0.7 && speed < 11) continue; // a melon does not move a car
      loosen(t, f, speed);
    }
  }
}
/** Which way something at `at` is pushed by something at `by` moving at `along`: on its way, and aside. */
export function shove(by: Vec3, at: Vec3, along: Vec3, k: number, out: Vec3): Vec3 {
  from(by, at, out);
  scale(out, 3 / (len(out) || 1));
  add(out, along, k);
  return out;
}
