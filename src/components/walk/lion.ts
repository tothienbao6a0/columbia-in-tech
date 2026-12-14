/**
 * The courier: a chibi lion with a big layered mane and a Columbia-blue
 * satchel, drawn after Messenger's courier: a few large, smooth, designed
 * forms in the world's toon material, so the ink pass draws a clean
 * silhouette and only the lines that mean something inside it (the edge of
 * the mane's inner layer, a haunch on the flank, the face in its ruff).
 * Local frame: x to the lion's left, y up, z forward; one unit is roughly the
 * lion's length.
 *
 * The forms are generated surfaces (`surface` below: a closed shape from a
 * function of two angles, its normals from the function itself), not stacks
 * of primitives:
 * - the trunk is one loft, deep in the chest, tucked at the waist, round in
 *   the rump; it bends with the spine on the CPU (bendSpine) so it stays one
 *   piece while the fore and hind segments pitch against each other;
 * - the mane is two scalloped shells: a wide ring of seven locks framing the
 *   face, and inside its silhouette a domed back of six, so from behind it
 *   reads as two layers of big locks around one clear outline (the inner
 *   layer's edge is the one line inside it). The locks lean and swirl like
 *   brushed hair, the lower ones hang and sweep back over the shoulders, the
 *   crown stays a smooth dome, and each shell shades toward one shared
 *   rounded normal so it reads as a mass, like the tree crowns; the ears
 *   stand just above the ring, so the head reads from behind;
 * - legs are tapered capsules whose radii meet at the joints, so a leg reads
 *   as one limb with a haunch on top and a pale sock at the paw;
 * - the tail hangs from the rump in a J beside it and ends in a soft brush;
 * - the strap is one flat band laid on the trunk, over the right shoulder
 *   and down to the satchel on the left flank.
 *
 * The maths lives in lion-motion.ts; this file builds the rig and wires it.
 * Rig: body (lifts, pitches, leans) → fore and hind spine segments (flex
 * against each other) → hips → knee → paw on each leg, head and mane on the
 * fore, tail on the hind, trunk, strap and satchel on the body.
 *
 * update() blends four ways of moving by speed, with springs carried between
 * frames for everything that lags:
 * - idle: breathing, weight settling from paw to paw, ear flicks, a lazy tail
 *   swish with the odd flick, a look around now and then (with a blink as the
 *   head turns);
 * - walk: four-beat, three paws down, a side-to-side sway and a nod;
 * - trot: diagonal pairs, the body dipping at each mid-stance;
 * - gallop: a rotary bound, the spine arching and stretching, the body
 *   rocking nose-up then nose-down, the head held steadier than the body;
 * paws are placed by two-bone IK so planted paws stay put on the ground, and
 * the mane, satchel, ears and tail spring along behind; the body leans into
 * turns and dips its nose as it speeds up; a jump crouches, stretches off the
 * ground, tucks, reaches for the landing and squashes into it.
 */
import { withRim } from './rim';
import type * as THREE_NS from 'three';
import { INK_LAYER } from './ink';
import {
  GROUND_PER_STRIDE,
  LEG,
  LION_SCALE,
  TAIL_CURL,
  TAIL_REST,
  bendSpine,
  blendGait,
  blink,
  clamp,
  createBodyPose,
  createGaitBlend,
  createJumpShape,
  earFlick,
  gaitBody,
  gaitWeights,
  glance,
  hipInGround,
  jumpShape,
  pawPath,
  reachFrom,
  spring,
  springStep,
  tailFlick,
  tailStep,
  weightShift,
  type TailDrive,
} from './lion-motion';

type Three = typeof THREE_NS;
type V3 = [number, number, number];

const TAU = Math.PI * 2;
const TAIL_LINK = 0.075;
/** The body rides this high above the rig's origin at rest, so the legs stand with a little bend. */
const BODY_Y = 0.02;
/** Height (in the body) the fore and hind spine segments pivot about. */
const PIVOT_Y = 0.43;
/** Hip height in the body. */
const HIP_Y = 0.38;

// ── Surfaces: pure shape maths ───────────────────────────────────────

/** A generated closed surface: positions, normals and triangles. */
export type Surface = { position: Float32Array; normal: Float32Array; index: Uint16Array | Uint32Array };
/** A point on a closed surface at v (0..1, pole to pole) and a (radians around). */
export type SurfaceFn = (v: number, a: number, out: Float64Array) => void;

const sgnPow = (x: number, e: number) => Math.sign(x) * Math.pow(Math.abs(x), e);

/**
 * Sample a closed surface on `rings` × `segs` (the two poles are single
 * vertices). Normals come from the function's own derivatives, so a smooth
 * shape shades smoothly across the seam and the poles; they point outward
 * and the triangles wind to match. With `soften`, normals lean toward the
 * direction out of `centre` by `k` (0..1): the shape shades as one rounded
 * mass while its silhouette and creases keep their detail.
 */
export function surface(rings: number, segs: number, at: SurfaceFn, soften?: { centre: V3; k: number }): Surface {
  const n = 2 + (rings - 1) * segs;
  const position = new Float32Array(n * 3);
  const normal = new Float32Array(n * 3);
  const p = new Float64Array(3), q = new Float64Array(3), r = new Float64Array(3);
  const e = 1e-4;
  const write = (i: number, v: number, a: number) => {
    at(v, a, p);
    position[3 * i] = p[0];
    position[3 * i + 1] = p[1];
    position[3 * i + 2] = p[2];
    at(v, a + e, q);
    at(v, a - e, r);
    const ux = q[0] - r[0], uy = q[1] - r[1], uz = q[2] - r[2];
    at(Math.min(1, v + e), a, q);
    at(Math.max(0, v - e), a, r);
    const wx = q[0] - r[0], wy = q[1] - r[1], wz = q[2] - r[2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const l = Math.hypot(nx, ny, nz) || 1;
    normal[3 * i] = nx / l;
    normal[3 * i + 1] = ny / l;
    normal[3 * i + 2] = nz / l;
  };
  write(0, 0, 0);
  for (let ri = 1; ri < rings; ri++) for (let s = 0; s < segs; s++) write(1 + (ri - 1) * segs + s, ri / rings, (s / segs) * TAU);
  write(n - 1, 1, 0);
  // The poles: their normal points away from the ring next to them.
  for (const [pole, ring] of [
    [0, 1],
    [n - 1, 1 + (rings - 2) * segs],
  ]) {
    let cx = 0, cy = 0, cz = 0;
    for (let s = 0; s < segs; s++) {
      cx += position[3 * (ring + s)];
      cy += position[3 * (ring + s) + 1];
      cz += position[3 * (ring + s) + 2];
    }
    const dx = position[3 * pole] - cx / segs, dy = position[3 * pole + 1] - cy / segs, dz = position[3 * pole + 2] - cz / segs;
    const l = Math.hypot(dx, dy, dz) || 1;
    normal[3 * pole] = dx / l;
    normal[3 * pole + 1] = dy / l;
    normal[3 * pole + 2] = dz / l;
  }
  // Outward: on balance the normals point away from the centroid.
  let mx = 0, my = 0, mz = 0;
  for (let i = 0; i < n; i++) {
    mx += position[3 * i];
    my += position[3 * i + 1];
    mz += position[3 * i + 2];
  }
  mx /= n;
  my /= n;
  mz /= n;
  let out = 0;
  for (let i = 0; i < n; i++) out += normal[3 * i] * (position[3 * i] - mx) + normal[3 * i + 1] * (position[3 * i + 1] - my) + normal[3 * i + 2] * (position[3 * i + 2] - mz);
  // The ring vertices were written outward-or-inward by the parametrisation; the poles always outward.
  if (out < 0) for (let i = 3; i < 3 * (n - 1); i++) normal[i] = -normal[i];
  if (soften) {
    const [ox, oy, oz] = soften.centre;
    for (let i = 0; i < n; i++) {
      const dx = position[3 * i] - ox, dy = position[3 * i + 1] - oy, dz = position[3 * i + 2] - oz;
      const dl = Math.hypot(dx, dy, dz) || 1;
      const nx = normal[3 * i] * (1 - soften.k) + (dx / dl) * soften.k;
      const ny = normal[3 * i + 1] * (1 - soften.k) + (dy / dl) * soften.k;
      const nz = normal[3 * i + 2] * (1 - soften.k) + (dz / dl) * soften.k;
      const l = Math.hypot(nx, ny, nz) || 1;
      normal[3 * i] = nx / l;
      normal[3 * i + 1] = ny / l;
      normal[3 * i + 2] = nz / l;
    }
  }
  // Triangles: fans at the poles, quads between rings.
  const tris: number[] = [];
  const ringAt = (ri: number, s: number) => 1 + (ri - 1) * segs + (s % segs);
  for (let s = 0; s < segs; s++) {
    tris.push(0, ringAt(1, s), ringAt(1, s + 1));
    tris.push(n - 1, ringAt(rings - 1, s + 1), ringAt(rings - 1, s));
  }
  for (let ri = 1; ri < rings - 1; ri++)
    for (let s = 0; s < segs; s++) {
      const a = ringAt(ri, s), b = ringAt(ri + 1, s), c = ringAt(ri + 1, s + 1), d = ringAt(ri, s + 1);
      tris.push(a, b, d, d, b, c);
    }
  // Wind them to agree with the normals.
  let agree = 0;
  for (let t = 0; t < tris.length; t += 3) {
    const a = 3 * tris[t], b = 3 * tris[t + 1], c = 3 * tris[t + 2];
    const ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2];
    const wx = position[c] - position[a], wy = position[c + 1] - position[a + 1], wz = position[c + 2] - position[a + 2];
    agree += (uy * wz - uz * wy) * (normal[a] + normal[b] + normal[c]) + (uz * wx - ux * wz) * (normal[a + 1] + normal[b + 1] + normal[c + 1]) + (ux * wy - uy * wx) * (normal[a + 2] + normal[b + 2] + normal[c + 2]);
  }
  if (agree < 0)
    for (let t = 0; t < tris.length; t += 3) {
      const x = tris[t + 1];
      tris[t + 1] = tris[t + 2];
      tris[t + 2] = x;
    }
  return { position, normal, index: n > 65535 ? Uint32Array.from(tris) : Uint16Array.from(tris) };
}

/** A superellipsoid of radii (rx, ry, rz) about the origin: p = 2 is an ellipsoid, higher is boxier (a pillow, a bag). */
export const superellipsoid =
  (rx: number, ry: number, rz: number, p: number): SurfaceFn =>
  (v, a, out) => {
    const e = 2 / p, th = Math.PI * v;
    const s = Math.pow(Math.sin(th), e);
    out[0] = rx * s * sgnPow(Math.cos(a), e);
    out[1] = ry * s * sgnPow(Math.sin(a), e);
    out[2] = rz * sgnPow(Math.cos(th), e);
  };

/** Catmull-Rom through keyed rows [z, ...values] (z ascending), clamped at the ends. Writes the values at z into out. */
function keyed(rows: readonly (readonly number[])[], z: number, out: number[]) {
  const n = rows.length;
  let i = 0;
  while (i < n - 2 && z > rows[i + 1][0]) i++;
  const z0 = rows[i][0], z1 = rows[i + 1][0];
  const t = clamp((z - z0) / (z1 - z0), 0, 1);
  const t2 = t * t, t3 = t2 * t;
  const A = rows[Math.max(0, i - 1)], B = rows[i], C = rows[i + 1], D = rows[Math.min(n - 1, i + 2)];
  for (let k = 1; k < B.length; k++) {
    // Tangents scaled to this span, so unevenly spaced keys don't overshoot.
    const m1 = ((C[k] - A[k]) / (C[0] - A[0] || 1)) * (z1 - z0);
    const m2 = ((D[k] - B[k]) / (D[0] - B[0] || 1)) * (z1 - z0);
    out[k - 1] = (2 * t3 - 3 * t2 + 1) * B[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * C[k] + (t3 - t2) * m2;
  }
  return out;
}

/** The trunk's ends (body z), and its cross-sections along it: [z, centre height, half-width, half-height] (body units, before the end rounding). */
export const TRUNK = {
  back: -0.335,
  front: 0.3,
  /** Exponent of the end rounding (2 = elliptical ends, higher = fuller to the ends). */
  ends: 2.6,
  /** Exponent of the cross-section (2 = ellipse, higher = squarer shoulders). */
  section: 2.3,
  keys: [
    [-0.335, 0.455, 0.18, 0.165],
    [-0.19, 0.445, 0.198, 0.178],
    [-0.02, 0.45, 0.158, 0.152],
    [0.14, 0.432, 0.172, 0.192],
    [0.3, 0.45, 0.15, 0.16],
  ],
} as const;

/** The trunk: v runs from the rump (0) to the chest (1), a around it (0 = the lion's left, π/2 = its back). Body frame, y about the spine pivot. */
export const trunkAt: SurfaceFn = (() => {
  const row = [0, 0, 0];
  return (v, a, out) => {
    const t = 2 * v - 1;
    const z = (TRUNK.back + TRUNK.front) / 2 + t * ((TRUNK.front - TRUNK.back) / 2);
    const [cy, hw, hh] = keyed(TRUNK.keys, z, row);
    const env = Math.pow(1 - Math.pow(Math.abs(t), TRUNK.ends), 1 / TRUNK.ends);
    const e = 2 / TRUNK.section;
    out[0] = hw * env * sgnPow(Math.cos(a), e);
    out[1] = cy - PIVOT_Y + hh * env * sgnPow(Math.sin(a), e);
    out[2] = z;
  };
})();

/** One shell of the mane: `locks` around, `radius` at the rim, front and back faces at z, swept back by `sweep` at the lock tips. */
export type ManeShell = {
  locks: number;
  radius: number;
  depth: number;
  z: number;
  /** How far the lock tips stand out past the valleys, as a fraction of the radius. */
  bulge: number;
  sweep: number;
  /** How far the locks turn (radians) from the front face to the back: a swirl. */
  twist: number;
  phase: number;
  round: number;
  /** Tip shape: under 2 the tips come to a soft point. */
  point: number;
  /** Each lock leans to one side (0..0.45): tips off centre, so the ruff reads as brushed hair, not a star. */
  lean: number;
  /** How much the locks differ in length (0 = all alike). */
  vary: number;
  /** The ruff hangs: this much bigger below than above (a fraction of the radius), the lower locks swept back over the shoulders. */
  droop: number;
};

/** The scallop: 1 at a lock's tip (x = 0), 0 in the valley between two; `point` < 2 sharpens the tip, the valleys stay soft; `lean` sets the tips off centre. */
export const lock = (x: number, locks: number, point = 1.5, lean = 0) => {
  const k = (locks * x) / 2;
  return 1 - Math.pow(Math.abs(Math.sin(k + lean * Math.sin(2 * k))), point);
};

/** Which lock (0..locks−1) angle x falls in, for the same `lean` as lock(). */
const lockIndex = (x: number, locks: number, lean: number) => {
  const k = (locks * x) / 2;
  const n = Math.round((k + lean * Math.sin(2 * k)) / Math.PI);
  return ((n % locks) + locks) % locks;
};
/** A fixed length for lock i: 1 ± vary. */
const lockSize = (i: number, vary: number) => 1 + vary * (2 * (((Math.sin(i * 78.233 + 1.7) * 43758.5453) % 1 + 1) % 1) - 1);

/**
 * A mane shell, about the head's centre: v from the face side (0) to the
 * back (1), a around (π/2 = up). A pillow-shaped disc whose rim is scalloped
 * into `locks` big locks; the scallop fades toward the middle of each face,
 * so from behind the locks part at the rim and run smooth into the crown.
 */
export const maneAt =
  (m: ManeShell): SurfaceFn =>
  (v, a, out) => {
    const th = Math.PI * v;
    const e = 2 / m.round;
    const rho = Math.pow(Math.sin(th), e);
    const zeta = sgnPow(Math.cos(th), e);
    const x = a + m.twist * (v - 0.5) + m.phase;
    const l = lock(x, m.locks, m.point, m.lean) * lockSize(lockIndex(x, m.locks, m.lean), m.vary);
    const reach = Math.pow(rho, 3.2); // the scallop lives at the rim; the crown stays a smooth dome
    const below = Math.max(0, -Math.sin(a));
    const r = m.radius * rho * (1 + m.bulge * (l - 0.55) * reach) * (1 - m.droop * Math.sin(a));
    out[0] = r * Math.cos(a);
    out[1] = r * Math.sin(a);
    out[2] = m.z + (m.depth / 2) * zeta - m.sweep * (0.6 + l) * reach * (1 + 1.2 * below);
  };

/** The mane leans back on the head (radians), so from the side it sweeps over the neck. */
const MANE_TILT = -0.14;

/** The mane's two shells: the ring of locks framing the face, and the smaller domed back inside its outline. */
export const MANE: { ring: ManeShell; back: ManeShell } = {
  ring: { locks: 7, radius: 0.26, depth: 0.12, z: -0.045, bulge: 0.3, sweep: 0.09, twist: 0.25, phase: -Math.PI / 2 + Math.PI / 7, round: 3, point: 2.1, lean: 0.42, vary: 0.1, droop: 0.08 },
  back: { locks: 6, radius: 0.185, depth: 0.22, z: -0.16, bulge: 0.3, sweep: 0.08, twist: 0.9, phase: -Math.PI / 2, round: 2.4, point: 2.4, lean: 0.42, vary: 0.14, droop: 0.1 },
};

/** A tapered capsule along −y: a sphere of r1 at the origin, one of r2 at −len, joined on their tangent cone. */
export const taper =
  (r1: number, r2: number, len: number): SurfaceFn =>
  (v, a, out) => {
    // Along the profile: the top cap down to the tangent line, the cone, the bottom cap.
    const tilt = -Math.asin(clamp((r1 - r2) / len, -0.99, 0.99)); // the cone's normal tilts down when the top is bigger
    const top = Math.PI / 2 - tilt, cone = Math.hypot(len, 0) * Math.cos(tilt), bot = Math.PI / 2 + tilt;
    const arcTop = top * r1, arcBot = bot * r2, total = arcTop + cone + arcBot;
    const s = v * total;
    let rr: number, y: number;
    if (s < arcTop) {
      const ang = Math.PI / 2 - s / r1;
      rr = r1 * Math.cos(ang);
      y = r1 * Math.sin(ang);
    } else if (s < arcTop + cone) {
      const u = (s - arcTop) / cone;
      rr = r1 * Math.cos(tilt) + (r2 - r1) * Math.cos(tilt) * u;
      y = r1 * Math.sin(tilt) + (-len + (r2 - r1) * Math.sin(tilt)) * u;
    } else {
      const ang = tilt - (s - arcTop - cone) / r2;
      rr = r2 * Math.cos(ang);
      y = -len + r2 * Math.sin(ang);
    }
    out[0] = rr * Math.cos(a);
    out[1] = y;
    out[2] = -rr * Math.sin(a);
  };

/** The tail's brush: a soft teardrop of five locks pointing along −z from its root. */
export const brushAt: SurfaceFn = (v, a, out) => {
  const len = 0.17, w = 0.058;
  const r = w * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 0.85) * (1 + 0.12 * (lock(a + 1.4 * v, 5, 2.2) - 0.5) * Math.sin(Math.PI * v));
  out[0] = r * Math.cos(a);
  out[1] = r * Math.sin(a);
  out[2] = -len * v;
};

/** Where the strap runs on the trunk: v (along it) at angle a round it; furthest forward over the right shoulder. */
export const STRAP = { v: 0.63, swing: 0.17, over: (3 * Math.PI) / 4, width: 0.05, lift: 0.014, sink: 0.006 } as const;
const strapV = (a: number) => STRAP.v + STRAP.swing * Math.cos(a - STRAP.over);

/**
 * The strap: one flat band laid on the trunk along a tilted loop, a
 * rectangle in section (its top follows the trunk's normal, its sides stand
 * square to it, so the ink draws both edges and nothing else).
 */
export function strapBand(samples: number): Surface {
  const n = samples * 8;
  const position = new Float32Array(n * 3), normal = new Float32Array(n * 3);
  const p = new Float64Array(3), q = new Float64Array(3), r = new Float64Array(3);
  const tris: number[] = [];
  const nrm = new Float64Array(3), tan = new Float64Array(3), side = new Float64Array(3);
  const e = 1e-4;
  for (let i = 0; i < samples; i++) {
    const a = (i / samples) * TAU;
    trunkAt(strapV(a), a, p);
    // The trunk's normal here.
    trunkAt(strapV(a), a + e, q);
    trunkAt(strapV(a), a - e, r);
    const ux = q[0] - r[0], uy = q[1] - r[1], uz = q[2] - r[2];
    trunkAt(strapV(a) + e, a, q);
    trunkAt(strapV(a) - e, a, r);
    const wx = q[0] - r[0], wy = q[1] - r[1], wz = q[2] - r[2];
    nrm[0] = wy * uz - wz * uy;
    nrm[1] = wz * ux - wx * uz;
    nrm[2] = wx * uy - wy * ux;
    let l = Math.hypot(nrm[0], nrm[1], nrm[2]) || 1;
    nrm[0] /= l; nrm[1] /= l; nrm[2] /= l;
    if (nrm[0] * p[0] + nrm[1] * p[1] < 0) { nrm[0] = -nrm[0]; nrm[1] = -nrm[1]; nrm[2] = -nrm[2]; }
    // Along the strap, then across it on the surface.
    trunkAt(strapV(a + e), a + e, q);
    trunkAt(strapV(a - e), a - e, r);
    tan[0] = q[0] - r[0]; tan[1] = q[1] - r[1]; tan[2] = q[2] - r[2];
    side[0] = nrm[1] * tan[2] - nrm[2] * tan[1];
    side[1] = nrm[2] * tan[0] - nrm[0] * tan[2];
    side[2] = nrm[0] * tan[1] - nrm[1] * tan[0];
    l = Math.hypot(side[0], side[1], side[2]) || 1;
    side[0] /= l; side[1] /= l; side[2] /= l;
    const hw = STRAP.width / 2;
    // Corners: low-left, top-left, top-right, low-right; each face gets its own pair so the edges stay crisp.
    const corner = (k: number, sx: number, up: number) => {
      for (let c = 0; c < 3; c++) position[3 * k + c] = p[c] + side[c] * sx + nrm[c] * up;
    };
    const faceN = (k: number, x: number, y: number, z: number) => {
      normal[3 * k] = x; normal[3 * k + 1] = y; normal[3 * k + 2] = z;
    };
    const b = i * 8;
    corner(b, -hw, -STRAP.sink); corner(b + 1, -hw, STRAP.lift); // left side face
    corner(b + 2, -hw, STRAP.lift); corner(b + 3, hw, STRAP.lift); // top face
    corner(b + 4, hw, STRAP.lift); corner(b + 5, hw, -STRAP.sink); // right side face
    corner(b + 6, hw, -STRAP.sink); corner(b + 7, -hw, -STRAP.sink); // underside
    faceN(b, -side[0], -side[1], -side[2]); faceN(b + 1, -side[0], -side[1], -side[2]);
    faceN(b + 2, nrm[0], nrm[1], nrm[2]); faceN(b + 3, nrm[0], nrm[1], nrm[2]);
    faceN(b + 4, side[0], side[1], side[2]); faceN(b + 5, side[0], side[1], side[2]);
    faceN(b + 6, -nrm[0], -nrm[1], -nrm[2]); faceN(b + 7, -nrm[0], -nrm[1], -nrm[2]);
    const nb = ((i + 1) % samples) * 8;
    for (let f = 0; f < 4; f++) {
      const a0 = b + 2 * f, a1 = b + 2 * f + 1, b0 = nb + 2 * f, b1 = nb + 2 * f + 1;
      tris.push(a0, a1, b1, a0, b1, b0);
    }
  }
  // Wind to agree with the normals.
  let agree = 0;
  for (let t = 0; t < tris.length; t += 3) {
    const a = 3 * tris[t], b = 3 * tris[t + 1], c = 3 * tris[t + 2];
    const ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2];
    const wx = position[c] - position[a], wy = position[c + 1] - position[a + 1], wz = position[c + 2] - position[a + 2];
    agree += (uy * wz - uz * wy) * normal[a] + (uz * wx - ux * wz) * normal[a + 1] + (ux * wy - uy * wx) * normal[a + 2];
  }
  if (agree < 0)
    for (let t = 0; t < tris.length; t += 3) {
      const x = tris[t + 1];
      tris[t + 1] = tris[t + 2];
      tris[t + 2] = x;
    }
  return { position, normal, index: Uint16Array.from(tris) };
}

/** Where the strap passes angle a round the trunk (the satchel hangs from it on the left flank), in the body frame. */
export function strapAnchor(a: number, out: Float64Array): Float64Array {
  trunkAt(strapV(a), a, out);
  out[1] += PIVOT_Y;
  return out;
}

// ── The rig ──────────────────────────────────────────────────────────

/** What the host passes each frame. */
export type LionInput = {
  /** The game's stride accumulator (game.ts: +110 per radian walked). */
  stride: number;
  /** Speed, 0..1 of top speed, eased. Picks the gait. */
  speed: number;
  /** Ground actually covered this step, fraction of top speed (game.moving). */
  moving: number;
  /** Turning rate, rad/s, + = turning right. */
  turn: number;
  /** Jump phase 0..1, or −1 when not jumping. */
  jump: number;
  carrying: boolean;
  /** Clock and frame time, seconds. */
  time: number;
  dt: number;
};

export function createLion(THREE: Three, ramp: THREE_NS.Texture, colors: { coat: THREE_NS.Color; mane: THREE_NS.Color; paper: THREE_NS.Color }) {
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(d: T) => {
    disposables.push(d);
    return d;
  };
  const toon = (c: THREE_NS.Color) => {
    const m = new THREE.MeshToonMaterial({ color: c, gradientMap: ramp });
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = withRim(shader.fragmentShader, 0.45); // morning light catching the mane's edge
    };
    m.customProgramCacheKey = () => 'morningside-lion';
    return keep(m);
  };

  // ── Palette ──────────────────────────────────────────────────
  const coat = toon(colors.coat);
  const sock = toon(colors.coat.clone().lerp(colors.paper, 0.5));
  const maneRing = toon(colors.mane);
  const maneBack = toon(colors.mane.clone().lerp(colors.coat, 0.22));
  const paper = toon(colors.paper);
  const dark = toon(new THREE.Color('#2e2a28'));
  const earInner = toon(colors.coat.clone().lerp(colors.paper, 0.55));
  const bag = toon(new THREE.Color('#8fc0e0'));
  const strap = toon(new THREE.Color('#e0a93a')); // the one saturated accent: a mustard strap and buckle, so the courier pops
  const shine = keep(new THREE.MeshBasicMaterial({ color: 0xffffff }));

  // ── Geometry ─────────────────────────────────────────────────
  const geo = (s: Surface, dynamic = false) => {
    const g = new THREE.BufferGeometry();
    const pos = new THREE.BufferAttribute(dynamic ? s.position.slice() : s.position, 3);
    const nor = new THREE.BufferAttribute(dynamic ? s.normal.slice() : s.normal, 3);
    if (dynamic) {
      pos.setUsage(THREE.DynamicDrawUsage);
      nor.setUsage(THREE.DynamicDrawUsage);
    }
    g.setAttribute('position', pos);
    g.setAttribute('normal', nor);
    g.setIndex(new THREE.BufferAttribute(s.index, 1));
    g.computeBoundingSphere();
    if (dynamic && g.boundingSphere) g.boundingSphere.radius *= 1.15; // it bends a little
    return keep(g);
  };
  const sphereGeo = keep(new THREE.SphereGeometry(1, 24, 16));
  const boxGeo = keep(new THREE.BoxGeometry(1, 1, 1));
  const pillowGeo = geo(surface(14, 24, superellipsoid(1, 1, 1, 5)));
  const roundGeo = geo(surface(14, 24, superellipsoid(1, 1, 1, 2.6)));

  const mesh = (g: THREE_NS.BufferGeometry, m: THREE_NS.Material, parent: THREE_NS.Object3D, at: V3, scale?: V3) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = true;
    o.position.set(at[0], at[1], at[2]);
    if (scale) o.scale.set(scale[0], scale[1], scale[2]);
    parent.add(o);
    return o;
  };
  const ball = (m: THREE_NS.Material, parent: THREE_NS.Object3D, at: V3, r: V3) => mesh(sphereGeo, m, parent, at, r);
  const node = (parent: THREE_NS.Object3D, at: V3) => {
    const g = new THREE.Group();
    g.position.set(at[0], at[1], at[2]);
    parent.add(g);
    return g;
  };

  const group = new THREE.Group();
  const body = node(group, [0, BODY_Y, 0]); // lifts, pitches, leans
  // The spine: the fore (chest, forelegs, head) and hind (rump, hind legs,
  // tail) pitch against each other about the middle of the back.
  const fore = node(body, [0, PIVOT_Y, 0]);
  const hind = node(body, [0, PIVOT_Y, 0]);
  const inFore = (y: number) => y - PIVOT_Y;

  // ── Trunk: one loft, bent with the spine each frame ───────────
  const trunkRest = surface(40, 40, trunkAt);
  const trunkGeo = geo(trunkRest, true);
  const trunk = mesh(trunkGeo, coat, body, [0, PIVOT_Y, 0]);
  // The strap rides on the trunk (it squashes and bends with it).
  const strapRest = strapBand(96);
  const strapGeo = geo(strapRest, true);
  mesh(strapGeo, strap, trunk, [0, 0, 0]);
  const bendables = [
    { rest: trunkRest, g: trunkGeo },
    { rest: strapRest, g: strapGeo },
  ];
  let bentFlex = 0;

  // ── Legs: a haunch or shoulder, one tapered limb, a pale sock ──
  type Leg = { hip: THREE_NS.Group; knee: THREE_NS.Group; paw: THREE_NS.Group; x: number; z: number; front: boolean; seg: THREE_NS.Group };
  const legs: Leg[] = [];
  const KNEE_R = { front: 0.054, hind: 0.056 };
  const foreUpper = geo(surface(18, 18, taper(0.072, KNEE_R.front, LEG.upper)));
  const hindUpper = geo(surface(18, 18, taper(0.088, KNEE_R.hind, LEG.upper)));
  const foreLower = geo(surface(18, 18, taper(KNEE_R.front, 0.046, LEG.lower)));
  const hindLower = geo(surface(18, 18, taper(KNEE_R.hind, 0.046, LEG.lower)));
  for (const [x, z, front] of [
    [0.1, 0.18, true],
    [-0.1, 0.18, true],
    [0.12, -0.17, false],
    [-0.12, -0.17, false],
  ] as const) {
    const seg = front ? fore : hind;
    const hip = node(seg, [x, inFore(HIP_Y), z]);
    // The haunch: a big round thigh on the flank, so from behind the rump reads as two strong legs.
    if (!front) mesh(roundGeo, coat, hip, [Math.sign(x) * 0.035, 0.0, -0.005], [0.085, 0.13, 0.12]);
    mesh(front ? foreUpper : hindUpper, coat, hip, [0, 0, 0]);
    const knee = node(hip, [0, -LEG.upper, 0]);
    mesh(front ? foreLower : hindLower, coat, knee, [0, 0, 0]);
    const paw = node(knee, [0, -LEG.lower, 0]);
    mesh(roundGeo, sock, paw, [0, -0.028, 0.022], [0.064, 0.048, 0.082]);
    legs.push({ hip, knee, paw, x, z, front, seg });
  }

  // ── Head: face, muzzle, eyes, ears, and the mane around it all ─
  const HEAD_Y = inFore(0.66);
  const head = node(fore, [0, HEAD_Y, 0.33]);
  head.scale.setScalar(1.1); // chibi: the head and mane run big
  ball(coat, head, [0, 0, 0.085], [0.152, 0.142, 0.14]);
  ball(paper, head, [0, -0.05, 0.188], [0.078, 0.05, 0.055]); // muzzle
  ball(dark, head, [0, -0.016, 0.238], [0.033, 0.021, 0.019]); // nose
  // A small smile: two thin dark strokes under the nose, corners up.
  for (const s of [1, -1]) {
    const stroke = mesh(boxGeo, dark, head, [s * 0.018, -0.07, 0.239], [0.026, 0.005, 0.005]);
    stroke.rotation.z = s * 0.5;
  }
  const eyes: THREE_NS.Group[] = [];
  const shines: THREE_NS.Mesh[] = [];
  for (const s of [1, -1]) {
    const eye = node(head, [s * 0.066, 0.028, 0.203]);
    eye.rotation.y = s * 0.32;
    ball(dark, eye, [0, 0, 0], [0.024, 0.032, 0.014]);
    shines.push(ball(shine, eye, [s * 0.004 + 0.004, 0.011, 0.011], [0.008, 0.008, 0.004]));
    eyes.push(eye);
  }

  // The mane: the ring of locks framing the face, and the domed back inside
  // its outline; ears stand just above the ring so the head reads from behind.
  const maneRig = node(head, [0, 0, 0]);
  const centre: V3 = [0, 0, -0.08];
  mesh(geo(surface(30, 144, maneAt(MANE.ring), { centre, k: 0.4 })), maneRing, maneRig, [0, -0.008, 0]);
  mesh(geo(surface(30, 112, maneAt(MANE.back), { centre, k: 0.55 })), maneBack, maneRig, [0, 0, 0]);
  const ears: THREE_NS.Group[] = [];
  for (const s of [1, -1]) {
    // Either side of the crown, standing just proud of the ring's rim: from behind, two round ears say "head".
    const a = Math.PI / 2 - s * 0.68;
    const ear = node(head, [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.03]);
    ear.rotation.z = -s * 0.5;
    mesh(roundGeo, coat, ear, [0, 0.03, 0], [0.05, 0.05, 0.028]);
    mesh(roundGeo, earInner, ear, [0, 0.027, 0.019], [0.03, 0.03, 0.011]);
    ears.push(ear);
  }

  // ── Tail: tapering links meeting radius to radius, and a brush ──
  const tail: THREE_NS.Group[] = [];
  let tailParent: THREE_NS.Object3D = node(hind, [0, inFore(0.53), -0.3]);
  TAIL_REST.forEach((_, i) => {
    const link = node(tailParent, i === 0 ? [0, 0, 0] : [0, 0, -TAIL_LINK]);
    const r0 = 0.03 - i * 0.0026, r1 = 0.03 - (i + 1) * 0.0026;
    const bone = mesh(geo(surface(10, 12, taper(r0, r1, TAIL_LINK))), coat, link, [0, 0, 0]);
    bone.rotation.x = Math.PI / 2; // −y → −z
    link.rotation.set(TAIL_REST[i], TAIL_CURL[i], 0);
    tail.push(link);
    tailParent = link;
  });
  mesh(geo(surface(20, 60, brushAt)), maneRing, tailParent, [0, 0, -TAIL_LINK + 0.012]);

  // ── Satchel: Columbia blue, cream flap, hung from the strap on the left flank ─
  const anchor = strapAnchor(0.28, new Float64Array(3));
  const SATCHEL_Y = anchor[1] + 0.005;
  // It hangs a little proud of the flank, so from behind it peeks out past the haunch.
  const satchel = node(body, [anchor[0] + 0.025, SATCHEL_Y, anchor[2]]);
  mesh(pillowGeo, bag, satchel, [0.052, -0.1, 0], [0.052, 0.084, 0.106]);
  mesh(pillowGeo, paper, satchel, [0.1, -0.06, 0], [0.01, 0.048, 0.104]); // flap
  mesh(pillowGeo, strap, satchel, [0.11, -0.09, 0], [0.006, 0.017, 0.022]); // buckle

  // The letter it carries, tucked in the satchel's open top.
  const letter = mesh(boxGeo, paper, satchel, [0.036, -0.005, 0.015], [0.02, 0.12, 0.16]);
  letter.rotation.set(-0.12, 0, -0.28);

  // ── Motion state: allocated once, reused every frame ─────────
  const weights = new Float64Array(3);
  const gait = createGaitBlend();
  const pose = createBodyPose();
  const jump = createJumpShape();
  const path = new Float64Array(4);
  const hipAt = new Float64Array(3);
  const ik = new Float64Array(2);
  const look = new Float64Array(3);
  const tailOut = new Float64Array(TAIL_REST.length * 2);
  const tailDrive: TailDrive = { pitch: TAIL_REST[0], yaw: TAIL_CURL[0], curl: 1, bendPitch: 0, bendYaw: 0 };
  const tailSprings = Array.from({ length: TAIL_REST.length * 2 }, (_, i) => {
    // Start at rest: absolute angles are the running sums of the rest bends.
    const rest = i & 1 ? TAIL_CURL : TAIL_REST;
    let sum = 0;
    for (let k = 0; k <= i >> 1; k++) sum += rest[k];
    return spring(sum);
  });
  const lean = spring(), surge = spring(), settle = spring();
  const heave = spring(BODY_Y), earBob = spring(BODY_Y), bagBob = spring(BODY_Y);
  const maneRoll = spring(), maneYaw = spring();
  const bagSwing = spring(0.08), bagTip = spring();
  const headYaw = spring(), headPitch = spring();
  /** Which paws are on the ground (1) or in the air (0), updated each frame. */
  const contacts = new Float64Array(4).fill(1);
  let lastStride = NaN;
  let lastSpeed = 0;
  let cycle = 0;
  let move = 0;
  let pace = 0;

  /** update()'s return value, reused every frame. */
  const result = { lift: 0 };

  let inkFixed = false;

  return {
    group,
    letter,
    /** The four paw nodes (front-left, front-right, hind-left, hind-right); their origins are the ankles. */
    paws: legs.map((l) => l.paw),
    contacts,
    /**
     * Pose the lion for this frame. Returns `lift`: world metres the host
     * should raise the group along its up (the jump's arc; 0 otherwise). The
     * returned object is reused: read it, don't keep it.
     */
    update(s: LionInput): { lift: number } {
      // The host turns every part onto the ink layer; the eye highlights stay
      // off it so the outline pass doesn't swallow them into the pupil.
      if (!inkFixed) {
        for (const sh of shines) sh.layers.disable(INK_LAYER);
        inkFixed = true;
      }
      const dt = clamp(Number.isFinite(s.dt) ? s.dt : 0, 0, 0.1);
      const time = Number.isFinite(s.time) ? s.time : 0;
      const speed = clamp(Number.isFinite(s.speed) ? s.speed : 0, 0, 1);
      const turn = clamp(Number.isFinite(s.turn) ? s.turn : 0, -6, 6);
      const moving = Number.isFinite(s.moving) ? Math.abs(s.moving) : 0;

      // ── Gait phase: from ground actually covered, so paws keep pace ──
      let dStride = s.stride - lastStride;
      if (!Number.isFinite(dStride) || Math.abs(dStride) > 4) dStride = 0; // first frame, or a teleport
      lastStride = s.stride;
      const ground = dStride * GROUND_PER_STRIDE;
      if (dt > 0) pace += (Math.abs(ground) / dt - pace) * (1 - Math.exp(-8 * dt));
      gaitWeights(speed, weights);
      blendGait(weights, pace, gait);
      cycle += ground / gait.strideLength;
      move += (clamp(moving / 0.06, 0, 1) - move) * (1 - Math.exp(-10 * dt));
      const idle = 1 - move;
      // Turning on the spot: little steps in place.
      const shuffle = clamp(Math.abs(turn) / 1.6, 0, 1) * idle;
      cycle += Math.abs(turn) * dt * 0.55 * shuffle;
      cycle -= Math.floor(cycle);
      const step = Math.max(move, shuffle);
      const sweep = gait.sweep * (move + 0.25 * shuffle);

      gaitBody(cycle, weights, pose);
      jumpShape(s.jump, jump);

      // ── Whole-body springs: lean into turns, nose down when speeding up ──
      const accel = dt > 0 ? (speed - lastSpeed) / dt : 0;
      lastSpeed = speed;
      springStep(lean, clamp(turn * (0.03 + 0.12 * speed) * move, -0.24, 0.24), 8, 0.65, dt);
      springStep(surge, clamp(accel * 0.035, -0.1, 0.12), 7, 0.55, dt);
      springStep(settle, weightShift(time) * 0.035 * idle, 2.2, 0.9, dt);

      const breath = Math.sin(time * 1.7);
      const bodyY = BODY_Y + (pose.y - gait.crouch) * move - jump.crouch + breath * 0.003 * idle;
      const bodyPitch = pose.pitch * move + surge.x + jump.pitch;
      const bodyRoll = lean.x + pose.roll * move + settle.x;
      const flex = pose.flex * move + jump.flex;
      body.position.y = bodyY;
      body.rotation.x = bodyPitch;
      body.rotation.z = bodyRoll;
      fore.rotation.x = flex * 0.5; // + arches: the chest drops…
      hind.rotation.x = -flex * 0.5; // …and so does the rump

      // The trunk bends with the spine (only when the spine has moved).
      if (Math.abs(flex - bentFlex) > 2e-4) {
        bentFlex = flex;
        for (let k = 0; k < bendables.length; k++) {
          const b = bendables[k];
          const pos = b.g.attributes.position as THREE_NS.BufferAttribute, nor = b.g.attributes.normal as THREE_NS.BufferAttribute;
          bendSpine(b.rest.position, b.rest.normal, flex, pos.array as Float32Array, nor.array as Float32Array);
          pos.needsUpdate = true;
          nor.needsUpdate = true;
        }
      }
      // Squash and stretch the trunk (volume kept), with breathing on top.
      const long = 1 + jump.stretch;
      const thin = 1 / Math.sqrt(long);
      const swell = 1 + breath * 0.014 * idle;
      trunk.scale.set(thin * swell, thin * swell, long);

      // ── Legs: paw targets on the ground, reached by two-bone IK ──
      for (let i = 0; i < 4; i++) {
        const leg = legs[i];
        pawPath(cycle - gait.offsets[i], gait.duty, sweep, gait.lift, leg.front, path);
        // Forepaws land a touch behind the shoulder: the leg is short, and the chest rides high as they reach.
        const home = leg.front ? leg.z - 0.015 : leg.z;
        let tz = home + path[0];
        let ty = LEG.sole + path[1] * step;
        let curl = path[2] * step;
        let down = step > 0.05 ? path[3] : 1;
        if (jump.air > 0) {
          // In the air: hinds drive back off the ground, everything tucks, forepaws reach for the landing.
          const a = jump.air;
          const az = leg.front ? 0.05 * jump.push - 0.06 * jump.tuck + 0.13 * jump.reach : -0.16 * jump.push + 0.09 * jump.tuck - 0.02 * jump.reach;
          const ay = leg.front ? 0.04 * jump.push + 0.13 * jump.tuck + 0.02 * jump.reach : 0.03 * jump.push + 0.12 * jump.tuck + 0.04 * jump.reach;
          const ac = leg.front ? 0.9 * jump.tuck - 0.3 * jump.reach : 0.6 * jump.tuck + 0.5 * jump.push;
          tz += (home + az - tz) * a;
          ty += (LEG.sole + ay - ty) * a;
          curl += (ac - curl) * a;
          down *= 1 - a;
        }
        contacts[i] = down > 0.5 ? 1 : 0;
        const segPitch = leg.front ? fore.rotation.x : hind.rotation.x;
        hipInGround(leg.x, HIP_Y, leg.z, PIVOT_Y, segPitch, bodyY, bodyPitch, bodyRoll, hipAt);
        reachFrom(hipAt, ty, tz, leg.front ? 1 : -1, ik);
        leg.hip.rotation.x = ik[0];
        leg.hip.rotation.z = -bodyRoll * 0.7; // legs stay under the lean
        leg.knee.rotation.x = ik[1];
        leg.paw.rotation.x = curl - (hipAt[2] + ik[0] + ik[1]); // flat on the ground unless curling
      }

      // ── Head: looks around when idle, into turns when moving, held level ──
      glance(time, look);
      springStep(headYaw, look[0] * idle - turn * 0.14 * move, 7, 0.72, dt);
      springStep(headPitch, look[1] * idle, 5, 0.8, dt);
      const tilt = forwardTilt(bodyPitch + fore.rotation.x);
      const proud = s.carrying ? -0.09 : 0;
      head.rotation.x = 0.06 * move + pose.nod * move + headPitch.x + proud + jump.head - 0.85 * tilt + Math.sin(time * 0.5) * 0.025 * idle;
      head.rotation.y = headYaw.x;
      head.rotation.z = -bodyRoll * 0.55 + Math.sin(time * 0.23 + 1) * 0.045 * idle - headYaw.x * 0.12;
      // Steadier than the body: give back over half the gait's bob, and the drop of the chest as it pitches.
      head.position.y = HEAD_Y - pose.y * move * 0.55 + tilt * 0.12 + breath * 0.004 * idle + (s.carrying ? 0.008 : 0);

      // Where the head is heading vertically (body, jump arc, pitch), for the things that hang off it.
      const headH = bodyY + jump.lift / LION_SCALE - tilt * 0.34;

      // Mane: lags the head's rise and fall (flaring, then settling), its lean and its turns.
      springStep(heave, headH, 13, 0.32, dt);
      springStep(maneRoll, bodyRoll, 10, 0.35, dt);
      springStep(maneYaw, headYaw.x, 11, 0.4, dt);
      const jig = clamp(heave.x - headH, -0.06, 0.06);
      maneRig.rotation.x = MANE_TILT - jig * 2.2 + breath * 0.01 * idle;
      maneRig.rotation.z = (maneRoll.x - bodyRoll) * 0.9;
      maneRig.rotation.y = (maneYaw.x - headYaw.x) * 0.7;
      maneRig.scale.set(1 - jig * 0.6, 1 + jig * 1.4, 1);

      // Blink every few seconds and whenever the head turns to a new look.
      const shut = blink(time, idle > 0.5 ? look[2] : 99);
      for (let i = 0; i < eyes.length; i++) eyes[i].scale.y = 1 - 0.9 * shut;

      // Ears: back at speed, flick now and then, bounce on every footfall.
      springStep(earBob, headH, 18, 0.28, dt);
      const earJig = clamp(earBob.x - headH, -0.05, 0.05);
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        const flick = earFlick(time, i) * (0.3 + 0.7 * idle);
        ears[i].rotation.x = -0.35 * speed * move - flick * 0.5 - earJig * 5 + jump.push * 0.3;
        ears[i].rotation.z = side * 0.5 + side * flick * 0.35 + side * earJig * 2;
      }

      // Tail: a spring chain. The root carries the gait (proud at a trot,
      // streaming at a gallop) and the idle swish; the links follow late.
      const swish = Math.sin(time * 1.5) * 0.35 + tailFlick(time) * 0.6;
      tailDrive.pitch = TAIL_REST[0] + pose.tailLift * move + 0.12 * jump.push - 1.5 * jump.crouch + (s.carrying ? 0.1 : 0);
      tailDrive.yaw = TAIL_CURL[0] + pose.tailSway * move + swish * idle - turn * 0.08 * move;
      tailDrive.curl = 1 - 0.6 * weights[2] * move;
      tailDrive.bendPitch = -0.05 * weights[2] * move + 0.08 * jump.tuck;
      tailDrive.bendYaw = -turn * 0.05 * move;
      tailStep(tailSprings, tailDrive, dt, tailOut);
      for (let i = 0; i < tail.length; i++) {
        tail[i].rotation.x = tailOut[2 * i];
        tail[i].rotation.y = tailOut[2 * i + 1];
      }

      // Satchel: a pendulum on the strap. It tries to hang plumb as the body
      // leans and pitches, and bounces on the gait, always a beat late.
      springStep(bagSwing, 0.08 - bodyRoll * 0.85, 9, 0.22, dt);
      springStep(bagTip, -bodyPitch * 0.85 - flex * 0.2, 8, 0.25, dt);
      springStep(bagBob, bodyY + jump.lift / LION_SCALE, 14, 0.3, dt);
      satchel.rotation.z = bagSwing.x;
      satchel.rotation.x = bagTip.x;
      satchel.position.y = SATCHEL_Y + clamp(bagBob.x - bodyY - jump.lift / LION_SCALE, -0.035, 0.035);

      letter.visible = s.carrying;
      result.lift = jump.lift;
      return result;
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/** The forward pitch the head would inherit from the body, softened at extremes. */
const forwardTilt = (a: number) => clamp(a, -0.6, 0.6);

