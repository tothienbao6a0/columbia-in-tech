/**
 * The world of "Morning on Morningside", pure. A tiny planet (radius R
 * metres) with one loop road around its equator: W 116th St carried round
 * the planet, walked west. College Walk out through the Broadway gate, across
 * Broadway and along 116th to Riverside Drive, south down the river
 * promenade, then (the far side of the planet joins Manhattan's west edge to
 * its east) up out of Morningside Park, over Morningside Drive and Amsterdam
 * and back in by the Amsterdam gate. Everything is placed by its distance
 * along the loop (s, metres) and its offset to the left/right of it, so the
 * layout reads like a street plan. Right of travel is north everywhere but
 * Riverside, where the loop runs south and the right is the Hudson.
 *
 * Planet space: y is the loop's pole; the loop runs round the equator
 * (y = 0) with s = 0 at +z and s increasing toward +x.
 */

export type Vec3 = [number, number, number];

/**
 * Planet radius, metres. Small like Messenger's (the horizon is ~25 m away),
 * but not so small that a building's ends lift off the curve: at 85 m a
 * real-size Low Library (57 × 60 m) stood on a 5 m drop at its corners.
 */
export const R = 130;
export const LOOP = 2 * Math.PI * R;
/** The street plan was drawn for an 85 m planet; positions along the loop scale by this. */
export const K = R / 85;

/**
 * Stretches of the loop, by s (metres). college-walk: Amsterdam gate to
 * Broadway gate, Low's axis at s = 0. broadway: Broadway itself, then 116th
 * past Barnard and Claremont to Riverside Drive. riverside: the promenade
 * south along the Hudson. morningside: Morningside Park, Morningside Drive,
 * 116th to Amsterdam. campus-east: inside the Amsterdam gate.
 */
export const ZONES = [
  { name: 'college-walk', from: -70 * K, to: 72 * K },
  { name: 'broadway', from: 72 * K, to: 200 * K },
  { name: 'riverside', from: 200 * K, to: 320 * K },
  { name: 'morningside', from: 320 * K, to: 452 * K },
  { name: 'campus-east', from: 452 * K, to: LOOP - 70 * K },
] as const;

export type Zone = (typeof ZONES)[number]['name'];

export const wrap = (s: number) => ((s % LOOP) + LOOP) % LOOP;

export function zoneAt(s: number): Zone {
  const w = wrap(s);
  for (const z of ZONES) {
    const from = wrap(z.from), to = wrap(z.to);
    if (from < to ? w >= from && w < to : w >= from || w < to) return z.name;
  }
  return 'college-walk';
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** A local frame on the planet: up out of it, forward along the loop, right of forward. */
export type Frame = { up: Vec3; forward: Vec3; right: Vec3 };

/**
 * The point s metres along the loop and `offset` metres to its right
 * (negative = left), as a unit direction plus the frame there.
 */
export function onLoop(s: number, offset = 0): Frame & { dir: Vec3 } {
  const a = s / R, b = offset / R;
  // On the loop: (sin a, 0, cos a). Offsetting right tilts toward −y.
  const dir: Vec3 = norm([Math.sin(a) * Math.cos(b), -Math.sin(b), Math.cos(a) * Math.cos(b)]);
  const forward = norm([Math.cos(a), 0, -Math.sin(a)].map((v, k) => v - dir[k] * dot([Math.cos(a), 0, -Math.sin(a)], dir)) as Vec3);
  const right = cross(forward, dir);
  return { dir, up: dir, forward, right };
}

/** Where (s, offset) a planet direction lies on the loop's street plan. */
export function toStreet(p: Vec3): { s: number; offset: number } {
  const n = norm(p);
  return { s: wrap(Math.atan2(n[0], n[2]) * R), offset: -Math.asin(Math.max(-1, Math.min(1, n[1]))) * R };
}

/**
 * A placement in the street plan: a prop's origin at (s, offset), turned so
 * its front faces the loop (props on the right face left, and vice versa),
 * plus an extra turn in radians.
 */
export type Placement = {
  prop: string;
  s: number;
  offset: number;
  turn?: number;
  /** Laid along the road (z runs forward along the loop) instead of facing it. */
  along?: boolean;
  /** For `along` props: run backward from s, so the prop's +x points right of travel (still right-handed). */
  reverse?: boolean;
  /** Uniform scale for a rigid prop: monuments shrink to tiny-planet size. */
  scale?: number;
  seed?: number;
  opts?: Record<string, number>;
};

/**
 * The frame a placed prop stands in: x along its own right, y up, z its back.
 * Props whose `offset` is positive (right of the loop) face −right, i.e.
 * toward the loop; those on the left face +right.
 */
export function propFrame(pl: Placement): { origin: Vec3; x: Vec3; y: Vec3; z: Vec3 } {
  const f = onLoop(pl.s, pl.offset);
  if (pl.along) {
    // z along the loop, x = y × z (left of travel; right of travel when reversed), right-handed either way.
    const z = pl.reverse ? (f.forward.map((v) => -v) as Vec3) : f.forward;
    return { origin: f.dir.map((v) => v * R) as Vec3, x: cross(f.up, z), y: f.up, z };
  }
  // Front faces the road: on the right side, the prop's −z points at −right.
  const side = pl.offset >= 0 ? 1 : -1;
  let back: Vec3 = f.right.map((v) => v * side) as Vec3; // +z of the prop: away from the road
  const t = pl.turn ?? 0;
  if (t) {
    const c = Math.cos(t), sn = Math.sin(t);
    const fwd = f.forward;
    back = norm(back.map((v, k) => v * c + fwd[k] * sn * side) as Vec3);
  }
  const y = f.up;
  const x = cross(y, back); // right-handed: x = y × z
  return { origin: f.dir.map((v) => v * R) as Vec3, x, y, z: back };
}

/** Ground surface at a point of the street plan. */
export type Ground = 'paving' | 'lawn' | 'asphalt' | 'sidewalk' | 'water' | 'gravel';

/**
 * What the ground is at (s, offset): the loop is paved (College Walk) or a
 * road with sidewalks (Broadway, Morningside), with lawns beside the walk
 * on campus and the Hudson beyond Riverside's wall.
 */
export function groundAt(s: number, offset: number): Ground {
  const z = zoneAt(s), o = Math.abs(offset);
  switch (z) {
    case 'college-walk':
    case 'campus-east':
      if (o < 7) return 'paving';
      return o < 40 ? 'lawn' : 'paving';
    case 'broadway':
    case 'morningside':
      if (o < 6) return 'asphalt';
      return 'sidewalk';
    case 'riverside':
      if (offset > 16) return 'water';
      if (o < 5) return 'paving';
      return offset < -7 ? 'lawn' : 'gravel';
  }
}
