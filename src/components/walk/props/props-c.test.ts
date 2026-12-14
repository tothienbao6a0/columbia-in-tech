import { describe, expect, it } from 'vitest';
import { type Part, type Prop, sphere, validateProp } from '../kit';
import type { CanopyPart } from '../render';
import { bench, bikeRack, canopyCentre, canopyRadius, crown, halalCart, hedge, hydrant, lampPost, newsBox, planeTree, subwayEntrance, trashCan } from './street';

/** World-space bounds of one part: its local box, rotated in three.js Euler XYZ order, offset by its base point. */
function bounds(p: Part) {
  const yRange: Record<Part['shape'], [number, number]> = { box: [0, 1], cylinder: [0, 1], cone: [0, 1], sphere: [0, 1], dome: [0, 0.5], pyramid: [0, 1], wedge: [0, 1], torus: [-0.1, 0.1] };
  const [rx, ry, rz] = p.rot ?? [0, 0, 0];
  const out = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const cx of [-0.5, 0.5])
    for (const cy of yRange[p.shape])
      for (const cz of [-0.5, 0.5]) {
        const v = [cx * p.size[0], cy * p.size[1], cz * p.size[2]];
        // v' = Rx · Ry · Rz · v
        let [x, y, z] = v;
        [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
        [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
        [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
        x += p.at[0];
        y += p.at[1];
        z += p.at[2];
        out.minX = Math.min(out.minX, x);
        out.maxX = Math.max(out.maxX, x);
        out.minY = Math.min(out.minY, y);
        out.maxY = Math.max(out.maxY, y);
        out.minZ = Math.min(out.minZ, z);
        out.maxZ = Math.max(out.maxZ, z);
      }
  return out;
}

const top = (parts: Part[]) => Math.max(...parts.map((p) => bounds(p).maxY));
const bottom = (parts: Part[]) => Math.min(...parts.map((p) => bounds(p).minY));

type Case = { label: string; make: () => Prop; height: [number, number]; parts: [number, number] };

const cases: Case[] = [
  ...[1, 2, 3].map((s): Case => ({ label: `planeTree(${s})`, make: () => planeTree(s), height: [9, 16], parts: [20, 120] })),
  { label: 'hedge(4)', make: () => hedge(4), height: [0.9, 1.2], parts: [6, 200] },
  { label: 'hedge(8)', make: () => hedge(8), height: [0.9, 1.2], parts: [6, 200] },
  { label: 'lampPost', make: lampPost, height: [3.8, 5.5], parts: [6, 200] },
  { label: 'bench', make: bench, height: [0.7, 1.1], parts: [6, 200] },
  { label: 'hydrant', make: hydrant, height: [0.6, 1.0], parts: [6, 200] },
  { label: 'trashCan', make: trashCan, height: [0.75, 1.1], parts: [6, 200] },
  { label: 'bikeRack(1)', make: () => bikeRack(1), height: [0.7, 1.0], parts: [6, 200] },
  { label: 'bikeRack(5)', make: () => bikeRack(5), height: [0.7, 1.0], parts: [6, 200] },
  { label: 'subwayEntrance', make: subwayEntrance, height: [2.5, 4], parts: [6, 200] },
  { label: 'halalCart', make: halalCart, height: [2.4, 3.2], parts: [6, 200] },
  { label: 'newsBox', make: newsBox, height: [0.9, 1.4], parts: [6, 200] },
];

describe('street props', () => {
  for (const c of cases) {
    describe(c.label, () => {
      const p = c.make();

      it('passes validateProp', () => {
        expect(validateProp(p)).toEqual([]);
      });

      it('is deterministic', () => {
        expect(c.make()).toEqual(p);
      });

      it('keeps every part within its footprint (+0.5 m)', () => {
        const [fx, fz] = p.footprint;
        for (const part of p.parts) {
          const b = bounds(part);
          expect(Math.max(-b.minX, b.maxX)).toBeLessThanOrEqual(fx + 0.5);
          expect(Math.max(-b.minZ, b.maxZ)).toBeLessThanOrEqual(fz + 0.5);
        }
      });

      it('stands on the ground at a plausible height', () => {
        expect(bottom(p.parts)).toBeGreaterThanOrEqual(-0.02);
        const h = top(p.parts);
        expect(h).toBeGreaterThanOrEqual(c.height[0]);
        expect(h).toBeLessThanOrEqual(c.height[1]);
      });

      it('has a sensible part count', () => {
        expect(p.parts.length).toBeGreaterThanOrEqual(c.parts[0]);
        expect(p.parts.length).toBeLessThanOrEqual(c.parts[1]);
      });
    });
  }

  it('varies the plane tree by seed', () => {
    expect(planeTree(1)).not.toEqual(planeTree(2));
    expect(planeTree(2)).not.toEqual(planeTree(3));
  });

  it('gives the plane tree a lumpy canopy, not a lollipop', () => {
    for (const s of [1, 2, 3]) {
      const parts = planeTree(s).parts;
      const lit = parts.filter((q) => q.shape === 'sphere' && q.tone === 'leaf');
      const deep = parts.filter((q) => q.shape === 'sphere' && q.tone === 'leafDeep');
      expect(lit.length).toBeGreaterThanOrEqual(9);
      expect(lit.length).toBeLessThanOrEqual(16);
      expect(deep.length).toBeGreaterThanOrEqual(3);
      // Lumpy: clump sizes and squashes vary, and the canopy is off-centre.
      expect(new Set(lit.map((q) => q.size[0].toFixed(2))).size).toBeGreaterThan(5);
      const cx = lit.reduce((a, q) => a + q.at[0], 0) / lit.length;
      const cz = lit.reduce((a, q) => a + q.at[2], 0) / lit.length;
      expect(Math.hypot(cx, cz)).toBeGreaterThan(0.01);
      // Limbs: at least three leaning bark cylinders.
      expect(parts.filter((q) => q.tone === 'bark' && q.shape === 'cylinder' && q.rot).length).toBeGreaterThanOrEqual(3);
    }
  });

  it('marks every canopy clump of a plane tree as one crown, and nothing else', () => {
    for (const s of [1, 2, 3]) {
      const parts = planeTree(s).parts as CanopyPart[];
      const clumps = parts.filter((q) => q.shape === 'sphere' && (q.tone === 'leaf' || q.tone === 'leafDeep'));
      const marked = parts.filter((q) => q.canopy);
      expect(marked).toHaveLength(clumps.length);
      expect(marked.every((q) => q.shape === 'sphere' && q.canopy === marked[0].canopy)).toBe(true);
      // The groundcover domes in the tree pit stay plain.
      expect(parts.some((q) => q.shape === 'dome' && q.tone === 'leafDeep' && !q.canopy)).toBe(true);
      // The centre sits inside the crown: above the trunk, within the clumps' spread.
      const { centre, radius } = marked[0].canopy!;
      const [cx, cy, cz] = centre;
      // The bound holds every clump, and is no bigger than it must be.
      expect(radius).toBeCloseTo(canopyRadius(clumps, centre), 9);
      for (const q of clumps) {
        const c = [q.at[0], q.at[1] + q.size[1] / 2, q.at[2]];
        expect(Math.hypot(c[0] - cx, c[1] - cy, c[2] - cz) + Math.max(...q.size) / 2).toBeLessThanOrEqual(radius + 1e-9);
      }
      expect(radius).toBeLessThan(9);
      const ys = clumps.map((q) => q.at[1] + q.size[1] / 2);
      expect(cy).toBeGreaterThan(Math.min(...ys));
      expect(cy).toBeLessThan(Math.max(...ys));
      expect(cy).toBeGreaterThan(5);
      expect(Math.hypot(cx, cz)).toBeLessThan(2.5);
    }
    // Other leafy spheres (the subway globes, hedges) are not crowns.
    for (const p of [subwayEntrance(), hedge(4)]) expect((p.parts as CanopyPart[]).some((q) => q.canopy)).toBe(false);
  });

  it('weights the crown centre by clump volume', () => {
    const a = sphere(0, 0, 0, 1, 'leaf'), b = sphere(4, 0, 0, 1, 'leaf'), big = sphere(4, 0, 0, 2, 'leaf');
    expect(canopyCentre([a, b])).toEqual([2, 0.5, 0]);
    expect(canopyCentre([a, big])[0]).toBeCloseTo(32 / 9, 9); // 8× the volume pulls it 8/9 of the way
    expect(crown([a, b]).map((q) => q.canopy)).toEqual([{ centre: [2, 0.5, 0], radius: 2.5 }, { centre: [2, 0.5, 0], radius: 2.5 }]);
  });

  it('puts the subway globes between 2.5 and 4 m and nothing below ground', () => {
    const globes = subwayEntrance().parts.filter((q) => q.tone === 'leaf');
    expect(globes).toHaveLength(2);
    for (const g of globes) {
      const b = bounds(g);
      expect(b.maxY).toBeGreaterThanOrEqual(2.5);
      expect(b.maxY).toBeLessThanOrEqual(4);
    }
  });

  it('scales the hedge and bike rack with their arguments', () => {
    expect(hedge(8).footprint[0]).toBeGreaterThan(hedge(4).footprint[0]);
    expect(bikeRack(5).parts.length).toBeGreaterThan(bikeRack(2).parts.length);
  });
});
