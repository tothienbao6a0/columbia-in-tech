/*
 * The lion's body in the vertical: it steps up anything lower than a stair,
 * climbs any wall it is pushing into until it can step onto the top, falls
 * off edges, and jumps. Pure: the host asks terrain.ts what stands where and
 * hands the answers in.
 */
import { TERRAIN, type Terrain, type Span } from './terrain';
import { R, norm, type Vec3 } from './world';

export const BODY = {
  /** Anything this much higher than the paws is a step, walked up without a thought. */
  step: 0.55,
  /** The lion's height: a part whose underside is above this clears it (arches, awnings). */
  height: 1.3,
  gravity: 24,
  /** How high a jump reaches, metres. */
  jump: 3.2,
  /** Climbing speed up a wall, metres per second. */
  climb: 3.6,
  /** Seconds of crouch before a jump leaves the ground. */
  crouch: 0.1,
} as const;

export const jumpSpeed = () => Math.sqrt(2 * BODY.gravity * BODY.jump);

export type Body = {
  /** Height of the paws above the ground, metres. */
  alt: number;
  /** Vertical speed, m/s. */
  vAlt: number;
  airborne: boolean;
  /** 0–1: how far into a climb pose (eased in and out). */
  climbing: number;
  /** Seconds since take-off, or −1 on the ground. */
  air: number;
};

export const createBody = (): Body => ({ alt: 0, vAlt: 0, airborne: false, climbing: 0, air: -1 });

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

/**
 * One step. `floor` is under the paws now, `wallAhead` the top of whatever the lion is pressed against (or
 * null), `pushing` whether the player is walking into it, `jump` whether a jump starts this step.
 */
export function stepBody(b: Body, floor: number, wallAhead: number | null, pushing: boolean, jump: boolean, dt: number): Body {
  const climbing = pushing && wallAhead !== null && wallAhead > b.alt;
  b.climbing += ((climbing ? 1 : 0) - b.climbing) * Math.min(1, dt * 10);
  if (climbing) {
    // Up the wall, to just over its top: then the next step forward lands on it.
    b.alt = Math.min(wallAhead + 0.05, b.alt + BODY.climb * dt);
    b.vAlt = 0;
    b.airborne = false;
    b.air = -1;
    return b;
  }
  if (jump && !b.airborne) {
    b.vAlt = jumpSpeed();
    b.airborne = true;
    b.air = 0;
  }
  if (b.airborne || b.alt > floor + 1e-3) {
    b.airborne = true;
    b.air = b.air < 0 ? 0 : b.air + dt;
    b.vAlt -= BODY.gravity * dt;
    b.alt += b.vAlt * dt;
    if (b.alt <= floor) {
      b.alt = floor;
      b.vAlt = 0;
      b.airborne = false;
      b.air = -1;
    }
  } else if (floor > b.alt) {
    // Up a step: quick, not a snap.
    b.alt += (floor - b.alt) * Math.min(1, dt * 18);
    if (floor - b.alt < 0.01) b.alt = floor;
  }
  return b;
}

/** The rig's jump phase (lion-motion: crouch 0–0.15, air 0.15–0.85, landing to 1) for a body in the air. */
export function airPhase(b: Body): number {
  if (!b.airborne || b.air < 0) return -1;
  const v0 = jumpSpeed();
  const t = Math.min(1, Math.max(0, (v0 - b.vAlt) / (2 * v0)));
  return 0.15 + 0.7 * t;
}

/**
 * How far ahead of its centre the lion feels for a wall, metres. Several distances: a thin balustrade
 * that stops a step can lie entirely between two of them (one probe at 0.9 m walked past one and stuck).
 */
export const FEEL_AHEAD = [0.25, 0.5, 0.9] as const;

/**
 * One step of the body in the real world: read the floor under the lion and the wall ahead from the
 * terrain, then move. With `climbable` false (the autopilot on the street) it stays on the ground.
 */
export function stepInWorld(b: Body, terrain: Terrain, pos: Vec3, heading: Vec3, climbable: boolean, pushing: boolean, launch: boolean, dt: number): Body {
  const floor = climbable ? floorOf(terrain.spansAt(pos), b.alt) : 0;
  let wall: number | null = null;
  if (climbable)
    for (const d of FEEL_AHEAD) {
      const w = wallOf(terrain.spansAt(norm([0, 1, 2].map((k) => pos[k] * R + heading[k] * d) as Vec3), TERRAIN.wallMargin), b.alt);
      if (w !== null && (wall === null || w > wall)) wall = w;
    }
  return stepBody(b, floor, wall, pushing, launch, dt);
}

/** What stops the lion at `p` for a body at `alt`: a wall it cannot step over. */
export const wallAt = (terrain: Terrain, p: Vec3, alt: number) => wallOf(terrain.spansAt(p, TERRAIN.wallMargin), alt) !== null;
