/**
 * The lion's motion, as pure maths: which paw is down when, where each one
 * goes, how a three-bone leg reaches it, how the spine flexes over the gait,
 * how springs trail behind it, what shape it makes in the air. `lion.ts` only
 * wires these to meshes. Nothing here allocates per call: results go into
 * caller-owned `out` buffers, springs are small mutable records.
 *
 * Units are the lion's own (the host scales the group by LION_SCALE, so one
 * unit is 1.6 m). Frames: y up, z forward, ground at y = 0. Angles use
 * three's rotation.x sign: + swings a hanging limb back and dips a nose.
 * Leg order everywhere: front-left, front-right, hind-left, hind-right
 * (+x is the lion's left).
 */
const TAU = Math.PI * 2;

/** The lion group is drawn this much larger than its own units. */
export const LION_SCALE = 1.6;

export const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);
/** Hermite ease of x between e0 and e1, 0..1. NaN reads as 0. */
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1) || 0;
  return t * t * (3 - 2 * t);
};
export const frac = (x: number) => x - Math.floor(x);
const finite = (x: number, fallback = 0) => (Number.isFinite(x) ? x : fallback);

/** A value keyed over 0..1, [at, value] in order, eased between keys and held past the ends. */
export function track(keys: readonly (readonly [number, number])[], u: number): number {
  if (!(u > keys[0][0])) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [a, va] = keys[i - 1], [b, vb] = keys[i];
    if (u <= b) return va + (vb - va) * smoothstep(a, b, u);
  }
  return keys[keys.length - 1][1];
}

// ── Gaits ────────────────────────────────────────────────────────────

/**
 * Leg bones, lion units, top down. A cat walks on its toes: the foreleg's
 * joints are the shoulder, an elbow that points back and a wrist just above
 * the paw; the hind leg's are the hip, a knee that points forward and a hock
 * held high behind, with the long metatarsus (`foot`) down to the paw.
 * `bend` is the side the middle joint folds to (+ forward); `lean` the angle
 * of the foot bone from upright under a square stance (− = its top behind
 * the paw); `pad` the paw's centre above the ground.
 */
export type LegBones = { upper: number; lower: number; foot: number; bend: 1 | -1; lean: number; pad: number };
export const LEGS: { front: LegBones; hind: LegBones } = {
  front: { upper: 0.18, lower: 0.225, foot: 0.075, bend: -1, lean: 0.06, pad: 0.032 },
  hind: { upper: 0.2, lower: 0.215, foot: 0.15, bend: 1, lean: -0.42, pad: 0.03 },
};

/**
 * A gait: when each paw touches down (fraction of the cycle), the fraction
 * of the cycle a paw is on the ground (duty), how far it sweeps back while
 * down (lion units), how high it lifts on the way forward, and how low the
 * body rides. Stride length per cycle is sweep / duty, so a planted paw moves
 * back at exactly ground speed.
 */
export type Gait = { offsets: readonly [number, number, number, number]; duty: number; sweep: number; lift: number; crouch: number };

export const GAITS = {
  /** The stalk: a four-beat lateral walk, LH, LF, RH, RF, three paws down most of the time, long and low. */
  walk: { offsets: [0.25, 0.75, 0, 0.5], duty: 0.64, sweep: 0.42, lift: 0.06, crouch: 0.035 },
  /** Trot: diagonal pairs (LF+RH, RF+LH) together, a short float between. */
  trot: { offsets: [0.5, 1, 0, 0.5], duty: 0.42, sweep: 0.44, lift: 0.1, crouch: 0.035 },
  /** Rotary gallop: LH, RH, RF, LF, with an extended float after the hinds and a gathered one after the fores. */
  gallop: { offsets: [0.58, 0.48, 0, 0.1], duty: 0.26, sweep: 0.52, lift: 0.15, crouch: 0.07 },
} as const satisfies Record<string, Gait>;

/** Ground speeds (m/s) over which the stalk becomes a trot, and the trot a gallop. */
export const GAIT_AT = { trot: [1.9, 3.2], gallop: [5.2, 7] } as const;
/** Bounds per second at a gallop: past it, each bound flies further instead of the legs spinning faster. */
export const GALLOP_CADENCE = 3;

/** How much of each gait (walk, trot, gallop) to use at `speed` m/s; sums to 1. */
export function gaitWeights(speed: number, out: Float64Array): Float64Array {
  const s = Math.abs(finite(speed));
  const trot = smoothstep(GAIT_AT.trot[0], GAIT_AT.trot[1], s);
  const gallop = smoothstep(GAIT_AT.gallop[0], GAIT_AT.gallop[1], s);
  out[0] = 1 - trot;
  out[1] = trot - gallop;
  out[2] = gallop;
  return out;
}

export type GaitBlend = { offsets: Float64Array; duty: number; sweep: number; lift: number; crouch: number; strideLength: number };

export const createGaitBlend = (): GaitBlend => ({ offsets: new Float64Array(4), duty: 0.64, sweep: 0.42, lift: 0.06, crouch: 0, strideLength: 0.65 });

/**
 * Blend the gaits' parameters by weight (not their poses, so the feet stay
 * coherent through a transition). The gallop's duty follows ground speed
 * (lion units/s) to hold GALLOP_CADENCE.
 */
export function blendGait(w: Float64Array, groundSpeed: number, out: GaitBlend): GaitBlend {
  const { walk, trot, gallop } = GAITS;
  const v = Math.abs(finite(groundSpeed));
  const gDuty = clamp((gallop.sweep * GALLOP_CADENCE) / Math.max(v, 1e-3), 0.13, 0.34);
  const a = w[0], b = w[1], c = w[2];
  for (let i = 0; i < 4; i++) out.offsets[i] = a * walk.offsets[i] + b * trot.offsets[i] + c * gallop.offsets[i];
  out.duty = a * walk.duty + b * trot.duty + c * gDuty;
  out.sweep = a * walk.sweep + b * trot.sweep + c * gallop.sweep;
  out.lift = a * walk.lift + b * trot.lift + c * gallop.lift;
  out.crouch = a * walk.crouch + b * trot.crouch + c * gallop.crouch;
  out.strideLength = out.sweep / out.duty;
  return out;
}

/**
 * Where a paw is at `phase` (cycles; 0 = touch-down): out[0] how far along
 * its sweep, +0.5 at touch-down to −0.5 at lift-off (the caller lays the
 * sweep along the way the ground goes past that leg); out[1] height above
 * the ground; out[2] how far the foot folds (radians: heel up over the toes
 * as it pushes off, then the paw flicked back under as it swings, a forepaw
 * hardest); out[3] 1 while on the ground. In stance the paw goes back
 * linearly: it is planted, and the body passes over it.
 */
export function pawPath(phase: number, duty: number, lift: number, front: boolean, out: Float64Array): Float64Array {
  const p = frac(finite(phase));
  const d = clamp(finite(duty, 0.5), 0.05, 0.95);
  if (p < d) {
    const u = p / d;
    out[0] = 0.5 - u;
    out[1] = 0;
    out[2] = 0.45 * smoothstep(0.6, 1, u);
    out[3] = 1;
  } else {
    const u = (p - d) / (1 - d);
    // Carries on back a moment as it leaves the ground, swings through fast, and reaches a little past before it comes down.
    const s = u * u * (3 - 2 * u);
    out[0] = -0.5 + s + 0.16 * Math.sin(TAU * u) * (u < 0.5 ? -0.7 : -0.6);
    out[1] = lift * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 1.2);
    out[2] = 0.45 * (1 - u) * (1 - u) + (front ? 1.35 : 0.8) * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 1.3);
    out[3] = 0;
  }
  return out;
}

// ── Legs ─────────────────────────────────────────────────────────────

/** How the trunk is held: the body's lift, pitch, roll and yaw about the ground, and a spine segment's own pitch and yaw about `pivotY`. */
export type Frame = { y: number; pitch: number; roll: number; yaw: number; pivotY: number; segPitch: number; segYaw: number };

/**
 * A point of the ground frame, seen from a spine segment of the body: the
 * inverse of body (yaw, pitch, roll about the ground under it, lifted `y`)
 * then segment (yaw, pitch about the pivot). Writes x, y, z.
 */
export function toSegment(x: number, y: number, z: number, f: Frame, out: Float64Array): Float64Array {
  // Undo the body: Ry(yaw) · Rx(pitch) · Rz(roll).
  y -= f.y;
  let c = Math.cos(f.yaw), s = Math.sin(f.yaw), t = x * c - z * s;
  z = x * s + z * c;
  x = t;
  c = Math.cos(f.pitch); s = Math.sin(f.pitch);
  t = y * c + z * s;
  z = -y * s + z * c;
  y = t;
  c = Math.cos(f.roll); s = Math.sin(f.roll);
  t = x * c + y * s;
  y = -x * s + y * c;
  x = t;
  // Undo the segment: Ry(segYaw) · Rx(segPitch) about the pivot.
  y -= f.pivotY;
  c = Math.cos(f.segYaw); s = Math.sin(f.segYaw);
  t = x * c - z * s;
  z = x * s + z * c;
  x = t;
  c = Math.cos(f.segPitch); s = Math.sin(f.segPitch);
  out[0] = x;
  out[1] = y * c + z * s;
  out[2] = -y * s + z * c;
  return out;
}

/**
 * Two-bone reach: hip and knee angles that put the end at (dz, dy) from the
 * hip (dy < 0 is below). `bend` +1 puts the joint in front of the line from
 * hip to end, −1 behind it. Out of reach it points straight at the target;
 * always finite. Writes out[0] hip, out[1] knee.
 */
export function twoBone(dz: number, dy: number, l1: number, l2: number, bend: number, out: Float64Array): Float64Array {
  const z = finite(dz), y = finite(dy, -(l1 + l2));
  const len = Math.hypot(z, y);
  const aim = len > 1e-9 ? Math.atan2(-z, -y) : 0;
  const r = clamp(len, Math.abs(l1 - l2) + 1e-6, l1 + l2 - 1e-6);
  const atHip = Math.acos(clamp((l1 * l1 + r * r - l2 * l2) / (2 * l1 * r), -1, 1));
  const atKnee = Math.acos(clamp((l1 * l1 + l2 * l2 - r * r) / (2 * l1 * l2), -1, 1));
  const s = bend < 0 ? -1 : 1;
  out[0] = aim - s * atHip;
  out[1] = s * (Math.PI - atKnee);
  return out;
}

/** Furthest the foot bone tips to help a leg reach (radians). */
const TIP = 1.2;

/**
 * The whole leg, solved in its hip's frame: `dx, dy, dz` from the hip to
 * where the paw's centre goes, `fold` the foot's extra lean (pawPath).
 * Writes the splay of the leg's plane out sideways (about z), then the hip,
 * knee and ankle angles (about x), and the paw's, which keeps it at `flat`.
 * The foot leans with the leg, so a leg trailing behind stands on its toes;
 * a paw too far to reach has the foot tip toward it.
 */
export function solveLeg(dx: number, dy: number, dz: number, leg: LegBones, fold: number, flat: number, out: Float64Array): Float64Array {
  const splay = Math.atan2(finite(dx), Math.max(1e-3, -finite(dy, -0.4)));
  const down = -Math.hypot(finite(dx), finite(dy, -0.4)) * (dy > 0 ? -1 : 1);
  const z = finite(dz);
  const line = Math.atan2(-z, -Math.min(down, -0.05)); // + when the paw is behind the hip
  let foot = leg.lean + 0.55 * line + finite(fold);
  const far = leg.upper + leg.lower - 0.004;
  // The ankle stands off the paw by the foot bone; if the hip cannot reach it, tip the foot toward the hip.
  const reach = (a: number) => Math.hypot(z + leg.foot * Math.sin(a), down + leg.foot * Math.cos(a));
  if (reach(foot) > far) {
    const lo = foot;
    let best = foot, d = reach(foot);
    for (let i = 1; i <= 8; i++) {
      const a = lo + clamp(line - lo, -TIP, TIP) * (i / 8), r = reach(a);
      if (r < d) (d = r), (best = a);
      if (r <= far) break;
    }
    foot = best;
  }
  twoBone(z + leg.foot * Math.sin(foot), down + leg.foot * Math.cos(foot), leg.upper, leg.lower, leg.bend, out);
  const hip = out[0], knee = out[1];
  out[0] = splay;
  out[1] = hip;
  out[2] = knee;
  out[3] = foot - hip - knee;
  out[4] = flat - foot;
  return out;
}

/** Forward kinematics of solveLeg, for checking: the paw's centre from the hip (x, y, z). */
export function pawFrom(angles: ArrayLike<number>, leg: LegBones, out: Float64Array): Float64Array {
  const a = angles[1], b = a + angles[2], c = b + angles[3];
  const down = leg.upper * Math.cos(a) + leg.lower * Math.cos(b) + leg.foot * Math.cos(c);
  out[0] = down * Math.sin(angles[0]);
  out[1] = -down * Math.cos(angles[0]);
  out[2] = -leg.upper * Math.sin(a) - leg.lower * Math.sin(b) - leg.foot * Math.sin(c);
  return out;
}

/**
 * How fast the ground goes past a spot `z` ahead of the lion's middle, in the
 * lion's own frame (x left, z forward), when it runs at `pace`, slides
 * sideways at `slip` (+ right) and turns at `turn` (rad/s, + right): the way
 * a planted paw there has to travel. Same units for pace, slip and turn·z.
 */
export function groundPast(pace: number, slip: number, turn: number, z: number, out: Float64Array): Float64Array {
  out[0] = slip + turn * z;
  out[1] = -pace;
  return out;
}

// ── Body over the gait ───────────────────────────────────────────────

export type BodyPose = { y: number; pitch: number; flex: number; roll: number; sway: number; nod: number; tailLift: number; tailSway: number; blade: number };

export const createBodyPose = (): BodyPose => ({ y: 0, pitch: 0, flex: 0, roll: 0, sway: 0, nod: 0, tailLift: 0, tailSway: 0, blade: 0 });

/** Where in the gallop's cycle the legs are gathered under it (the spine arched), and stretched out (half a cycle on). */
export const GATHERED = 0.91;

/**
 * How the body rides each gait at cycle phase `cycle`, blended by gait
 * weights. y: rise (+) and fall about its mean; pitch: nose down +; flex:
 * spine arched (+, gathered) or stretched (−, extended); roll: + leans right;
 * sway: the spine snaking side to side; nod: head pitch; blade: how far the
 * shoulder blades slide over the back, left minus right; tail lift and sway.
 * - walk: barely rises; the shoulders roll under the skin, the spine snakes,
 *   the head stays level and low;
 * - trot: drops at each diagonal's mid-stance, otherwise level;
 * - gallop: rises in both floats and sinks in each stance, rocks nose-up as
 *   the hinds drive and nose-down over the fores, the spine folding as the
 *   legs gather and throwing itself straight in the extended float.
 */
export function gaitBody(cycle: number, w: Float64Array, out: BodyPose): BodyPose {
  const p = frac(finite(cycle));
  const a = w[0], b = w[1], c = w[2];
  const one = TAU * p, two = 2 * one;
  out.y = a * 0.006 * Math.cos(two) - b * 0.016 * Math.cos(2 * TAU * (p - 0.2)) + c * (0.026 * Math.cos(2 * TAU * (p - 0.41)) + 0.012 * Math.cos(TAU * (p - GATHERED)));
  out.pitch = a * 0.014 * Math.sin(two + 1) + b * 0.014 * Math.sin(2 * TAU * (p - 0.2)) + c * 0.13 * Math.sin(TAU * (p - 0.45));
  out.flex = b * 0.05 * Math.sin(two) + c * 0.55 * Math.cos(TAU * (p - GATHERED));
  out.roll = a * 0.04 * Math.sin(one) + b * 0.014 * Math.sin(one) + c * 0.02 * Math.sin(one);
  out.sway = a * 0.09 * Math.sin(one + 0.6) + b * 0.03 * Math.sin(one) + c * 0.03 * Math.sin(one);
  out.nod = a * 0.02 * Math.sin(two - 0.6) + b * 0.025 * Math.cos(2 * TAU * (p - 0.3)) + c * 0.05 * Math.sin(TAU * (p - 0.6));
  out.blade = a * 0.04 * Math.sin(one - 0.9) + b * 0.015 * Math.sin(one);
  out.tailLift = a * 0.05 + b * 0.35 + c * (0.86 + 0.22 * Math.cos(TAU * (p - GATHERED)));
  out.tailSway = a * 0.22 * Math.sin(one) + b * 0.13 * Math.sin(one - 1) + c * 0.07 * Math.sin(one);
  return out;
}

// ── Springs ──────────────────────────────────────────────────────────

/** A damped spring's state: position, velocity, and the target it last chased. */
export type Spring = { x: number; v: number; target: number };

export const spring = (x = 0): Spring => ({ x, v: 0, target: x });

/**
 * Advance a damped spring by dt toward `target` (natural frequency `omega`
 * rad/s, damping ratio `zeta`), solved exactly assuming the target moved in a
 * straight line from where it was last step. Exact solutions don't care how
 * the time is sliced, so it settles the same at 30 fps and 144 fps.
 * zeta ≥ 1 is treated as critical damping. Returns the new position.
 */
export function springStep(s: Spring, target: number, omega: number, zeta: number, dt: number): number {
  const goal = finite(target, s.target);
  if (!(dt > 0) || !(omega > 0)) {
    s.target = goal;
    return s.x;
  }
  const z = clamp(zeta, 0, 1);
  const m = (goal - s.target) / dt; // the target's speed over the step
  const lagOff = (2 * z * m) / omega; // a spring chasing a ramp trails it by this much
  const y0 = s.x - s.target + lagOff, w0 = s.v - m;
  const e = Math.exp(-z * omega * dt);
  let y: number, w: number;
  if (z < 0.999) {
    const wd = omega * Math.sqrt(1 - z * z);
    const c = Math.cos(wd * dt), sn = Math.sin(wd * dt);
    y = e * (y0 * c + ((w0 + z * omega * y0) / wd) * sn);
    w = e * (w0 * c - ((y0 * omega * omega + z * omega * w0) / wd) * sn);
  } else {
    const k = w0 + omega * y0;
    y = e * (y0 + k * dt);
    w = e * (w0 - omega * k * dt);
  }
  s.x = goal - lagOff + y;
  s.v = m + w;
  s.target = goal;
  if (!Number.isFinite(s.x) || !Number.isFinite(s.v)) {
    s.x = goal;
    s.v = 0;
  }
  return s.x;
}

// ── Tail ─────────────────────────────────────────────────────────────

/** Rest pitch of each tail link relative to its parent (radians): hang from the rump, then sweep up into a J. */
export const TAIL_REST = [-1.0, 0.1, 0.16, 0.2, 0.22, 0.22, 0.2] as const;
/** Rest yaw of each link: the tail arcs out to the lion's right, away from the satchel, so it reads beside the rump from behind. */
export const TAIL_CURL = [0.2, 0.16, 0.12, 0.08, 0.06, 0.06, 0.06] as const;

/** What drives the tail this frame: the root's pitch and yaw, how much of the rest curl to keep, and an extra bend per link. */
export type TailDrive = { pitch: number; yaw: number; curl: number; bendPitch: number; bendYaw: number };

/**
 * Tail follow-through. `links` holds two springs per link (pitch at 2i, yaw
 * at 2i + 1) as absolute angles from the rump. The root chases the drive;
 * each further link chases where its parent now points plus its rest bend,
 * each softer than the last, so a lash at the root arrives at the tip late
 * and overshoots. Writes each link's angle relative to its parent into out.
 */
export function tailStep(links: Spring[], drive: TailDrive, dt: number, out: Float64Array): Float64Array {
  const n = links.length >> 1;
  let parentP = 0, parentY = 0;
  for (let i = 0; i < n; i++) {
    const omega = 19 - 1.7 * i;
    const restP = i < TAIL_REST.length ? TAIL_REST[i] : 0;
    const restY = (i < TAIL_CURL.length ? TAIL_CURL[i] : 0) * drive.curl;
    const wantP = i === 0 ? drive.pitch : parentP + restP * drive.curl + drive.bendPitch;
    const wantY = i === 0 ? drive.yaw : parentY + restY + drive.bendYaw;
    const p = springStep(links[2 * i], wantP, omega, 0.42, dt);
    const y = springStep(links[2 * i + 1], wantY, omega, 0.42, dt);
    out[2 * i] = p - parentP;
    out[2 * i + 1] = y - parentY;
    parentP = p;
    parentY = y;
  }
  return out;
}

// ── In the air ───────────────────────────────────────────────────────

/**
 * The shape of a leap `u` of the way through it (0 leaving the ground, 0.5
 * the top, 1 landing; anything else = on the ground): where the fore and
 * hind paws go from their stance (z forward, y up, lion units), how the feet
 * fold, the body's pitch (nose down +), the spine's flex and the trunk's
 * stretch. It throws itself out long off the hind legs, hangs, then folds:
 * the forelegs reach down for the ground and the hinds come through beneath.
 */
export type Leap = { foreZ: number; foreY: number; foreFold: number; hindZ: number; hindY: number; hindFold: number; pitch: number; flex: number; stretch: number };
export const createLeap = (): Leap => ({ foreZ: 0, foreY: 0, foreFold: 0, hindZ: 0, hindY: 0, hindFold: 0, pitch: 0, flex: 0, stretch: 0 });

const LEAP: Record<keyof Leap, readonly (readonly [number, number])[]> = {
  foreZ: [[0, 0.1], [0.16, 0.34], [0.5, 0.3], [0.8, 0.24], [1, 0.12]],
  foreY: [[0, 0.06], [0.16, 0.26], [0.5, 0.24], [0.8, 0.12], [1, 0]],
  foreFold: [[0, 0.3], [0.16, -0.1], [0.5, 0.5], [0.8, 0], [1, 0]],
  hindZ: [[0, -0.22], [0.16, -0.42], [0.45, -0.34], [0.8, 0.02], [1, 0.1]],
  hindY: [[0, 0], [0.16, 0.12], [0.45, 0.2], [0.8, 0.16], [1, 0.03]],
  hindFold: [[0, 0.5], [0.16, 1.1], [0.45, 1], [0.8, 0.5], [1, 0]],
  pitch: [[0, -0.24], [0.16, -0.32], [0.5, -0.02], [0.82, 0.3], [1, 0.12]],
  flex: [[0, -0.2], [0.16, -0.55], [0.45, -0.3], [0.8, 0.4], [1, 0.3]],
  stretch: [[0, 0.06], [0.16, 0.12], [0.5, 0.05], [0.8, -0.03], [1, -0.05]],
};
const LEAP_KEYS = Object.keys(LEAP) as (keyof Leap)[];

/** `power` (0..1) is how big a leap it is: a hop over a bench keeps its legs nearer home than a full pounce. */
export function leapShape(u: number, power: number, out: Leap): Leap {
  const on = u >= 0, k = on ? 0.45 + 0.55 * clamp(finite(power, 1), 0, 1) : 0;
  for (const key of LEAP_KEYS) out[key] = on ? track(LEAP[key], Math.min(1, u)) * k : 0;
  return out;
}

// ── Roar ─────────────────────────────────────────────────────────────

/** Seconds a roar lasts, and when in it the sound (and its shock wave) breaks. */
export const ROAR = { seconds: 1.15, breaks: 0.2 } as const;

/** A roar `t` seconds in (< 0 = none): out[0] the breath drawn (head back, weight back), out[1] the roar itself (jaw, mane, chest), out[2] its tremor. */
export function roarAt(t: number, out: Float64Array): Float64Array {
  out[0] = out[1] = out[2] = 0;
  if (!(t >= 0) || t > ROAR.seconds) return out;
  const b = ROAR.breaks;
  out[0] = smoothstep(0, b * 0.7, t) * (1 - smoothstep(b * 0.7, b * 1.15, t));
  out[1] = smoothstep(b * 0.75, b * 1.1, t) * (1 - smoothstep(ROAR.seconds * 0.72, ROAR.seconds, t));
  out[2] = out[1] * Math.sin(t * 74);
  return out;
}

// ── Idle schedules (pure in time) ────────────────────────────────────

const hash = (n: number) => frac(Math.sin(n * 127.1 + 311.7) * 43758.5453);

/** Seconds per glance while idle. */
export const GLANCE = 3.1;

/**
 * Idle look-around: where the head wants to point at `time`. Each glance
 * slot holds a look: ahead about a third of the time, otherwise a turn of
 * the head, now and then right over a shoulder. Writes out[0] yaw
 * (+ = toward the lion's left), out[1] pitch (nose down +), out[2] seconds
 * since the look changed.
 */
export function glance(time: number, out: Float64Array): Float64Array {
  const t = finite(time);
  const n = Math.floor(t / GLANCE);
  const h = hash(n), g = hash(n + 0.5);
  const side = g < 0.5 ? -1 : 1;
  out[0] = h < 0.35 ? 0 : h < 0.88 ? side * (0.25 + 0.35 * hash(n + 0.25)) : side * 0.95;
  out[1] = (hash(n + 0.75) - 0.6) * 0.22;
  out[2] = t - n * GLANCE;
  return out;
}

/** Eyelid closure (0 open, 1 shut) at `time`: a blink every 3.7 s, and one whenever the head turns to a new look. */
export function blink(time: number, sinceGlance: number): number {
  return Math.max(lid(finite(time) % 3.7), lid(sinceGlance - 0.04));
}
const lid = (x: number) => (x >= 0 && x < 0.14 ? Math.sin((Math.PI * x) / 0.14) : 0);

/** Ear flick (0..1) for ear i at `time`: one every 5.3 s, the other every 7.9 s. */
export function earFlick(time: number, i: number): number {
  const period = i === 0 ? 5.3 : 7.9;
  const f = (finite(time) + i * 2.1) % period;
  return f >= 0 && f < 0.3 ? Math.sin((Math.PI * f) / 0.3) : 0;
}

/** Idle weight shift: which way (−1 right, 0 square, 1 left) the lion settles its weight at `time`, re-chosen every 5.3 s. */
export function weightShift(time: number): number {
  const h = hash(Math.floor(finite(time) / 5.3) + 17);
  return h < 0.3 ? -1 : h < 0.6 ? 1 : 0;
}

/** Idle tail flick (0..1): a sharp extra swish now and then, every 4.7 s on average. */
export function tailFlick(time: number): number {
  const t = finite(time);
  const n = Math.floor(t / 4.7);
  if (hash(n + 3) < 0.35) return 0;
  const f = t - n * 4.7 - 1.2 * hash(n + 9);
  return f >= 0 && f < 0.5 ? Math.sin((Math.PI * f) / 0.5) : 0;
}

/* ── What he does besides run (play/acts.ts writes it) ────────────── */

/**
 * A pose laid over the gait: a swipe, a roll, holding still to be petted. All in lion units (he stands about 1 to the
 * crown) and radians; `w` 0..1 is how much of it there is, and at 0 none of the rest is read.
 */
export type Act = {
  w: number;
  /** The trunk, added to the gait's: up, nose down, its left side up, to its left; the back arched; the head down and to its left; the jaw. */
  y: number;
  pitch: number;
  roll: number;
  yaw: number;
  flex: number;
  nod: number;
  face: number;
  jaw: number;
  /** The whole animal, paws and all, about its middle: round on the spot, over its side, head over heels. Not weighted by `w`. */
  spin: number;
  over: number;
  flip: number;
  /** Where each paw is held (front left, front right, hind left, hind right): out to its left, up, ahead, and how surely, 0..1. */
  paws: Float64Array;
};
export const createAct = (): Act => ({ w: 0, y: 0, pitch: 0, roll: 0, yaw: 0, flex: 0, nod: 0, face: 0, jaw: 0, spin: 0, over: 0, flip: 0, paws: new Float64Array(16) });
