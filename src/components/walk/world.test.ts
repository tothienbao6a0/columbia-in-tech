import { describe, expect, it } from 'vitest';
import { K, LOOP, R, groundAt, onLoop, propFrame, toStreet, wrap, zoneAt } from './world';

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe('Morningside world', () => {
  it('lays the loop round the planet, zones covering all of it', () => {
    expect(LOOP).toBeCloseTo(2 * Math.PI * R);
    expect(zoneAt(0)).toBe('college-walk');
    expect(zoneAt(100 * K)).toBe('broadway');
    expect(zoneAt(260 * K)).toBe('riverside');
    expect(zoneAt(400 * K)).toBe('morningside');
    expect(zoneAt(-80 * K)).toBe('campus-east');
    expect(wrap(-1)).toBeCloseTo(LOOP - 1);
  });

  it('gives an orthonormal frame along the loop, right pointing to positive offsets', () => {
    for (const s of [0, 37, 211, 500]) {
      const f = onLoop(s, 4);
      expect(dot(f.up, f.forward)).toBeCloseTo(0);
      expect(dot(f.up, f.right)).toBeCloseTo(0);
      expect(dot(f.forward, f.right)).toBeCloseTo(0);
      const nudged = onLoop(s, 5).dir, here = onLoop(s, 4).dir;
      expect(dot(nudged.map((v, k) => v - here[k]), f.right)).toBeGreaterThan(0);
    }
  });

  it('maps street coordinates to the planet and back', () => {
    for (const [s, o] of [[10, 0], [150, -12], [300, 20]]) {
      const back = toStreet(onLoop(s, o).dir);
      expect(back.s).toBeCloseTo(s, 3);
      expect(back.offset).toBeCloseTo(o, 3);
    }
  });

  it('stands props upright with their fronts toward the road', () => {
    for (const offset of [20, -20]) {
      const f = propFrame({ prop: 'x', s: 50, offset });
      expect(Math.hypot(...f.origin)).toBeCloseTo(R);
      const road = onLoop(50, 0).dir.map((v) => v * R);
      const toRoad = road.map((v, k) => v - f.origin[k]);
      expect(dot(f.z, toRoad)).toBeLessThan(0); // the back points away, so the front faces the road
      expect(dot(f.x, f.y)).toBeCloseTo(0);
    }
  });

  it('paves College Walk, puts asphalt on Broadway and water beyond Riverside', () => {
    expect(groundAt(0, 2)).toBe('paving');
    expect(groundAt(0, 20)).toBe('lawn');
    expect(groundAt(120 * K, 0)).toBe('asphalt');
    expect(groundAt(120 * K, 9)).toBe('sidewalk');
    expect(groundAt(260 * K, 25)).toBe('water');
  });
});
