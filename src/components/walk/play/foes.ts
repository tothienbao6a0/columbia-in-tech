/*
 * The machines, pure: a tech city's delivery robots, drones and one
 * strongroom on wheels, gone wrong. They come in kinds that want different
 * answers, take turns, and say what they are about to do well before they do
 * it. Knocked flying they tumble by the same rules as everything else
 * (toys.ts), right themselves and come back, or burst. Leave them alone and
 * they lose interest. foes-view.ts draws them.
 */
import { floorOf } from '../climb';
import { overWater } from '../ground';
import { GEYSER, newToy, type Make, type Toy } from '../toys';
import type { Terrain } from '../terrain';
import { wallAt } from '../climb';
import type { Vec3 } from '../world';
import type { Blow, Mark } from './fight';
import { reaches } from './fight';
import { add, clamp, cross, dot, ease, faceTo, far, from, lay, len, onward, put, scale, stood, turn, unit, zero } from './vec';

export type FoeKind = 'scout' | 'flyer' | 'heavy';
export type FoeState = 'come' | 'look' | 'circle' | 'tell' | 'go' | 'rest' | 'dizzy' | 'loose' | 'rise' | 'leave';
type Spec = { make: Make; hp: number; /** Half its width and height. */ wide: number; tall: number; speed: number; /** How far off it circles, and how high it flies. */ ring: number; high: number; tell: number; go: number; rest: number; /** How hard it hits, of what he can take. */ bite: number; /** What a push does to it. */ light: number };
const made = (half: Vec3, bounce: number, light: number): Make => ({ half, bounce, drag: 2.2, light, gravity: 24, parts: [] });
export const FOES: Record<FoeKind, Spec> = {
  /** A knee-high courier on six wheels: rears back, and runs him down. */
  scout: { make: made([0.5, 0.62, 0.62], 0.42, 1), hp: 3, wide: 0.62, tall: 0.62, speed: 9.5, ring: 5.4, high: 0, tell: 0.7, go: 0.62, rest: 1, bite: 0.24, light: 1 },
  /** Four rotors and a parcel: over his head until it stoops. */
  flyer: { make: made([0.75, 0.3, 0.75], 0.4, 1.15), hp: 2, wide: 0.75, tall: 0.45, speed: 11, ring: 5.8, high: 3.3, tell: 0.8, go: 0.75, rest: 1.3, bite: 0.2, light: 1.15 },
  /** A locker the size of a door, door first: blows from in front ring off it. Up, over or round. */
  heavy: { make: made([0.95, 1.15, 0.7], 0.25, 0.6), hp: 7, wide: 1.05, tall: 1.15, speed: 5.2, ring: 5.2, high: 0, tell: 1, go: 0.5, rest: 1.5, bite: 0.42, light: 0.6 },
};
export const FOE = { charge: 17, /** The ring a heavy's slam sends out: how far and how fast. */ ring: 5.6, ringSpeed: 15, near: 8, lost: 48, bored: 14, rise: 0.55, stagger: 1.7 } as const;

export type Foe = Mark & {
  kind: FoeKind;
  spec: Spec;
  state: FoeState;
  t: number;
  hp: number;
  face: Vec3;
  v: Vec3;
  /** Which way round him it goes, and until its turn. */
  way: number;
  wait: number;
  seed: number;
  /** What it is when it is flying: the one body it tumbles by. */
  toy: Toy;
  /** Has it been hit, or sent to hunt? Until then it is only curious. */
  hunting: boolean;
  /** One playful bump is all a curious one has in it. */
  bumped: boolean;
  struck: boolean;
  /** For the drawing: white from a blow, squashed by it, how far wheels have run, how red its eyes are, how far it leans back. */
  flash: number;
  squash: number;
  run: number;
  anger: number;
  rear: number;
  /** Seconds shot down: at 0 it bursts. */
  fuse: number;
  unseen: number;
};
export type FoeEvent = { kind: 'beep' | 'warn' | 'charge' | 'stomp' | 'clang' | 'whack' | 'burst' | 'splash' | 'miss' | 'bye'; foe: Foe; k: number };

export const createFoe = (kind: FoeKind, seed: number): Foe => {
  const spec = FOES[kind];
  return { kind, spec, state: 'come', t: 0, hp: spec.hp, dir: [0, 0, 1], alt: 0, face: [1, 0, 0], v: [0, 0, 0], wide: spec.wide, tall: spec.tall, worth: 2.5, on: false, way: seed % 2 ? 1 : -1, wait: 1, seed, toy: newToy(`foe`, spec.make, [0, 0, 1], 0, [0, 0, 0, 1]), hunting: false, bumped: false, struck: false, flash: 0, squash: 0, run: 0, anger: 0, rear: 0, fuse: -1, unseen: 0 };
};
/** Everyone there will ever be. */
export const createFoes = (): Foe[] => [...Array.from({ length: 6 }, (_, i) => createFoe('scout', i)), ...Array.from({ length: 4 }, (_, i) => createFoe('flyer', i + 6)), ...Array.from({ length: 2 }, (_, i) => createFoe('heavy', i + 10))];

export function send(f: Foe, dir: Vec3, alt: number, hunting: boolean) {
  put(f.dir, dir);
  zero(f.v);
  Object.assign(f, { on: true, state: 'come', t: 0, hp: f.spec.hp, alt: alt + f.tall, wait: 0.6 + (f.seed % 3) * 0.5, hunting, bumped: false, struck: false, flash: 0, squash: 0, anger: hunting ? 1 : 0, rear: 0, fuse: -1, unseen: 0 });
  f.toy.awake = false;
}

export type Prey = { dir: Vec3; alt: number; v: Vec3; /** Can it be hit just now (not down, not mid-roll)? */ open: boolean; wet: boolean };
export type Seen = (dir: Vec3) => boolean;

/** He is not inside them: they give way to him, metres from his middle. */
export function crowdOut(foes: readonly Foe[], at: Vec3, alt: number) {
  for (const f of foes) {
    if (!f.on || f.state === 'loose' || f.state === 'go' || Math.abs(f.alt - alt - 0.8) > f.tall + 0.7 || dot(f.dir, at) < 0.9995) continue;
    const d = len(from(at, f.dir, side)), r = 1.45 + f.wide * 0.55;
    if (d < r && d > 0.01) onward(f.dir, side, (r - d) / d, f.dir);
  }
}

const to: Vec3 = [0, 0, 0], goal: Vec3 = [0, 0, 0], next: Vec3 = [0, 0, 0], side: Vec3 = [0, 0, 0], q: [number, number, number, number] = [0, 0, 0, 1];

/** Send it flying. */
export function throwFoe(f: Foe, v: Vec3, up: number, twist: number) {
  const t = f.toy;
  put(t.dir, f.dir);
  put(t.v, v);
  t.alt = f.alt;
  t.up = up;
  if (f.state !== 'loose') stood(f.dir, f.face, t.q);
  cross(f.dir, v, t.spin);
  scale(t.spin, twist);
  add(t.spin, f.dir, twist * 2);
  Object.assign(t, { awake: true, still: 0, hot: 1.6 });
  f.state = 'loose';
  f.t = 0;
}
const enter = (f: Foe, state: FoeState) => void ((f.state = state), (f.t = 0), (f.struck = false));

/** Is he in front of its shield? */
export const shielded = (f: Foe, by: Vec3) => f.kind === 'heavy' && f.state !== 'loose' && f.state !== 'dizzy' && f.state !== 'rest' && f.state !== 'rise' && dot(from(f.dir, by, to), f.face) > 0.45 * len(to);

/** Something hits it: `power` off it, along `push` (m/s over the ground) and `up`. True when it was felt. */
export function wound(f: Foe, by: Vec3, power: number, push: Vec3, up: number, through: boolean, out: FoeEvent[]): boolean {
  if (!f.on || f.fuse >= 0) return false;
  f.hunting = true;
  if (!through && shielded(f, by)) {
    f.flash = 0.4;
    f.squash = 0.25;
    add(f.v, push, 0.25);
    out.push({ kind: 'clang', foe: f, k: 0.6 });
    return false;
  }
  f.hp -= power;
  f.flash = 1;
  f.squash = 1;
  f.anger = 1;
  out.push({ kind: 'whack', foe: f, k: Math.min(1, 0.4 + 0.2 * power + len(push) / 40) });
  if (f.hp <= 0) f.fuse = 0.42;
  const light = f.spec.light;
  scale(push, light);
  if (f.hp <= 0 || up > 5 || up < -5 || len(push) > 9 || f.kind === 'flyer') throwFoe(f, push, Math.max(up * light, f.hp <= 0 ? 5 : up < -5 ? up : 2), 0.55);
  else {
    put(f.v, push);
    enter(f, 'dizzy');
    f.wait = 0.45;
  }
  return true;
}

/** His blow, on all of them. How many it found. */
export function strikeFoes(foes: readonly Foe[], b: Blow, out: FoeEvent[]): number {
  let n = 0;
  for (const f of foes) {
    if (!f.on || f.fuse >= 0 || !reaches(b, f.dir, f.alt, f.wide, f.tall)) continue;
    from(b.dir, f.dir, side);
    const d = len(side) || 1;
    // A hook sends them across him, the way the paw went.
    if (b.kind === 'paw') put(goal, b.face), turn(goal, b.dir, b.mirror ? -0.5 : 0.5), scale(goal, b.push);
    else add(put(goal, side), b.face, b.kind === 'slam' ? 2 : 0), scale(goal, b.push / (len(goal) || 1)); // away from him, and on ahead: never back in his face
    lay(goal, f.dir);
    if (wound(f, b.dir, b.power, goal, b.lift, b.kind !== 'paw' || b.alt > 1, out)) n++;
  }
  return n;
}

const block = (terrain: Terrain, dir: Vec3, alt: number, ground: boolean) => wallAt(terrain, dir, alt) || (ground && overWater(dir));
/** Move it by its own speed, sliding round what stands there. */
function drive(f: Foe, terrain: Terrain, dt: number) {
  const speed = len(f.v);
  if (speed < 0.05) return;
  const base = f.alt - f.tall, ground = f.spec.high === 0;
  for (const a of [0, 0.7, -0.7, 1.4, -1.4]) {
    put(side, f.v);
    if (a) turn(side, f.dir, a);
    onward(f.dir, side, dt + 0.45 / speed, next);
    if (block(terrain, next, Math.max(0, base), ground)) continue;
    onward(f.dir, side, dt * (a ? 0.8 : 1), next);
    if (!a || !block(terrain, next, Math.max(0, base), ground)) {
      put(f.dir, next);
      lay(f.v, f.dir);
      unit(lay(f.face, f.dir));
      f.run += speed * dt * (dot(f.v, f.face) < 0 ? -1 : 1);
      return;
    }
  }
  scale(f.v, 0.2);
  if (f.state === 'go' && f.kind === 'scout') enter(f, 'rest'); // nose first into it
  else f.way *= -1;
}
const push = (f: Foe, want: Vec3, speed: number, grip: number, dt: number) => {
  const k = 1 - Math.exp(-grip * dt);
  for (let i = 0; i < 3; i++) f.v[i] += (want[i] * speed - f.v[i]) * k;
};

/** How long until something of theirs reaches him, seconds (Infinity: nothing is coming). */
export function threat(foes: readonly Foe[], prey: Prey): number {
  let soon = Infinity;
  for (const f of foes) {
    if (!f.on || f.struck) continue;
    const d = far(f.dir, prey.dir);
    if (d > 9) continue;
    if (f.state === 'tell' && f.hunting) soon = Math.min(soon, f.spec.tell - f.t + 0.12);
    else if (f.state === 'go') soon = Math.min(soon, f.kind === 'heavy' ? 0.1 + d / FOE.ringSpeed : d / FOE.charge);
  }
  return soon;
}

/** One frame of them all. `reach`: what gets to him this frame is told through `bite`. `most`: how many may go for him at once. */
export function stepFoes(foes: Foe[], prey: Prey, terrain: Terrain, most: number, seen: Seen, dt: number, out: FoeEvent[], bite: (f: Foe, k: number) => boolean) {
  let going = 0;
  for (const f of foes) if (f.on && (f.state === 'tell' || f.state === 'go')) going++;
  for (const f of foes) {
    if (!f.on) continue;
    f.t += dt;
    f.flash = Math.max(0, f.flash - dt * 7);
    f.squash *= Math.exp(-11 * dt);
    const { spec, toy } = f, ground = spec.high === 0;
    f.rear += ((f.state === 'tell' ? 1 : f.state === 'go' ? -0.6 : 0) - f.rear) * (1 - Math.exp(-14 * dt));
    f.anger += ((f.hunting && f.state !== 'leave' ? 1 : f.state === 'tell' || f.state === 'go' ? 1 : 0) - f.anger) * (1 - Math.exp(-8 * dt));

    if (f.fuse >= 0) {
      f.fuse = Math.max(0, f.fuse - dt);
      const touch = f.state === 'loose' && toy.alt < f.tall + 0.25 && toy.up <= 0 && f.t > 0.18;
      if (f.fuse <= 0 && (touch || f.t > 1.1 || f.state !== 'loose')) {
        f.on = false;
        out.push({ kind: 'burst', foe: f, k: f.kind === 'heavy' ? 1 : 0.6 });
        continue;
      }
    }
    if (f.state === 'loose') {
      put(f.dir, toy.dir);
      f.alt = toy.alt;
      if (toy.afloat && f.t > 0.2) {
        // In the drink: it fizzes out.
        f.on = false;
        out.push({ kind: 'splash', foe: f, k: 1 }, { kind: 'burst', foe: f, k: 0.4 });
        continue;
      }
      if (!toy.awake || (f.t > 0.5 && toy.alt < f.tall + 0.3 && len(toy.v) < 1.6 && Math.abs(toy.up) < 1)) (toy.awake = false), zero(f.v), enter(f, 'rise');
      else if (f.t > 6) (f.on = false), out.push({ kind: 'burst', foe: f, k: 0.5 });
      continue;
    }

    from(f.dir, prey.dir, to);
    const d = len(to), high = prey.alt - (f.alt - f.tall);
    f.unseen = seen(f.dir) ? 0 : f.unseen + dt;
    if (d > FOE.lost || (f.state === 'leave' && (d > 34 || (f.unseen > 0.4 && f.t > 1)))) {
      f.on = false;
      continue;
    }
    if (d > 0.01) scale(to, 1 / d);
    zero(goal);
    let speed = 0, grip = 5, look = 7;
    const reachable = ground ? high < 2.6 : high < 40;
    switch (f.state) {
      case 'come':
        put(goal, to);
        speed = spec.speed * (d > 16 ? 1.45 : 1);
        if (!reachable && d < 6) (speed = 0), (f.t = Math.min(f.t, 5));
        if (d < spec.ring + 1.6 && reachable) enter(f, f.hunting ? 'circle' : 'look');
        if (!f.hunting && f.t > 25) enter(f, 'leave');
        break;
      case 'look': {
        // Only curious: up close, round him, head on one side. It has one bump in it; after that it goes, if it is let.
        put(goal, to);
        turn(goal, f.dir, f.way * (d < 3.6 ? 1.9 : 1.1));
        speed = d > 7 ? spec.speed : 2.2 + 1.2 * Math.sin(f.t * 2.1);
        if (f.t > 0.3 && f.t - dt <= 0.3) out.push({ kind: 'beep', foe: f, k: 0.5 });
        if (f.hunting) enter(f, 'circle');
        else if (!f.bumped && f.t > 3.2 && d < 7.5 && going < 1) (f.bumped = true), enter(f, 'tell'), going++, out.push({ kind: 'warn', foe: f, k: 0.4 });
        else if (f.t > (f.bumped ? 4 : FOE.bored)) enter(f, 'leave'), out.push({ kind: 'bye', foe: f, k: 0.4 });
        break;
      }
      case 'circle': {
        // Round him at arm's length, apart from each other, until it is its turn.
        put(goal, to);
        turn(goal, f.dir, f.way * (Math.PI / 2 - clamp((d - spec.ring) * 0.55, -1.2, 1.4)));
        speed = d > spec.ring + 4 ? spec.speed * 1.3 : spec.speed * 0.42;
        if (d > spec.ring + 6) enter(f, 'come');
        f.wait -= dt * (f.unseen > 0 ? 0.35 : 1); // not from behind his back, if it can be helped
        if (f.wait <= 0 && going < most && d < spec.ring + 2.5 && reachable && prey.open && !prey.wet) (going++, enter(f, 'tell'), out.push({ kind: 'warn', foe: f, k: 0.7 }));
        break;
      }
      case 'tell':
        // The wind-up: back on its heels, shaking, eyes red.
        scale(put(goal, to), -1);
        speed = f.kind === 'heavy' ? 0 : 1.6;
        look = 12;
        if (f.kind === 'heavy' && d > 4) (put(goal, to), (speed = 4));
        if (f.t >= spec.tell) {
          enter(f, 'go');
          put(f.v, f.face);
          scale(f.v, f.kind === 'heavy' ? 0 : FOE.charge);
          out.push({ kind: f.kind === 'heavy' ? 'stomp' : 'charge', foe: f, k: 0.8 });
        }
        break;
      case 'go': {
        look = f.t < 0.12 ? 5 : 0;
        if (f.kind === 'heavy') {
          const edge = f.t * FOE.ringSpeed;
          if (!f.struck && d < Math.min(FOE.ring, edge) && prey.alt < 0.7) (f.struck = true), bite(f, spec.bite);
        } else {
          put(goal, f.face);
          speed = FOE.charge;
          grip = 9;
          if (!f.struck && d < f.wide + 0.85 && Math.abs(prey.alt + 0.7 - f.alt) < f.tall + 0.85) (f.struck = true), bite(f, f.hunting ? spec.bite : 0.06) ? scale(f.v, -0.35) : out.push({ kind: 'miss', foe: f, k: 0.5 });
        }
        if (f.t >= spec.go) enter(f, 'rest'), (f.wait = spec.rest);
        break;
      }
      case 'rest':
        speed = 0;
        grip = 3.4;
        look = f.kind === 'heavy' ? 0.8 : 2;
        if (f.t > spec.rest) enter(f, f.hunting ? 'circle' : 'look'), (f.t = f.hunting ? 0 : 1), (f.wait = 1.1 + 0.9 * Math.abs(Math.sin(f.seed * 3 + f.run)));
        break;
      case 'dizzy':
        grip = 4.5;
        look = 0;
        turn(f.face, f.dir, Math.sin(f.t * 16) * 5 * dt);
        if (f.t > f.wait) enter(f, 'circle'), (f.wait = 0.7 + 0.3 * (f.seed % 4));
        break;
      case 'rise':
        // Back on its wheels, with a hop.
        grip = 8;
        stood(f.dir, f.face, q);
        ease(toy.q, q, 1 - Math.exp(-11 * dt));
        look = 0;
        if (f.t > FOE.rise) enter(f, 'circle'), (f.wait = 0.6 + 0.4 * (f.seed % 3));
        break;
      case 'leave':
        scale(put(goal, to), -1);
        speed = spec.speed * 1.2;
        look = 0;
        if (len(f.v) > 1) faceTo(f.face, f.dir, unit(put(side, f.v)), 7 * dt);
        break;
    }
    for (const o of foes) {
      if (o === f || !o.on || o.state === 'loose') continue;
      const gap = len(from(o.dir, f.dir, side));
      if (gap > 0.01 && gap < 2.6 && f.state !== 'go') add(goal, side, (0.8 * (2.6 - gap)) / gap);
    }
    if (len(goal) > 1) unit(goal);
    push(f, goal, speed, grip, dt);
    if (look && d > 0.4) faceTo(f.face, f.dir, to, look * dt);
    drive(f, terrain, dt);
    // Up and down: on the street, or hanging over him, coming down for the stoop.
    const floor = floorOf(terrain.spansAt(f.dir), Math.max(0, f.alt - f.tall));
    let at = floor + f.tall;
    if (!ground) at = f.state === 'go' ? Math.max(floor + 0.5, prey.alt + 0.6) : f.state === 'dizzy' ? floor + 1.2 : Math.max(floor + 2, prey.alt + spec.high + 0.35 * Math.sin(f.run * 0.3 + f.t * 2.3 + f.seed) + (f.state === 'tell' ? 0.8 : 0));
    if (f.state === 'rise') at += Math.sin(Math.min(1, f.t / FOE.rise) * Math.PI) * 0.6;
    f.alt += (at - f.alt) * (1 - Math.exp(-(f.state === 'go' && !ground ? 9 : ground ? 16 : 4) * dt));
  }
}

/** A voice or a blow through the ground: it knocks the wits out of them, and close to, knocks them over. */
export function stagger(foes: readonly Foe[], at: Vec3, reach: number, k: number, out: FoeEvent[]) {
  for (const f of foes) {
    if (!f.on || f.state === 'loose' || f.fuse >= 0) continue;
    const d = len(from(at, f.dir, side));
    if (d > reach * 0.6) continue;
    const near = 1 - d / (reach * 0.6);
    scale(side, (5 + 9 * near * k) / (d || 1));
    f.hunting = true;
    if (near * k > 0.62 && f.kind !== 'heavy') throwFoe(f, side, 6 * k * near + 2, 0.5);
    else put(f.v, side), enter(f, 'dizzy'), (f.wait = FOE.stagger * (0.6 + 0.4 * near)), (f.flash = 0.5);
    out.push({ kind: 'beep', foe: f, k: 0.9 });
  }
}

/** What stands in the water of a burst hydrant goes up with it. */
export function soak(foes: readonly Foe[], hydrants: readonly { dir: Vec3; t: number }[], out: FoeEvent[]) {
  for (const h of hydrants) {
    if (h.t < 0.05 || h.t > GEYSER.lasts * 0.85) continue;
    for (const f of foes) {
      if (!f.on || f.state === 'loose' || dot(f.dir, h.dir) < 0.999) continue;
      const d = len(from(h.dir, f.dir, side));
      if (d > GEYSER.wide + f.wide || f.alt > GEYSER.tall) continue;
      scale(side, 6 / (d || 1));
      wound(f, h.dir, 2, side, 17, true, out);
    }
  }
}
/** One bursting takes a piece out of those round it. */
export function blast(foes: readonly Foe[], at: Vec3, reach: number, power: number, out: FoeEvent[]) {
  for (const f of foes) {
    if (!f.on || f.fuse >= 0) continue;
    const d = len(from(at, f.dir, side));
    if (d > reach || d < 0.01) continue;
    scale(put(goal, side), (11 * (1.2 - d / reach)) / d);
    wound(f, at, power, goal, 6, true, out);
  }
}

/** Anything flying hard enough bowls over what it meets: a robot, a car, a crate, all alike. */
export function bowl(foes: readonly Foe[], list: readonly Toy[], out: FoeEvent[]) {
  for (const t of list) {
    if (!t.awake || t.hot <= 0) continue;
    const speed = Math.hypot(len(t.v), t.up);
    if (speed < 6) continue;
    const r = Math.max(t.make.half[0], t.make.half[2]);
    for (const f of foes) {
      if (!f.on || f.toy === t || f.fuse >= 0 || (f.state === 'loose' && f.t < 0.5)) continue;
      if (dot(f.dir, t.dir) < 0.9985 || far(f.dir, t.dir) > r + f.wide || Math.abs(f.alt - t.alt) > t.make.half[1] + f.tall + 0.2) continue;
      const big = r > 1;
      scale(put(goal, t.v), big ? 1.1 : 0.7);
      if (wound(f, t.dir, big ? 9 : 2, goal, big ? 9 : 5.5, true, out)) scale(t.v, big ? 0.85 : 0.4);
    }
  }
}
/** How high its ring stands this moment: metres out from it, or −1. */
export const ringOf = (f: Foe) => (f.kind === 'heavy' && f.state === 'go' ? Math.min(FOE.ring, f.t * FOE.ringSpeed) : -1);
/** Room round a spot for one to come out at. */
export const clearFor = (terrain: Terrain, dir: Vec3) => !block(terrain, dir, 0, true) && terrain.spansAt(dir, 1).every((s) => s.top < 0.5 || s.bottom > 4);
