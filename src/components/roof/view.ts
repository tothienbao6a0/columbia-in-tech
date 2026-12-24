/*
 * How the roof is seen: one held camera for a wide screen and one for a tall
 * one. The picture (public/roof/) was taken through them, and the live scene
 * looks through them, so both lie exactly over each other whatever the
 * window's shape, and where a guest comes out is arithmetic. Points are the
 * plan's (plan.ts): x right, y up, z away, metres. No three.js here.
 */
export type Vec = readonly [number, number, number];
export type View = { eye: Vec; look: Vec; /** Degrees, top to bottom, at the picture's own shape. */ fov: number; width: number; height: number };
export type Shape = 'wide' | 'tall';

export const VIEWS: Record<Shape, View> = {
  wide: { eye: [0, 22, -21.5], look: [0, 0, 1.5], fov: 32, width: 2880, height: 1800 },
  tall: { eye: [0.6, 29, -28.5], look: [0.6, 0, 4.4], fov: 35, width: 1200, height: 2400 },
};

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec): Vec => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Where a point comes out in the picture, as fractions from its top left corner. */
export function seen(p: Vec, view: View): [number, number] {
  const f = unit(sub(view.look, view.eye)), r = unit([f[2], 0, -f[0]]), u: Vec = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  const d = sub(p, view.eye), k = 1 / (Math.tan((view.fov * Math.PI) / 360) * dot(d, f));
  return [0.5 + (dot(d, r) * k * view.height) / view.width / 2, 0.5 - (dot(d, u) * k) / 2];
}

/** The live camera's field of view in a window of this shape (width over height), so that it shows what the picture does laid to cover it. */
export function fovFor(view: View, aspect: number): number {
  const own = view.width / view.height, half = Math.tan((view.fov * Math.PI) / 360);
  return (Math.atan(aspect > own ? (half * own) / aspect : half) * 360) / Math.PI;
}
