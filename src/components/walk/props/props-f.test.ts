import { describe, expect, it } from 'vitest';
import { validateProp, type Part, type Prop, type Shape } from '../kit';
import { grantsTomb, morningsideStairs, riversideChurch, stJohnTheDivine, stPaulsChapel, tomsRestaurant } from './landmarks';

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

/** Parts whose x-mirrored bounding box (same tone) has no match: a symmetric façade has none. */
function unmirrored(p: Prop, tol = 0.02) {
  const bs = p.parts.map((q) => ({ tone: q.tone, ...bounds(q) }));
  return bs.filter((a) => !bs.some((b) => b.tone === a.tone && Math.abs(b.lo[0]! + a.hi[0]!) < tol && Math.abs(b.hi[0]! + a.lo[0]!) < tol && [1, 2].every((k) => Math.abs(b.lo[k]! - a.lo[k]!) < tol && Math.abs(b.hi[k]! - a.hi[k]!) < tol)));
}

type Case = { label: string; make: () => Prop; height: [number, number] };

const cases: Case[] = [
  { label: 'stJohnTheDivine', make: stJohnTheDivine, height: [43, 47] },
  { label: 'riversideChurch', make: riversideChurch, height: [42, 45.5] },
  { label: 'grantsTomb', make: grantsTomb, height: [40, 46] },
  { label: 'tomsRestaurant', make: tomsRestaurant, height: [20, 26] },
  { label: 'stPaulsChapel', make: stPaulsChapel, height: [30, 37] },
  { label: 'morningsideStairs', make: morningsideStairs, height: [16, 21] },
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

  it('mirrors the symmetric fronts exactly about x = 0', () => {
    expect(unmirrored(stJohnTheDivine()).length).toBe(0);
    expect(unmirrored(stPaulsChapel()).length).toBe(0);
  });

  it("gives St. John's a great rose of glass over 10 m across, high in the front", () => {
    const p = stJohnTheDivine();
    const rose = p.parts.filter((q) => q.tone === 'glass' && q.shape === 'cylinder' && q.size[0] >= 10);
    expect(rose).toHaveLength(1);
    expect(rose[0]!.at[1]).toBeGreaterThan(24);
    // Three portals: three bronze door leaves at the back of their orders.
    const doors = p.parts.filter((q) => q.tone === 'bronze' && q.shape === 'box' && q.size[1] >= 5);
    expect(doors).toHaveLength(3);
  });

  it("raises Riverside's tower well above its nave", () => {
    const p = riversideChurch();
    const xs = p.parts.map((q) => q.at[0]);
    const west = Math.min(...xs), east = Math.max(...xs);
    const tower = p.parts.filter((q) => q.at[0] < west + 16), nave = p.parts.filter((q) => q.at[0] > east - 20);
    const h = (ps: Part[]) => Math.max(...ps.map((q) => bounds(q).hi[1]!));
    expect(h(tower)).toBeGreaterThan(42);
    expect(h(nave)).toBeLessThan(31);
    expect(span(p, 0)).toBeGreaterThan(2 * span(p, 2) - 1); // a long nave beside the tower
  });

  it("crowns Grant's Tomb with a stepped cone over a colonnaded drum, and two eagles", () => {
    const p = grantsTomb();
    const steps = p.parts.filter((q) => q.shape === 'cylinder' && q.at[1] > 34 && q.at[1] < 40);
    expect(steps.length).toBeGreaterThanOrEqual(6);
    for (let i = 1; i < steps.length; i++) expect(steps[i]!.size[0]).toBeLessThan(steps[i - 1]!.size[0]);
    const capitals = p.parts.filter((q) => q.shape === 'cylinder' && q.rot && q.rot[0] !== 0 && q.at[1] > 29 && q.at[1] < 31);
    expect(capitals.length).toBe(32); // 16 Ionic columns, two volutes each
    const beaks = p.parts.filter((q) => q.shape === 'cone' && q.rot);
    expect(beaks).toHaveLength(2);
  });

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

  it("tops St. Paul's with a copper dome and lantern over the crossing", () => {
    const p = stPaulsChapel();
    const domes = p.parts.filter((q) => q.shape === 'dome' && q.tone === 'copper');
    expect(domes.length).toBe(2);
    expect(Math.max(...domes.map((q) => q.size[0]))).toBeGreaterThan(11);
    expect(p.parts.filter((q) => q.tone === 'brick').length).toBeGreaterThan(5);
  });

  it('climbs the Morningside stairs 12 m toward +z in four switchback flights', () => {
    const p = morningsideStairs();
    const treads = p.parts.filter((q) => q.tone === 'limestone' && q.shape === 'box' && Math.abs(q.size[1] - 0.15) < 1e-9);
    expect(treads).toHaveLength(80);
    const flights = [0, 1, 2, 3].map((k) => treads.filter((q) => q.at[1] >= 3 * k - 1e-9 && q.at[1] < 3 * (k + 1) - 1e-9));
    for (const f of flights) expect(f).toHaveLength(20);
    const z = flights.map((f) => f[0]!.at[2]);
    for (let k = 1; k < 4; k++) expect(z[k]!).toBeGreaterThan(z[k - 1]! + 2);
    // Switchbacks: successive flights rise in opposite directions along x.
    const climb = flights.map((f) => Math.sign(f[19]!.at[0] - f[0]!.at[0]));
    for (let k = 1; k < 4; k++) expect(climb[k]).toBe(-climb[k - 1]!);
    const paving = p.parts.filter((q) => q.tone === 'paving');
    expect(Math.max(...paving.map((q) => bounds(q).hi[1]!))).toBeCloseTo(12.06, 2);
    expect(span(p, 0)).toBeGreaterThanOrEqual(20);
  });
});

if (process.env.PROPS_REPORT) {
  for (const c of cases) {
    const p = c.make();
    console.log(`${c.label}: ${p.parts.length} parts, ${span(p, 0).toFixed(1)} × ${span(p, 2).toFixed(1)} × ${top(p).toFixed(1)} m, footprint ${p.footprint.map((v) => v.toFixed(1)).join(' × ')}`);
  }
}
