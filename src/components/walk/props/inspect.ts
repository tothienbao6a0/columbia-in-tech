/**
 * Looking at a prop from its four sides without a renderer, for the tests:
 * which faces would flicker, where a wall has openings, and how big its
 * largest featureless patch is. Not used by the page.
 */
import type { Part, Prop, Tone } from '../kit';
import { partBounds } from './new-york';

/**
 * Axis-aligned boxes whose outward faces lie in one plane, overlap, and differ
 * in tone: these flicker. Undersides, the backs of plates pressed to a wall,
 * and overlaps narrower than `strip` metres are nothing anyone can see.
 */
export function coplanar(parts: Part[], strip = 0.02): string[] {
  const boxes = parts.map((p, i) => ({ i, p, ...partBounds(p) })).filter(({ p }) => p.shape === 'box' && !p.rot?.some((a) => Math.abs(Math.sin(2 * a)) > 1e-9));
  const plate = (p: Part, axis: number) => p.size[axis]! < 0.6;
  const out: string[] = [];
  for (const [n, a] of boxes.entries())
    for (const b of boxes.slice(n + 1)) {
      if (a.p.tone === b.p.tone) continue;
      for (const axis of [0, 1, 2]) {
        for (const side of ['min', 'max'] as const) {
          if (axis === 1 && side === 'min') continue; // undersides: nobody looks
          const plane = a[side][axis]!;
          if (Math.abs(plane - b[side][axis]!) > 0.004) continue;
          if (axis !== 1 && (side === 'min' ? plane > 2 : plane < -2) && plate(a.p, axis) && plate(b.p, axis)) continue;
          const [u, v] = [0, 1, 2].filter((k) => k !== axis) as [number, number];
          const lo = [u, v].map((k) => Math.max(a.min[k]!, b.min[k]!)), hi = [u, v].map((k) => Math.min(a.max[k]!, b.max[k]!));
          if (hi[0]! - lo[0]! < strip || hi[1]! - lo[1]! < strip) continue;
          // Covered where a solid box reaches past the plane over the whole overlap.
          const hidden = boxes.some((c) => c.min[axis]! < plane + 0.004 && c.max[axis]! > plane - 0.004 && (side === 'max' ? c.max[axis]! > plane + 0.01 : c.min[axis]! < plane - 0.01) && [u, v].every((k, j) => c.min[k]! <= lo[j]! + 0.01 && c.max[k]! >= hi[j]! - 0.01));
          if (!hidden) out.push(`${a.i}/${b.i} ${'xyz'[axis]} = ${plane.toFixed(2)}`);
        }
      }
    }
  return out;
}

export type Side = 'front' | 'back' | 'left' | 'right';
export const SIDES: readonly Side[] = ['front', 'back', 'left', 'right'];

/** The part nearest the viewer in each `cell`-metre square of one elevation (−1: sky). Sloping bars are left out: they hide nothing. */
export function elevation(p: Prop, side: Side, cell = 0.25): { rows: Int32Array[]; cell: number } {
  const along = side === 'front' || side === 'back' ? 0 : 2, depth = along === 0 ? 2 : 0;
  const near = side === 'front' || side === 'left' ? 'min' : 'max';
  const seen = p.parts
    .map((q, i) => ({ q, i, b: partBounds(q) }))
    .filter(({ q }) => !q.rot?.some((a) => Math.abs(Math.sin(2 * a)) > 1e-6))
    .sort((a, b) => (near === 'min' ? b.b.min[depth]! - a.b.min[depth]! : a.b.max[depth]! - b.b.max[depth]!)); // far to near
  const half = p.footprint[along === 0 ? 0 : 1], top = Math.max(...seen.map(({ b }) => b.max[1]));
  const cols = Math.ceil((2 * half) / cell);
  const rows = Array.from({ length: Math.ceil(top / cell) }, () => new Int32Array(cols).fill(-1));
  for (const { i, b } of seen)
    for (let r = Math.max(0, Math.ceil(b.min[1] / cell - 0.5)); r < rows.length && (r + 0.5) * cell < b.max[1]; r++)
      for (let c = Math.max(0, Math.ceil((b.min[along]! + half) / cell - 0.5)); c < cols && (c + 0.5) * cell - half < b.max[along]!; c++) rows[r]![c] = i;
  return { rows, cell };
}

/** Square metres of an elevation, up to `height`, whose nearest part has one of these tones. */
export function areaOf(p: Prop, side: Side, tones: readonly Tone[], height = Infinity): number {
  const { rows, cell } = elevation(p, side);
  return rows.slice(0, Math.min(rows.length, Math.ceil(height / cell))).reduce((n, row) => n + row.filter((i) => i >= 0 && tones.includes(p.parts[i]!.tone)).length, 0) * cell * cell;
}

/** The side of the largest square of an elevation that shows nothing but one part: a blank wall's size, metres. */
export function blankSquare(p: Prop, side: Side, ignore: (q: Part) => boolean = () => false): { size: number; part: Part | null; y: number } {
  const { rows, cell } = elevation(p, side);
  let best = 0, part: Part | null = null, y = 0, prev = new Int32Array(rows[0]!.length);
  for (const [r, row] of rows.entries()) {
    const now = new Int32Array(row.length);
    for (let c = 0; c < row.length; c++) {
      const i = row[c]!;
      if (i < 0 || ignore(p.parts[i]!)) continue;
      const below = rows[r - 1];
      now[c] = below && c && below[c] === i && row[c - 1] === i && below[c - 1] === i ? 1 + Math.min(prev[c]!, now[c - 1]!, prev[c - 1]!) : 1;
      if (now[c]! > best) (best = now[c]!), (part = p.parts[i]!), (y = r * cell);
    }
    prev = now;
  }
  return { size: best * cell, part, y };
}
