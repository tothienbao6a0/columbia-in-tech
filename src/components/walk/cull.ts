/*
 * What not to draw. The world's props are one instanced mesh per shape
 * spanning the whole planet, and every pass (shadow, colour, ink normals)
 * would draw all of it. render.ts sorts each shape's instances by tile of
 * the planet (a cube sphere, `tileOf`), biggest first within a tile, and
 * each frame plans how many of each tile to draw (`planTiles`):
 *   - none behind the planet's limb (`overHorizon`);
 *   - none outside the view, unless it stands in the sun's shadow box, and
 *     only those in the shadow box go to the shadow pass;
 *   - none smaller than a pixel, and round shapes a few pixels across from
 *     a second mesh with fewer sides (LOD).
 * When what must be drawn is not already in the buffers, it packs a plan
 * with some slack to the front of them (`packRuns`), so it repacks every
 * few frames of a turn, not on each. Still one draw per shape and mesh. (A mesh per
 * tile, culled by three, cut triangles further but took 188 draws a frame
 * to 450–1,670, and the frame got no faster on the street and 60% slower
 * from orbit.)
 */
import type { Vec3 } from './world';

export const CULL = {
  /** Cells along each edge of the cube-sphere's faces: 6 × n² tiles, ~800 m / (4n) across at R = 130. */
  tiles: 10,
  /** Bounding spheres grow by this fraction: foliage rims are pushed out in the shader (FOLIAGE.jitter). */
  pad: 0.15,
} as const;

/**
 * Level of detail, in device pixels of a part's bounding radius on screen. Thresholds sit below what the eye
 * can catch, so nothing fades: a part goes when all of it is about a pixel, and at 5 px an 8-sided column
 * is 0.4 px inside a round one.
 */
export const LOD = {
  drop: 0.6,
  round: 5,
  /** A packed plan draws this much further than the frame needs (a fraction of each threshold), and this many metres past the view. */
  ahead: 0.75,
  margin: 6,
  /** Repack once the buffers hold this many times what a fresh plan would. */
  waste: 1.25,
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

/** Nothing on the planet reaches this high, metres. */
const SKY = 120;

/**
 * The camera's near plane `alt` metres up: close to the lens on the street, and from orbit most of the way down to the
 * roofs. A depth buffer spends itself near the lens: at 0.1 m it could not tell faces 25 cm apart from orbit
 * (depth² / near / 2²⁴), and every facade, its glass 5 cm behind its piers, was streaked with the wrong one.
 */
export const nearAt = (alt: number): number => Math.max(0.1, (alt - SKY) / 2);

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

/** How many of `count` radii from `start` (sorted, biggest first) are at least `min`. */
export function countAtLeast(radii: ArrayLike<number>, start: number, count: number, min: number): number {
  let lo = 0, hi = count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (radii[start + mid] >= min) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** How far a point stands inside a frustum's six planes (x, y, z, constant; normals in): the least of its distances, negative outside. */
export function insidePlanes(planes: ArrayLike<number>, x: number, y: number, z: number): number {
  let least = Infinity;
  for (let i = 0; i < planes.length; i += 4) least = Math.min(least, planes[i] * x + planes[i + 1] * y + planes[i + 2] * z + planes[i + 3]);
  return least;
}

/** What a frame is drawn from: the camera's and the shadow camera's frustum planes, and pixels per unit of size over distance. */
export type View = { planes: ArrayLike<number>; sun: ArrayLike<number>; focal: number };

/** Per tile: how many instances (biggest first) to draw at all, how many of those in full, and whether they cast a shadow. */
export type Plan = { drawn: Uint32Array; full: Uint32Array; casts: Uint8Array; total: number };
export const emptyPlan = (tiles: number): Plan => ({ drawn: new Uint32Array(tiles), full: new Uint32Array(tiles), casts: new Uint8Array(tiles), total: 0 });

export type Tiles = {
  runs: readonly Run[];
  /** Each run's bounding sphere: x, y, z, radius. */
  spheres: ArrayLike<number>;
  /** Each instance's bounding radius, biggest first within its run. */
  radii: ArrayLike<number>;
  /** Is there a mesh with fewer sides for the small ones? */
  coarse: boolean;
};

/**
 * What a frame seen from `eye` must draw, into `need`, and the same with slack, into `ahead` (LOD.ahead, LOD.margin): packed,
 * it holds for the next frames too. Without a `view`, everything over the horizon, in full.
 */
export function planTiles(t: Tiles, eye: Vec3, view: View | null, planet: number, need: Plan, ahead: Plan) {
  need.total = ahead.total = 0;
  const centre: Vec3 = [0, 0, 0];
  for (let r = 0; r < t.runs.length; r++) {
    const { start, count } = t.runs[r];
    const x = (centre[0] = t.spheres[r * 4]), y = (centre[1] = t.spheres[r * 4 + 1]), z = (centre[2] = t.spheres[r * 4 + 2]), radius = t.spheres[r * 4 + 3];
    need.drawn[r] = need.full[r] = need.casts[r] = ahead.drawn[r] = ahead.full[r] = ahead.casts[r] = 0;
    const seen = view ? insidePlanes(view.planes, x, y, z) + radius : 0, lit = view ? insidePlanes(view.sun, x, y, z) + radius : 0;
    if (Math.max(seen, lit) < -LOD.margin || !overHorizon(eye, centre, radius, planet)) continue;
    // The size (m) that is one pixel at the tile's nearest point.
    const pixel = view ? Math.max(0, Math.hypot(x - eye[0], y - eye[1], z - eye[2]) - radius) / view.focal : 0;
    const from = t.coarse ? LOD.round * pixel : 0;
    ahead.drawn[r] = countAtLeast(t.radii, start, count, LOD.drop * LOD.ahead * pixel);
    ahead.full[r] = Math.min(ahead.drawn[r], countAtLeast(t.radii, start, count, from * LOD.ahead));
    ahead.casts[r] = lit >= -LOD.margin ? 1 : 0;
    ahead.total += ahead.drawn[r];
    if (Math.max(seen, lit) < 0) continue;
    need.drawn[r] = countAtLeast(t.radii, start, count, LOD.drop * pixel);
    need.full[r] = Math.min(need.drawn[r], countAtLeast(t.radii, start, count, from));
    need.casts[r] = lit >= 0 ? 1 : 0;
    need.total += need.drawn[r];
  }
}

/** Does what is packed hold all a frame needs, without drawing far more than a fresh plan would? */
export function planHolds(packed: Plan, need: Plan, ahead: Plan): boolean {
  if (packed.total > ahead.total * LOD.waste) return false;
  for (let r = 0; r < need.drawn.length; r++) if (need.drawn[r] > packed.drawn[r] || need.full[r] > packed.full[r] || need.casts[r] > packed.casts[r]) return false;
  return true;
}

/** Copy these runs' items to the front of every stream's `dst`, in order; returns how many items it packed. */
export function packRuns(runs: Iterable<Run>, streams: readonly Stream[]): number {
  let n = 0;
  for (const { start, count } of runs) {
    if (!count) continue;
    for (const { src, dst, stride } of streams) dst.set(src.subarray(start * stride, (start + count) * stride), n * stride);
    n += count;
  }
  return n;
}
