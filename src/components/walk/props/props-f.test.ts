import { describe, expect, it } from 'vitest';
import { validateProp, type Part, type Prop, type Shape } from '../kit';
import { tomsRestaurant } from './toms-restaurant';

/** Each shape's local y extent in its unit frame (a dome is half height; a flat torus is centred). */
const LOCAL_Y: Record<Shape, [number, number]> = { box: [0, 1], cylinder: [0, 1], cone: [0, 1], sphere: [0, 1], dome: [0, 0.5], pyramid: [0, 1], wedge: [0, 1], torus: [-0.1, 0.1] };

/** World-space AABB of a part: its unit-shape box, scaled, rotated (Euler XYZ) about the base point. */
function bounds(p: Part) {
  const [sx, sy, sz] = p.size;
  const [rx, ry, rz] = p.rot ?? [0, 0, 0];
  const [y0, y1] = LOCAL_Y[p.shape];
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const cx of [-0.5, 0.5]) for (const cy of [y0, y1]) for (const cz of [-0.5, 0.5]) {
    let x = cx * sx, y = cy * sy, z = cz * sz;
    [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
    [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
    [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
    const v = [x + p.at[0], y + p.at[1], z + p.at[2]];
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, v[k]!); hi[k] = Math.max(hi[k]!, v[k]!); }
  }
  return { lo, hi };
}

const top = (p: Prop) => Math.max(...p.parts.map((q) => bounds(q).hi[1]!));
const bottom = (p: Prop) => Math.min(...p.parts.map((q) => bounds(q).lo[1]!));
const span = (p: Prop, k: 0 | 2) => Math.max(...p.parts.map((q) => bounds(q).hi[k]!)) - Math.min(...p.parts.map((q) => bounds(q).lo[k]!));

function outsideFootprint(p: Prop, slack = 1) {
  return p.parts.filter((q) => {
    const { lo, hi } = bounds(q);
    return Math.max(-lo[0]!, hi[0]!) > p.footprint[0] + slack || Math.max(-lo[2]!, hi[2]!) > p.footprint[1] + slack;
  });
}

type Case = { label: string; make: () => Prop; height: [number, number] };

const cases: Case[] = [
  { label: 'tomsRestaurant', make: tomsRestaurant, height: [20, 26] },
];

describe('landmark props', () => {
  for (const c of cases) {
    describe(c.label, () => {
      const p = c.make();
      it('validates', () => expect(validateProp(p)).toEqual([]));
      it('is deterministic', () => expect(JSON.stringify(c.make())).toBe(JSON.stringify(p)));
      it('stays within its footprint (+1 m)', () => expect(outsideFootprint(p).map((q) => q.at)).toEqual([]));
      it('has a plausible height', () => {
        const h = top(p);
        expect(h).toBeGreaterThanOrEqual(c.height[0]);
        expect(h).toBeLessThanOrEqual(c.height[1]);
      });
      it('stands on the ground', () => expect(bottom(p)).toBeCloseTo(0, 1));
      it('has 40–1200 parts', () => {
        expect(p.parts.length).toBeGreaterThanOrEqual(40);
        expect(p.parts.length).toBeLessThanOrEqual(1200);
      });
      it('is centred, with a footprint inside the 45 m radius', () => {
        expect(Math.hypot(...p.footprint)).toBeLessThanOrEqual(45);
        for (const k of [0, 2] as const) {
          const lo = Math.min(...p.parts.map((q) => bounds(q).lo[k]!)), hi = Math.max(...p.parts.map((q) => bounds(q).hi[k]!));
          expect(Math.abs(lo + hi)).toBeLessThan(0.2);
        }
      });
      it('has no NaN anywhere', () => expect(JSON.stringify(p)).not.toMatch(/null|NaN/));
    });
  }

  it("wraps Tom's red sign round the corner with cream neon, and hangs TOM'S above it", () => {
    const p = tomsRestaurant();
    const red = p.parts.filter((q) => q.tone === 'red');
    expect(red.length).toBe(3); // front band, side band, the TOM'S board
    const letters = p.parts.filter((q) => q.tone === 'cream' && q.shape === 'box' && q.size[2] === 0.08);
    expect(letters.length).toBe(37 + 37 + 16); // RESTAURANT twice, TOM'S once
    const board = red.find((q) => q.rot);
    expect(board).toBeDefined();
    const band = Math.max(...red.filter((q) => !q.rot).map((q) => bounds(q).hi[1]!));
    expect(bounds(board!).lo[1]!).toBeGreaterThanOrEqual(band);
  });
});

if (process.env.PROPS_REPORT) {
  for (const c of cases) {
    const p = c.make();
    console.log(`${c.label}: ${p.parts.length} parts, ${span(p, 0).toFixed(1)} × ${span(p, 2).toFixed(1)} × ${top(p).toFixed(1)} m, footprint ${p.footprint.map((v) => v.toFixed(1)).join(' × ')}`);
  }
}
