import { describe, expect, it } from 'vitest';
import { validateProp, type Part, type Prop } from '../kit';
import { butlerLibrary } from './butler-library';
import { lowLibrary } from './low-library';

/** Horizontal half-extents of a part about its base point, allowing for its rotation. */
function reach(p: Part): [number, number] {
  const [sx, sy, sz] = p.size;
  const [rx, ry, rz] = p.rot ?? [0, 0, 0];
  if (rx || rz) {
    const r = Math.hypot(sx, sy, sz); // turned off the vertical: bound it by its full diagonal
    return [r, r];
  }
  const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
  return [(c * sx + s * sz) / 2, (s * sx + c * sz) / 2];
}

/** Height of a part's top above the ground. */
function top(p: Part): number {
  const [, y] = p.at;
  const sy = p.size[1];
  if (p.shape === 'dome') return y + sy / 2;
  if (p.shape === 'torus') return y + sy * 0.1;
  return y + sy;
}

const cases: [string, () => Prop, number, number][] = [
  ['Low Library', lowLibrary, 26, 40],
  ['Butler Library', butlerLibrary, 16, 26],
];

describe.each(cases)('%s', (_, make, minTop, maxTop) => {
  const prop = make();

  it('passes the kit validator', () => {
    expect(validateProp(prop)).toEqual([]);
  });

  it('is deterministic', () => {
    expect(make()).toEqual(make());
  });

  it('is modelled in real detail within the part budget', () => {
    expect(prop.parts.length).toBeGreaterThanOrEqual(150);
    expect(prop.parts.length).toBeLessThanOrEqual(1200);
  });

  it('keeps every part inside its footprint', () => {
    const [fx, fz] = prop.footprint;
    const out = prop.parts.filter((p) => {
      const [hx, hz] = reach(p);
      return Math.abs(p.at[0]) + hx > fx + 1 || Math.abs(p.at[2]) + hz > fz + 1;
    });
    expect(out).toEqual([]);
  });

  it('stands to a plausible height', () => {
    const tallest = Math.max(...prop.parts.map(top));
    expect(tallest).toBeGreaterThanOrEqual(minTop);
    expect(tallest).toBeLessThanOrEqual(maxTop);
  });
});

describe('Low Library composition', () => {
  const prop = lowLibrary();
  it('fronts onto −z: the steps descend toward the viewer and the dome sits behind the portico', () => {
    const domes = prop.parts.filter((p) => p.shape === 'dome');
    const lowest = Math.min(...prop.parts.map((p) => p.at[2]));
    expect(lowest).toBeLessThan(-25);
    expect(Math.max(...domes.map((d) => d.at[2]))).toBeGreaterThan(0);
  });
  it('seats a bronze Alma Mater on the landing, centred', () => {
    const bronze = prop.parts.filter((p) => p.tone === 'bronze' && p.at[2] < -15);
    expect(bronze.length).toBeGreaterThan(20);
    const xs = bronze.map((p) => p.at[0]);
    expect(Math.abs(Math.min(...xs) + Math.max(...xs))).toBeLessThan(0.6);
  });
});

describe('Butler Library composition', () => {
  it('has fourteen columns across the centre', () => {
    const shafts = butlerLibrary().parts.filter((p) => p.shape === 'cylinder' && p.size[1] > 10);
    expect(shafts).toHaveLength(14);
  });
});
