/**
 * The courier's motion, as pure maths: which foot is down when, where each
 * paw goes, how a two-bone leg reaches it, how the body rides the gait, how
 * springs lag behind it, how a jump arcs. `lion.ts` only wires these to
 * meshes. Nothing here allocates per call: results go into caller-owned
 * `out` buffers, springs are small mutable records.
 *
 * Units are the lion's own (one unit ≈ its length, before the host scales the
 * group by LION_SCALE). Frames: y up, z forward, ground at y = 0. Angles use
 * three's rotation.x sign: + swings a hanging limb back and dips a nose.
 * Leg order everywhere: front-left, front-right, hind-left, hind-right
 * (+x is the lion's left).
 */
import { R } from './world';

const TAU = Math.PI * 2;

/** game.ts advances `stride` by this many units per radian of arc walked. */
export const STRIDE_PER_RADIAN = 110;
/** Walk.tsx scales the lion group by this. */
export const LION_SCALE = 1.6;
/** Lion units of ground covered per unit of `stride` (≈ 0.74; 1 stride unit ≈ 1.18 m). */
export const GROUND_PER_STRIDE = R / STRIDE_PER_RADIAN / LION_SCALE;

export const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);
/** Hermite ease of x between e0 and e1, 0..1. NaN reads as 0. */
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1) || 0;
  return t * t * (3 - 2 * t);
};
export const frac = (x: number) => x - Math.floor(x);
const finite = (x: number, fallback = 0) => (Number.isFinite(x) ? x : fallback);

// ── Gaits ────────────────────────────────────────────────────────────

/** Leg bones, lion units: hip→knee, knee→ankle; the ankle sits `sole` above the ground when the paw is flat. */
export const LEG = { upper: 0.18, lower: 0.16, sole: 0.076 } as const;

/**
 * A gait: when each paw touches down (fraction of the cycle), the fraction
 * of the cycle a paw is on the ground (duty), how far it sweeps back while
 * down (lion units), how high it lifts on the way forward, and how low the
 * body rides. Stride length per cycle is sweep / duty, so a planted paw moves
 * back at exactly ground speed.
 */
export type Gait = { offsets: readonly [number, number, number, number]; duty: number; sweep: number; lift: number; crouch: number };

export const GAITS = {
  /** Four-beat lateral walk: LH, LF, RH, RF, three paws down most of the time. */
  walk: { offsets: [0.25, 0.75, 0, 0.5], duty: 0.64, sweep: 0.2, lift: 0.05, crouch: 0.012 },
  /** Trot: diagonal pairs (LF+RH, RF+LH) together, a short float between. */
  trot: { offsets: [0.5, 1, 0, 0.5], duty: 0.4, sweep: 0.26, lift: 0.075, crouch: 0.03 },
  /** Rotary gallop: LH, RH, RF, LF, with an extended float after the hinds and a gathered one after the fores. */
  gallop: { offsets: [0.56, 0.44, 0, 0.12], duty: 0.27, sweep: 0.32, lift: 0.1, crouch: 0.06 },
} as const satisfies Record<string, Gait>;

/** Past this ground speed (lion units/s) the gallop lengthens its float instead of quickening. */
export const GALLOP_PACE = 4.2;

/** How much of each gait (walk, trot, gallop) to use at `speed` (0..1); sums to 1. */
export function gaitWeights(speed: number, out: Float64Array): Float64Array {
  const s = clamp(finite(speed), 0, 1);
  const trot = smoothstep(0.16, 0.3, s);
  const gallop = smoothstep(0.5, 0.72, s);
  out[0] = 1 - trot;
  out[1] = trot - gallop;
  out[2] = gallop;
  return out;
}

export type GaitBlend = { offsets: Float64Array; duty: number; sweep: number; lift: number; crouch: number; strideLength: number };

export const createGaitBlend = (): GaitBlend => ({ offsets: new Float64Array(4), duty: 0.64, sweep: 0.2, lift: 0.05, crouch: 0, strideLength: 0.3125 });

/**
 * Blend the gaits' parameters by weight (not their poses, so the feet stay
 * coherent through a transition). The gallop's duty shrinks as ground speed
 * (lion units/s) rises past GALLOP_PACE, so it flies further each bound
 * rather than spinning its legs faster.
 */
export function blendGait(w: Float64Array, groundSpeed: number, out: GaitBlend): GaitBlend {
  const { walk, trot, gallop } = GAITS;
  const v = Math.abs(finite(groundSpeed));
  const gDuty = clamp((gallop.duty * GALLOP_PACE) / Math.max(GALLOP_PACE, v), 0.16, gallop.duty);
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
 * Where a paw is at `phase` (cycles; 0 = touch-down): out[0] z forward of its
 * neutral spot, out[1] ankle height above flat, out[2] the paw's pitch
 * (+ = toes down), out[3] 1 while on the ground. In stance the paw slides
 * back linearly by `sweep` (it is planted; the body passes over it) and rolls
 * onto its toes at the end; in swing it lifts in an arc that peaks early and
 * curls (forepaws fold back hard, hind paws less).
 */
export function pawPath(phase: number, duty: number, sweep: number, lift: number, front: boolean, out: Float64Array): Float64Array {
  const p = frac(finite(phase));
  const d = clamp(finite(duty, 0.5), 0.05, 0.95);
  const half = sweep / 2;
  if (p < d) {
    const u = p / d;
    const off = smoothstep(0.72, 1, u);
    out[0] = half - sweep * u;
    out[1] = 0.028 * off;
    out[2] = 0.38 * off;
    out[3] = 1;
  } else {
    const u = (p - d) / (1 - d);
    const n = 1 - u;
    out[0] = -half * Math.cos(Math.PI * u);
    out[1] = 0.028 * n * n + lift * Math.sin(Math.PI * Math.pow(u, 0.75));
    out[2] = 0.38 * n * n + (front ? 1.1 : 0.5) * Math.sin(Math.PI * u);
    out[3] = 0;
  }
  return out;
}

// ── Legs ─────────────────────────────────────────────────────────────

/**
 * Where a hip sits in the ground frame, for a hip at (hx, hy, hz) inside a
 * spine segment that pitches by `segPitch` about height `pivotY` of a body
 * lifted `bodyY`, pitched and rolled (three's XYZ order: roll first). Writes
 * out[0] y, out[1] z, out[2] the pitch of the hip's parent frame.
 */
export function hipInGround(hx: number, hy: number, hz: number, pivotY: number, segPitch: number, bodyY: number, bodyPitch: number, bodyRoll: number, out: Float64Array): Float64Array {
  const sy = hy - pivotY;
  const c1 = Math.cos(segPitch), s1 = Math.sin(segPitch);
  let y = pivotY + sy * c1 - hz * s1;
  const z = sy * s1 + hz * c1;
  y = hx * Math.sin(bodyRoll) + y * Math.cos(bodyRoll);
  const c2 = Math.cos(bodyPitch), s2 = Math.sin(bodyPitch);
  out[0] = bodyY + y * c2 - z * s2;
  out[1] = y * s2 + z * c2;
  out[2] = segPitch + bodyPitch;
  return out;
}

/**
 * Two-bone leg: hip and knee angles that put the ankle at (dz, dy) from the
 * hip, in the hip's parent frame (dy < 0 is below). `bend` +1 puts the joint
 * in front of the hip–ankle line (a foreleg's wrist), −1 behind it (a hind
 * leg's hock). Out of reach it points straight at the target; always finite.
 * Writes out[0] hip, out[1] knee.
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

/**
 * Full leg solve: the hip from `hipInGround` (y, z, frame pitch) reaching an
 * ankle target (ty, tz) in the ground frame. Writes out[0] hip, out[1] knee.
 */
export function reachFrom(hip: Float64Array, ty: number, tz: number, bend: number, out: Float64Array): Float64Array {
  const dy = ty - hip[0], dz = tz - hip[1], a = hip[2];
  const c = Math.cos(a), s = Math.sin(a);
  return twoBone(-dy * s + dz * c, dy * c + dz * s, LEG.upper, LEG.lower, bend, out);
}

/** Forward kinematics of a two-bone leg: the ankle's (z, y) from the hip, for checking. */
export function ankleAt(hipAngle: number, kneeAngle: number, l1: number, l2: number, out: Float64Array): Float64Array {
  out[0] = -l1 * Math.sin(hipAngle) - l2 * Math.sin(hipAngle + kneeAngle);
  out[1] = -l1 * Math.cos(hipAngle) - l2 * Math.cos(hipAngle + kneeAngle);
  return out;
}

// ── Body over the gait ───────────────────────────────────────────────

export type BodyPose = { y: number; pitch: number; flex: number; roll: number; nod: number; tailLift: number; tailSway: number };

export const createBodyPose = (): BodyPose => ({ y: 0, pitch: 0, flex: 0, roll: 0, nod: 0, tailLift: 0, tailSway: 0 });

/**
 * How the body rides each gait at cycle phase `cycle`, blended by gait
 * weights. y: rise (+) and fall about its mean; pitch: nose down +; flex:
 * spine arched (+, gathered) or stretched (−, extended); roll: + leans right;
 * nod: head pitch; tail lift and sway.
 * - walk: barely rises, sways side to side with the support, nods twice a cycle;
 * - trot: drops at each diagonal's mid-stance, otherwise level;
 * - gallop: rises in both floats and sinks in each stance, rocks nose-up as
 *   the hinds drive and nose-down over the fores, the spine arching as the
 *   legs gather and stretching in the extended float; the tail streams.
 */
export function gaitBody(cycle: number, w: Float64Array, out: BodyPose): BodyPose {
  const p = frac(finite(cycle));
  const a = w[0], b = w[1], c = w[2];
  const one = TAU * p, two = 2 * one;
  out.y = a * 0.005 * Math.cos(two) - b * 0.013 * Math.cos(2 * TAU * (p - 0.2)) + c * (0.018 * Math.cos(2 * TAU * (p - 0.4)) + 0.01 * Math.cos(TAU * (p - 0.9)));
  out.pitch = a * 0.012 * Math.sin(two + 1) + b * 0.012 * Math.sin(2 * TAU * (p - 0.2)) + c * 0.085 * Math.sin(TAU * (p - 0.51));
  out.flex = b * 0.03 * Math.sin(two) + c * 0.15 * Math.cos(TAU * (p - 0.92));
  out.roll = a * 0.03 * Math.sin(one) + b * 0.012 * Math.sin(one) + c * 0.01 * Math.sin(one);
  out.nod = a * 0.035 * Math.sin(two - 0.6) + b * 0.022 * Math.cos(2 * TAU * (p - 0.3)) + c * 0.03 * Math.sin(TAU * (p - 0.6));
  out.tailLift = a * 0.1 + b * 0.35 + c * (0.55 + 0.22 * Math.cos(TAU * (p - 0.92)));
  out.tailSway = a * 0.2 * Math.sin(one) + b * 0.13 * Math.sin(one - 1) + c * 0.05 * Math.sin(one);
  return out;
}

// ── Trunk ────────────────────────────────────────────────────────────

/** Half the length of the waist over which the trunk blends from the hind segment's pitch to the fore's (lion units). */
export const SPINE_BLEND = 0.13;

/**
 * Bend the trunk with the spine: positions and normals (xyz triples, about
 * the spine's pivot, z forward) rotate about x by +flex/2 in front of the
 * waist and −flex/2 behind it (as the fore and hind segments do), blending
 * smoothly across the waist, so the one smooth trunk arches and stretches
 * with the legs and head instead of splitting into a chest and a rump.
 * Writes into `out`/`outN` (same length as `rest`); allocates nothing.
 */
export function bendSpine(rest: ArrayLike<number>, restN: ArrayLike<number>, flex: number, out: Float32Array, outN: Float32Array): void {
  const f = finite(flex) * 0.5;
  for (let i = 0; i < rest.length; i += 3) {
    const y = rest[i + 1], z = rest[i + 2];
    const a = f * (2 * smoothstep(-SPINE_BLEND, SPINE_BLEND, z) - 1);
    const c = Math.cos(a), s = Math.sin(a);
    out[i] = rest[i];
    out[i + 1] = y * c - z * s;
    out[i + 2] = y * s + z * c;
    const ny = restN[i + 1], nz = restN[i + 2];
    outN[i] = restN[i];
    outN[i + 1] = ny * c - nz * s;
    outN[i + 2] = ny * s + nz * c;
  }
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

/** Rest pitch of each tail link relative to its parent (radians): hang from the rump, then sweep up into a J below the mane. */
export const TAIL_REST = [-1.05, 0.15, 0.25, 0.25, 0.2] as const;
/** Rest yaw of each link: the tail arcs out to the lion's right, away from the satchel, so it reads beside the rump from behind. */
export const TAIL_CURL = [0.45, 0.3, 0.2, 0.1, 0.1] as const;

/** What drives the tail this frame: the root's pitch and yaw, how much of the rest curl to keep, and an extra bend per link. */
export type TailDrive = { pitch: number; yaw: number; curl: number; bendPitch: number; bendYaw: number };

/**
 * Tail follow-through. `links` holds two springs per link (pitch at 2i, yaw
 * at 2i + 1) as absolute angles from the rump. The root chases the drive;
 * each further link chases where its parent now points plus its rest bend,
 * each softer than the last, so a swing at the root arrives at the tip late
 * and overshoots. Writes each link's angle relative to its parent into out.
 */
export function tailStep(links: Spring[], drive: TailDrive, dt: number, out: Float64Array): Float64Array {
  const n = links.length >> 1;
  let parentP = 0, parentY = 0;
  for (let i = 0; i < n; i++) {
    const omega = 16 - 2.2 * i;
    const restP = i < TAIL_REST.length ? TAIL_REST[i] : 0;
    const restY = (i < TAIL_CURL.length ? TAIL_CURL[i] : 0) * drive.curl;
    const wantP = i === 0 ? drive.pitch : parentP + restP + drive.bendPitch;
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

// ── Jump ─────────────────────────────────────────────────────────────

/** Jump apex, metres in the world (= 0.5625 lion units before the host's ×1.6). */
export const JUMP_PEAK = 0.9;

/**
 * The jump's shape at phase j (0..1; anything else = no jump):
 * lift (world metres, the arc the host raises the group by), crouch (lion
 * units the body sinks), stretch (+ long and thin, − squashed), air (0..1,
 * legs off the ground), push (hind legs driving back at take-off), tuck
 * (legs folded in flight), reach (forelegs reaching for the landing), pitch
 * (nose down +), flex (spine arch +), head (head pitch, nose down +).
 */
export type JumpShape = { lift: number; crouch: number; stretch: number; air: number; push: number; tuck: number; reach: number; pitch: number; flex: number; head: number };

export const createJumpShape = (): JumpShape => ({ lift: 0, crouch: 0, stretch: 0, air: 0, push: 0, tuck: 0, reach: 0, pitch: 0, flex: 0, head: 0 });

/** Anticipation ends (take-off) and touch-down, as jump phases. */
export const JUMP_TAKEOFF = 0.15;
export const JUMP_LAND = 0.85;

export function jumpShape(j: number, out: JumpShape): JumpShape {
  out.lift = out.crouch = out.stretch = out.air = out.push = out.tuck = out.reach = out.pitch = out.flex = out.head = 0;
  if (!(j >= 0)) return out;
  const p = Math.min(1, j);
  // Anticipation: sink into a crouch, then spring out of it.
  const load = p < JUMP_TAKEOFF ? smoothstep(0, JUMP_TAKEOFF, p) : 1 - smoothstep(JUMP_TAKEOFF, 0.22, p);
  // Flight: a parabola from take-off to touch-down.
  const u = (p - JUMP_TAKEOFF) / (JUMP_LAND - JUMP_TAKEOFF);
  const flying = u > 0 && u < 1;
  out.lift = flying ? JUMP_PEAK * 4 * u * (1 - u) : 0;
  out.air = smoothstep(JUMP_TAKEOFF, 0.21, p) * (1 - smoothstep(0.8, 0.86, p));
  const launch = p > JUMP_TAKEOFF && p < 0.42 ? Math.sin((Math.PI * (p - JUMP_TAKEOFF)) / 0.27) : 0;
  out.push = launch;
  out.tuck = p > 0.24 && p < 0.74 ? Math.sin((Math.PI * (p - 0.24)) / 0.5) : 0;
  out.reach = smoothstep(0.6, 0.8, p) * (1 - smoothstep(0.84, 0.92, p));
  // Landing: soak it up in the legs, then a small rebound.
  const t = (p - JUMP_LAND) / (1 - JUMP_LAND);
  const soak = t > 0 && t < 0.45 ? Math.sin((Math.PI * t) / 0.45) : 0;
  const rebound = t >= 0.45 && t < 1 ? Math.sin((Math.PI * (t - 0.45)) / 0.55) : 0;
  out.crouch = 0.09 * load + 0.07 * soak - 0.012 * rebound;
  out.stretch = -0.1 * load + 0.16 * launch - 0.16 * soak + 0.04 * rebound;
  out.pitch = (flying ? -0.16 * Math.cos(Math.PI * u) * out.air : 0) + 0.03 * soak;
  out.flex = 0.22 * load - 0.25 * launch + 0.18 * out.tuck - 0.08 * out.reach + 0.12 * soak;
  out.head = 0.1 * load - 0.12 * launch + 0.06 * soak;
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
  if (hash(n + 3) < 0.45) return 0;
  const f = t - n * 4.7 - 1.2 * hash(n + 9);
  return f >= 0 && f < 0.5 ? Math.sin((Math.PI * f) / 0.5) : 0;
}
