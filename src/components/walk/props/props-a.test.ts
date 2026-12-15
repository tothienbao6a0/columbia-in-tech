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

describe("Low Library's roof, as a visitor on it sees it", () => {
  const prop = lowLibrary();
  const deck = 5.18 + 13; // wall head: the flat roof's level
  const shift = 4.5; // the prop is centred in depth after authoring
  const onRoof = prop.parts.filter((p) => p.at[1] >= deck - 0.01);
  /** three.js XYZ Euler, applied to a vector. */
  const turn = ([x, y, z]: number[], [a, b, c]: [number, number, number]) => {
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
    return [
      cb * cc * x - cb * sc * y + sb * z,
      (ca * sc + sa * sb * cc) * x + (ca * cc - sa * sb * sc) * y - sa * cb * z,
      (sa * sc - ca * sb * cc) * x + (sa * cc + ca * sb * sc) * y + ca * cb * z,
    ];
  };

  it('is more than a slab: a deck, parapet, skylights, plant and the dome\'s detail', () => {
    expect(onRoof.length).toBeGreaterThan(300);
    expect(onRoof.filter((p) => p.tone === 'slate')).toHaveLength(1); // the deck
    expect(onRoof.filter((p) => p.shape === 'wedge' && p.tone === 'glass')).toHaveLength(4); // two ridge skylights
    expect(onRoof.filter((p) => p.shape === 'dome' && p.tone === 'copper').length).toBeGreaterThanOrEqual(6); // vents
  });

  it('rings the roof with a balustraded parapet and urns, inside the walls', () => {
    const balusters = onRoof.filter((p) => p.shape === 'cylinder' && p.size[0] === 0.24);
    expect(balusters.length).toBeGreaterThan(60);
    const urns = onRoof.filter((p) => p.shape === 'sphere' && p.tone === 'limestone');
    expect(urns.length).toBeGreaterThanOrEqual(12);
    for (const p of [...balusters, ...urns]) {
      const z = p.at[2] - shift;
      expect(Math.abs(p.at[0])).toBeLessThan(27.2);
      expect(z).toBeLessThan(24.2);
      // Along the sides and the back, never in front of the pavilions' attics.
      expect(Math.abs(Math.abs(p.at[0]) - 26.75) < 0.5 || Math.abs(z - 23.75) < 0.5).toBe(true);
      expect(z).toBeGreaterThan(-2.5);
    }
  });

  it('keeps everything on the roof within the cornice, so the footprint and the walls below are untouched', () => {
    for (const p of onRoof) {
      const [hx, hz] = reach(p);
      // Nothing overhangs the cornice (its corona reaches x = ±28.32 on the pavilions, z = 24.82 at the back).
      expect(Math.abs(p.at[0]) + hx).toBeLessThan(28.35);
      expect(p.at[2] - shift + hz).toBeLessThan(24.9);
    }
    expect(prop.footprint).toEqual([28.5, 30]);
  });

  it('lays the dome\'s ribs on its curve, running up toward the lantern', () => {
    const ribs = onRoof.filter((p) => p.shape === 'box' && p.rot && p.rot[0] !== 0 && p.rot[2] !== 0 && p.tone === 'granite');
    expect(ribs).toHaveLength(36);
    const zc = 11 + shift, yDome = 21.5 + 4.8 + 0.65 + 1.2, rDome = 11.5, hDome = 23 * 0.335 / 2;
    for (const r of ribs) {
      const axis = turn([0, 0, 1], r.rot!);
      for (const end of [-0.5, 0.5]) {
        const x = r.at[0] + axis[0] * r.size[2] * end, y = r.at[1] + axis[1] * r.size[2] * end, z = r.at[2] + axis[2] * r.size[2] * end;
        const rad = Math.hypot(x, z - zc), surface = hDome * Math.sqrt(Math.max(0, 1 - (rad / rDome) ** 2));
        expect(Math.abs(y - yDome - surface)).toBeLessThan(0.35);
      }
      // Each rib runs radially: its axis points away from (or toward) the dome's centre line.
      const out = [r.at[0], r.at[2] - zc];
      const l = Math.hypot(...out);
      expect(Math.abs((axis[0] * out[0] + axis[2] * out[1]) / l / Math.hypot(axis[0], axis[2]))).toBeGreaterThan(0.999);
    }
  });
});

describe('Butler Library composition', () => {
  it('has fourteen columns across the centre', () => {
    const shafts = butlerLibrary().parts.filter((p) => p.shape === 'cylinder' && p.size[1] > 10);
    expect(shafts).toHaveLength(14);
  });
});
