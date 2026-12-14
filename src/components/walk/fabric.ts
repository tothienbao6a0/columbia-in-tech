/**
 * The city beyond the street: the rest of the tiny planet covered in town,
 * after Messenger, whose planet is built up from pole to pole. Every prop of
 * the street plan (layout.ts) stands within 73 m of the loop; beyond a
 * margin the two polar caps are laid out as a Manhattan grid and built up
 * with brownstone rows and pre-war apartment slabs, with a park round each
 * pole, a park block and a church in its churchyard on each cap.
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
 * Heights stay low near the loop (4 storeys) and rise to 9 toward the pole,
 * so from the street they sink below the curve and from orbit the city
 * rises toward the face of the disc.
 *
 * Coordinates: s (metres along the loop) and offset (metres right of it), as
 * world.ts; `a` is |offset|, the distance from the loop. Everything here is
 * pure and computed once; createFabric only hands the parts to buildParts.
 */
import type * as THREE_NS from 'three';
import { box, cone, cylinder, gable, mulberry32, pyramid, sphere, type Part, type Tone } from './kit';
import { INK_LAYER } from './ink';
import { buildParts, type CanopyPart, type PlacedPart, type PropFrame } from './render';
import { LOOP, R, onLoop, toStreet, wrap, type Vec3 } from './world';

type Three = typeof THREE_NS;

/** The cap's plan, metres. */
export const CAP = {
  /**
   * |offset| where the cap begins (the outer face of its granite edge). The
   * street plan's farthest part reaches 73 m (Butler's terrace; Grant's Tomb
   * 71 m), so this keeps the city 7 m clear of it all round.
   */
  from: 80,
  /** The granite edge along the cap's outer face (a quay where it meets the Hudson). */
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
 * The most storeys a building may have at distance `a` from the loop: 4 in
 * the first strip, 5 behind it, 7–8 in the second row, 9 toward the pole.
 * From the street only the first row's rooftops (a water tower, a cornice)
 * clear the curve; from orbit the city climbs toward the face of the disc.
 */
export const capStoreys = (a: number) => Math.max(4, Math.min(9, Math.floor(4 + (a - CAP.from - 12) / 10)));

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
  /** Which end (frame x) faces an avenue: −1, 1, or 0 mid-block. */
  corner: -1 | 0 | 1;
  /** The slot it was fitted into (s range, |offset| band). */
  slot: Bounds;
  frame: PropFrame;
  seed: number;
};

/** Something solid on the cap, for collision: a w × d rectangle in its frame. */
export type Solid = { key: string; frame: PropFrame; hx: number; hz: number };

type Rng = () => number;
const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length] as T;
const blockKey = (b: BlockId) => `${b.side}:${b.row}:${b.col}`;
const poleKey = (side: Side) => `${side}:pole`;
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
      const cap = capStoreys(fit.a);
      const roll = r();
      const storeys = kind === 'rowhouse' ? Math.min(cap, roll < 0.12 ? 2 : roll < 0.62 ? 3 : roll < 0.92 ? 4 : 5) : Math.min(cap, 5 + Math.floor(roll * 5));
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
  return out;
}

const BODY_ROW: readonly Tone[] = ['brownstone', 'brownstone', 'brick', 'brownstone', 'brick'];
const BODY_SLAB: readonly Tone[] = ['brick', 'brick', 'brick', 'limestone', 'limestone', 'granite', 'cream', 'brownstone'];
const ROOF: readonly Tone[] = ['slate', 'asphalt', 'slate', 'granite'];

/**
 * A building on its lot, in the lot's frame: a body sunk 1 m (its corners
 * stand on the curve), a dark roof inset inside a parapet, a cornice proud
 * of the front and back, a glass window band per storey on both street
 * faces (and down the avenue side of a corner lot), a stone base and a shop
 * band under a slab, and on a slab's roof a water tower and a stair bulkhead.
 */
export function lotParts(lot: Lot, small: boolean): Part[] {
  const r = mulberry32(lot.seed);
  const { w, d, storeys } = lot;
  const slab = lot.kind === 'slab';
  const h = storeys * CAP.storey + (slab ? 0.5 : 0.3);
  const body = pick(r, slab ? BODY_SLAB : BODY_ROW);
  const trim: Tone = body === 'limestone' || body === 'cream' ? 'granite' : pick(r, ['limestone', 'cream', 'limestone'] as const);
  const parts: Part[] = [box(0, -1, 0, w, h + 1, d, body), box(0, h - 0.06, 0, w - 0.5, 0.12, d - 0.5, pick(r, ROOF))];
  if (r() < (slab ? 0.75 : 0.6)) parts.push(box(0, h - 0.75, 0, w, 0.4, d + 0.4, slab ? trim : pick(r, ['iron', 'cream', 'brownstone', trim] as const)));
  const band = (y: number, hb: number) => {
    parts.push(box(0, y, 0, w - 1.0, hb, d + 0.1, 'glass'));
    if (lot.corner && !small) parts.push(box(lot.corner * (w / 2 - 0.45), y, 0, 1.0, hb, d - 1.0, 'glass'));
  };
  if (slab) {
    parts.push(box(0, -1, 0, w + 0.1, 4.6, d + 0.1, body === 'limestone' ? 'granite' : 'limestone'));
    parts.push(box(0, 0.5, 0, w - 1.2, 2.4, d + 0.2, 'glass')); // shop windows
  } else band(0.9, 1.5); // the parlour floor
  for (let k = 1; k < storeys; k++) band(k * CAP.storey + 0.9, 1.5);
  if (slab) {
    // Roof furniture toward the back, off the street front: a water tower, a stair bulkhead.
    const zb = -lot.front * Math.max(0, d / 2 - 2.4);
    const xt = (r() < 0.5 ? -1 : 1) * Math.max(0, w / 2 - 2.2);
    if (storeys >= 5 && r() < 0.5) {
      if (!small) parts.push(box(xt, h, zb, 1.8, 1.3, 1.8, 'iron'));
      parts.push(cylinder(xt, h + 1.3, zb, 2.4, 2.4, 'bark'), cone(xt, h + 3.7, zb, 2.7, 1.0, 'iron'));
    }
    if (!small && r() < 0.55 && w > 7) parts.push(box(-xt * 0.6, h, zb, 2.8, 2.4, 3, body === 'brick' ? 'brick' : 'cream'));
  }
  return parts;
}

/** A park tree: a trunk and one or two clumps, the clumps sharing one crown (render.ts foliage). */
export function treeParts(seed: number, small: boolean): CanopyPart[] {
  const r = mulberry32(seed);
  const trunk = 2.2 + r() * 0.8;
  const clumps: Part[] = [sphere(0, trunk - 0.6, 0, 3.8 + r() * 1.4, r() < 0.6 ? 'leaf' : 'leafDeep')];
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
    const frame = capFrame(s, side * a);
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

const solidIndex = new Map<string, Solid[]>();
function solidsAt(key: string): readonly Solid[] {
  if (!solidIndex.size) for (const s of planned(false).solids) solidIndex.set(s.key, [...(solidIndex.get(s.key) ?? []), s]);
  return solidIndex.get(key) ?? [];
}

/**
 * Is this point of the planet (a direction) inside a fabric building, a
 * church, a park tree's trunk or a pole monument? For the courier's
 * collision, alongside layout.ts's isBlocked. (Small or not, the buildings
 * stand in the same places: the plans differ only in detail.)
 */
export function fabricBlocked(p: Vec3): boolean {
  const st = toStreet(p);
  const c = capCell(st.s, st.offset);
  if (c.zone !== 'block' && c.zone !== 'pole') return false;
  if (c.d < CAP.sidewalk - 0.3) return false;
  const l = Math.hypot(...p) || 1;
  const at = p.map((v) => (v / l) * R) as Vec3;
  for (const s of solidsAt(c.zone === 'pole' ? poleKey(c.side) : blockKey(c))) {
    const v = [0, 1, 2].map((i) => at[i] - s.frame.origin[i]);
    const lx = v[0] * s.frame.x[0] + v[1] * s.frame.x[1] + v[2] * s.frame.x[2];
    const lz = v[0] * s.frame.z[0] + v[1] * s.frame.z[1] + v[2] * s.frame.z[2];
    if (Math.abs(lx) < s.hx && Math.abs(lz) < s.hz) return true;
  }
  return false;
}

/**
 * The fabric as its own instanced group: one draw per shape (box, cylinder,
 * cone, sphere, pyramid, wedge: six), the shared toon material of
 * render.ts with its glass and masonry treatments and near fade, on the ink
 * layer. Built once; nothing runs per frame.
 */
export function createFabric(THREE: Three, tones: Record<Tone, THREE_NS.Color>, ramp: THREE_NS.Texture, opts: { small: boolean }) {
  const built = buildParts(THREE, fabricParts(opts), tones, ramp);
  built.group.name = 'fabric';
  built.group.traverse((o) => o.layers.enable(INK_LAYER));
  return { group: built.group, dispose: built.dispose, info: fabricInfo(opts) };
}
