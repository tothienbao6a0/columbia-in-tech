/*
 * What the planet hides. The world's props are one instanced mesh per shape
 * spanning the whole planet, and every pass (shadow, colour, ink normals)
 * drew all of it: 8.6 M triangles a frame, though from the street the limb
 * hides about two thirds of the props. render.ts sorts each shape's instances by tile
 * of the planet (a cube sphere, `tileOf`) and, when the set of tiles over
 * the horizon (`overHorizon`) changes, packs just those to the front of the
 * instance buffers (`packRuns`) and draws that many: still one draw per
 * shape. (A mesh per tile, culled by three, cut triangles further but took
 * 188 draws a frame to 450–1,670, and the frame got no faster on the street
 * and 60% slower from orbit.)
 */
import type { Vec3 } from './world';

export const CULL = {
  /** Cells along each edge of the cube-sphere's faces: 6 × n² tiles, ~800 m / (4n) across at R = 130. */
  tiles: 10,
  /** Bounding spheres grow by this fraction: foliage rims are pushed out in the shader (FOLIAGE.jitter). */
  pad: 0.15,
} as const;

/** The tile (0 … 6n² − 1) a direction from the planet's centre falls in: cube face, then its n × n cell. */
export function tileOf(dir: Vec3, n: number = CULL.tiles): number {
  const [x, y, z] = dir;
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  let face: number, u: number, v: number;
  if (ax >= ay && ax >= az) (face = x >= 0 ? 0 : 1), (u = y / ax), (v = z / ax);
  else if (ay >= az) (face = y >= 0 ? 2 : 3), (u = x / ay), (v = z / ay);
  else (face = z >= 0 ? 4 : 5), (u = x / az), (v = y / az);
  if (!Number.isFinite(u) || !Number.isFinite(v)) return 0; // the zero vector: any tile will do
  const cell = (t: number) => Math.min(n - 1, Math.max(0, Math.floor(((t + 1) / 2) * n)));
  return face * n * n + cell(u) * n + cell(v);
}

/**
 * Can any of this sphere (`centre`, `radius`) be seen from `eye` over a
 * planet of radius `planet`? Conservative: it says no only when the whole
 * sphere lies behind the planet's limb. A point at radius ρ shows from an
 * eye at radius e while the angle between them is under acos(planet/e) +
 * acos(planet/ρ); the sphere reaches out to |centre| + radius and spreads
 * asin(radius/|centre|) either side of its centre.
 */
export function overHorizon(eye: Vec3, centre: Vec3, radius: number, planet: number): boolean {
  const e = Math.hypot(eye[0], eye[1], eye[2]);
  const c = Math.hypot(centre[0], centre[1], centre[2]);
  if (e <= planet || c <= radius) return true; // inside the planet, or the sphere holds its centre
  const cos = (eye[0] * centre[0] + eye[1] * centre[1] + eye[2] * centre[2]) / (e * c);
  const angle = Math.acos(Math.min(1, Math.max(-1, cos)));
  const reach = Math.acos(planet / e) + Math.acos(Math.min(1, planet / (c + radius))) + Math.asin(Math.min(1, radius / c));
  return angle <= reach;
}

/** The sphere round a set of spheres (xyz centres, flat, and their radii): centred on their bounding box. */
export function enclose(centres: ArrayLike<number>, radii: ArrayLike<number>): { centre: Vec3; radius: number } {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < radii.length; i++)
    for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], centres[i * 3 + k])), (hi[k] = Math.max(hi[k], centres[i * 3 + k]));
  if (!radii.length) return { centre: [0, 0, 0], radius: 0 };
  const centre: Vec3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  let radius = 0;
  for (let i = 0; i < radii.length; i++)
    radius = Math.max(radius, Math.hypot(centres[i * 3] - centre[0], centres[i * 3 + 1] - centre[1], centres[i * 3 + 2] - centre[2]) + radii[i]);
  return { centre, radius };
}

/** A tile's instances: `count` items from `start`, in the buffers sorted by tile. */
export type Run = { start: number; count: number };
/** One per-instance buffer: the full sorted copy, the buffer drawn from, and floats per item. */
export type Stream = { src: Float32Array; dst: Float32Array; stride: number };

/** Copy the visible runs' items to the front of every stream's `dst`, in order; returns how many items it packed. */
export function packRuns(runs: readonly Run[], visible: ArrayLike<boolean | number>, streams: readonly Stream[]): number {
  let n = 0;
  for (let r = 0; r < runs.length; r++) {
    if (!visible[r]) continue;
    const { start, count } = runs[r];
    for (const { src, dst, stride } of streams) dst.set(src.subarray(start * stride, (start + count) * stride), n * stride);
    n += count;
  }
  return n;
}
