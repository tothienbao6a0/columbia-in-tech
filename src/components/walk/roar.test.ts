import { describe, expect, it } from 'vitest';
import { SHOCK, clearView, flinch, force, makeWay, passed, stepSprings, whirl, carries, slam, stepHop } from './roar';

describe('a roar', () => {
  it('runs outward: the near feel it first, and past its reach nobody does', () => {
    expect(passed(0.1, 2)).toBeGreaterThan(0);
    expect(passed(0.1, 20)).toBeLessThan(0);
    expect(passed(9, SHOCK.reach + 1)).toBe(-1);
    expect(force(1)).toBeGreaterThan(force(15));
    expect(force(SHOCK.reach)).toBe(0);
  });
  it('makes people hop once and brace, then they get on with it', () => {
    const f = { hop: 0, brace: 0 };
    let hops = 0, most = 0, was = 0;
    for (let t = 0; t < 3; t += 1 / 60) {
      flinch(t, 4, 0, f);
      if (f.hop > 0 && was === 0) hops++;
      was = f.hop;
      most = Math.max(most, f.brace);
    }
    expect(hops).toBe(1);
    expect(most).toBeGreaterThan(0.6);
    expect(f).toEqual({ hop: 0, brace: 0 });
    expect(flinch(-1, 4, 0, f)).toEqual({ hop: 0, brace: 0 });
  });
  it('has them pull back from a lion going by flat out, not from one strolling past', () => {
    const f = { hop: 0, brace: 0 };
    expect(flinch(-1, 1.5, 16, f).brace).toBeGreaterThan(0.5);
    expect(flinch(-1, 1.5, 6, f).brace).toBe(0);
    expect(flinch(-1, 9, 16, f).brace).toBe(0);
  });
  it('has people standing about part round the lion, and not move for one further off', () => {
    const g = { s: 0, o: 0 };
    makeWay(0.6, -0.8, 1.9, g);
    expect(Math.hypot(0.6 + g.s, -0.8 + g.o)).toBeCloseTo(1.9, 9);
    expect(makeWay(2, 0, 1.9, g)).toEqual({ s: 0, o: 0 });
  });
  it('opens the view of him: nobody stands between him and the camera, and nobody else stirs', () => {
    const g = { s: 0, o: 0 };
    clearView(-2, 0.3, -5, 0, 1.1, g); // in the way: off to the side he is already on
    expect(g.s).toBeCloseTo(0, 9);
    expect(0.3 + g.o).toBeCloseTo(1.1, 9);
    expect(clearView(-2, 1.5, -5, 0, 1.1, g)).toEqual({ s: 0, o: 0 });
    expect(clearView(2, 0.1, -5, 0, 1.1, g)).toEqual({ s: 0, o: 0 });
    expect(clearView(1, 0, 0, 0, 1.1, g)).toEqual({ s: 0, o: 0 });
  });
  it('rocks a car on its springs and lets it settle, whatever the frame rate', () => {
    for (const dt of [1 / 120, 1 / 20]) {
      const c = { dip: 0, v: 1.6 };
      let low = 0;
      for (let t = 0; t < 2.5; t += dt) low = Math.max(low, stepSprings(c, dt).dip);
      expect(low).toBeGreaterThan(0.05);
      expect(low).toBeLessThanOrEqual(0.16);
      expect(Math.abs(c.dip)).toBeLessThan(0.002);
    }
  });
  it('throws leaves out and up, and lets them down again', () => {
    const w = { out: 0, up: 0, turn: 0 };
    expect(whirl(-1, 3, 0.4, w)).toEqual({ out: 0, up: 0, turn: -0 });
    expect(whirl(0.5, 3, 0.4, w).up).toBeGreaterThan(0.3);
    expect(whirl(6, 3, 0.4, w).up).toBeLessThan(0.05);
    expect(w.out).toBeGreaterThan(2);
  });
  it('carries further the more breath is behind it and the higher he stands, and a tap is the plain one', () => {
    expect(carries(0.25).reach).toBe(SHOCK.reach);
    expect(carries(1).reach).toBeGreaterThan(SHOCK.reach * 1.8);
    expect(carries(2).reach).toBeGreaterThan(carries(1).reach + 20);
  });
  it('a landing shakes the street only out of a real drop, more the further, gliding or not', () => {
    expect(slam(10, 2.5).hard).toBeLessThan(0.05);
    expect(slam(10.5, 30).hard).toBeGreaterThan(0.8);
    expect(slam(34, 30).reach).toBeGreaterThan(slam(18, 10).reach);
  });
  it('throws a car off its wheels and sets it down again', () => {
    const h = { y: 0, v: 3.6 };
    let top = 0;
    for (let i = 0; i < 60; i++) top = Math.max(top, stepHop(h, 1 / 60).y);
    expect(top).toBeGreaterThan(0.3);
    expect(h).toEqual({ y: 0, v: 0 });
  });
});
