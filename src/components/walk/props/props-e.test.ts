import { describe, expect, it } from 'vitest';
import { validateProp, type Part, type Prop, type Shape } from '../kit';
import { bikeDock, busShelter, cafeTables, flagpole, foodTruck, mailbox, planter, sidewalkShed, steamStack, streetSign, sundial, thinker, trafficLight } from './extra';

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

function outsideFootprint(p: Prop, slack = 0.5) {
  return p.parts.filter((q) => {
    const { lo, hi } = bounds(q);
    return Math.max(-lo[0]!, hi[0]!) > p.footprint[0] + slack || Math.max(-lo[2]!, hi[2]!) > p.footprint[1] + slack;
  });
}

type Case = { label: string; make: () => Prop; height: [number, number] };

const cases: Case[] = [
  { label: 'thinker', make: thinker, height: [3.2, 3.8] },
  { label: 'sundial', make: sundial, height: [3.4, 4.2] },
  { label: 'flagpole', make: flagpole, height: [11.5, 13.5] },
  { label: 'mailbox', make: mailbox, height: [1.0, 1.4] },
  { label: 'busShelter', make: busShelter, height: [2.5, 3.4] },
  ...[1, 2, 3, 7, 42].map((seed) => ({ label: `streetSign(${seed})`, make: () => streetSign(seed), height: [3.1, 3.8] as [number, number] })),
  { label: 'trafficLight', make: trafficLight, height: [6.5, 8.5] },
  ...[6, 13.5, 24].map((len) => ({ label: `sidewalkShed(${len})`, make: () => sidewalkShed(len), height: [3.8, 4.6] as [number, number] })),
  ...[1, 6, 12].map((n) => ({ label: `bikeDock(${n})`, make: () => bikeDock(n), height: [1.9, 2.8] as [number, number] })),
  ...[1, 4, 7, 10].map((n) => ({ label: `cafeTables(${n})`, make: () => cafeTables(n), height: [2.0, 2.8] as [number, number] })),
  { label: 'foodTruck', make: foodTruck, height: [3.0, 3.8] },
  ...[1, 2, 3, 4, 5, 6].map((seed) => ({ label: `planter(${seed})`, make: () => planter(seed), height: [0.6, 1.6] as [number, number] })),
  { label: 'steamStack', make: steamStack, height: [3.5, 5.5] },
];

describe('extra props', () => {
  for (const c of cases) {
    describe(c.label, () => {
      const p = c.make();
      it('validates', () => expect(validateProp(p)).toEqual([]));
      it('is deterministic', () => expect(JSON.stringify(c.make())).toBe(JSON.stringify(p)));
      it('stays within its footprint (+0.5 m)', () => expect(outsideFootprint(p).map((q) => q.at)).toEqual([]));
      it('has a plausible height', () => {
        const h = top(p);
        expect(h).toBeGreaterThanOrEqual(c.height[0]);
        expect(h).toBeLessThanOrEqual(c.height[1]);
      });
      it('has 6–400 parts', () => {
        expect(p.parts.length).toBeGreaterThanOrEqual(6);
        expect(p.parts.length).toBeLessThanOrEqual(400);
      });
      it('has no NaN anywhere', () => expect(JSON.stringify(p)).not.toMatch(/null|NaN/));
    });
  }

  it('holds validation, footprint and budget across many seeds and sizes', () => {
    for (let i = 0; i < 40; i++) {
      for (const p of [streetSign(i), planter(i), sidewalkShed(4 + i * 0.6), bikeDock(i), cafeTables(i)]) {
        expect(validateProp(p)).toEqual([]);
        expect(outsideFootprint(p)).toEqual([]);
        expect(p.parts.length).toBeLessThanOrEqual(400);
      }
    }
  });

  it('varies street signs and planters with the seed', () => {
    const signs = new Set(Array.from({ length: 12 }, (_, i) => JSON.stringify(streetSign(i))));
    const pots = new Set(Array.from({ length: 12 }, (_, i) => JSON.stringify(planter(i))));
    expect(signs.size).toBeGreaterThan(1);
    expect(pots.size).toBeGreaterThan(1);
  });

  it('grows the shed and the dock with their arguments, within limits', () => {
    expect(sidewalkShed(24).footprint[0]).toBeGreaterThan(sidewalkShed(6).footprint[0]);
    expect(sidewalkShed(100).footprint[0]).toBe(sidewalkShed(24).footprint[0]);
    const bikes = (n: number) => bikeDock(n).parts.filter((q) => q.tone === 'columbia' && q.shape === 'cylinder' && q.size[0] > 0.08).length;
    expect(bikes(6)).toBe(6); // one down tube per bike
    expect(bikes(3)).toBe(3);
  });

  it('seats two chairs at every café table', () => {
    for (const n of [1, 5, 10]) {
      const seats = cafeTables(n).parts.filter((q) => q.tone === 'bark' && q.shape === 'cylinder' && q.size[0] > 0.4).length;
      expect(seats).toBe(2 * n);
    }
  });

  it('lights the signal red, amber (cream) and green on both heads', () => {
    const lenses = trafficLight().parts.filter((q) => q.shape === 'cylinder' && q.rot !== undefined && Math.abs(q.size[0] - 0.22) < 1e-9);
    expect(lenses.map((q) => q.tone).sort()).toEqual(['cream', 'cream', 'leaf', 'leaf', 'red', 'red']);
  });

  it('seats the Thinker on top of his plinth', () => {
    const bronze = thinker().parts.filter((q) => q.tone === 'bronze' && q.at[1] > 1);
    expect(bronze.length).toBeGreaterThanOrEqual(20);
    for (const q of bronze) expect(bounds(q).lo[1]!).toBeGreaterThanOrEqual(1.6 - 1e-9);
  });
});

if (process.env.PROPS_REPORT) {
  for (const c of cases) {
    const p = c.make();
    console.log(`${c.label}: ${p.parts.length} parts, top ${top(p).toFixed(2)} m, footprint ${p.footprint.map((v) => v.toFixed(1)).join(' × ')}`);
  }
}
