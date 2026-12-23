/*
 * The big one, pure: a sorting tower on tracks, three drums and a head under
 * a beacon. Paws ring off it. What it cannot stand is being hit from on top
 * (climb it, or come down on it), a car, a hydrant going off under it, or its
 * own parcels batted back: each of those knocks a drum out of it, and the
 * third is the end. It sweeps an arm round (leap it) and lobs parcels, a ring
 * on the ground where each will land. hauler-view.ts draws it.
 */
import { wallAt } from '../climb';
import { overWater } from '../ground';
import type { Terrain } from '../terrain';
import { GEYSER, newToy, type Toy } from '../toys';
import type { Vec3 } from '../world';
import { reaches, type Blow, type Mark } from './fight';
import type { Prey } from './foes';
import { clamp, dot, faceTo, far, from, lay, len, onward, put, scale, turn, unit, zero } from './vec';

export const HAULER = {
  drums: 3,
  /** Heights, metres: the tracks, each drum, the head. */
  base: 1.7,
  drum: 1.75,
  head: 1.5,
  wide: 1.5,
  speed: 4.4,
  /** The sweep: its wind-up, how long it takes to come right round, how far out and up it reaches. */
  tell: 1.05,
  sweep: 0.75,
  reach: 6.4,
  over: 1.25,
  /** A parcel's time in the air, how high it goes, and how near one must land. */
  lob: 1.35,
  arc: 7,
  near: 2.1,
  bite: 0.4,
  /** Knocks from his paws before one counts as well. */
  dents: 9,
  reel: 1.7,
  lost: 52,
} as const;

export type Parcel = { on: boolean; back: boolean; t: number; from: Vec3; to: Vec3; low: number; toy: Toy };
export type Hauler = Mark & {
  state: 'come' | 'tell' | 'sweep' | 'aim' | 'rest' | 'reel' | 'fall';
  t: number;
  drums: number;
  /** How high its top stands, easing down as drums go. */
  high: number;
  face: Vec3;
  v: Vec3;
  /** The arm, radians round from ahead; how far wheels have run; blows it has shrugged off; and how lately it was hit. */
  arm: number;
  run: number;
  dents: number;
  flash: number;
  spared: number;
  struck: boolean;
  parcels: Parcel[];
  turn: number;
};
export type HaulerEvent = { kind: 'warn' | 'sweep' | 'lob' | 'land' | 'pop' | 'clang' | 'bat' | 'end'; at: Vec3; alt: number };

const PARCEL = { half: [0.42, 0.34, 0.42] as Vec3, bounce: 0.2, drag: 4, light: 1.2, gravity: 17, parts: [] };
export const createHauler = (): Hauler => ({
  dir: [0, 0, 1], alt: 0, wide: HAULER.wide, tall: 4, worth: 1, on: false, state: 'come', t: 0, drums: 3, high: 8, face: [1, 0, 0], v: [0, 0, 0], arm: 0, run: 0, dents: 0, flash: 0, spared: 0, struck: false, turn: 0,
  parcels: Array.from({ length: 3 }, () => ({ on: false, back: false, t: 0, from: [0, 0, 1], to: [0, 0, 1], low: 0, toy: newToy('parcel', PARCEL, [0, 0, 1], 0, [0, 0, 0, 1]) })),
});
export const topOf = (h: Hauler) => HAULER.base + h.drums * HAULER.drum + HAULER.head;
export function sendHauler(h: Hauler, dir: Vec3) {
  put(h.dir, dir);
  zero(h.v);
  Object.assign(h, { on: true, state: 'come', t: 0, drums: HAULER.drums, dents: 0, flash: 0, spared: 0, struck: false, arm: 0, turn: 0 });
  h.high = topOf(h);
  for (const p of h.parcels) p.on = false;
}
const enter = (h: Hauler, state: Hauler['state']) => void ((h.state = state), (h.t = 0), (h.struck = false));

const to: Vec3 = [0, 0, 0], goal: Vec3 = [0, 0, 0], next: Vec3 = [0, 0, 0];

/** Something it cannot stand: a drum goes. False: it has only just lost one. */
export function pop(h: Hauler, out: HaulerEvent[]): boolean {
  if (!h.on || h.spared > 0 || h.state === 'fall') return false;
  h.flash = 1;
  h.spared = 1.1;
  h.dents = 0;
  out.push({ kind: 'pop', at: h.dir, alt: h.high - HAULER.head - HAULER.drum / 2 });
  h.drums--;
  enter(h, h.drums > 0 ? 'reel' : 'fall');
  return true;
}
/** His blow: from on top it counts, at its feet it rings. True: it touched. */
export function strikeHauler(h: Hauler, b: Blow, out: HaulerEvent[]): boolean {
  for (const p of h.parcels)
    if (p.on && !p.back && reaches(b, p.toy.dir, p.toy.alt, 0.9, 0.9)) {
      // Batted back where it came from.
      Object.assign(p, { back: true, t: 0, low: p.toy.alt });
      put(p.from, p.toy.dir);
      put(p.to, h.dir);
      out.push({ kind: 'bat', at: p.toy.dir, alt: p.toy.alt });
      return true;
    }
  if (!h.on || h.state === 'fall' || !reaches(b, h.dir, h.high / 2, h.wide, h.high / 2)) return false;
  if (b.alt > h.high - 1.3 || b.kind === 'spike') return pop(h, out);
  h.flash = 0.35;
  if (++h.dents >= HAULER.dents) return pop(h, out);
  out.push({ kind: 'clang', at: h.dir, alt: b.alt + 0.9 });
  return true;
}
/** Cars and robots flying into it, and water going up under it. */
export function batter(h: Hauler, flying: readonly Toy[], hydrants: readonly { dir: Vec3; t: number }[], out: HaulerEvent[]) {
  if (!h.on) return;
  for (const t of flying) {
    if (!t.awake || t.hot <= 0 || Math.hypot(len(t.v), t.up) < 5 || t.alt > h.high || dot(t.dir, h.dir) < 0.998) continue;
    const big = t.make.half[2] > 1 || t.make.half[0] > 1, r = Math.max(t.make.half[0], t.make.half[2]);
    if (far(t.dir, h.dir) > h.wide + r * 0.8) continue;
    if (big) pop(h, out);
    else if ((h.dents += 3) >= HAULER.dents) pop(h, out);
    else (h.flash = 0.5), out.push({ kind: 'clang', at: t.dir, alt: t.alt });
    t.hot = 0;
    scale(t.v, -0.35);
  }
  for (const w of hydrants) if (w.t >= 0 && w.t < GEYSER.lasts * 0.8 && far(w.dir, h.dir) < h.wide + GEYSER.wide) pop(h, out);
}

/** Seconds until its arm or a parcel is on him. */
export function haulerThreat(h: Hauler, prey: Prey): number {
  let soon = Infinity;
  if (h.on && h.state === 'tell' && far(h.dir, prey.dir) < HAULER.reach) soon = HAULER.tell - h.t + 0.15;
  else if (h.on && h.state === 'sweep' && !h.struck) soon = 0.2;
  for (const p of h.parcels) if (p.on && !p.back && far(p.to, prey.dir) < HAULER.near) soon = Math.min(soon, HAULER.lob - p.t);
  return soon;
}

function drive(h: Hauler, terrain: Terrain, speed: number, dt: number) {
  for (const a of [0, 0.6, -0.6, 1.2, -1.2]) {
    put(next, goal);
    turn(next, h.dir, a);
    onward(h.dir, next, 1.9, to);
    if (overWater(to) || wallAt(terrain, to, 1.2)) continue;
    onward(h.dir, next, speed * dt, h.dir);
    faceTo(h.face, h.dir, next, 1.7 * dt);
    unit(lay(h.face, h.dir));
    h.run += speed * dt;
    return;
  }
}

/** One frame. `bite`: it got him. */
export function stepHauler(h: Hauler, prey: Prey, terrain: Terrain, dt: number, out: HaulerEvent[], bite: (by: Vec3, k: number) => boolean) {
  for (const p of h.parcels) {
    if (!p.on) continue;
    const take = p.back ? 0.5 : HAULER.lob;
    p.t += dt;
    const u = Math.min(1, p.t / take), { toy } = p;
    for (let i = 0; i < 3; i++) toy.dir[i] = p.from[i] + (p.to[i] - p.from[i]) * u;
    unit(toy.dir);
    toy.alt = p.back ? p.low + (h.high * 0.6 - p.low) * u + 2 * Math.sin(u * Math.PI) : p.low * (1 - u) + 0.4 * u + HAULER.arc * 4 * u * (1 - u) * 0.6;
    if (u < 1) continue;
    p.on = false;
    out.push({ kind: 'land', at: toy.dir, alt: toy.alt });
    if (p.back) pop(h, out);
    else if (far(toy.dir, prey.dir) < HAULER.near && prey.alt < 1.6) bite(toy.dir, HAULER.bite * 0.7);
  }
  if (!h.on) return;
  h.t += dt;
  h.flash = Math.max(0, h.flash - 5 * dt);
  h.spared -= dt;
  h.high += (topOf(h) - h.high) * (1 - Math.exp(-9 * dt));
  h.alt = h.tall = h.high / 2;
  const d = far(h.dir, prey.dir), over = prey.alt > h.high - 1.5 && d < 2.6;
  if (d > HAULER.lost && h.state !== 'fall') return void (h.on = false);
  from(h.dir, prey.dir, goal);
  unit(goal);
  switch (h.state) {
    case 'come':
      if (d > 5 && prey.alt < 14) drive(h, terrain, HAULER.speed, dt);
      else if (!over) faceTo(h.face, h.dir, goal, 1.6 * dt);
      if (over || h.t < 1.2) break; // him on its head: it cannot reach
      if (d < HAULER.reach - 0.6 && prey.alt < 3) enter(h, 'tell'), out.push({ kind: 'warn', at: h.dir, alt: h.high });
      else if (d < 26 && h.t > 2) enter(h, 'aim'), out.push({ kind: 'warn', at: h.dir, alt: h.high });
      break;
    case 'tell':
      h.arm += (-1.9 - h.arm) * (1 - Math.exp(-7 * dt)); // drawn right back
      faceTo(h.face, h.dir, goal, 1.2 * dt);
      if (h.t > HAULER.tell) enter(h, 'sweep'), out.push({ kind: 'sweep', at: h.dir, alt: 1 });
      break;
    case 'sweep': {
      const u = clamp(h.t / HAULER.sweep, 0, 1);
      h.arm = -1.9 + u * Math.PI * 2.4;
      if (!h.struck && u > 0.12 && d < HAULER.reach && d > 1.2 && prey.alt < HAULER.over) (h.struck = true), bite(h.dir, HAULER.bite);
      if (u >= 1) (h.arm -= Math.PI * 2), enter(h, 'rest');
      break;
    }
    case 'aim': {
      faceTo(h.face, h.dir, goal, 2.4 * dt);
      const n = Math.floor((h.t - 0.7) / 0.5), i = Math.floor((h.t - dt - 0.7) / 0.5);
      if (n > i && n >= 0 && n < 4 - h.drums) {
        const p = h.parcels[n];
        // To where he will be.
        onward(prey.dir, prey.v, HAULER.lob * 0.75, p.to);
        put(p.from, h.dir);
        Object.assign(p, { on: true, back: false, t: 0, low: h.high * 0.7 });
        out.push({ kind: 'lob', at: h.dir, alt: h.high * 0.7 });
      }
      if (h.t > 1 + 0.5 * (4 - h.drums)) enter(h, 'rest');
      break;
    }
    case 'rest':
      h.arm += (0 - h.arm) * (1 - Math.exp(-3 * dt));
      if (h.t > 1.5) enter(h, 'come');
      break;
    case 'reel':
      h.arm += 9 * dt * Math.max(0, 1 - h.t / HAULER.reel);
      if (h.t > HAULER.reel) (h.arm = Math.atan2(Math.sin(h.arm), Math.cos(h.arm))), enter(h, 'rest');
      break;
    case 'fall':
      if (h.t > 0.95) (h.on = false), out.push({ kind: 'end', at: h.dir, alt: 1.5 });
      break;
  }
}
