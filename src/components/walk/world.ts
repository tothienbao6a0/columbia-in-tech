/**
 * The world of the hero, pure: the two cities the community lives and works
 * in, on one tiny planet (radius R metres) with one loop road around its
 * equator. One half is New York: a square like Madison Square with the
 * Flatiron on its axis, then Broadway down to the water. The other is San
 * Francisco: the Embarcadero along the bay, then a street of painted ladies
 * into downtown, and round to New York again. Everything is placed by its
 * distance along the loop (s, metres) and its offset to the left/right of
 * it, so the layout reads like a street plan. The road bends (BENDS): the
 * plan is laid out as if it were straight, and onLoop/toStreet carry it round.
 * Side streets run off it to an avenue round each side (SIDE_STREETS).
 *
 * Planet space: y is the loop's pole; the loop runs round the equator
 * (y = 0) with s = 0 at +z and s increasing toward +x.
 */

export type Vec3 = [number, number, number];

/**
 * Planet radius, metres. Small like Messenger's (the horizon is ~25 m away),
 * but not so small that a building's ends lift off the curve: at 85 m a
 * landmark 57 × 60 m stood on a 5 m drop at its corners.
 */
export const R = 130;
export const LOOP = 2 * Math.PI * R;
/** The street plan was drawn for an 85 m planet; positions along the loop scale by this. */
export const K = R / 85;

/**
 * Stretches of the loop, by s (metres).
 *
 *   square       New York: the paved walk through the park, the Flatiron's axis at s = 0.
 *   broadway     New York: shops, lofts, apartment houses, down to the water.
 *   embarcadero  San Francisco: the promenade, the bay on the right, downtown on the left.
 *   hillside     San Francisco: painted ladies, victorian rows, the Pyramid.
 *   square-east  New York again: the square's other end.
 */
export const ZONES = [
  { name: 'square', from: -70 * K, to: 72 * K },
  { name: 'broadway', from: 72 * K, to: 200 * K },
  { name: 'embarcadero', from: 200 * K, to: 320 * K },
  { name: 'hillside', from: 320 * K, to: 452 * K },
  { name: 'square-east', from: 452 * K, to: LOOP - 70 * K },
] as const;

export type Zone = (typeof ZONES)[number]['name'];

export const wrap = (s: number) => ((s % LOOP) + LOOP) % LOOP;

export function zoneAt(s: number): Zone {
  const w = wrap(s);
  for (const z of ZONES) {
    const from = wrap(z.from), to = wrap(z.to);
    if (from < to ? w >= from && w < to : w >= from || w < to) return z.name;
  }
  return 'square';
}

export type City = 'new-york' | 'san-francisco';

/** San Francisco's half of the loop, metres: from the water's edge to the far end of its street. The rest is New York. */
export const SAN_FRANCISCO = { from: 200 * K, to: 452 * K } as const;

/** Which city stands at s. */
export const cityAt = (s: number): City => {
  const w = wrap(s);
  return w >= SAN_FRANCISCO.from && w < SAN_FRANCISCO.to ? 'san-francisco' : 'new-york';
};

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// ── The road's bends ─────────────────────────────────────────────────

/**
 * Where the road leaves the equator, metres: each bend swings it `reach` to the right (negative = left) and
 * back over [at − half, at + half], a raised cosine, so it is level again where the next one takes over. On
 * the two streets every block is one bend, out and back between a junction and the next: standing at a corner
 * you see the far side's fronts swing across the end of the view. The square runs straight. The Embarcadero
 * curves gently, like the bay it follows.
 */
export const BENDS: readonly { at: number; half: number; reach: number }[] = [
  { at: 110.5 * K, half: 25.5 * K, reach: 14 }, // Broadway, first block
  { at: 161.5 * K, half: 25.5 * K, reach: -14 }, // Broadway, second block
  { at: 260 * K, half: 56 * K, reach: -9 }, // the Embarcadero
  { at: 353.5 * K, half: 32.5 * K, reach: 13 }, // the painted ladies' hill
  { at: 412.5 * K, half: 26.5 * K, reach: -14 }, // downtown San Francisco
];

/** The whole street plan swings with the road out to |offset| `from`, then less and less, none of it by `to`: the caps (fabric.ts CAP.from = 80) keep their own grid. */
export const BEND_FADE = { from: 14, to: 79 } as const;

/** How far right of the equator the road's centre line runs at s, metres. */
export function bendAt(s: number): number {
  const w = wrap(s);
  let c = 0;
  for (const b of BENDS) {
    const d = w - b.at;
    if (d > -b.half && d < b.half) c += (b.reach / 2) * (1 + Math.cos((Math.PI * d) / b.half));
  }
  return c;
}

/** The centre line's slope there: metres to the right per metre of s. */
export function roadSlope(s: number): number {
  const w = wrap(s);
  let c = 0;
  for (const b of BENDS) {
    const d = w - b.at;
    if (d > -b.half && d < b.half) c -= ((b.reach * Math.PI) / (2 * b.half)) * Math.sin((Math.PI * d) / b.half);
  }
  return c;
}

const fadeAt = (o: number) => {
  const t = Math.min(1, Math.max(0, (Math.abs(o) - BEND_FADE.from) / (BEND_FADE.to - BEND_FADE.from)));
  return 1 - t * t * (3 - 2 * t);
};
/** d(fadeAt)/d(offset). */
const fadeSlope = (o: number) => {
  const w = BEND_FADE.to - BEND_FADE.from, t = (Math.abs(o) - BEND_FADE.from) / w;
  return t <= 0 || t >= 1 ? 0 : ((-6 * t * (1 - t)) / w) * Math.sign(o);
};

/**
 * Metres right of the equator (latitude) of the point `offset` metres right of the road at s. The offset runs
 * along the meridian, stretched by the slope's secant, so it stays the true distance to the road: a sidewalk
 * keeps its width round a bend. s stays the longitude, so nothing that only reads s need know of the bends.
 */
export function latitudeAt(s: number, offset: number): number {
  const c = bendAt(s), m = roadSlope(s);
  return offset + (c + (Math.sqrt(1 + m * m) - 1) * offset) * fadeAt(offset);
}

/** The inverse of latitudeAt: metres right of the road for a latitude (metres) at s. Newton; exact on the straight and within BEND_FADE.from. */
export function offsetAt(s: number, latitude: number): number {
  const c = bendAt(s), m = roadSlope(s), q = Math.sqrt(1 + m * m) - 1;
  if (!c && !q) return latitude;
  let o = (latitude - c) / (1 + q);
  if (Math.abs(o) <= BEND_FADE.from) return o;
  o = latitude - c * fadeAt(latitude);
  for (let i = 0; i < 12; i++) {
    const F = fadeAt(o), e = o + (c + q * o) * F - latitude;
    if (Math.abs(e) < 1e-10) break;
    o -= e / (1 + q * F + (c + q * o) * fadeSlope(o));
  }
  return o;
}

/** d(latitudeAt)/ds at fixed offset: how steeply a line kept `offset` metres off the road runs. */
export function latitudeSlope(s: number, offset: number): number {
  const F = fadeAt(offset);
  if (!F) return 0;
  const m = roadSlope(s), h = 0.05;
  if (!m && !roadSlope(s + h) && !roadSlope(s - h)) return 0;
  const bend = (roadSlope(s + h) - roadSlope(s - h)) / (2 * h);
  return F * (m + (offset * m * bend) / Math.sqrt(1 + m * m));
}

/** A local frame on the planet: up out of it, forward along the loop, right of forward. */
export type Frame = { up: Vec3; forward: Vec3; right: Vec3 };

/** The frame `latitude` metres right of the equator at s, facing along it turned right by the slope `rise`. */
function frameAt(s: number, latitude: number, rise: number): Frame & { dir: Vec3 } {
  const a = s / R, b = latitude / R;
  const sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b);
  // On the equator: (sin a, 0, cos a). Going right tilts toward −y.
  const dir: Vec3 = [sa * cb, -sb, ca * cb];
  // Along +s the parallel is cos b as long as the equator.
  const e = Math.hypot(cb, rise) || 1, x = cb / e, y = rise / e;
  const forward: Vec3 = [ca * x - sa * sb * y, -cb * y, -sa * x - ca * sb * y];
  return { dir, up: dir, forward, right: cross(forward, dir) };
}

/**
 * The point s metres along the loop and `offset` metres to the road's right (negative = left), as a unit
 * direction plus the frame there: forward runs with the road, so what faces it faces it round the bends.
 */
export const onLoop = (s: number, offset = 0): Frame & { dir: Vec3 } => frameAt(s, latitudeAt(s, offset), latitudeSlope(s, offset));

/** The same on the bare equator, no bends: what the orbit camera hangs over, so the globe turns true. */
export const onEquator = (s: number): Frame & { dir: Vec3 } => frameAt(s, 0, 0);

/** Where (s, offset) a planet direction lies on the loop's street plan. */
export function toStreet(p: Vec3): { s: number; offset: number } {
  const n = norm(p);
  const s = wrap(Math.atan2(n[0], n[2]) * R);
  return { s, offset: offsetAt(s, -Math.asin(Math.max(-1, Math.min(1, n[1]))) * R) };
}

// ── The side streets ─────────────────────────────────────────────────

/** A side street's cross-section, metres from its middle: asphalt to `road`, a kerb, sidewalk to `half`; `corner` is the kerb's radius where it meets another street. */
export const SIDE = { road: 3.5, kerb: 0.3, half: 6.2, corner: 2.4 } as const;

/** The perimeter avenue round each side (fabric.ts ring street 0): |offset| kerb to kerb. Side streets run out to it. */
export const AVENUE = { from: 81.6, to: 88.6 } as const;

/** Where the square's own avenue ends and its streets begin, |offset| (the park's kerb, its depth out, and the avenue). */
const PARK_STREET = 27.3;

export type SideStreet = { s: number; side: 1 | -1; from: number };

/**
 * The streets that leave the loop, raw plan s: each runs straight out along its meridian from |offset| `from`
 * (a street's kerb, the square's avenue, downtown's edge on the Embarcadero) to the perimeter avenue, so
 * every block can be walked round. They leave the two streets where a bend has come level: square corners.
 */
export const SIDE_STREETS: readonly SideStreet[] = [
  ...[-40, 40].flatMap((s) => [1, -1].map((side) => ({ s, side, from: PARK_STREET }))),
  ...[85, 136, 187].flatMap((s) => [1, -1].map((side) => ({ s, side, from: 6 }))),
  { s: 243, side: -1, from: 20.25 },
  ...[386, 439].flatMap((s) => [1, -1].map((side) => ({ s, side, from: 6 }))),
].map((x) => ({ s: wrap(x.s * K), side: x.side as 1 | -1, from: x.from }));

/** The junctions on the two streets, metres along the loop: where a side street leaves on both sides. */
export const JUNCTIONS: readonly number[] = [85, 136, 187, 386, 439].map((s) => s * K);

/** Crosswalks each side of a junction, metres from its middle: clear of the side street's rounded kerbs. */
export const CROSS_AT = SIDE.road + SIDE.corner + 2.1;
/** The crosswalks over the two streets, metres along the loop: one each side of every junction. */
export const CROSSWALKS: readonly number[] = JUNCTIONS.flatMap((s) => [s - CROSS_AT, s + CROSS_AT]);

/** Signed shortest way along the loop from b to a, metres. */
export const loopGap = (a: number, b: number) => wrap(a - b + LOOP / 2) - LOOP / 2;

/** The side street nearest (s, offset) on its side of the road, and the true distance from its middle line (signed, + toward +s). */
export function sideStreetAt(s: number, offset: number): { street: SideStreet; across: number } | null {
  let street: SideStreet | null = null, best = Infinity;
  for (const x of SIDE_STREETS) {
    if (x.side * offset <= 0) continue;
    const d = loopGap(s, x.s);
    if (Math.abs(d) < Math.abs(best)) (best = d), (street = x);
  }
  return street && { street, across: best * Math.cos(latitudeAt(s, offset) / R) };
}

/**
 * Metres past the kerb line of the side street (negative on its asphalt), at a point `out` metres from the
 * nearer of the two streets it joins (negative inside them) and `across` from its middle: the kerb rounds the
 * corner at SIDE.corner.
 */
export function sideKerb(across: number, out: number): number {
  const a = out, b = Math.abs(across) - SIDE.road, r = SIDE.corner;
  return a >= r && b >= r ? Math.min(a, b) : r - Math.hypot(Math.max(r - a, 0), Math.max(r - b, 0));
}

/** Where (s, offset) falls on a side street's corridor: metres past its kerb line, or null off it. */
export function onSideStreet(s: number, offset: number): { street: SideStreet; across: number; kerb: number } | null {
  const a = Math.abs(offset);
  if (a <= 5.9 || a >= AVENUE.from) return null;
  const at = sideStreetAt(s, offset);
  if (!at || a <= at.street.from - 0.1 || Math.abs(at.across) > SIDE.half) return null;
  return { ...at, kerb: sideKerb(at.across, Math.min(a - at.street.from, AVENUE.from - a)) };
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
  /** Laid along the road (z runs forward along the loop, `turn` radians to its right) instead of facing it. */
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
    const t = pl.turn ?? 0, c = Math.cos(t), sn = Math.sin(t);
    const way = t ? norm(f.forward.map((v, k) => v * c + f.right[k] * sn) as Vec3) : f.forward;
    const z = pl.reverse ? (way.map((v) => -v) as Vec3) : way;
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

/** Signed distance to a rounded box (negative inside). */
export function sdRoundBox(px: number, py: number, hx: number, hy: number, r: number) {
  const qx = Math.abs(px) - hx + r, qy = Math.abs(py) - hy + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

/**
 * The square: a park with rounded corners laid along the walk, `half` metres each way from the Flatiron's
 * axis and `depth` each side of the walk, and round it a one-lane avenue `avenue` wide.
 */
export const SQUARE = { half: 97, depth: 20.3, corner: 8, avenue: 7 } as const;

/** Metres outside the park's kerb (negative inside it): the avenue is 0…SQUARE.avenue, the city's sidewalk beyond. */
export function outOfPark(s: number, offset: number): number {
  const w = wrap(s);
  return sdRoundBox(w > LOOP / 2 ? w - LOOP : w, offset, SQUARE.half, SQUARE.depth, SQUARE.corner);
}

/** The Embarcadero's pier under the Ferry Building: raw plan s, and how far it stands out into the bay (offset, metres). */
export const PIER = { from: 213, to: 251, out: 33 } as const;
export const onPier = (s: number, offset: number) => {
  const raw = wrap(s) / K;
  return raw >= PIER.from && raw <= PIER.to && offset > 7 && offset <= PIER.out;
};

/** Inland of here (offset) the Embarcadero's lawn ends and downtown's pavement begins. */
export const DOWNTOWN = -20;

/** Rear yards: the inside of a block, behind the rows on all its edges (margin.ts). Metres of |offset| where they begin on each kind of ground, where they end short of the avenue's row, and how far they keep from a side street's middle. */
export const YARD = { square: 40, street: 22, downtown: 32, to: 69, side: 17 } as const;
export function inYard(s: number, offset: number): boolean {
  const a = Math.abs(offset), z = zoneAt(s);
  if (z === 'embarcadero' ? offset > -YARD.downtown : a < (z === 'square' || z === 'square-east' ? YARD.square : YARD.street)) return false;
  return a < YARD.to && Math.abs(sideStreetAt(s, offset)?.across ?? Infinity) > YARD.side;
}

/**
 * What the ground is at (s, offset): a paved walk through the square's park and the avenue round it, a road
 * with sidewalks on the two streets, and on the Embarcadero the promenade, its lawn inland and the bay.
 */
export function groundAt(s: number, offset: number): Ground {
  const side = onSideStreet(s, offset);
  if (side) return side.kerb < 0 ? 'asphalt' : 'sidewalk';
  const z = zoneAt(s), o = Math.abs(offset);
  switch (z) {
    case 'square':
    case 'square-east': {
      if (o < 7) return 'paving';
      const d = outOfPark(s, offset);
      return d < 0 ? 'lawn' : d < SQUARE.avenue ? 'asphalt' : 'sidewalk';
    }
    case 'broadway':
    case 'hillside':
      if (o < 6) return 'asphalt';
      return 'sidewalk';
    case 'embarcadero':
      if (onPier(s, offset)) return 'paving';
      if (offset > 16) return 'water';
      if (o < 5) return 'paving';
      if (offset < DOWNTOWN) return 'sidewalk';
      return offset < -7 ? 'lawn' : 'gravel';
  }
}
