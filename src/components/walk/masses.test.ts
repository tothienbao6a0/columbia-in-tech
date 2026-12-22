import { describe, expect, it } from 'vitest';
import { fabricParts, lotHeight, lotMass, lotParts, planFabric } from './fabric';
import type { Part } from './kit';
import { buildWorld, placedProps } from './layout';
import { marginParts, planMargin } from './margin';
import { MASS, clearCrowns, coverOf, depthTo, massesNear, massesOf, pointIn, type Mass } from './masses';
import { elevation } from './props/inspect';
import type { PlacedPart, PropFrame } from './render';
import type { Vec3 } from './world';

const flat = (x = 0, z = 0, more: Partial<PropFrame> = {}): PropFrame => ({ origin: [x, 0, z], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], ...more });
const block = (frame: PropFrame, w: number, h: number, d: number): PlacedPart => ({ frame, part: { shape: 'box', at: [0, 0, 0], size: [w, h, d], tone: 'brick' } });
const leaf = (x: number, y: number, d: number): Part => ({ shape: 'sphere', at: [x, y, 0], size: [d, d, d], tone: 'leaf' });

const margin = planMargin({ small: false }), fabric = planFabric({ small: false });
const everything = [...buildWorld(), ...marginParts({ small: false }), ...fabricParts({ small: false })];

describe('what stands against a wall', () => {
  const lot = { frame: flat(), w: 6, d: 12, front: -1 as const };
  it('is nothing where nothing stands, and the neighbour’s roof where one does', () => {
    expect(coverOf(lot, 12, 1, [])).toEqual([0, 0, 0]);
    const low = massesOf([block(flat(6.2), 6, 6, 12)]);
    for (const h of coverOf(lot, 12, 1, low)) expect(Math.abs(h - 6)).toBeLessThan(0.9);
    expect(coverOf(lot, 12, -1, low)).toEqual([0, 0, 0]);
  });
  it('shows the back of the wall past a shallower neighbour', () => {
    const shallow = massesOf([block(flat(6.2, -4), 6, 14, 4)]); // only the third on the street
    const [street, middle, back] = coverOf(lot, 12, 1, shallow);
    expect(street).toBeGreaterThan(11);
    expect([middle, back]).toEqual([0, 0]);
  });
});

describe('no blank walls', () => {
  /** The side of the largest square of a wall (an end at x ±1, or the back) that is in sight from outside and shows one part alone, metres; below the eaves (a gable’s slope is roof). */
  const blank = (parts: Part[], frame: PropFrame, w: number, d: number, h: number, side: 1 | -1 | 'back', front: 1 | -1, near: Mass[]) => {
    const { rows, cell } = elevation({ name: '', parts, footprint: [w / 2, d / 2] }, side === 'back' ? (front < 0 ? 'back' : 'front') : side < 0 ? 'left' : 'right', 0.5);
    const out = (u: number, y: number) => (side === 'back' ? pointIn(frame, u - w / 2, y, -front * (d / 2 + MASS.probe)) : pointIn(frame, side * (w / 2 + MASS.probe), y, u - d / 2));
    let best = 0, prev = new Int32Array(rows[0]!.length);
    rows.slice(0, Math.floor(h / cell)).forEach((row, r) => {
      const now = new Int32Array(row.length);
      for (let c = 0; c < row.length; c++) {
        const i = row[c]!;
        if (i < 0 || near.some((m) => depthTo(m, out((c + 0.5) * cell, (r + 0.5) * cell)) < 0)) continue;
        const below = rows[r - 1];
        now[c] = below && c && prev[c] && now[c - 1] && prev[c - 1] && below[c] === i && row[c - 1] === i && below[c - 1] === i ? 1 + Math.min(prev[c]!, now[c - 1]!, prev[c - 1]!) : 1;
        best = Math.max(best, now[c]! * cell);
      }
      prev = now;
    });
    return best;
  };
  const plan = massesOf(buildWorld()), lots = [...margin.lots, ...fabric.lots], boxes = lots.map(lotMass);
  const worst = (from: number, to: number, sides: readonly (1 | -1 | 'back')[]) =>
    lots.slice(from, to).flatMap((l, i) => {
      const near = [...massesNear(plan, l.frame.origin, 20), ...massesNear(boxes, l.frame.origin, 20).filter((m) => m !== boxes[from + i])];
      const parts = lotParts(l, false);
      return sides.map((side) => ({ size: blank(parts, l.frame, l.w, l.d, lotHeight(l), side, l.front, near), at: `${l.kind} ${l.storeys} at s ${l.s.toFixed(0)}, ${l.offset.toFixed(0)}, side ${side}` }));
    });

  it('dresses every end and back in sight on the blocks behind the street plan', () => {
    const all = worst(0, margin.lots.length, [1, -1, 'back']);
    expect(all.length).toBeGreaterThan(300);
    expect(all.filter((w) => w.size > 3.5)).toEqual([]);
  });
  it('dresses every end in sight out in the town', () => {
    expect(worst(margin.lots.length, lots.length, [1, -1]).filter((w) => w.size > 4)).toEqual([]);
  });
});

describe('crowns and houses', () => {
  it('prunes a clump that reaches a wall, takes off one inside it, and leaves the rest', () => {
    const tree = flat(0, 0, { tree: true }), wall = block(flat(6), 6, 12, 12); // its face at x = 3
    const out = clearCrowns([wall, ...[leaf(-2, 4, 4), leaf(2, 4, 3), leaf(5, 4, 3)].map((part) => ({ frame: tree, part }))]);
    expect(out).toHaveLength(3);
    expect(out[1]!.part.size[0]).toBe(4);
    expect(out[2]!.part.size[0]).toBeCloseTo(2 * (1 + MASS.graze));
    expect(out[2]!.part.at[1] + out[2]!.part.size[1] / 2).toBeCloseTo(5.5); // still round its own middle
  });

  const trees = new Map<PropFrame, PlacedPart[]>();
  const before = everything.filter((q) => q.frame.tree), after = clearCrowns(everything);
  for (const q of after) if (q.frame.tree) trees.set(q.frame, [...(trees.get(q.frame) ?? []), q]);
  const masses = massesOf(everything);
  const leaves = (qs: PlacedPart[]) => qs.filter((q) => (q.part.tone === 'leaf' || q.part.tone === 'leafDeep') && Math.max(...q.part.size) > 0.7);

  it('keeps every tree’s leaves out of every building, whoever planted it', () => {
    expect(trees.size).toBeGreaterThan(400);
    for (const [frame, parts] of trees) {
      const near = massesNear(masses, frame.origin, 16);
      for (const { part } of leaves(parts)) {
        if (part.shape !== 'sphere') continue;
        const k = frame.scale ?? 1, c: Vec3 = pointIn(frame, part.at[0] * k, (part.at[1] + part.size[1] / 2) * k, part.at[2] * k);
        const deep = (part.size[0] / 2) * k - Math.min(Infinity, ...near.map((m) => depthTo(m, c)));
        expect(deep).toBeLessThan(MASS.graze + 1e-6);
      }
    }
  });
  it('leaves every tree a tree: planted with room for most of its crown', () => {
    const full = new Map<PropFrame, number>();
    const size = (q: PlacedPart) => q.part.size[0] * q.part.size[1] * q.part.size[2];
    for (const q of leaves(before)) full.set(q.frame, (full.get(q.frame) ?? 0) + size(q));
    const thin = [...full].map(([f, v]) => ({ at: placedProps().find((p) => p.frame === f)?.pl, left: leaves(trees.get(f) ?? []).reduce((n, q) => n + size(q), 0) / v })).filter((t) => t.left < 0.35);
    expect(thin).toEqual([]);
  });
});
