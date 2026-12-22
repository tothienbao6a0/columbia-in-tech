/**
 * The city beyond the street: the rest of the tiny planet covered in town,
 * after Messenger, whose planet is built up from pole to pole. Beyond the
 * street plan (layout.ts) and its margin (margin.ts) the two polar caps are laid out as a street grid and built up in
 * the dress of the city they back onto (world.ts cityAt): New York in brick,
 * brownstone and limestone, its slabs stepping up into towers toward the
 * pole; San Francisco in low pastel rows under gables. A park surrounds each
 * pole, with a park block and a church in its churchyard on each cap.
 *
 * The grid follows the planet: ring streets run parallel to the loop (lines
 * of constant offset), avenues cross them along meridians. Each block row has
 * its own number of blocks round the planet, fewer toward the pole, so
 * blocks stay ~46 m long; avenues are a constant width in metres, so blocks
 * taper into wedges near the pole. ground.ts paints the same grid (asphalt,
 * kerbs, sidewalks, rear yards, lawns) from capSurfaceAt's maths.
 *
 * Each block is two strips of lots back to back, fronting the ring street on
 * either side, with rear yards between. Buildings are rigid boxes in their
 * own tangent frame (x along the ring street, y up, z across it), fitted
 * numerically so every corner lands inside its lot's slot on the sphere.
 * Heights stay low near the loop (4 storeys) and rise toward the pole (to 13
 * in New York, 6 in San Francisco), so from the street they sink below the
 * curve and from orbit the city rises toward the face of the disc.
 *
 * The perimeter avenue (ring street 0) is walked: the side streets come out on
 * it. The first row's fronts are drawn for the eye, the rest for the roofs and
 * orbit (lotDetail, fabric-buildings.ts), and trees, lamps and parked cars
 * line it. fabricSolidAt answers what is solid.
 *
 * Coordinates: s (metres along the loop) and offset (metres right of it), as
 * world.ts; `a` is |offset|, the distance from the loop. Everything here is
 * pure and computed once; createFabric only hands the parts to buildParts.
 */
import type * as THREE_NS from 'three';
import { buildingParts, type Detail } from './fabric-buildings';
import { box, cylinder, gable, mulberry32, pyramid, sphere, type Part, type Tone } from './kit';
import { INK_LAYER } from './ink';
import { CAR, KERB, vehicleParts } from './vehicles';
import { lampPost } from './props/street';
import { coverOf, type Cover, type Mass } from './masses';
import { buildParts, type CanopyPart, type PlacedPart, type PropFrame } from './render';
import { LOOP, R, SIDE, SIDE_STREETS, cityAt, norm, onLoop, toStreet, wrap, type City, type Vec3 } from './world';

type Three = typeof THREE_NS;

/** The cap's plan, metres. */
export const CAP = {
  /**
   * |offset| where the cap begins (the outer face of its granite edge). The
   * street plan's farthest part stays within 74 m, so this keeps the city
   * clear of it all round.
   */
  from: 80,
  /** The granite edge along the cap's outer face (a quay where it meets the bay). */
  edge: 0.3,
  /** Kerb width at every street's edge. */
  kerb: 0.25,
  /** Sidewalk, kerb included. */
  sidewalk: 1.6,
  /** Ring streets and avenues, kerb to kerb. */
  street: 7,
  /** A block row across, kerb to kerb: two lots back to back. */
  depth: 25,
  /** Block rows on each cap, between the perimeter and the polar park. */
  rows: 3,
  /** Target block length (kerb to kerb) at a row's middle. */
  blockLength: 46,
  storey: 3.2,
  /** Between neighbouring lots, at their closest. */
  gap: 0.12,
  /** Between the two strips' rear lot lines. */
  rear: 0.5,
  /** The polar park's ring path (metres from the pole) and its round central plaza. */
  path: [9.5, 11] as const,
  plaza: 4,
} as const;

/** |offset| of the poles. */
export const POLE = (Math.PI / 2) * R;
/** One ring street and one block row. */
export const PITCH = CAP.street + CAP.depth;

/** Ring street k (0 = the perimeter avenue) as an |offset| band. k runs 0..CAP.rows. */
export function ringStreet(k: number): { o0: number; o1: number } {
  const o0 = CAP.from + CAP.sidewalk + k * PITCH;
  return { o0, o1: o0 + CAP.street };
}

/** Block row k (kerb to kerb) as an |offset| band. k runs 0..CAP.rows − 1. */
export function blockRow(k: number): { o0: number; o1: number } {
  return { o0: ringStreet(k).o1, o1: ringStreet(k + 1).o0 };
}

/** Where the polar park's kerb begins: past the last ring street. */
export const PARK_EDGE = ringStreet(CAP.rows).o1;
/** The polar park's radius from the pole, kerb included. */
export const POLE_RADIUS = POLE - PARK_EDGE;

/** Blocks round the planet in row k: ~CAP.blockLength long at the row's middle, at least three. */
export function rowColumns(k: number): number {
  const b = blockRow(k);
  const mid = (b.o0 + b.o1) / 2;
  return Math.max(3, Math.round((LOOP * Math.cos(mid / R)) / (CAP.blockLength + CAP.street)));
}

/** One block plus one avenue in row k, in s (metres along the loop at the equator). */
export const columnWidth = (k: number) => LOOP / rowColumns(k);

export type Side = 1 | -1;
const frac = (x: number) => x - Math.floor(x);

/** s of avenue 0 in row k: staggered row to row and cap to cap, so avenues don't run pole to pole. */
export const rowPhase = (side: Side, k: number) => columnWidth(k) * frac(0.618 * (k + 1) + (side > 0 ? 0.25 : 0.75));

/** A block on a cap. */
export type BlockId = { side: Side; row: number; col: number };

/**
 * Blocks that are parks (trees on lawn) and churches in their churchyards.
 * Churches stand in the second row or further: a 32 m spire in the first
 * row cleared the street's horizon by 18 m.
 */
export const PARKS: readonly BlockId[] = [
  { side: 1, row: 0, col: 4 },
  { side: -1, row: 1, col: 5 },
];
export const CHURCHES: readonly BlockId[] = [
  { side: 1, row: 1, col: 2 },
  { side: -1, row: 1, col: 1 },
];
/** Blocks whose interior is lawn, not rear yards. */
export const GREEN: readonly BlockId[] = [...PARKS, ...CHURCHES];

const sameBlock = (a: BlockId, b: BlockId) => a.side === b.side && a.row === b.row && a.col === b.col;
export const isGreen = (b: BlockId) => GREEN.some((g) => sameBlock(g, b));

/* ── The grid on the sphere ───────────────────────────────────────── */

/**
 * Where (s, offset) falls on the cap. `d` is metres in from the nearest
 * street's kerb line (negative on asphalt): the kerb is 0 ≤ d < CAP.kerb,
 * the sidewalk runs to CAP.sidewalk, the block's interior beyond. On the
 * perimeter d runs from ring street 0 out to CAP.sidewalk at the cap's edge.
 */
export type CapCell =
  | { zone: 'loop' }
  | { zone: 'perimeter'; side: Side; d: number }
  | { zone: 'ring'; side: Side; ring: number; d: number }
  | { zone: 'block'; side: Side; row: number; col: number; d: number }
  | { zone: 'pole'; side: Side; d: number; rho: number };

/** Signed s difference a − b, in (−LOOP/2, LOOP/2]. */
export const sDiff = (a: number, b: number) => {
  const d = wrap(a - b);
  return d > LOOP / 2 ? d - LOOP : d;
};

export function capCell(s: number, offset: number): CapCell {
  const a = Math.abs(offset);
  if (a < CAP.from) return { zone: 'loop' };
  const side: Side = offset > 0 ? 1 : -1;
  const rel = a - CAP.from - CAP.sidewalk;
  if (rel < 0) return { zone: 'perimeter', side, d: -rel };
  if (a >= PARK_EDGE) return { zone: 'pole', side, d: a - PARK_EDGE, rho: POLE - a };
  const k = Math.floor(rel / PITCH);
  const t = rel - k * PITCH;
  if (t < CAP.street) return { zone: 'ring', side, ring: k, d: -Math.min(t, CAP.street - t) };
  const cw = columnWidth(k);
  const u = wrap(s - rowPhase(side, k));
  const col = Math.min(Math.floor(u / cw), rowColumns(k) - 1);
  const uc = u - col * cw;
  const e = Math.min(uc, cw - uc) * Math.cos(a / R) - CAP.street / 2;
  return { zone: 'block', side, row: k, col, d: Math.min(t - CAP.street, PITCH - t, e) };
}

export type CapSurface = 'kerb' | 'sidewalk' | 'asphalt' | 'yard' | 'lawn' | 'plaza';

/** What the cap's ground is at (s, offset), or null inside the margin (the loop's own ground). ground.ts paints the same. */
export function capSurfaceAt(s: number, offset: number): CapSurface | null {
  const c = capCell(s, offset);
  if (c.zone === 'loop') return null;
  if (c.d < 0) return 'asphalt';
  if (c.d < CAP.kerb) return 'kerb';
  if (c.zone === 'perimeter') return c.d >= CAP.sidewalk - CAP.edge ? 'kerb' : 'sidewalk';
  if (c.d < CAP.sidewalk) return 'sidewalk';
  if (c.zone === 'pole') return (c.rho > CAP.path[0] && c.rho < CAP.path[1]) || c.rho < CAP.plaza ? 'plaza' : 'lawn';
  if (c.zone === 'block') return isGreen(c) ? 'lawn' : 'yard';
  return 'asphalt';
}

/** The block's interior (inside its sidewalks): |offset| band and s range at the poleward edge `aAt` (conservative toward the pole). */
export function blockInterior(b: BlockId, inset = 0, aAt?: number) {
  const r = blockRow(b.row);
  const aLo = r.o0 + CAP.sidewalk + inset, aHi = r.o1 - CAP.sidewalk - inset;
  const cw = columnWidth(b.row);
  const s0 = rowPhase(b.side, b.row) + b.col * cw;
  const delta = (CAP.street / 2 + CAP.sidewalk + inset) / Math.cos((aAt ?? aHi) / R);
  return { aLo, aHi, sA: s0 + delta, sB: s0 + cw - delta };
}

/* ── Frames and fitting ───────────────────────────────────────────── */

/** A tangent frame at (s, offset): x along the ring street (forward), y up, z toward increasing offset. */
export function capFrame(s: number, offset: number): PropFrame {
  const f = onLoop(s, offset);
  return { origin: f.dir.map((v) => v * R) as Vec3, x: f.forward, y: f.up, z: f.right };
}

/** A ground point of a frame, in (s, a) (a = |offset| on `side`). */
function groundPoint(f: PropFrame, side: Side, px: number, pz: number): { s: number; a: number } {
  const p = [0, 1, 2].map((i) => f.origin[i] + f.x[i] * px + f.z[i] * pz) as Vec3;
  const st = toStreet(p);
  return { s: st.s, a: side * st.offset };
}

/**
 * The rectangle's outline on the sphere: corners and edge midpoints. (A
 * flat rectangle's edges project to great-circle arcs: s runs monotonically
 * along them, and an arc bulges poleward at its middle, so these eight
 * points bound it.)
 */
export function rectOutline(f: PropFrame, side: Side, w: number, d: number) {
  const out: { s: number; a: number }[] = [];
  for (const [ux, uz] of [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]) out.push(groundPoint(f, side, (ux * w) / 2, (uz * d) / 2));
  return out;
}

type Bounds = { sA: number; sB: number; aLo: number; aHi: number };

/**
 * Fit a w × d rectangle centred near (s, a) inside `b`: shrink its width to
 * the slot, push it off the strip's edges (anchored to its front when
 * `anchor` is 'lo' or 'hi'). Null if it cannot fit.
 */
export function fitRect(side: Side, s: number, a: number, w: number, d: number, b: Bounds, anchor: 'lo' | 'hi' | 'mid') {
  const eps = 0.02;
  for (let i = 0; i < 12; i++) {
    const f = capFrame(s, side * a);
    const pts = rectOutline(f, side, w, d);
    const ds = pts.map((p) => sDiff(p.s, s));
    const lo = Math.min(...ds), hi = Math.max(...ds);
    const aMin = Math.min(...pts.map((p) => p.a)), aMax = Math.max(...pts.map((p) => p.a));
    const roomLo = sDiff(b.sA, s), roomHi = sDiff(b.sB, s);
    const okS = lo >= roomLo - 1e-9 && hi <= roomHi + 1e-9;
    const okA = aMin >= b.aLo - 1e-9 && aMax <= b.aHi + 1e-9;
    if (okS && okA) return { s, a, w, d, frame: f };
    if (!okS) {
      const k = Math.min(roomHi / hi, roomLo / lo);
      if (!(k > 0)) return null;
      w *= Math.min(k, 1) * (1 - eps);
    }
    if (!okA) {
      if (aMax - aMin > b.aHi - b.aLo) d *= ((b.aHi - b.aLo) / (aMax - aMin)) * (1 - eps);
      else if (aMin < b.aLo) a += b.aLo - aMin + 1e-3;
      else a -= aMax - b.aHi + 1e-3;
      if (anchor === 'lo') a = Math.max(a, b.aLo + d / 2);
      if (anchor === 'hi') a = Math.min(a, b.aHi - d / 2);
    }
    if (w < 2 || d < 2) return null;
  }
  return null;
}

/* ── Heights ──────────────────────────────────────────────────────── */

/**
 * The most storeys a building may have at distance `a` from the loop: 4 in the first strip in either city;
 * New York climbs to 13 toward the pole, San Francisco stops at 6. From the street only the first row's
 * rooftops (a water tower, a cornice) clear the curve; from orbit the city climbs toward the face of the disc.
 */
export const capStoreys = (a: number, city: City = 'new-york') =>
  city === 'new-york' ? Math.max(4, Math.min(13, Math.floor(4 + (a - CAP.from - 12) / 6.5))) : Math.max(4, Math.min(6, Math.floor(4 + (a - CAP.from - 12) / 18)));

/**
 * How far a thing `height` metres tall, `distance` metres along the ground
 * from an eye `eye` metres up, rises above that eye's horizon (negative: it
 * is hidden by the curve).
 */
export function riseOverHorizon(distance: number, height: number, eye: number): number {
  const th = Math.acos(R / (R + eye));
  const t = distance / R;
  if (t <= th) return height;
  return height - (R / Math.cos(t - th) - R);
}

/* ── Lots and what stands on them ─────────────────────────────────── */

export type Lot = BlockId & {
  strip: 0 | 1;
  kind: 'rowhouse' | 'slab';
  /** Centre: s, and signed offset. */
  s: number;
  offset: number;
  /** Size in true metres: along the street (x) and across (z). */
  w: number;
  d: number;
  storeys: number;
  /** Which way the street front faces in the frame's z. */
  front: 1 | -1;
  /** How closely it is drawn, where its row does not say (lotDetail). */
  detail?: Detail;
  /** Which end (frame x) faces an avenue: −1, 1, or 0 mid-block. */
  corner: -1 | 0 | 1;
  /** What hides its ends at x−, x+ (masses.ts coverOf). */
  cover?: readonly [Cover, Cover];
  /** The slot it was fitted into (s range, |offset| band). */
  slot: Bounds;
  frame: PropFrame;
  seed: number;
};

/** Something solid on the cap, for collision: a w × d rectangle in its frame. */
export type Solid = { key: string; frame: PropFrame; hx: number; hz: number };

type Rng = () => number;
const blockKey = (b: BlockId) => `${b.side}:${b.row}:${b.col}`;
const poleKey = (side: Side) => `${side}:pole`;
/** The key of everything standing on the perimeter avenue. */
const PERIMETER = 'perimeter';
const seedOf = (b: BlockId, n = 0) => (((b.side > 0 ? 1 : 2) * 1000 + b.row * 100 + b.col) * 7919 + n * 104729) >>> 0;

/** Every block on both caps. */
export function allBlocks(): BlockId[] {
  const out: BlockId[] = [];
  for (const side of [1, -1] as const) for (let row = 0; row < CAP.rows; row++) for (let col = 0; col < rowColumns(row); col++) out.push({ side, row, col });
  return out;
}

/** Lot widths along a strip `length` m long: runs of narrow rowhouses and wide slabs, stretched to fill it exactly. */
export function lotWidths(r: Rng, length: number): { kind: Lot['kind']; w: number }[] {
  const out: { kind: Lot['kind']; w: number }[] = [];
  let sum = 0;
  while (sum < length) {
    if (r() < 0.45) {
      const n = 2 + Math.floor(r() * 4), w = 5.6 + r() * 1.6;
      for (let i = 0; i < n && sum < length; i++) (out.push({ kind: 'rowhouse', w }), (sum += w));
    } else {
      const w = 11 + r() * 7;
      out.push({ kind: 'slab', w });
      sum += w;
    }
  }
  // Drop an overshooting last lot (rather than squeezing every lot), then stretch to fit.
  const last = out[out.length - 1];
  if (out.length > 1 && sum - length > last.w / 2) (out.pop(), (sum -= last.w));
  const k = length / sum;
  return out.map((l) => ({ ...l, w: l.w * k }));
}

/** The lots of one block, both strips, fitted. */
export function blockLots(b: BlockId): Lot[] {
  const r = mulberry32(seedOf(b));
  const row = blockRow(b.row);
  const mid = (row.o0 + row.o1) / 2;
  const out: Lot[] = [];
  for (const strip of [0, 1] as const) {
    const aLo = strip === 0 ? row.o0 + CAP.sidewalk : mid + CAP.rear / 2;
    const aHi = strip === 0 ? mid - CAP.rear / 2 : row.o1 - CAP.sidewalk;
    const { sA, sB } = blockInterior(b, 0, aHi);
    const cosHi = Math.cos(aHi / R);
    const widths = lotWidths(r, (sB - sA) * cosHi);
    let s0 = sA;
    widths.forEach(({ kind, w }, i) => {
      const slot = { sA: s0, sB: s0 + w / cosHi, aLo, aHi };
      s0 = slot.sB;
      const depth = (aHi - aLo) * (kind === 'rowhouse' ? 0.6 + r() * 0.18 : 0.78 + r() * 0.2);
      const aC = strip === 0 ? aLo + depth / 2 : aHi - depth / 2;
      const fit = fitRect(b.side, (slot.sA + slot.sB) / 2, aC, w - CAP.gap, depth, { ...slot, sA: slot.sA + CAP.gap / 2 / cosHi, sB: slot.sB - CAP.gap / 2 / cosHi }, strip === 0 ? 'lo' : 'hi');
      if (!fit) return;
      const city = cityAt(fit.s), cap = capStoreys(fit.a, city);
      const roll = r();
      const storeys = kind === 'rowhouse' ? Math.min(cap, roll < 0.12 ? 2 : roll < 0.62 ? 3 : roll < 0.92 ? 4 : 5) : Math.min(cap, city === 'new-york' ? 5 + Math.floor(roll * roll * 9) : 3 + Math.floor(roll * 4));
      // Toward the loop is decreasing |offset|: −z on the right cap, +z on the left.
      const front = (strip === 0 ? -b.side : b.side) as 1 | -1;
      out.push({
        ...b,
        strip,
        kind,
        s: wrap(fit.s),
        offset: b.side * fit.a,
        w: fit.w,
        d: fit.d,
        storeys,
        front,
        corner: i === 0 ? -1 : i === widths.length - 1 ? 1 : 0,
        slot,
        frame: fit.frame,
        seed: seedOf(b, out.length + 1),
      });
    });
  }
  // Neighbours in a strip follow one another along s, which is the frame's x.
  return out.map((l, i) => {
    const next = [out[i - 1], out[i + 1]].filter((n) => n?.strip === l.strip).map((n) => lotMass(n!));
    return { ...l, cover: [coverOf(l, lotHeight(l), -1, next), coverOf(l, lotHeight(l), 1, next)] as const };
  });
}

/**
 * How closely a lot is drawn. The first row's fronts line the perimeter
 * avenue, where the walker stands; its backs are seen across that avenue, the rest
 * over the roofs and from orbit. Small screens drop everything a step.
 */
export function lotDetail(lot: Pick<Lot, 'row' | 'strip' | 'detail'>, small: boolean): Detail {
  const d: Detail = lot.detail ?? (lot.row === 0 && lot.strip === 0 ? 'street' : 'far');
  return !small ? d : d === 'street' ? 'near' : 'far';
}

/** The height of a lot's walls, metres. */
export const lotHeight = (lot: Pick<Lot, 'storeys' | 'kind'>) => lot.storeys * CAP.storey + (lot.kind === 'slab' ? 0.5 : 0.3);

/** A lot's building as one box, for what it hides of its neighbours. */
export const lotMass = (lot: Lot): Mass => ({ frame: lot.frame, lo: [-lot.w / 2, -1, -lot.d / 2], hi: [lot.w / 2, lotHeight(lot), lot.d / 2] });

/** The building on a lot, in the lot's frame (fabric-buildings.ts). */
export const lotParts = (lot: Lot, small: boolean): Part[] =>
  buildingParts({
    city: cityAt(lot.s),
    kind: lot.kind,
    w: lot.w,
    d: lot.d,
    storeys: lot.storeys,
    h: lotHeight(lot),
    front: lot.front,
    corner: lot.corner,
    cover: lot.cover,
    detail: lotDetail(lot, small),
    lean: small,
    seed: lot.seed,
  });

/** A park tree: a trunk and one or two clumps, the clumps sharing one crown (render.ts foliage). `lift` makes it a street tree: that much more bare trunk, and a narrower crown. */
export function treeParts(seed: number, small: boolean, lift = 0): CanopyPart[] {
  const r = mulberry32(seed);
  const trunk = 2.2 + r() * 0.8 + lift;
  const clumps: Part[] = [sphere(0, trunk - 0.6, 0, (3.8 + r() * 1.4) * (lift ? 0.75 : 1), r() < 0.6 ? 'leaf' : 'leafDeep')];
  if (!small) {
    const a = r() * Math.PI * 2;
    clumps.push(sphere(Math.cos(a) * 1.1, trunk + 0.4, Math.sin(a) * 1.1, 2.8 + r() * 1.0, r() < 0.5 ? 'leaf' : 'leafDeep'));
  }
  const cs = clumps.map((c) => [c.at[0], c.at[1] + c.size[1] / 2, c.at[2]] as const);
  const centre: [number, number, number] = [0, 1, 2].map((i) => cs.reduce((t, c) => t + c[i], 0) / cs.length) as [number, number, number];
  const radius = Math.max(...clumps.map((c, i) => Math.hypot(cs[i][0] - centre[0], cs[i][1] - centre[1], cs[i][2] - centre[2]) + c.size[0] / 2));
  return [cylinder(0, 0, 0, 0.45, trunk, 'bark'), ...clumps.map((c) => ({ ...c, canopy: { centre, radius } }))];
}

/** A church in its churchyard: nave under a gable, a west tower with a copper spire. Footprint: length (x) × 9 (z). */
export function churchParts(length: number, seed: number): Part[] {
  const r = mulberry32(seed);
  const stone: Tone = r() < 0.5 ? 'brownstone' : 'limestone';
  const trim: Tone = stone === 'limestone' ? 'granite' : 'limestone';
  const nave = length - 5, xT = -length / 2 + 2.5, xN = xT + 2.5 + nave / 2;
  return [
    box(xN, -1, 0, nave, 11, 9, stone),
    ...gable(xN, 10, 0, nave, 9, 4.5, 'slate'),
    box(xN, 3, 0, nave - 3, 4.5, 9.1, 'glass'), // lancet windows down both sides
    box(xT, -1, 0, 5, 20, 5, stone),
    box(xT, 19, 0, 5.6, 0.5, 5.6, trim),
    box(xT, 13, 0, 3, 3.5, 5.1, 'glass'), // the belfry's openings
    pyramid(xT, 19.5, 0, 5, 13, 5, 'copper'),
  ];
}

/** What stands at each pole: a fountain on the right cap, a column with a statue on the left. */
export function poleCentreParts(side: Side): Part[] {
  if (side > 0) return [cylinder(0, -0.2, 0, 5.4, 0.75, 'granite'), cylinder(0, -0.2, 0, 4.8, 0.8, 'water'), cylinder(0, 0, 0, 0.7, 1.9, 'limestone'), cylinder(0, 1.9, 0, 2, 0.3, 'limestone')];
  return [box(0, -0.5, 0, 3.2, 2.5, 3.2, 'granite'), cylinder(0, 2, 0, 1.1, 9, 'limestone'), box(0, 11, 0, 1.6, 0.5, 1.6, 'limestone'), sphere(0, 11.5, 0, 1.3, 'bronze')];
}

/* ── The perimeter avenue ─────────────────────────────────────────── */

/**
 * What stands along the perimeter avenue: street trees on its outer sidewalk, cars at the kerbs, lamps on
 * the blocks' side. Metres along the avenue between one and the next, and how far off the kerb each stands. The
 * trees are pruned up (`lift`), so you walk and look under them.
 */
const DRESS = {
  tree: { every: 19, a: CAP.from + 0.85, lift: 1.5 },
  lamp: { every: 44, a: CAP.from + CAP.sidewalk + CAP.street + 0.55 },
  car: { every: 36, off: 1.15 },
  /** Kept clear each side of a street's mouth, past its kerb. */
  mouth: 3,
} as const;

/** Is s within the mouth of a street meeting the perimeter avenue: an avenue of the first row, or (`outer`) a side street from the loop? */
export function atMouth(side: Side, s: number, outer: boolean, pad: number = DRESS.mouth): boolean {
  const cos = Math.cos((CAP.from + CAP.sidewalk + CAP.street / 2) / R);
  if (outer) return SIDE_STREETS.some((x) => x.side === side && Math.abs(sDiff(s, x.s)) * cos < SIDE.half + pad);
  const cw = columnWidth(0), u = wrap(s - rowPhase(side, 0)) % cw;
  return Math.min(u, cw - u) * cos < CAP.street / 2 + pad;
}

/** A prop's bold parts only: rivets, flutes and trim under `volume` m³ are lost past a few metres. */
const bold = (parts: readonly Part[], volume: number) => parts.filter((p) => p.size[0] * p.size[1] * p.size[2] > volume);
/** The lamp's collars went with its flutes: one post runs up through what is left. */
const LAMP = [...bold(lampPost().parts, 0.009).filter((p) => p.shape !== 'torus'), cylinder(0, 0, 0, 0.14, 4, 'iron')];
/** The avenues' cars: the streets' own, by turns of kind. Each is six instances, and a silhouette once it is a few pixels tall (render.ts). */
const CARS = [...KERB['new-york'], ...KERB['san-francisco']].map((fit) => vehicleParts(fit.kind, fit.tone));

type Dressing = { frame: PropFrame; parts: Part[]; hx: number; hz: number };

function perimeterDressing(small: boolean): Dressing[] {
  const out: Dressing[] = [];
  for (const side of [1, -1] as const) {
    const r = mulberry32(side > 0 ? 881 : 883);
    const along = (every: number, a: number, put: (s: number, i: number) => void) => {
      const n = Math.round((LOOP * Math.cos(a / R)) / every);
      for (let i = 0; i < n; i++) put(((i + 0.25 + 0.5 * r()) * LOOP) / n, i);
    };
    along(DRESS.tree.every, DRESS.tree.a, (s, i) => {
      if ((small && i % 2) || atMouth(side, s, true)) return;
      out.push({ frame: { ...capFrame(s, side * DRESS.tree.a), tree: true }, parts: treeParts(8000 + i + (side > 0 ? 0 : 500), small, DRESS.tree.lift), hx: 0.35, hz: 0.35 });
    });
    along(DRESS.lamp.every, DRESS.lamp.a, (s, i) => {
      if ((small && i % 2) || atMouth(side, s, false)) return;
      out.push({ frame: capFrame(s, side * DRESS.lamp.a), parts: LAMP, hx: 0.25, hz: 0.25 });
    });
    along(DRESS.car.every, CAP.from + CAP.sidewalk, (s, i) => {
      const outer = r() < 0.5, paint = Math.floor(r() * CARS.length);
      if (small && i % 2) return;
      if (atMouth(side, s, outer, DRESS.mouth + CAR.L / 2)) return;
      const a = CAP.from + CAP.sidewalk + (outer ? DRESS.car.off : CAP.street - DRESS.car.off);
      out.push({ frame: capFrame(s, side * a), parts: CARS[paint]!, hx: CAR.L / 2, hz: CAR.W / 2 });
    });
  }
  return out;
}

export type FabricPlan = {
  lots: Lot[];
  placed: PlacedPart[];
  solids: Solid[];
  trees: number;
};

/** Trees on a jittered grid over a green block's interior (`avoid`: a centred clear box, half-sizes in the interior's own s-metres and offset). */
function blockTrees(b: BlockId, r: Rng, small: boolean, avoid?: { hs: number; ha: number }): { s: number; a: number }[] {
  const { aLo, aHi, sA, sB } = blockInterior(b, 2.6);
  const out: { s: number; a: number }[] = [];
  const cell = 6.5;
  const na = Math.max(1, Math.floor((aHi - aLo) / cell) + 1);
  for (let i = 0; i < na; i++) {
    const a = na === 1 ? (aLo + aHi) / 2 : aLo + ((aHi - aLo) * i) / (na - 1);
    const len = (sB - sA) * Math.cos(aHi / R);
    const ns = Math.max(1, Math.floor(len / cell) + 1);
    for (let j = 0; j < ns; j++) {
      const s = sA + ((sB - sA) * (j + 0.5)) / ns + ((r() - 0.5) * cell * 0.4) / Math.cos(a / R);
      const aj = Math.min(aHi, Math.max(aLo, a + (r() - 0.5) * cell * 0.3));
      if (avoid) {
        const mid = { s: (sA + sB) / 2, a: (aLo + aHi) / 2 };
        if (Math.abs(sDiff(s, mid.s)) * Math.cos(aj / R) < avoid.hs && Math.abs(aj - mid.a) < avoid.ha) continue;
      }
      if (r() < (small ? 0.5 : 0.78)) out.push({ s: Math.min(sB, Math.max(sA, s)), a: aj });
    }
  }
  return out;
}

/** Plan the whole fabric: lots, the parts standing on them, parks, churches, and what is solid. Pure and deterministic. */
export function planFabric(opts: { small: boolean }): FabricPlan {
  const { small } = opts;
  const lots: Lot[] = [];
  const placed: PlacedPart[] = [];
  const solids: Solid[] = [];
  let trees = 0;
  const addTree = (side: Side, s: number, a: number, key: string, seed: number) => {
    const frame = { ...capFrame(s, side * a), tree: true };
    for (const part of treeParts(seed, small)) placed.push({ frame, part });
    solids.push({ key, frame, hx: 0.35, hz: 0.35 });
    trees++;
  };

  for (const b of allBlocks()) {
    const key = blockKey(b);
    const r = mulberry32(seedOf(b, 999));
    if (PARKS.some((p) => sameBlock(p, b))) {
      blockTrees(b, r, small).forEach((t, i) => addTree(b.side, t.s, t.a, key, seedOf(b, 2000 + i)));
      continue;
    }
    if (CHURCHES.some((c) => sameBlock(c, b))) {
      const inner = blockInterior(b);
      const len = Math.min(26, (inner.sB - inner.sA) * Math.cos(inner.aHi / R) - 10);
      const fit = fitRect(b.side, (inner.sA + inner.sB) / 2, (inner.aLo + inner.aHi) / 2, len, 9, inner, 'mid');
      if (fit) {
        for (const part of churchParts(fit.w, seedOf(b, 3000))) placed.push({ frame: fit.frame, part });
        solids.push({ key, frame: fit.frame, hx: fit.w / 2, hz: 4.5 });
        blockTrees(b, r, small, { hs: fit.w / 2 + 3, ha: 4.5 + 2.6 }).forEach((t, i) => addTree(b.side, t.s, t.a, key, seedOf(b, 4000 + i)));
      }
      continue;
    }
    for (const lot of blockLots(b)) {
      lots.push(lot);
      for (const part of lotParts(lot, small)) placed.push({ frame: lot.frame, part });
      solids.push({ key, frame: lot.frame, hx: lot.w / 2, hz: lot.d / 2 });
    }
  }

  // The polar parks: a ring of trees outside the path, a few inside it, the monument at the pole.
  for (const side of [1, -1] as const) {
    const r = mulberry32(side > 0 ? 71 : 73);
    const key = poleKey(side);
    const centre = capFrame(0, side * POLE);
    for (const part of poleCentreParts(side)) placed.push({ frame: centre, part });
    solids.push({ key, frame: centre, hx: 2.7, hz: 2.7 });
    for (const [rho, spacing] of [[14.6, 6], [7, 6.5]] as const) {
      const n = Math.floor((2 * Math.PI * rho) / spacing);
      for (let i = 0; i < n; i++) {
        if (r() > (small ? 0.55 : 0.85)) continue;
        const th = ((i + 0.3 * (r() - 0.5)) / n) * 2 * Math.PI;
        addTree(side, (th / (2 * Math.PI)) * LOOP, POLE - (rho + (r() - 0.5) * 1.2), key, (side > 0 ? 5000 : 6000) + i + Math.round(rho) * 100);
      }
    }
  }
  // The perimeter avenue, the one the side streets come out on.
  for (const { frame, parts, hx, hz } of perimeterDressing(small)) {
    for (const part of parts) placed.push({ frame, part });
    solids.push({ key: PERIMETER, frame, hx, hz });
  }
  return { lots, placed, solids, trees };
}

const plans = new Map<boolean, FabricPlan>();
const planned = (small: boolean) => {
  let p = plans.get(small);
  if (!p) plans.set(small, (p = planFabric({ small })));
  return p;
};

/** The fabric's parts, placed: hand them to buildParts (alone, or with buildWorld()'s). */
export const fabricParts = (opts: { small: boolean }): readonly PlacedPart[] => planned(opts.small).placed;

/** Counts, for budgets and the census. */
export function fabricInfo(opts: { small: boolean }) {
  const p = planned(opts.small);
  const shapes = new Set(p.placed.map((x) => x.part.shape));
  return { lots: p.lots.length, slabs: p.lots.filter((l) => l.kind === 'slab').length, trees: p.trees, instances: p.placed.length, drawCalls: shapes.size, shapes: [...shapes].sort() };
}

/* ── Collision ────────────────────────────────────────────────────── */

/** Eleven numbers a solid: its origin, its x and z axes, its half sizes. */
const SOLID = 11;
/** Cells round the perimeter avenue, each side: ~13 m of it each. */
const AVENUE_CELLS = 48;
type SolidGrid = { blocks: Float64Array[][][]; poles: Float64Array[]; avenue: Float64Array[][] };
let solidGrid: SolidGrid | null = null;

const flat = (solids: readonly Solid[]) => Float64Array.from(solids.flatMap((s) => [...s.frame.origin, ...s.frame.x, ...s.frame.z, s.hx, s.hz]));

/** The plan's solids, by the block, pole or stretch of avenue they stand on. (Small or not, the lots are the same.) */
function gridOfSolids(): SolidGrid {
  const by = new Map<string, Solid[]>();
  for (const s of planned(false).solids) {
    const list = by.get(s.key);
    if (list) list.push(s);
    else by.set(s.key, [s]);
  }
  const at = (key: string) => flat(by.get(key) ?? []);
  const cell = LOOP / AVENUE_CELLS;
  return {
    blocks: ([1, -1] as const).map((side) => Array.from({ length: CAP.rows }, (_, row) => Array.from({ length: rowColumns(row) }, (_, col) => at(blockKey({ side, row, col }))))),
    poles: ([1, -1] as const).map((side) => at(poleKey(side))),
    // A solid goes in every cell its reach touches.
    avenue: ([1, -1] as const).map((side) =>
      Array.from({ length: AVENUE_CELLS }, (_, c) =>
        flat(
          (by.get(PERIMETER) ?? []).filter((s) => {
            const st = toStreet(s.frame.origin);
            return st.offset * side > 0 && Math.abs(sDiff(st.s, (c + 0.5) * cell)) < cell / 2 + (s.hx + 0.5) / Math.cos(st.offset / R);
          }),
        ),
      ),
    ),
  };
}

const CAP_SIN = Math.sin(CAP.from / R);

/**
 * Is this point of the planet (a unit direction) inside anything solid of
 * the outer town: a building, a church, a park tree's trunk, a pole's
 * monument, a lamp or a car on the perimeter avenue? Cheap enough for every
 * step of every walker: off the caps it is one comparison, on them one block
 * is looked up and only its lots are tested. Allocates nothing.
 */
export function fabricSolidAt(p: Vec3): boolean {
  const px = p[0], py = p[1], pz = p[2];
  if (py < CAP_SIN && py > -CAP_SIN) return false;
  // On the caps the plan is latitude and longitude (world.ts BEND_FADE).
  const a = Math.asin(Math.min(1, Math.abs(py))) * R, si = py < 0 ? 0 : 1, side: Side = si ? -1 : 1;
  const rel = a - CAP.from - CAP.sidewalk;
  const g = (solidGrid ??= gridOfSolids());
  let list: Float64Array;
  if (a >= PARK_EDGE) list = g.poles[si]!;
  else {
    const k = Math.max(0, Math.floor(rel / PITCH)), t = rel - k * PITCH;
    const onAvenue = k === 0 && t < CAP.street + CAP.sidewalk - 0.3;
    if (!onAvenue && (t < CAP.street + CAP.sidewalk - 0.3 || t > PITCH - CAP.sidewalk + 0.3)) return false;
    const s = wrap(Math.atan2(px, pz) * R);
    if (onAvenue) list = g.avenue[si]![Math.min(AVENUE_CELLS - 1, Math.floor((s / LOOP) * AVENUE_CELLS))]!;
    else list = g.blocks[si]![k]![Math.min(rowColumns(k) - 1, Math.floor(wrap(s - rowPhase(side, k)) / columnWidth(k)))]!;
  }
  for (let i = 0; i < list.length; i += SOLID) {
    const vx = px * R - list[i]!, vy = py * R - list[i + 1]!, vz = pz * R - list[i + 2]!;
    const lx = vx * list[i + 3]! + vy * list[i + 4]! + vz * list[i + 5]!;
    if (lx >= list[i + 9]! || lx <= -list[i + 9]!) continue;
    const lz = vx * list[i + 6]! + vy * list[i + 7]! + vz * list[i + 8]!;
    if (lz < list[i + 10]! && lz > -list[i + 10]!) return true;
  }
  return false;
}

/** fabricSolidAt for a direction of any length. */
export const fabricBlocked = (p: Vec3): boolean => fabricSolidAt(norm(p));

/**
 * The fabric as its own instanced group: one draw per shape (box, cylinder,
 * cone, sphere, dome, pyramid, wedge: seven), the shared toon material of
 * render.ts with its glass and masonry treatments and near fade, on the ink
 * layer. Built once; nothing runs per frame.
 */
export function createFabric(THREE: Three, tones: Record<Tone, THREE_NS.Color>, ramp: THREE_NS.Texture, opts: { small: boolean }) {
  const built = buildParts(THREE, fabricParts(opts), tones, ramp);
  built.group.name = 'fabric';
  built.group.traverse((o) => o.layers.enable(INK_LAYER));
  return { group: built.group, dispose: built.dispose, info: fabricInfo(opts) };
}
