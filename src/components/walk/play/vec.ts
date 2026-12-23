/*
 * Places on the planet as unit directions, and metres over the ground as
 * tangents there, written into what they are given: everything in play/
 * steps every frame, and none of it may allocate.
 */
import type { Quat } from '../toys';
import { R, type Vec3 } from '../world';

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const put = (out: Vec3, a: Vec3): Vec3 => ((out[0] = a[0]), (out[1] = a[1]), (out[2] = a[2]), out);
export const zero = (out: Vec3): Vec3 => ((out[0] = out[1] = out[2] = 0), out);
export const scale = (a: Vec3, k: number): Vec3 => ((a[0] *= k), (a[1] *= k), (a[2] *= k), a);
export const add = (a: Vec3, b: Vec3, k = 1): Vec3 => ((a[0] += b[0] * k), (a[1] += b[1] * k), (a[2] += b[2] * k), a);
export const cross = (a: Vec3, b: Vec3, out: Vec3): Vec3 => {
  const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0];
  (out[0] = x), (out[1] = y), (out[2] = z);
  return out;
};
/** Keep `v` in the ground plane at `dir`. */
export const lay = (v: Vec3, dir: Vec3): Vec3 => add(v, dir, -dot(v, dir));
export const unit = (v: Vec3): Vec3 => scale(v, 1 / (len(v) || 1));

/** From a to b over the ground, metres, a tangent at a. (Straight through: good to a few tens of metres.) */
export const from = (a: Vec3, b: Vec3, out: Vec3): Vec3 => {
  for (let i = 0; i < 3; i++) out[i] = (b[i] - a[i]) * R;
  return lay(out, a);
};
export const far = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * R;

/** The place `v` metres on from `dir` (a tangent there). */
export const onward = (dir: Vec3, v: Vec3, k: number, out: Vec3): Vec3 => {
  for (let i = 0; i < 3; i++) out[i] = dir[i] + (v[i] * k) / R;
  return unit(out);
};
/** Turn the tangent `v` at `dir` by `a` radians to its left. */
export const turn = (v: Vec3, dir: Vec3, a: number): Vec3 => {
  const c = Math.cos(a), s = Math.sin(a), x = dir[1] * v[2] - dir[2] * v[1], y = dir[2] * v[0] - dir[0] * v[2], z = dir[0] * v[1] - dir[1] * v[0];
  (v[0] = v[0] * c + x * s), (v[1] = v[1] * c + y * s), (v[2] = v[2] * c + z * s);
  return v;
};
/** How far round to its left `b` is from `a`, both tangents at `dir`. */
export const angle = (dir: Vec3, a: Vec3, b: Vec3): number =>
  Math.atan2((a[1] * b[2] - a[2] * b[1]) * dir[0] + (a[2] * b[0] - a[0] * b[2]) * dir[1] + (a[0] * b[1] - a[1] * b[0]) * dir[2], dot(a, b));
/** Bring the unit tangent `face` round toward `to`, at most `most` radians. */
export const faceTo = (face: Vec3, dir: Vec3, to: Vec3, most: number): number => {
  const a = angle(dir, face, to), by = Math.max(-most, Math.min(most, a));
  turn(face, dir, by);
  unit(lay(face, dir));
  return by;
};

/** The turn that stands something on `up` with its front (+z) along the unit tangent `face`, its left +x. */
export function stood(up: Vec3, face: Vec3, out: Quat): Quat {
  // Columns: x = up × face, y = up, z = face.
  const xx = up[1] * face[2] - up[2] * face[1], xy = up[2] * face[0] - up[0] * face[2], xz = up[0] * face[1] - up[1] * face[0];
  return fromAxes(xx, xy, xz, up[0], up[1], up[2], face[0], face[1], face[2], out);
}
/** A turn from its three axes. */
export function fromAxes(xx: number, xy: number, xz: number, yx: number, yy: number, yz: number, zx: number, zy: number, zz: number, out: Quat): Quat {
  const t = xx + yy + zz;
  if (t > 0) {
    const s = 0.5 / Math.sqrt(t + 1);
    (out[3] = 0.25 / s), (out[0] = (yz - zy) * s), (out[1] = (zx - xz) * s), (out[2] = (xy - yx) * s);
  } else if (xx > yy && xx > zz) {
    const s = 2 * Math.sqrt(1 + xx - yy - zz);
    (out[3] = (yz - zy) / s), (out[0] = 0.25 * s), (out[1] = (yx + xy) / s), (out[2] = (zx + xz) / s);
  } else if (yy > zz) {
    const s = 2 * Math.sqrt(1 + yy - xx - zz);
    (out[3] = (zx - xz) / s), (out[0] = (yx + xy) / s), (out[1] = 0.25 * s), (out[2] = (zy + yz) / s);
  } else {
    const s = 2 * Math.sqrt(1 + zz - xx - yy);
    (out[3] = (xy - yx) / s), (out[0] = (zx + xz) / s), (out[1] = (zy + yz) / s), (out[2] = 0.25 * s);
  }
  return out;
}
/** Part of the way from a to b, the short way, into a. */
export function ease(a: Quat, b: Quat, k: number): Quat {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  for (let i = 0; i < 4; i++) a[i] += (b[i] * s - a[i]) * k;
  const l = Math.hypot(a[0], a[1], a[2], a[3]) || 1;
  for (let i = 0; i < 4; i++) a[i] /= l;
  return a;
}
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
