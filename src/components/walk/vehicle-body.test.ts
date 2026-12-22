import { describe, expect, it } from 'vitest';
import { archEdge, between, createMesh, knots, onSkin, ringAt, toA, type Coat, type Ring, type Skin } from './vehicle-body';

const K: Coat = [1, 0, 0, 0];
const ring: Ring = { f: 2, r: -2.2, h: 0.9, fc: [0.4, 0.5], rc: [0.2, 0.3] };
const skin: Skin = { ring: () => ring, rows: [0.5], bends: [0, 1, 1.5, 2, 3, 3.5, 4, 5] };

/** Six times the volume a closed mesh holds: positive when its faces point out. */
const volume = (p: number[]) => {
  let v = 0;
  for (let i = 0; i < p.length; i += 9) {
    const [a, b, c, d, e, f, g, h, k] = p.slice(i, i + 9) as [number, number, number, number, number, number, number, number, number];
    v += a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g);
  }
  return v;
};

describe('outlines', () => {
  it('runs from the nose round to the tail without a gap, its normals pointing out', () => {
    let last = ringAt(ring, 0);
    expect(last.slice(0, 2)).toEqual([2, 0]);
    for (let a = 0.01; a <= 5.0001; a += 0.01) {
      const now = ringAt(ring, a);
      expect(Math.hypot(now[0] - last[0], now[1] - last[1])).toBeLessThan(0.05);
      expect(Math.hypot(now[2], now[3])).toBeCloseTo(1, 9);
      expect((now[0] - last[0]) * now[2] + (now[1] - last[1]) * now[3]).toBeLessThan(0.002); // never outward along its own normal
      last = now;
    }
    expect(last[0]).toBeCloseTo(-2.2, 6);
    expect(last[1]).toBeCloseTo(0, 6);
  });

  it('finds a column by its x along the side or its z across an end', () => {
    for (const x of [1.95, 1.7, 1, 0, -1.9, -2.1]) expect(ringAt(ring, toA(ring, { x }))[0]).toBeCloseTo(x, 9);
    for (const end of [1, -1] as const)
      for (const z of [0, 0.3, 0.55, 0.7, 0.89]) {
        const p = ringAt(ring, toA(ring, { z, end }));
        expect(p[1]).toBeCloseTo(z, 9);
        expect(Math.sign(p[0])).toBe(end);
      }
  });

  it('reads heights off knots, and splits a span where they bend', () => {
    expect([-1, 0, 0.5, 1, 9].map((t) => knots([[0, 2], [1, 4]], t))).toEqual([2, 2, 3, 4, 4]);
    expect(between(0, 1, [0.6, 0.2, 1, 3, 0])).toEqual([0, 0.2, 0.6, 1]);
  });

  it('cuts an arch as a half circle on two feet', () => {
    const e = archEdge({ x: 1, y: 0.32, r: 0.4 }, 0.24);
    expect(e[0]).toEqual([1.4, 0.24]);
    expect(e[e.length - 1]).toEqual([0.6, 0.24]);
    for (const [x, y] of e.slice(1, -1)) expect(Math.hypot(x - 1, y - 0.32)).toBeCloseTo(0.4, 9);
  });
});

describe('the mesh', () => {
  it('closes boxes, bars and hoops with their faces out, on either side of the car', () => {
    for (const draw of [
      (m: ReturnType<typeof createMesh>) => m.cuboid(0, 1, 0, 1, 1, 2, K, [1]),
      (m: ReturnType<typeof createMesh>) => m.cuboid(0, 1, 0, 1, 1, 2, K, [-1]),
      (m: ReturnType<typeof createMesh>) => m.bar([0, 0, 0], [0.4, 1, 0.7], 0.1, K),
      (m: ReturnType<typeof createMesh>) => m.hoop([0, 1, 0], 0.5, 0.05, 'x', K),
      (m: ReturnType<typeof createMesh>) => m.hoop([0, 1, 0], 0.5, 0.05, 'z', K),
    ]) {
      const m = createMesh();
      draw(m);
      expect(volume(m.done().position)).toBeGreaterThan(0);
    }
  });

  it('mirrors what it draws on a skin, standing it proud and facing out', () => {
    const m = createMesh();
    m.patch(skin, [{ x: 0.5 }, { x: -0.5 }], 0.4, 0.7, K, { off: 0.02 });
    const { position, normal } = m.done();
    for (let i = 0; i < position.length; i += 3) {
      expect(Math.abs(position[i + 2]!)).toBeCloseTo(0.92, 9);
      expect(normal[i + 2]).toBeCloseTo(Math.sign(position[i + 2]!), 9);
    }
    expect(position.filter((_, i) => i % 3 === 2 && position[i]! > 0).length * 2).toBe(position.length / 3);
    expect(onSkin(skin, { a: 0 }, 0.5, 0.1)[0]).toBeCloseTo(2.1, 9);
  });

  it('smooths a gentle bend and keeps a sharp one hard', () => {
    const fold = (deg: number) => {
      const m = createMesh(), t = (deg * Math.PI) / 180;
      m.quad([0, 0, 0], [1, 0, 0], [1, 0, -1], [0, 0, -1], K);
      m.quad([1, 0, 0], [1 + Math.cos(t), -Math.sin(t), 0], [1 + Math.cos(t), -Math.sin(t), -1], [1, 0, -1], K);
      const { position, normal } = m.done();
      const at = [...Array(position.length / 3).keys()].filter((i) => position[i * 3] === 1 && position[i * 3 + 2] === 0);
      return new Set(at.map((i) => normal[i * 3]!.toFixed(6))).size;
    };
    expect(fold(20)).toBe(1);
    expect(fold(60)).toBe(2);
  });

  it('drops triangles pinched to nothing', () => {
    const m = createMesh();
    m.quad([0, 0, 0], [1, 0, 0], [1, 0, 0], [0, 1, 0], K);
    expect(m.done().triangles).toBe(1);
  });
});
