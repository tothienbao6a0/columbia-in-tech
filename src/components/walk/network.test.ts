import { describe, expect, it } from 'vitest';
import { AVENUE_MID, fieldFrom, legLength, legPoint, lengthTo, routeBetween, streetUnder } from './network';
import { AVENUE, K, LOOP, SIDE_STREETS, onLoop, toStreet, wrap } from './world';

const arcM = (a: readonly number[], b: readonly number[]) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 130;
const street = (raw: number, side: 1 | -1) => SIDE_STREETS.find((x) => Math.abs(x.s - wrap(raw * K)) < 1e-6 && x.side === side)!;
const names = (r: ReturnType<typeof routeBetween>) => r.legs.map((l) => l.line.kind);

describe('the street network', () => {
  it('knows which street a spot stands on, and when it is on none', () => {
    expect(streetUnder({ s: 100, offset: 2 })?.kind).toBe('loop');
    expect(streetUnder({ s: 136 * K, offset: -50 })?.kind).toBe('side');
    expect(streetUnder({ s: 160 * K, offset: 85 })?.kind).toBe('avenue');
    expect(streetUnder({ s: 160 * K, offset: -50 })).toBeNull(); // a courtyard
    expect(streetUnder({ s: 160 * K, offset: 120 })).toBeNull(); // the city beyond
  });

  it('goes straight along the loop between two spots on it, the short way round', () => {
    const r = routeBetween({ s: 20, offset: 0 }, { s: LOOP - 30, offset: 0 });
    expect(names(r)).toEqual(['loop']);
    expect(r.legs[0].way).toBe(-1);
    expect(r.length).toBeCloseTo(50);
  });

  it('turns off the loop for a spot down a side street, and round the block for one on the avenue', () => {
    const down = routeBetween({ s: 100 * K, offset: 0 }, { s: 136 * K, offset: -50 });
    expect(names(down)).toEqual(['loop', 'side']);
    expect(down.length).toBeCloseTo(36 * K + 50);
    const round = routeBetween({ s: 100 * K, offset: 0 }, { s: 150 * K, offset: AVENUE_MID });
    expect(names(round)).toEqual(['loop', 'side', 'avenue']);
    expect(round.length).toBeLessThan(36 * K + AVENUE_MID + 14 * K);
  });

  it('comes back from the avenue by whichever street is nearer, never by the way it came if that is longer', () => {
    const r = routeBetween({ s: 180 * K, offset: -AVENUE_MID }, { s: 210 * K, offset: 0 });
    expect(names(r)).toEqual(['avenue', 'side', 'loop']);
    const line = r.legs[1].line;
    expect(line.kind === 'side' && line.street).toBe(street(187, -1));
  });

  it('keeps going the way it was round the loop unless turning back saves enough', () => {
    const half = LOOP / 2, from = { s: 0, offset: 0 }, to = { s: half - 2, offset: 0 };
    expect(routeBetween(from, to).legs[0].way).toBe(1);
    expect(routeBetween(from, to, -1, 6).legs[0].way).toBe(-1);
    expect(routeBetween(from, { s: half - 20, offset: 0 }, -1, 6).legs[0].way).toBe(1);
  });

  it('measures the same length by the field as by the route, and as the legs add up', () => {
    const spots = [{ s: 5, offset: 0 }, { s: 136 * K, offset: 40 }, { s: 300 * K, offset: -85.1 }, { s: 500 * K, offset: 0 }, { s: 386 * K, offset: -60 }];
    for (const a of spots) {
      const field = fieldFrom(a);
      for (const b of spots) {
        const r = routeBetween(a, b);
        expect(lengthTo(field, b)).toBeCloseTo(r.length, 6);
        expect(r.legs.reduce((n, l) => n + legLength(l), 0)).toBeCloseTo(r.length, 0);
        expect(lengthTo(fieldFrom(b), a)).toBeCloseTo(r.length, 6); // the same there and back
      }
    }
  });

  it('runs a route’s legs end to end over streets, keeping to the right of each', () => {
    const r = routeBetween({ s: 110 * K, offset: 0 }, { s: 160 * K, offset: AVENUE_MID });
    let last = onLoop(110 * K, 0).dir;
    for (const l of r.legs) {
      const start = legPoint(l, 0, 0), end = legPoint(l, legLength(l), 0);
      expect(arcM(last, onLoop(start.s, start.offset).dir)).toBeLessThan(0.5);
      last = onLoop(end.s, end.offset).dir;
      for (let d = 0; d < legLength(l); d += 2) {
        const mid = onLoop(...(Object.values(legPoint(l, d, 0)) as [number, number])).dir;
        const lane = onLoop(...(Object.values(legPoint(l, d, 1.2)) as [number, number])).dir;
        const on = onLoop(...(Object.values(legPoint(l, d + 0.5, 0)) as [number, number])).dir;
        // right of travel = travel × up
        const f = on.map((v, i) => v - mid[i]), x = lane.map((v, i) => v - mid[i]);
        const right = [f[1] * mid[2] - f[2] * mid[1], f[2] * mid[0] - f[0] * mid[2], f[0] * mid[1] - f[1] * mid[0]];
        expect(right[0] * x[0] + right[1] * x[1] + right[2] * x[2]).toBeGreaterThan(0);
        expect(arcM(mid, lane)).toBeGreaterThan(1);
        expect(arcM(mid, lane)).toBeLessThan(1.4);
        expect(streetUnder(toStreet(lane))).not.toBeNull();
      }
    }
  });

  it('opens side streets on both sides in both cities, each out to the avenue', () => {
    expect(SIDE_STREETS.length).toBeGreaterThanOrEqual(6);
    for (const [lo, hi] of [[-70, 200], [200, 452]])
      for (const side of [1, -1]) {
        const n = SIDE_STREETS.filter((x) => { const raw = x.s > 452 * K ? (x.s - LOOP) / K : x.s / K; return raw >= lo && raw < hi && x.side === side; }).length;
        expect({ lo, side, enough: n >= 2 }).toEqual({ lo, side, enough: true });
      }
    for (const x of SIDE_STREETS) expect(x.from).toBeLessThan(AVENUE.from);
  });
});
