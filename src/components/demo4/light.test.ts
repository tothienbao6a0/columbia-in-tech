import { describe, expect, it } from 'vitest';
import { FALL, LEAF, cast, leaves, uncast } from './light';

describe('light', () => {
  it('finds its way back from the table to the window', () => {
    const [a, b] = uncast(...cast(3.2, -7.5));
    expect(a).toBeCloseTo(3.2);
    expect(b).toBeCloseTo(-7.5);
  });
  it('throws shadows down and to the left, away from the sun', () => {
    expect(FALL[0]).toBeLessThan(0);
    expect(FALL[1]).toBeGreaterThan(0);
    // `a` runs the way shadows fall
    const [x, y] = cast(1, 0);
    expect(x / y).toBeCloseTo(FALL[0] / FALL[1]);
  });
  const branch = { x: 10, y: 5, turn: 0.4, length: 20, bend: -0.3, leaves: 9, leaf: 5, soft: 0.8, seed: 2 };
  it('draws a stem piece and a leaf at each step, and one at the tip', () => {
    const out = new Float32Array(LEAF * 40);
    expect(leaves([branch], 0, out)).toBe(19);
    for (let i = 0; i < 19; i++) for (const k of [3, 4, 5]) expect(out[i * LEAF + k]).toBeGreaterThan(0);
  });
  it('never writes past the room it has', () => {
    const out = new Float32Array(LEAF * 5);
    expect(leaves([branch], 0, out)).toBe(5);
  });
  it('only stirs: a second moves no leaf more than 2 cm', () => {
    const a = new Float32Array(LEAF * 40), b = new Float32Array(LEAF * 40);
    const n = leaves([branch], 50, a);
    leaves([branch], 51, b);
    for (let i = 0; i < n; i++) expect(Math.hypot(a[i * LEAF]! - b[i * LEAF]!, a[i * LEAF + 1]! - b[i * LEAF + 1]!)).toBeLessThan(2);
  });
});
