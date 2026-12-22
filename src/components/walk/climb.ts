/*
 * The lion's body in the vertical: what is under its paws, what stands in
 * front of it, and everything it does about it. It walks up stairs, vaults
 * what is no higher than a car, runs up any wall it meets on the momentum it
 * brought and hauls itself on from there, bursts over the top, runs along a
 * wall it brushes in mid-leap, kicks off one, and pounces: a long flat leap
 * that chains into a longer one if the next is timed on the landing. Pure:
 * the host asks terrain.ts what stands where and hands the answers in.
 */
import { TERRAIN, type Terrain, type Span } from './terrain';
import { R, norm, type Vec3 } from './world';

export const BODY = {
  /** Anything this much higher than the paws is a step, walked up without a thought. */
  step: 0.55,
  /** The lion's height: a part whose underside is above this clears it (arches, awnings). */
  height: 1.3,
  /** Gravity, m/s²: rising with the key held, rising with it let go (a short hop), and coming down. */
  rise: 23,
  cut: 52,
  fall: 31,
  /** Take-off speed of the first, second and third pounce of a chain, m/s; the third is as high as they get. */
  pounce: [10.2, 11.3, 12.5],
  /** What each adds to its speed over the ground, m/s. */
  lunge: [1.2, 3.5, 4.5],
  /** Seconds after a landing in which the next pounce chains. */
  chain: 0.32,
  /** Seconds a press waits for the ground, and seconds after running off an edge in which it still counts as on it. */
  buffer: 0.16,
  coyote: 0.13,
  /** Seconds of crouch before a leap leaves the ground: enough to see, not enough to feel. */
  crouch: 0.05,
  /** Vaulting: over this speed it hops anything up to this high, looking this many seconds ahead, clearing it by `over`. */
  vaultFrom: 4.5,
  vaultMax: 1.95,
  vaultAhead: 0.17,
  over: 0.4,
  /** Up a wall: the least it climbs at, how much of its run it takes up with it, how fast that bleeds off. */
  climb: 5.2,
  carry: 0.95,
  bleed: 11,
  /** Off the top of one: up and on. */
  crestUp: 5.5,
  crestOn: 8,
  /** Along a wall in mid-leap: from this speed, for this long, falling this much slower. */
  wallFrom: 7,
  wallTime: 1.2,
  wallFall: 5,
  /** Kicking off a wall: up, and away from it. */
  kickUp: 10,
  kickOff: 7,
  /** Off the roof of a car. */
  bounce: 8.6,
  bounceHeld: 13,
} as const;

/** The height a take-off speed reaches with the key held, metres. */
export const leapHeight = (v: number) => (v * v) / (2 * BODY.rise);

export type Body = {
  /** Height of the paws above the ground, metres. */
  alt: number;
  /** Vertical speed, m/s. */
  vAlt: number;
  airborne: boolean;
  /** Seconds off the ground, or −1 on it; and the speed it left at. */
  air: number;
  off: number;
  /** Seconds since it last stood on something (0 while it does), and since it last landed. */
  grounded: number;
  landed: number;
  /** Seconds left in which a press still counts. */
  wish: number;
  /** Seconds into the crouch of a leap, or −1. */
  coil: number;
  /** Leaps chained so far: 0 none, then 1, 2, 3. */
  chain: number;
  /** 0–1: how far into a climb pose (eased in and out), the speed up the wall, and whether it is on one now. */
  climbing: number;
  vClimb: number;
  onWall: boolean;
  /** The wall it runs along: −1 on its left, 1 on its right, 0 none; for how long; and the lean of it, eased, −1..1. */
  side: number;
  sideFor: number;
  sideLean: number;
};

export const createBody = (): Body => ({
  alt: 0, vAlt: 0, airborne: false, air: -1, off: 0, grounded: 0, landed: 9, wish: 0, coil: -1, chain: 0,
  climbing: 0, vClimb: 0, onWall: false, side: 0, sideFor: 0, sideLean: 0,
});

/** What happened this step, for the run (its speeds), the game, the dust and the sound. */
export type Beat =
  | { kind: 'pounce'; chain: number }
  | { kind: 'vault' }
  | { kind: 'land'; speed: number }
  | { kind: 'wall' }
  | { kind: 'crest' }
  | { kind: 'kick'; side: number }
  | { kind: 'wallrun'; side: number }
  | { kind: 'bounce' };

/** What the paws have round them this step. */
export type Around = {
  /** The highest thing to stand on under it. */
  floor: number;
  /** The top of what it is pressed against, or null. */
  wall: number | null;
  /** The top of the first thing in its path a vault's reach ahead, or null. */
  ahead: number | null;
  /** A wall close beside it in the air: −1 left, 1 right, 0 none. */
  beside: number;
  /** Is what is under it sprung: the roof of a car? */
  sprung: boolean;
};

export type BodyInput = {
  /** Forward is held; and it is square enough on to what is ahead to go up it. */
  onward: boolean;
  pushing: boolean;
  /** Speed over the ground, m/s. */
  speed: number;
  /** The leap key went down this step; and is down. */
  press: boolean;
  held: boolean;
};

/** The highest surface the paws can stand on at `alt`: the ground, or a top within a step. */
export function floorOf(spans: readonly Span[], alt: number): number {
  let floor = 0;
  for (const s of spans) if (s.top <= alt + BODY.step && s.top > floor) floor = s.top;
  return floor;
}

/** Is something in the way of a body standing at `alt` (taller than a step, and not overhead)? */
export function wallOf(spans: readonly Span[], alt: number): number | null {
  let wall: number | null = null;
  for (const s of spans) if (s.bottom < alt + BODY.height && s.top > alt + BODY.step && (wall === null || s.top > wall)) wall = s.top;
  return wall;
}

/** The take-off speed that clears something `rise` metres up. */
export const vaultSpeed = (rise: number) => Math.sqrt(2 * BODY.rise * (Math.max(0, rise) + BODY.over));

function leave(b: Body, v: number) {
  b.vAlt = b.off = v;
  b.airborne = true;
  b.air = 0;
  b.coil = -1;
  b.wish = 0;
  b.grounded = BODY.coyote; // no second leap from the same ground
  b.side = b.sideFor = 0;
}

/** One step; what happened is pushed onto `out`. */
export function stepBody(b: Body, at: Around, i: BodyInput, dt: number, out: Beat[]): Body {
  b.wish = i.press ? BODY.buffer : Math.max(0, b.wish - dt);
  b.landed += dt;

  // ── Up a wall ──
  const climbing = i.pushing && at.wall !== null && at.wall > b.alt && b.coil < 0;
  if (climbing) {
    if (!b.onWall) {
      b.onWall = true;
      b.vClimb = Math.max(BODY.climb, i.speed * BODY.carry, b.airborne ? b.vAlt : 0);
      out.push({ kind: 'wall' });
    }
    b.climbing += (1 - b.climbing) * Math.min(1, dt * 16);
    if (b.wish > 0 && b.alt > 0.8) {
      // Off it, and away.
      b.onWall = false;
      b.chain = 0;
      leave(b, BODY.kickUp);
      out.push({ kind: 'kick', side: 0 });
      return b;
    }
    b.vClimb = Math.max(BODY.climb, b.vClimb - BODY.bleed * dt);
    b.alt = Math.min(at.wall! + 0.05, b.alt + b.vClimb * dt);
    b.vAlt = 0;
    b.airborne = false;
    b.air = -1;
    b.grounded = 0;
    b.side = b.sideFor = 0;
    // Nearly there: spring over the edge rather than crawl onto it.
    if (b.alt > at.wall! - BODY.step) {
      b.onWall = false;
      leave(b, Math.max(BODY.crestUp, vaultSpeed(at.wall! - b.alt)));
      out.push({ kind: 'crest' });
    }
    return b;
  }
  if (b.onWall) {
    // The wall ended or the push did: it drops from where it is, or stands on what it reached.
    b.onWall = false;
    b.vAlt = 0;
  }
  b.climbing += (0 - b.climbing) * Math.min(1, dt * 10);
  if (b.climbing < 0.004) b.climbing = 0;

  // ── Leaping ──
  const footing = !b.airborne || b.grounded < BODY.coyote;
  if (b.wish > 0 && b.coil < 0 && footing) b.coil = 0;
  if (b.coil >= 0) {
    b.coil += dt;
    if (b.coil >= BODY.crouch) {
      b.chain = b.landed <= BODY.chain + BODY.crouch ? Math.min(3, b.chain + 1) : 1;
      leave(b, BODY.pounce[b.chain - 1]);
      out.push({ kind: 'pounce', chain: b.chain });
    }
  } else if (!b.airborne && i.onward && i.speed > BODY.vaultFrom && at.ahead !== null) {
    const rise = at.ahead - b.alt;
    if (rise > BODY.step && rise <= BODY.vaultMax) {
      leave(b, vaultSpeed(rise));
      out.push({ kind: 'vault' });
    }
  }

  // ── Off the ground ──
  if (b.airborne || b.alt > at.floor + 1e-3) {
    if (!b.airborne) {
      b.airborne = true;
      b.air = 0;
      b.off = 0;
      b.vAlt = Math.min(0, b.vAlt);
    } else b.air += dt;
    b.grounded += dt;

    // A wall brushed in passing: run along it.
    const along = at.beside !== 0 && i.speed > BODY.wallFrom && b.sideFor < BODY.wallTime && b.alt > 0.9;
    if (along && !b.side && b.vAlt < 6) {
      b.side = at.beside;
      b.vAlt = Math.max(b.vAlt, 2.4);
      out.push({ kind: 'wallrun', side: b.side });
    }
    if (b.side && (!along || at.beside !== b.side)) b.side = 0;
    if (b.side) {
      b.sideFor += dt;
      if (i.press) {
        const side = b.side;
        leave(b, BODY.kickUp);
        out.push({ kind: 'kick', side });
      }
    }

    b.vAlt -= (b.side ? BODY.wallFall : b.vAlt > 0 ? (i.held || b.off < BODY.pounce[0] - 0.1 ? BODY.rise : BODY.cut) : BODY.fall) * dt;
    b.alt += b.vAlt * dt;
    if (b.alt <= at.floor && b.vAlt <= 0) {
      const speed = -b.vAlt;
      b.alt = at.floor;
      b.landed = 0;
      b.side = b.sideFor = 0;
      out.push({ kind: 'land', speed });
      if (at.sprung) {
        leave(b, i.held || b.wish > 0 ? BODY.bounceHeld : BODY.bounce);
        out.push({ kind: 'bounce' });
      } else {
        b.vAlt = 0;
        b.airborne = false;
        b.air = -1;
        b.grounded = 0;
      }
    }
  } else {
    b.grounded = 0;
    if (b.landed > BODY.chain + BODY.crouch) b.chain = 0;
    if (at.floor > b.alt) {
      // Up a step: quick, not a snap.
      b.alt += (at.floor - b.alt) * Math.min(1, dt * 22);
      if (at.floor - b.alt < 0.01) b.alt = at.floor;
    }
  }
  b.sideLean += (b.side - b.sideLean) * Math.min(1, dt * 14);
  return b;
}

/** How far through its leap a body is, 0 leaving the ground to 1 landing, by its vertical speed; −1 with its paws on something. */
export function leapPhase(b: Body): number {
  if (!b.airborne || b.air < 0 || b.side) return -1;
  // Up: the first half. Down: the second, by how fast it is falling against how fast it set off.
  const v0 = Math.max(b.off, 5);
  if (b.vAlt >= 0) return 0.5 * (1 - Math.min(1, b.vAlt / v0));
  return 0.5 + 0.5 * Math.min(1, -b.vAlt / (v0 * 1.1));
}

/** How big a leap it is, 0..1, by the speed it left at. */
export const leapPower = (b: Body) => Math.min(1, Math.max(0, (b.off - 4) / 7));

/**
 * How far ahead of its centre the lion feels for a wall, metres. Several distances: a thin balustrade
 * that stops a step can lie entirely between two of them (one probe at 0.9 m walked past one and stuck).
 */
export const FEEL_AHEAD = [0.25, 0.5, 0.9] as const;
/** And to each side, for a wall to run along. */
const FEEL_BESIDE = 1;

const spot: Vec3 = [0, 0, 0];
/** The unit direction `ahead` metres on from `pos` and `right` metres to the right. */
function near(pos: Vec3, heading: Vec3, ahead: number, right: number): Vec3 {
  const rx = heading[1] * pos[2] - heading[2] * pos[1], ry = heading[2] * pos[0] - heading[0] * pos[2], rz = heading[0] * pos[1] - heading[1] * pos[0];
  spot[0] = pos[0] * R + heading[0] * ahead + rx * right;
  spot[1] = pos[1] * R + heading[1] * ahead + ry * right;
  spot[2] = pos[2] * R + heading[2] * ahead + rz * right;
  return norm(spot);
}

const around: Around = { floor: 0, wall: null, ahead: null, beside: 0, sprung: false };

/** What a body has round it in the real world. With `climbable` false (the autopilot on the street) there is only the ground. */
export function lookRound(b: Body, terrain: Terrain, pos: Vec3, heading: Vec3, climbable: boolean, i: BodyInput, sprung?: (p: Vec3, alt: number) => boolean): Around {
  around.floor = 0;
  around.wall = around.ahead = null;
  around.beside = 0;
  around.sprung = false;
  if (!climbable) return around;
  around.floor = floorOf(terrain.spansAt(pos), b.alt);
  let first: number | null = null;
  if (i.onward)
    for (const d of FEEL_AHEAD) {
      const w = wallOf(terrain.spansAt(near(pos, heading, d, 0), TERRAIN.wallMargin), b.alt);
      if (w === null) continue;
      first ??= w;
      if (i.pushing && (around.wall === null || w > around.wall)) around.wall = w;
    }
  if (i.onward && !b.airborne && !b.onWall && i.speed > BODY.vaultFrom) {
    // Everything between here and as far on as a vault needs: the first thing met decides.
    around.ahead = first;
    const reach = FEEL_AHEAD[2] + i.speed * BODY.vaultAhead;
    for (let d = FEEL_AHEAD[2] + 0.5; around.ahead === null && d <= reach; d += 0.6) around.ahead = wallOf(terrain.spansAt(near(pos, heading, d, 0), TERRAIN.wallMargin), b.alt);
  }
  if (b.airborne && i.speed > BODY.wallFrom && b.alt > 0.9) {
    const tall = (side: number) => {
      const w = wallOf(terrain.spansAt(near(pos, heading, 0.2, side * FEEL_BESIDE), TERRAIN.wallMargin), b.alt);
      return w !== null && w > b.alt + BODY.height; // not the top of a fence
    };
    around.beside = b.side ? (tall(b.side) ? b.side : 0) : tall(-1) ? -1 : tall(1) ? 1 : 0;
  }
  if (b.airborne && b.vAlt < 0 && sprung) around.sprung = around.floor > 0.3 && sprung(pos, around.floor);
  return around;
}

/** One step of the body in the real world: look round, then move. */
export const stepInWorld = (b: Body, terrain: Terrain, pos: Vec3, heading: Vec3, climbable: boolean, i: BodyInput, dt: number, out: Beat[], sprung?: (p: Vec3, alt: number) => boolean): Body =>
  stepBody(b, lookRound(b, terrain, pos, heading, climbable, i, sprung), i, dt, out);

/** What stops the lion at `p` for a body at `alt`: a wall it cannot step over. */
export const wallAt = (terrain: Terrain, p: Vec3, alt: number) => wallOf(terrain.spansAt(p, TERRAIN.wallMargin), alt) !== null;
