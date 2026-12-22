import { describe, expect, it } from 'vitest';
import { RUN, createRun, stepRun, topSpeed, turnAt, type RunInput } from './run';

const dt = 1 / 60;
const go = (r = createRun(), i: Partial<RunInput>, seconds: number, each?: (t: number) => void) => {
  for (let k = 0; k < Math.round(seconds / dt); k++) {
    stepRun(r, { forward: 0, turn: 0, ...i }, dt);
    each?.((k + 1) * dt);
  }
  return r;
};

describe('the run', () => {
  it('digs in: moving on the first frame, half its sprint in a quarter second, all of it inside a second', () => {
    const r = createRun();
    let half = 9, full = 9;
    go(r, { forward: 1, sprint: true }, 1.2, (t) => {
      if (r.v > RUN.sprint / 2) half = Math.min(half, t);
      if (r.v > RUN.sprint * 0.98) full = Math.min(full, t);
    });
    expect(go(createRun(), { forward: 1 }, dt).v).toBeGreaterThan(0.4);
    expect(half).toBeLessThan(0.32);
    expect(full).toBeLessThan(1);
    expect(r.v).toBeCloseTo(RUN.sprint, 5);
  });

  it('is faster with flow, sprinting or not', () => {
    expect(topSpeed({ forward: 1, turn: 0, flow: 1 })).toBe(RUN.top + RUN.flow);
    expect(topSpeed({ forward: 1, turn: 0, sprint: true, flow: 5 })).toBe(RUN.sprint + RUN.flow);
  });

  it('pulls up by itself when let go, and much harder on locked paws, which slide', () => {
    const stop = (i: Partial<RunInput>) => {
      const r = createRun(14);
      let d = 0, skid = 0;
      while (r.v > 0.05 && d < 99) {
        go(r, i, dt);
        d += r.v * dt;
        skid = Math.max(skid, r.skid);
      }
      return { d, skid };
    };
    const coast = stop({}), brake = stop({ forward: -1 });
    expect(coast.skid).toBe(0);
    expect(brake.skid).toBeGreaterThan(0.8);
    expect(brake.d).toBeLessThan(coast.d * 0.5);
    expect(brake.d).toBeGreaterThan(1.5); // weight: it does not stop dead
  });

  it('turns tighter the slower it goes, and slides out of a hard turn without inventing speed', () => {
    for (let v = 1; v < 20; v++) expect(turnAt(v)).toBeLessThan(turnAt(v - 1));
    const r = go(createRun(15), { forward: 1, sprint: true }, 0.5);
    let most = 0;
    go(r, { forward: 1, sprint: true, turn: 1 }, 1, () => {
      most = Math.max(most, r.slip); // turning left it slides to its right
      expect(Math.hypot(r.v, r.slip)).toBeLessThan(RUN.sprint + 0.6);
    });
    expect(most).toBeGreaterThan(1.5);
    expect(r.v).toBeGreaterThan(RUN.sprint * 0.8); // and carries its speed through
    go(r, { forward: 1, sprint: true }, 0.5);
    expect(Math.abs(r.slip)).toBeLessThan(0.1);
  });

  it('whips round half a turn on the back key, then runs on that way until the key is let go', () => {
    const r = createRun();
    let turned = 0, took = 9;
    go(r, { forward: -1 }, 1, (t) => {
      turned += r.yaw * dt;
      if (Math.abs(turned) > Math.PI - 1e-6) took = Math.min(took, t);
    });
    expect(Math.abs(turned)).toBeCloseTo(Math.PI, 5);
    expect(took).toBeLessThan(0.6);
    expect(r.v).toBeGreaterThan(5);
    go(r, {}, dt);
    expect(r.away).toBe(false);
  });

  it('hardly brakes or steers in the air, and never on a zero step', () => {
    const r = go(createRun(15), { forward: 0, air: true }, 0.5);
    expect(r.v).toBeCloseTo(15, 5);
    const t = go(createRun(12), { forward: 1, turn: 1, air: true }, 0.5);
    expect(t.yaw / (turnAt(t.v) * RUN.airTurn)).toBeCloseTo(1, 1);
    expect(RUN.airTurn).toBeLessThan(1);
    const z = createRun(5);
    stepRun(z, { forward: 1, turn: 1 }, 0);
    expect(z).toEqual(createRun(5));
  });
});
