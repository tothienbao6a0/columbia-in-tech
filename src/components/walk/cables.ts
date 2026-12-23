/*
 * The bridges' main cables, as lines to run up: a cable is a narrow path that
 * rises through the air to the top of a tower. terrain.ts, all upright boxes,
 * would make each length of one a wall; here it is a slope, with a little help
 * to keep the paws on it. Pure.
 */
import type * as THREE_NS from 'three';
import { partMatrix, type PlacedPart } from './render';
import type { Span } from './terrain';
import { R, type Vec3 } from './world';

export const CABLE = {
  /** How far either side of the middle still counts as on it, metres. */
  half: 0.75,
  /** How firmly the paws are drawn back to the middle, and the body round to face along it, per second. */
  draw: 9,
  align: 5,
  /** The fastest it is run, m/s. */
  top: 9.5,
} as const;

type Line = { a: Vec3; b: Vec3; ha: number; hb: number; len: number };
export type Under = { alt: number; /** Metres to the middle of it, and the unit way there. */ off: number; to: Vec3; /** Along it, uphill, level. */ along: Vec3 };
export type Cables = {
  count: number;
  /** The cable under a point, at any height; null for none. */
  at(p: Vec3): Under[];
  spansAt(p: Vec3, out: Span[]): Span[];
};

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function createCables(THREE: typeof THREE_NS, placed: readonly PlacedPart[]): Cables {
  const m = new THREE.Matrix4(), v = new THREE.Vector3();
  const lines: Line[] = [];
  const mid: Vec3 = [0, 0, 0];
  for (const { frame, part } of placed) {
    if (!part.cable) continue;
    partMatrix(THREE, frame, part, m);
    const girth = (Math.min(part.size[0], part.size[2]) * (frame.scale ?? 1)) / 2;
    const end = (y: number) => {
      v.set(0, y, 0).applyMatrix4(m);
      const r = v.length();
      return { d: [v.x / r, v.y / r, v.z / r] as Vec3, h: r - R + girth };
    };
    let [p, q] = [end(0), end(1)];
    if (q.h < p.h) [p, q] = [q, p];
    const d = sub(q.d, p.d);
    lines.push({ a: p.d, b: q.d, ha: p.h, hb: q.h, len: Math.hypot(...d) });
  }
  const at = (p: Vec3): Under[] => {
    const out: Under[] = [];
    for (const l of lines) {
      const w = sub(p, l.a);
      if (Math.abs(w[0]) + Math.abs(w[1]) + Math.abs(w[2]) > l.len * 1.8 + 0.03) continue;
      const d = sub(l.b, l.a), t = dot(w, d) / (l.len * l.len);
      if (t < -0.02 || t > 1.02) continue;
      for (let i = 0; i < 3; i++) mid[i] = l.a[i] + d[i] * t - p[i];
      const off = Math.hypot(...mid) * R;
      if (off > CABLE.half) continue;
      out.push({ alt: l.ha + (l.hb - l.ha) * Math.min(1, Math.max(0, t)), off, to: off > 1e-6 ? (mid.map((x) => (x * R) / off) as Vec3) : [0, 0, 0], along: d.map((x) => x / l.len) as Vec3 });
    }
    return out;
  };
  return {
    count: lines.length,
    at,
    spansAt(p, out) {
      for (const c of at(p)) out.push({ bottom: c.alt - 0.3, top: c.alt, rail: true });
      return out;
    },
  };
}
