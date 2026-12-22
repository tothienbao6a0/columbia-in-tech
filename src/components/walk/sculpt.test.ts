import { describe, expect, it } from 'vitest';
import { distanceTo, sculpt, type Form, type Skin } from './sculpt';

const forms: Form[] = [
  { c: [0, 0.5, 0], r: [0.15, 0.18, 0.3], bone: 0 },
  { a: [0.1, 0.45, 0.1], b: [0.1, 0.1, 0.05], ra: 0.06, rb: 0.03, bone: 1 },
  { a: [-0.1, 0.45, 0.1], b: [-0.1, 0.1, 0.05], ra: 0.06, rb: 0.03, bone: 2 },
];
const made = sculpt(forms, { melt: 0.015, mirror: (b) => [0, 2, 1][b] });
const skin = made.mesh(0.26, [0, 0.8], [-0.4, 0.4], 0.02);

/** Every edge shared by exactly two triangles, once each way: a closed skin, wound one way round. */
export const watertight = (s: Skin) => {
  const edges = new Map<string, number>();
  for (let t = 0; t < s.index.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const key = `${s.index[t + k]}>${s.index[t + ((k + 1) % 3)]}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  return [...edges].every(([k, n]) => n === 1 && edges.get(k.split('>').reverse().join('>')) === 1);
};

describe('sculpt', () => {
  it('measures distance to a capsule and an egg', () => {
    const cone = distanceTo({ a: [0, 0, 0], b: [0, 1, 0], ra: 0.2, rb: 0.1, bone: 0 });
    expect(cone(0, -0.5, 0)).toBeCloseTo(0.3, 6);
    expect(cone(0, 1.5, 0)).toBeCloseTo(0.4, 6);
    expect(cone(0, 0.5, 0)).toBeLessThan(0);
    const egg = distanceTo({ c: [1, 0, 0], r: [0.5, 0.2, 0.2], bone: 0 });
    expect(egg(1.5, 0, 0)).toBeCloseTo(0, 6);
    expect(egg(1, 0.2, 0)).toBeCloseTo(0, 6);
  });

  it('meshes one closed skin, on the surface, facing out', () => {
    expect(watertight(skin)).toBe(true);
    let off = 0, inward = 0;
    for (let i = 0; i < skin.position.length; i += 3) off = Math.max(off, Math.abs(made.field(skin.position[i], skin.position[i + 1], skin.position[i + 2])));
    expect(off).toBeLessThan(0.004);
    const p = skin.position, n = skin.normal;
    for (let t = 0; t < skin.index.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => 3 * skin.index[t + k]);
      const u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), w = [0, 1, 2].map((k) => p[c + k] - p[a + k]);
      const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      if (f[0] * n[a] + f[1] * n[a + 1] + f[2] * n[a + 2] < -1e-9) inward++;
    }
    expect(inward).toBe(0);
  });

  it('holds the skin by the bones of the forms under it, mirrored, sharing where they meet', () => {
    let shared = 0;
    for (let i = 0; i < skin.position.length / 3; i++) {
      const w = [0, 1, 2, 3].map((k) => skin.skinWeight[4 * i + k]), b = [0, 1, 2, 3].map((k) => skin.skinIndex[4 * i + k]);
      expect(w[0] + w[1] + w[2] + w[3]).toBeCloseTo(1, 5);
      if (skin.position[3 * i + 1] < 0.2) expect(b[0]).toBe(skin.position[3 * i] > 0 ? 1 : 2);
      if (w[0] < 0.7) shared++;
    }
    expect(shared).toBeGreaterThan(10);
  });

  it('cuts a hollow and shares a stand-in bone along z', () => {
    const cut = sculpt([{ c: [0, 0, 0], r: [0.2, 0.2, 0.2], bone: 9 }], { melt: 0.01, hollows: [{ c: [0, 0.2, 0], r: [0.05, 0.05, 0.05], bone: 9, soft: 0.01 }], shared: { bone: 9, rear: 3, front: 4, from: -0.1, to: 0.1 } });
    expect(cut.field(0, 0.18, 0)).toBeGreaterThan(0);
    expect(cut.field(0, 0.1, 0)).toBeLessThan(0);
    const b = [0, 0, 0, 0], w = [0, 0, 0, 0];
    cut.held(0, 0, 0, b, w);
    expect([...b.slice(0, 2)].sort()).toEqual([3, 4]);
    expect(w[0]).toBeCloseTo(0.5, 6);
    cut.held(0, 0, 0.19, b, w);
    expect([b[0], w[0]]).toEqual([4, 1]);
  });
});
