/*
 * The few shapes the campus and the ring are made of, as one list of
 * triangles in the layout demo 3's engine draws (skyline.ts, STRIDE). x runs
 * across, y up and z ahead. No DOM.
 */
import { STRIDE } from '../demo3/skyline';

export type P = readonly [number, number, number];
export type Paint = {
  /** What it is made of; the shader draws each. */
  made: number;
  /** Which one of its kind, 0 to 1: no two quite the same. */
  shade?: number;
  /** How much of the sky it is shut off from, in tenths: under a porch, behind a column. */
  shut?: number;
};
type Along = readonly [number, number];

/** `lay` puts whatever is built in its own measures into the sky's; it may bend it on the way. */
export function mesher(lay: (p: P) => P) {
  // Written straight into one growing list of numbers: there are millions, and somebody is scrolling meanwhile.
  let out = new Float32Array(1 << 20), at = 0;
  const face = (flat: readonly P[], { made, shade = 0.5, shut = 0 }: Paint, along: readonly Along[]) => {
    const corners = flat.map(lay), kind = shut + Math.min(0.999, Math.max(0, shade));
    // Summed round the whole outline, so that a corner that has closed to a point does no harm.
    let nx = 0, ny = 0, nz = 0;
    for (let k = 0; k < corners.length; k++) {
      const p = corners[k]!, q = corners[k + 1 === corners.length ? 0 : k + 1]!;
      nx += p[1] * q[2] - p[2] * q[1];
      ny += p[2] * q[0] - p[0] * q[2];
      nz += p[0] * q[1] - p[1] * q[0];
    }
    const size = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    if (at + corners.length * 3 * STRIDE > out.length) {
      const more = new Float32Array(out.length * 2);
      more.set(out);
      out = more;
    }
    const put = (j: number) => {
      const p = corners[j]!, a = along[j]!;
      out[at++] = p[0]; out[at++] = p[1]; out[at++] = p[2];
      out[at++] = nx / size; out[at++] = ny / size; out[at++] = nz / size;
      out[at++] = a[0]; out[at++] = a[1];
      out[at++] = made; out[at++] = kind;
    };
    for (let i = 1; i + 1 < corners.length; i++) {
      put(0);
      put(i);
      put(i + 1);
    }
  };
  /** A box: its middle across and ahead, its foot and its top. The top can be smaller, and set `lean` further ahead. */
  const box = (x: number, z: number, w: number, d: number, y0: number, y1: number, paint: Paint, { taper = 1, turn = 0, lid = paint }: { taper?: number; turn?: number; lid?: Paint | null } = {}) => {
    const cos = Math.cos(turn), sin = Math.sin(turn);
    const ring = (y: number, k: number): P[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const p = (a! * w * k) / 2, q = (b! * d * k) / 2;
      return [x + p * cos - q * sin, y, z + p * sin + q * cos];
    });
    const low = ring(y0, 1), high = ring(y1, taper);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, side = i % 2 ? d : w;
      face([low[i]!, high[i]!, high[j]!, low[j]!], paint, [[0, y0], [0, y1], [side, y1], [side, y0]]);
    }
    if (lid) face([...high].reverse(), lid, high.map(([p, , q]) => [p, q]));
  };
  /** Something turned on a wheel: its outline as radius and height, from the foot up. */
  const lathe = (x: number, z: number, outline: readonly Along[], sides: number, paint: Paint, { from = 0, axis = 'y' as 'y' | 'z' } = {}) => {
    const spot = (r: number, h: number, i: number): P => {
      const a = from + (i / sides) * Math.PI * 2, p = r * Math.cos(a), q = r * Math.sin(a);
      return axis === 'y' ? [x + p, h, z + q] : [x + p, z + q, h];
    };
    for (let k = 0; k + 1 < outline.length; k++) {
      const [r0, h0] = outline[k]!, [r1, h1] = outline[k + 1]!;
      for (let i = 0; i < sides; i++) face([spot(r0, h0, i), spot(r1, h1, i), spot(r1, h1, i + 1), spot(r0, h0, i + 1)], paint, [[i / sides, h0], [i / sides, h1], [(i + 1) / sides, h1], [(i + 1) / sides, h0]]);
    }
  };
  /** A square bar from one point to another. */
  const beam = (a: P, b: P, w: number, paint: Paint) => {
    const way = b.map((x, i) => x - a[i]!), long = Math.hypot(way[0]!, way[1]!, way[2]!) || 1, d = way.map((x) => x / long), side = Math.abs(d[1]!) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const cross = (p: number[], q: number[]) => [0, 1, 2].map((i) => p[(i + 1) % 3]! * q[(i + 2) % 3]! - p[(i + 2) % 3]! * q[(i + 1) % 3]!);
    const across = cross(d, side), size = Math.hypot(across[0]!, across[1]!, across[2]!), u = across.map((x) => (x / size) * w * 0.5), v = cross(d, u);
    const ring = (p: P): P[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => p.map((x, k) => x + u[k]! * i! + v[k]! * j!) as unknown as P);
    const from = ring(a), to = ring(b);
    for (let i = 0; i < 4; i++) face([from[i]!, to[i]!, to[(i + 1) % 4]!, from[(i + 1) % 4]!], paint, [[0, 0], [0, long], [w, long], [w, 0]]);
  };
  return { face, box, lathe, beam, done: () => out.slice(0, at) };
}

/** The same numbers every time, from 0 to 1. */
export function chance(seed: number) {
  let at = seed;
  return () => (at = (at * 16807) % 2147483647) / 2147483647;
}
