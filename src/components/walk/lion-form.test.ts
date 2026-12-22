import { describe, expect, it } from 'vitest';
import { BIND, BODY, BODY_HOLLOWS, BONE, BONES, HIP, MANE_RINGS, RINGS, TAIL_LINKS, form, lie, lump, maneHeld, tailHeld, type Drawn } from './lion-form';
import { sculpt } from './sculpt';

const colors = { coat: [0.6, 0.37, 0.12], mane: [0.37, 0.1, 0.014], paper: [0.88, 0.8, 0.67] } as const;
const grow = () => {
  const steps = form(colors);
  let s = steps.next(), n = 0;
  for (; !s.done; s = steps.next()) n++;
  return { ...s.value, steps: n };
};
const made = grow();

/** The volume inside each closed piece of a skin: negative if it is wound inside out. (Locks borrow the mane's own normals to shade as one mass, so theirs say nothing about winding.) */
const volumes = (d: Drawn) => {
  const root = Array.from({ length: d.position.length / 3 }, (_, i) => i), find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  for (let t = 0; t < d.index.length; t += 3) for (const k of [1, 2]) root[find(d.index[t + k])] = find(d.index[t]);
  const out = new Map<number, number>();
  for (let t = 0; t < d.index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => d.position.subarray(3 * d.index[t + k], 3 * d.index[t + k] + 3)), r = find(d.index[t]);
    const v = a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    out.set(r, (out.get(r) ?? 0) + v / 6);
  }
  return [...out.values()];
};

/** Triangles, and how many of them are wound against their vertices' normals (they would be culled from outside). */
const wrong = (d: Drawn) => {
  let bad = 0;
  const p = d.position, n = d.normal;
  for (let t = 0; t < d.index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => 3 * d.index[t + k]);
    const u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), w = [0, 1, 2].map((k) => p[c + k] - p[a + k]);
    const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], area = Math.hypot(f[0], f[1], f[2]);
    if (area < 1e-9) continue;
    if ([0, 1, 2].reduce((s, k) => s + f[k] * (n[a + k] + n[b + k] + n[c + k]), 0) < -0.3 * area) bad++;
  }
  return bad / (d.index.length / 3);
};

describe('the sculpted lion', () => {
  it('is two sound skins: finite, unit normals, wound to face out, every vertex wholly held by real bones', () => {
    for (const d of [made.coat, made.hair]) {
      const n = d.position.length / 3;
      expect([...d.position, ...d.normal, ...d.color].every(Number.isFinite)).toBe(true);
      expect(d.index.reduce((m, i) => Math.max(m, i), 0)).toBeLessThan(n);
      let len = 0, held = 0, bone = 0;
      for (let i = 0; i < n; i++) {
        len = Math.max(len, Math.abs(Math.hypot(d.normal[3 * i], d.normal[3 * i + 1], d.normal[3 * i + 2]) - 1));
        held = Math.max(held, Math.abs([0, 1, 2, 3].reduce((s, k) => s + d.skinWeight[4 * i + k], 0) - 1));
        for (let k = 0; k < 4; k++) if (d.skinWeight[4 * i + k] > 0) bone = Math.max(bone, d.skinIndex[4 * i + k]);
      }
      expect(len).toBeLessThan(1e-4);
      expect(held).toBeLessThan(1e-4);
      expect(bone).toBeLessThan(BONES);
    }
    expect(wrong(made.coat)).toBeLessThan(0.01);
    expect(volumes(made.hair).every((v) => v > 0)).toBe(true);
  });

  it('stays light enough to draw twice over with its ink, and is made in steps a load can breathe between', () => {
    expect((made.coat.index.length + made.hair.index.length) / 3).toBeLessThan(90_000);
    expect(made.steps).toBeGreaterThan(6);
  });

  it('comes out the same every time', () => {
    const again = grow();
    expect(Buffer.from(again.coat.position.buffer).equals(Buffer.from(made.coat.position.buffer))).toBe(true);
    expect(Buffer.from(again.hair.position.buffer).equals(Buffer.from(made.hair.position.buffer))).toBe(true);
  });

  it('is built like a male lion: deep chest, tucked belly, shoulders broader than the waist, haunches broader again', () => {
    const s = sculpt(BODY, { melt: 0.0095, hold: 0.02, hollows: BODY_HOLLOWS });
    /** How far from (0, y, z) to the skin, that way. */
    const out = (y: number, z: number, dx: number, dy: number) => {
      let r = 0;
      while (r < 0.4 && s.field(dx * r, y + dy * r, z) < 0) r += 0.002;
      return r;
    };
    const belly = (z: number) => 0.5 - out(0.5, z, 0, -1), half = (z: number) => out(0.48, z, 1, 0);
    expect(belly(0.14)).toBeLessThan(belly(-0.14) - 0.03);
    expect(half(0.22)).toBeGreaterThan(half(-0.12) + 0.03);
    expect(half(-0.27)).toBeGreaterThan(half(-0.12) + 0.03);
    // Seen from behind, the leg runs in from a broad haunch to a narrow hock.
    const width = (y: number, z: number) => {
      let n = 0;
      for (let x = 0; x < 0.25; x += 0.002) if (s.field(x, y, z) < 0) n += 0.002;
      return n;
    };
    const [, , hock] = BIND.hind.joints;
    expect(width(HIP.y - 0.03, HIP.z)).toBeGreaterThan(2 * width(hock[1], hock[2]));
  });

  it('bends its hind legs the right way: knee forward, hock well behind', () => {
    const [hip, knee, hock, pad] = BIND.hind.joints;
    expect(knee[2]).toBeGreaterThan(hip[2]);
    expect(hock[2]).toBeLessThan(knee[2] - 0.08);
    expect(pad[2]).toBeGreaterThan(hock[2]);
  });

  it('lays the mane back like hair: out of the neck, never into it or over the face, shortest at the brow, and longest over the shoulders', () => {
    for (const r of RINGS)
      for (let k = 0; k < 48; k++) {
        const l = lie(r, (k / 48) * Math.PI * 2);
        expect(Math.hypot(...l.fall)).toBeCloseTo(1, 9);
        expect(l.fall[0] * l.out[0] + l.fall[1] * l.out[1] + r.lift).toBeGreaterThan(0.1); // with the lift it sets off with
        expect(l.fall[2]).toBeLessThan(0.1);
      }
    expect(RINGS[0].len[0]).toBeLessThan(RINGS[1].len[0]);
    expect(RINGS[1].len[0]).toBeLessThan(RINGS[2].len[0]);
  });

  it('roots every lock where it grows and hands it smoothly to its bones: no jump along it or round the neck', () => {
    const at = (ring: number, a: number, u: number) => {
      const w = new Float64Array(BONES);
      for (const [b, s] of maneHeld(ring, a, u)) w[b] += s;
      return w;
    };
    const apart = (a: Float64Array, b: Float64Array) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0);
    for (let ring = 0; ring < MANE_RINGS; ring++) {
      expect(at(ring, 1, 0)[RINGS[ring].bone]).toBe(1);
      for (let k = 0; k < 200; k++) {
        const a = (k / 200) * Math.PI * 2 - 1;
        for (const u of [0.1, 0.44, 0.46, 0.9]) {
          expect(at(ring, a, u).reduce((s, v) => s + v, 0)).toBeCloseTo(1, 9);
          expect(apart(at(ring, a, u), at(ring, a + 0.01, u))).toBeLessThan(0.06);
          expect(apart(at(ring, a, u), at(ring, a, u + 0.01))).toBeLessThan(0.1);
        }
      }
    }
  });

  it('bends the tail as one whip: each point shared by neighbouring links, with no kink between', () => {
    let last: Float64Array | null = null;
    for (let k = 0; k <= 400; k++) {
      const w = new Float64Array(TAIL_LINKS);
      for (const [b, s] of tailHeld(k / 400)) w[b - BONE.tail] += s;
      expect(w.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 9);
      if (last) expect(w.reduce((s, v, i) => s + Math.abs(v - last![i]), 0)).toBeLessThan(0.05);
      last = w;
    }
  });

  it('turns a lump out right', () => {
    const l = lump([0.1, 0.2, 0.3], [0.03, 0.02, 0.01], 3);
    expect(wrong({ ...l, color: new Float32Array(0) })).toBe(0);
    expect(l.skinIndex[0]).toBe(3);
  });
});
