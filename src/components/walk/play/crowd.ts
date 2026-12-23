/*
 * The people, pure: everybody on the street has seen the lion. They look, and
 * wave, or film him, or back off; they come up to be greeted, climb on his
 * back, trot after him; and bowled over they tumble like rag dolls, get up,
 * dust themselves off and shake a fist. Nobody is ever hurt and everybody
 * always gets up. crowd-pose.ts is how each of those looks, crowd-view.ts
 * draws them.
 */
import { floorOf, wallAt } from '../climb';
import { overWater } from '../ground';
import { passed, type Shock } from '../roar';
import type { Terrain } from '../terrain';
import { newToy, type Make, type Toy } from '../toys';
import { loopGap, toStreet, type Vec3 } from '../world';
import { add, angle, clamp, cross, dot, ease, faceTo, far, from, lay, len, onward, put, scale, stood, turn, unit, zero } from './vec';

export type Temper = 'wave' | 'film' | 'shy' | 'bold';
export type Doing = 'calm' | 'flee' | 'follow' | 'meet' | 'ride' | 'loose' | 'lie' | 'rise' | 'dust' | 'fist' | 'back';
export type Greeting = 'pet' | 'five' | 'hug' | 'mount';
/** Somebody limp: as light as a cushion, and as bouncy. */
export const LIMP: Make = { half: [0.22, 0.86, 0.2], bounce: 0.36, drag: 2.6, light: 1, gravity: 19, parts: [] };

export type Folk = {
  seed: number;
  temper: Temper;
  /** One of the street's own (life.ts), with a morning to get back to; or one of those who gather round him. */
  own: boolean;
  /** At a café table: they wave, they do not get up. */
  sits: boolean;
  /** Metres tall. */
  h: number;
  on: boolean;
  doing: Doing;
  t: number;
  dir: Vec3;
  alt: number;
  face: Vec3;
  v: Vec3;
  /** Where their own morning has them this frame. */
  home: { dir: Vec3; face: Vec3 };
  /** 0..1 how much they are taken up with him; and where he is from them: how far, round to their left, and up. */
  heed: number;
  off: number;
  yaw: number;
  high: number;
  /** How they are greeted, how often they have been, and which side of him they stand. */
  greeting: Greeting;
  met: number;
  side: number;
  toy: Toy;
  /** 1 while it is on their head, in their hand. */
  hat: number;
  cup: number;
  /** Radians of stride, and seconds out of sight. */
  stride: number;
  unseen: number;
  /** Seconds before they can be bowled over again. */
  spared: number;
};
export type CrowdEvent = { kind: 'tumble' | 'up' | 'greet' | 'cheer' | 'drop'; folk: Folk; k: number };

export const CROWD = {
  /** They see him this near; he can greet somebody this near. */
  sees: 17,
  greet: 6.2,
  /** Bowled over by a run faster than this, within this. */
  bowl: 7.5,
  near: 1.15,
  /** Steps, m/s: going about, backing off, running. */
  walk: 1.35,
  back: 1.6,
  run: 5.6,
  /** A fan runs after him this fast at most, and gives up this far behind. */
  chase: 6.5,
  lost: 26,
  /** Seconds of each part of getting over it. */
  lie: 0.7,
  rise: 0.85,
  dust: 1.25,
  fist: 1.7,
} as const;
/** Seconds each greeting lasts. */
export const GREETS: Record<Greeting, number> = { pet: 2.1, hug: 2.1, five: 1.35, mount: 0.95 };
const TEMPERS: readonly Temper[] = ['wave', 'film', 'bold', 'wave', 'shy', 'film', 'wave', 'bold'];

export const createFolk = (seed: number, own: boolean, sits: boolean, h: number, temper: Temper = TEMPERS[seed % TEMPERS.length]): Folk => ({
  seed, temper, own, sits, h, on: own, doing: 'calm', t: 0, dir: [0, 0, 1], alt: 0, face: [1, 0, 0], v: [0, 0, 0],
  home: { dir: [0, 0, 1], face: [1, 0, 0] }, heed: 0, off: 99, yaw: 0, high: 0, greeting: 'pet', met: 0, side: 1,
  toy: newToy('folk', LIMP, [0, 0, 1], 0, [0, 0, 0, 1]), hat: 1, cup: 1, stride: seed, unseen: 0, spared: 0,
});
/** Is where they stand theirs to say (rather than their morning's)? */
export const astray = (f: Folk) => f.doing !== 'calm' || !f.own;

export type Him = { dir: Vec3; alt: number; heading: Vec3; speed: number; /** Is he being played? */ here: boolean };

const to: Vec3 = [0, 0, 0], step: Vec3 = [0, 0, 0], next: Vec3 = [0, 0, 0], q: [number, number, number, number] = [0, 0, 0, 1];
const enter = (f: Folk, d: Doing) => void ((f.doing = d), (f.t = 0));

/** Off their feet: `v` m/s over the ground and `up`. */
export function bowlOver(f: Folk, v: Vec3, up: number, out: CrowdEvent[]): boolean {
  if (!f.on || f.sits || f.spared > 0 || f.doing === 'loose' || f.doing === 'ride') return false;
  if (f.doing === 'lie' || f.doing === 'rise') return false; // nobody is hit while they are down
  const { toy } = f;
  put(toy.dir, f.dir);
  toy.alt = f.alt + LIMP.half[1];
  put(toy.v, v);
  toy.up = up;
  stood(f.dir, f.face, toy.q);
  cross(f.dir, v, toy.spin);
  scale(toy.spin, 0.62);
  add(toy.spin, f.dir, 1.5 * (f.seed % 2 ? 1 : -1));
  Object.assign(toy, { awake: true, still: 0, hot: 0, afloat: false });
  enter(f, 'loose');
  out.push({ kind: 'tumble', folk: f, k: Math.min(1, (len(v) + up) / 18) });
  if (f.hat || f.cup) out.push({ kind: 'drop', folk: f, k: 0 });
  f.hat = f.cup = 0;
  return true;
}

/** Go `speed` m/s along `way` (unit), round walls and water. False: nowhere to go. */
function go(f: Folk, terrain: Terrain, way: Vec3, speed: number, turnRate: number, dt: number, backward = false): boolean {
  for (const a of [0, 0.8, -0.8, 1.5, -1.5]) {
    put(step, way);
    if (a) turn(step, f.dir, a);
    onward(f.dir, step, speed * dt + 0.35, next);
    if (wallAt(terrain, next, f.alt) || overWater(next)) continue;
    onward(f.dir, step, speed * dt, f.dir);
    f.stride += (speed * dt * Math.PI * 2) / (0.8 * f.h);
    put(f.v, step);
    scale(f.v, speed);
    faceTo(f.face, f.dir, lay(scale(step, backward ? -1 : 1), f.dir), turnRate * dt);
    return true;
  }
  zero(f.v);
  return false;
}
const settle = (f: Folk, terrain: Terrain, dt: number) => {
  const floor = floorOf(terrain.spansAt(f.dir), f.alt);
  f.alt += (floor - f.alt) * (1 - Math.exp(-14 * dt));
};

/** Who he could greet just now: the nearest, a little for being in front of him. */
export function greetable(folks: readonly Folk[], him: Him): Folk | null {
  let best: Folk | null = null, least: number = CROWD.greet;
  for (const f of folks) {
    if (!f.on || f.sits || f.off > CROWD.greet + 1 || him.alt > f.alt + 1.4 || (f.doing !== 'calm' && f.doing !== 'follow' && f.doing !== 'back')) continue;
    const front = f.off > 0.1 ? dot(from(him.dir, f.dir, to), him.heading) / f.off : 1, d = f.off - 0.8 * front;
    if (d < least) (least = d), (best = f);
  }
  return best;
}
const FIRST: readonly Greeting[] = ['pet', 'five', 'hug'];
/** The key, near `f`: the first time a hello, and after that they get on. */
export function greet(f: Folk, him: Him, out: CrowdEvent[]): Greeting {
  f.greeting = f.met > 0 ? 'mount' : FIRST[f.seed % 3];
  f.met++;
  from(him.dir, f.dir, to);
  f.side = f.greeting === 'five' ? -1 : angle(him.dir, him.heading, to) >= 0 ? 1 : -1; // a five is for his right paw
  enter(f, 'meet');
  out.push({ kind: 'greet', folk: f, k: 1 });
  return f.greeting;
}
/** Off his back, on their feet beside him. */
export function dismount(f: Folk, him: Him) {
  put(to, him.heading);
  turn(to, him.dir, Math.PI / 2);
  onward(him.dir, to, 1.3, f.dir);
  unit(lay(put(f.face, him.heading), f.dir));
  f.alt = him.alt;
  f.spared = 1.5;
  enter(f, 'follow');
}

/** Where someone stands to greet him: beside his neck, or before his paw. */
function stand(f: Folk, him: Him, out: Vec3) {
  const ahead = f.greeting === 'five' ? 1.35 : f.greeting === 'mount' ? 0 : 0.95, wide = f.greeting === 'five' ? 0.22 : 0.78;
  scale(put(to, him.heading), ahead);
  add(to, cross(him.dir, him.heading, step), wide * f.side);
  return onward(him.dir, to, 1, out);
}

/** One frame of everybody. `limp` steps a body through the air (toys.ts tumble). */
export function stepCrowd(folks: readonly Folk[], him: Him, shock: Shock, terrain: Terrain, seen: (d: Vec3) => boolean, limp: (t: Toy) => void, dt: number, out: CrowdEvent[]) {
  let fans = 0;
  for (const f of folks) if (f.on && f.doing === 'follow') fans++;
  for (const f of folks) {
    if (!f.on) continue;
    f.t += dt;
    f.spared -= dt;
    if (f.own && f.doing === 'calm') put(f.dir, f.home.dir), put(f.face, f.home.face), zero(f.v), (f.alt = 0);
    const d = (f.off = far(f.dir, him.dir));
    if (d > 70) {
      if (f.own) enter(f, 'calm');
      else f.on = false;
      f.hat = f.cup = 1;
      f.heed = 0;
      continue;
    }
    from(f.dir, him.dir, to);
    if (d > 0.01) unit(to);
    f.yaw = angle(f.dir, f.face, to);
    f.high = him.alt - f.alt;
    const notices = him.here && d < CROWD.sees + (him.speed > 9 ? 8 : 0);
    f.heed += ((notices ? 1 : 0) - f.heed) * (1 - Math.exp(-(3 + (f.seed % 4)) * dt));
    f.unseen = d > 12 && !seen(f.dir) ? f.unseen + dt : 0;

    // A roar or a hard landing, as it reaches them: close to, it has them over; further off, away they go.
    const upright = f.doing === 'calm' || f.doing === 'flee' || f.doing === 'follow' || f.doing === 'dust' || f.doing === 'fist' || f.doing === 'back';
    if (shock.age >= 0 && upright && !f.sits) {
      const st = toStreet(f.dir), sd = Math.hypot(loopGap(st.s, shock.s), st.offset - shock.o), t = passed(shock.age, sd, shock.reach);
      if (t > 0 && t - dt <= 0) {
        const k = shock.k * (1 - sd / shock.reach);
        if (sd < 3.5 + 5 * shock.k && k > 0.62) bowlOver(f, scale(put(next, to), -(3 + 7 * k)), 3.5 + 3.5 * k, out);
        else if (sd < 13 && f.temper !== 'bold') enter(f, 'flee');
      }
    }
    // Run into.
    if (upright && him.here && him.speed > CROWD.bowl && d < CROWD.near && Math.abs(f.high) < 1.2 && dot(him.heading, to) < 0.2) {
      scale(put(next, him.heading), 0.55 * him.speed);
      bowlOver(f, lay(add(next, to, -1.5), f.dir), 3.6 + 0.16 * him.speed, out);
    }

    switch (f.doing) {
      case 'calm': {
        if (f.own) break;
        // Those who gather: right up to him if they are bold, near enough to see if they are not.
        const near = f.temper === 'bold' ? 2.6 : f.temper === 'shy' ? 8 : 5;
        if (him.here && d < 32 && Math.abs(f.high) < 3) {
          if (d < near - 1 && him.speed > 1) go(f, terrain, scale(put(next, to), -1), CROWD.back, 6, dt, true);
          else if (d > near + 1.5) go(f, terrain, put(next, to), d > 9 || f.temper === 'bold' ? CROWD.walk * 1.8 : CROWD.walk, 5, dt);
          else zero(f.v), faceTo(f.face, f.dir, to, 4 * dt);
        } else if (!go(f, terrain, put(next, f.face), CROWD.walk, 2, dt)) turn(f.face, f.dir, 2.4 * dt);
        break;
      }
      case 'flee':
        if (!go(f, terrain, scale(put(next, to), -1), CROWD.run, 9, dt) || f.t > 2.2 || d > 15) enter(f, 'back');
        break;
      case 'follow':
        if (d > CROWD.lost || f.t > 26 || Math.abs(f.high) > 12) enter(f, 'back');
        else if (d > 2.7 + (f.seed % 3) * 0.7) go(f, terrain, put(next, to), clamp(1.2 + 1.1 * (d - 2.4), 1.2, CROWD.chase), 7, dt);
        else zero(f.v), faceTo(f.face, f.dir, to, 6 * dt);
        break;
      case 'meet': {
        stand(f, him, next);
        from(f.dir, next, step);
        const gap = len(step), by = Math.min(gap, 7 * dt);
        scale(step, 1 / (gap || 1));
        scale(put(f.v, step), gap > 0.05 ? 2 : 0);
        if (gap > 0.02) onward(f.dir, step, by, f.dir), (f.stride += by * 5);
        from(f.dir, him.dir, to);
        faceTo(f.face, f.dir, unit(lay(f.greeting === 'mount' ? put(to, him.heading) : to, f.dir)), 12 * dt);
        if (!him.here || d > 8) enter(f, 'back');
        else if (f.t > GREETS[f.greeting]) enter(f, f.greeting === 'mount' ? 'ride' : fans < 5 ? 'follow' : 'back'), out.push({ kind: 'cheer', folk: f, k: 0.5 });
        break;
      }
      case 'ride':
        put(f.dir, him.dir);
        unit(lay(put(f.face, him.heading), f.dir));
        scale(put(f.v, him.heading), him.speed);
        f.alt = him.alt;
        if (!him.here) dismount(f, him);
        break;
      case 'loose': {
        const { toy } = f;
        limp(toy);
        put(f.dir, toy.dir);
        unit(lay(f.face, f.dir));
        if (!toy.awake || (f.t > 0.6 && len(toy.v) < 0.9 && Math.abs(toy.up) < 0.8 && toy.alt < 3) || f.t > 6) (toy.awake = false), enter(f, 'lie');
        break;
      }
      case 'lie':
        f.alt = floorOf(terrain.spansAt(f.dir), Math.max(0, f.toy.alt - 0.2));
        if (f.t > CROWD.lie + 0.12 * (f.seed % 5)) {
          enter(f, 'rise');
          faceTo(f.face, f.dir, to, 9);
          out.push({ kind: 'up', folk: f, k: 0.3 });
        }
        break;
      case 'rise':
        stood(f.dir, f.face, q);
        ease(f.toy.q, q, 1 - Math.exp(-(2 + 9 * (f.t / CROWD.rise)) * dt));
        if (f.t > CROWD.rise) enter(f, 'dust');
        break;
      case 'dust':
        zero(f.v);
        f.spared = 0.5;
        if (f.t > CROWD.dust) enter(f, d < 24 && him.here && f.temper !== 'bold' ? 'fist' : 'back');
        break;
      case 'fist':
        faceTo(f.face, f.dir, to, 8 * dt);
        if (f.t > CROWD.fist) enter(f, 'back');
        break;
      case 'back': {
        if (!f.own) {
          enter(f, 'calm');
          break;
        }
        // Back to their own morning, wherever it has got to.
        from(f.dir, f.home.dir, to);
        const gap = len(to);
        if (gap < 0.3 || (f.unseen > 0.3 && !seen(f.home.dir))) enter(f, 'calm'), (f.hat = f.cup = 1);
        else if (!go(f, terrain, scale(put(next, to), 1 / gap), clamp(gap, 1.7, 3.6), 7, dt) || f.t > 14) onward(f.dir, scale(to, 1 / gap), 2.4 * dt, f.dir); // through it, if need be
        break;
      }
    }
    if (f.doing !== 'loose' && f.doing !== 'lie' && f.doing !== 'ride') settle(f, terrain, dt);
    if (!f.own && f.unseen > 2) f.hat = f.cup = 1;
  }
}

/** Open ground, with room round it. */
export function clearAt(terrain: Terrain, dir: Vec3): boolean {
  if (overWater(dir) || wallAt(terrain, dir, 0)) return false;
  for (const s of terrain.spansAt(dir, 0.8)) if (s.top > 0.5 && s.bottom < 4) return false;
  return true;
}
/** Bring somebody in at a spot. */
export function bring(f: Folk, dir: Vec3, face: Vec3) {
  put(f.dir, dir);
  unit(lay(put(f.face, face), f.dir));
  zero(f.v);
  Object.assign(f, { on: true, doing: 'calm', t: 0, alt: 0, met: 0, hat: 1, cup: 1, heed: 0, unseen: 0, off: 0, spared: 0 });
}
