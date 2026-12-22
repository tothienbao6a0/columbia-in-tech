/**
 * The volumes the buildings fill, whoever planned them (layout.ts, margin.ts, fabric.ts), and the two questions
 * that take all of them to answer:
 *
 *   coverOf      how high something stands against a wall. A wall is only blank by right where a neighbour hides
 *                it, so each lot dresses whatever this says is in sight (fabric-buildings.ts ends).
 *   clearCrowns  which leaves would grow through a house. Trees are planted by three plans that do not know each
 *                other's houses, so the crowns are pruned once, over everything, as a street tree's is.
 *
 * Pure arithmetic on placed parts.
 */
import type { Part } from './kit';
import type { PlacedPart, PropFrame } from './render';
import type { Vec3 } from './world';

/** A box of building, in metres along its frame's own axes. */
export type Mass = { frame: PropFrame; lo: Vec3; hi: Vec3 };

export const MASS = {
  /** Thinner than this in any direction (m), a part is trim, a rail or an awning: leaves may touch it. */
  least: 1,
  /** Lower than this it is a stoop, a car or a bench. */
  low: 1.8,
  /** How far out from a wall its cover is looked for: past a party gap, short of a passage you could see down. */
  probe: 0.9,
  /** Leaves may lie this deep against a wall. */
  graze: 0.2,
  /** A clump pruned below this share of its size is taken off. */
  prune: 0.45,
} as const;

const quarter = (a: number) => Math.abs(Math.sin(2 * a)) < 1e-6;

/** The masses among some placed parts. */
export function massesOf(placed: Iterable<PlacedPart>): Mass[] {
  const out: Mass[] = [];
  for (const { frame, part } of placed) {
    if (frame.bent || frame.tree) continue;
    const m = massOf(frame, part);
    if (m) out.push(m);
  }
  return out;
}

function massOf(frame: PropFrame, p: Part): Mass | null {
  if (p.shape !== 'box' && p.shape !== 'cylinder' && p.shape !== 'wedge') return null;
  const k = frame.scale ?? 1, [sx, sy, sz] = p.size;
  if (sx * k < MASS.least || sy * k < MASS.least || sz * k < MASS.least || (p.at[1] + sy) * k < MASS.low) return null;
  if (p.tone === 'leaf' || p.tone === 'leafDeep' || p.tone === 'grass') return null;
  const [rx, ry, rz] = p.rot ?? [0, 0, 0];
  if (rx || rz || !quarter(ry)) return null; // leaning things are braces and ramps
  const turned = Math.abs(Math.sin(ry)) > 0.5, w = turned ? p.size[2] : p.size[0], d = turned ? p.size[0] : p.size[2];
  return { frame, lo: [(p.at[0] - w / 2) * k, p.at[1] * k, (p.at[2] - d / 2) * k], hi: [(p.at[0] + w / 2) * k, (p.at[1] + p.size[1]) * k, (p.at[2] + d / 2) * k] };
}

/** A point given in one frame (metres along its axes), in the world. */
export const pointIn = (f: PropFrame, x: number, y: number, z: number): Vec3 => [0, 1, 2].map((i) => f.origin[i]! + f.x[i]! * x + f.y[i]! * y + f.z[i]! * z) as Vec3;

/** How far a point is outside a mass, metres (negative: how deep inside). */
export function depthTo(m: Mass, p: Vec3): number {
  const f = m.frame, o = f.origin, dx = p[0] - o[0], dy = p[1] - o[1], dz = p[2] - o[2];
  let out = 0, inside = -Infinity;
  for (let i = 0; i < 3; i++) {
    const a = i === 0 ? f.x : i === 1 ? f.y : f.z;
    const v = dx * a[0] + dy * a[1] + dz * a[2], e = Math.max(m.lo[i]! - v, v - m.hi[i]!);
    if (e > 0) out += e * e;
    if (e > inside) inside = e;
  }
  return out ? Math.sqrt(out) : inside;
}

/** Those within `reach` metres of a point. (A building's own frame stands at most 45 m from any part of it, the kit's reach.) */
export function massesNear(all: readonly Mass[], p: Vec3, reach: number): Mass[] {
  const far = reach + 45, out: Mass[] = [];
  // A building's masses come one after another: its frame is looked at once.
  let frame: PropFrame | null = null, close = false;
  for (const m of all) {
    if (m.frame !== frame) {
      const o = (frame = m.frame).origin;
      close = Math.abs(o[0] - p[0]) < far && Math.abs(o[1] - p[1]) < far && Math.abs(o[2] - p[2]) < far;
    }
    if (close && depthTo(m, p) < reach) out.push(m);
  }
  return out;
}

/** How high (metres) something stands against a side wall in each third of its depth, from the street back: 0 is a wall in sight from the ground up. */
export type Cover = readonly [number, number, number];

/** The cover on a w × d building's end at x `side`, `h` tall, its front facing z `front`. `near` must not hold the building itself. */
export function coverOf(lot: { frame: PropFrame; w: number; d: number; front: 1 | -1 }, h: number, side: 1 | -1, near: readonly Mass[]): Cover {
  return [0, 1, 2].map((c) => {
    const x = side * (lot.w / 2 + MASS.probe), z = lot.front * lot.d * (0.5 - (c + 0.5) / 3);
    for (let y = h - 0.4; y > 0.5; y -= 0.8) if (near.some((m) => depthTo(m, pointIn(lot.frame, x, y, z)) < 0)) return Math.min(h, y + 0.4);
    return 0;
  }) as unknown as Cover;
}

/** A tree's part, pruned to stand clear of the masses round it: itself, a smaller one, or null where the wall takes it. */
function pruned(frame: PropFrame, part: Part, near: readonly Mass[]): Part | null {
  const k = frame.scale ?? 1;
  // The trunk stands in the open; what spreads from it is what can reach a wall.
  if (Math.hypot(part.at[0], part.at[2]) < 0.45 && part.tone !== 'leaf' && part.tone !== 'leafDeep') return part;
  if (part.shape !== 'sphere') {
    // A limb or a frond, drawn from its base along its own y: off where its far end is in the wall.
    const [a, b, c] = part.rot ?? [0, 0, 0], L = part.size[1];
    const along = [-Math.cos(b) * Math.sin(c), Math.cos(a) * Math.cos(c) - Math.sin(a) * Math.sin(b) * Math.sin(c), Math.sin(a) * Math.cos(c) + Math.cos(a) * Math.sin(b) * Math.sin(c)];
    const [x, y, z] = part.at.map((v, i) => (v + along[i]! * L) * k) as Vec3, tip = pointIn(frame, x, y, z);
    return near.some((m) => depthTo(m, tip) < 0) ? null : part;
  }
  const centre = pointIn(frame, part.at[0] * k, (part.at[1] + part.size[1] / 2) * k, part.at[2] * k), r = (Math.max(part.size[0], part.size[2]) / 2) * k;
  const room = Math.min(...near.map((m) => depthTo(m, centre))) + MASS.graze;
  if (room >= r) return part;
  const f = room / r;
  if (f < MASS.prune) return null;
  return { ...part, at: [part.at[0], part.at[1] + (part.size[1] * (1 - f)) / 2, part.at[2]], size: part.size.map((v) => v * f) as Part['size'] };
}

/** Every placed part, with the trees' crowns pruned clear of the buildings. */
export function clearCrowns(placed: readonly PlacedPart[]): PlacedPart[] {
  const masses = massesOf(placed), nearby = new Map<PropFrame, Mass[]>(), out: PlacedPart[] = [];
  for (const q of placed) {
    if (!q.frame.tree) { out.push(q); continue; }
    let near = nearby.get(q.frame);
    if (!near) {
      // A crown reaches 6 m from a trunk and stands 14 m tall.
      const mid = pointIn(q.frame, 0, 6, 0);
      nearby.set(q.frame, (near = massesNear(masses, mid, 11)));
    }
    const part = near.length ? pruned(q.frame, q.part, near) : q.part;
    if (part) out.push(part === q.part ? q : { ...q, part });
  }
  return out;
}
