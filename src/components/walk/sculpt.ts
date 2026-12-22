/**
 * Sculpting with rounded forms: an animal is a list of muscles (tapered
 * capsules and eggs), melted together where they meet, cut by a few hollows,
 * and meshed as one skin. Because the skin is a single surface there are no
 * seams for the ink to draw across a thigh, and because every form names the
 * bone it moves with, the skin's bone weights fall out of the same blend.
 *
 * Pure: numbers in, typed arrays out. The sculpt is symmetric about x = 0:
 * half is worked out and the other half mirrored.
 */
export type V3 = readonly [number, number, number];

/** A tapered capsule from `a` to `b`; `wide` stretches its section along the axes about `a` (1 = round). */
export type Cone = { a: V3; b: V3; ra: number; rb: number; bone: number; wide?: V3 };
/** An egg of radii `r` at `c`, turned by `turn` (radians about x, y, z). */
export type Egg = { c: V3; r: V3; turn?: V3; bone: number };
export type Form = Cone | Egg;
/** A hollow: the same shapes, taken away, its lip rounded over `soft`. */
export type Hollow = Form & { soft: number };

export type Skin = {
  position: Float32Array;
  normal: Float32Array;
  index: Uint32Array;
  /** Four bones a vertex, and how much each has of it (they sum to 1). */
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
  /** How open the skin is round each vertex: 1 on a rounded muscle, less down in a fold (sculpted skins only). */
  open?: Float32Array;
};

/** The rotation of `turn` (Rx·Ry·Rz) as nine numbers, row by row. */
export function turned([x, y, z]: V3): number[] {
  const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z);
  return [c * e, -c * f, d, a * f + b * e * d, a * e - b * f * d, -b * c, b * f - a * e * d, b * e + a * f * d, a * c];
}

type Distance = (x: number, y: number, z: number) => number;

/** Signed distance to a form (negative inside). An egg's is close, not exact; near its skin it is good. */
export function distanceTo(f: Form): Distance {
  if ('c' in f) {
    const [cx, cy, cz] = f.c, [rx, ry, rz] = f.r, m = turned(f.turn ?? [0, 0, 0]);
    return (x, y, z) => {
      x -= cx; y -= cy; z -= cz;
      const u = (m[0] * x + m[3] * y + m[6] * z) / rx, v = (m[1] * x + m[4] * y + m[7] * z) / ry, w = (m[2] * x + m[5] * y + m[8] * z) / rz;
      const k0 = Math.sqrt(u * u + v * v + w * w), a = u / rx, b = v / ry, c = w / rz, k1 = Math.sqrt(a * a + b * b + c * c);
      return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
    };
  }
  const [ax, ay, az] = f.a, [sx, sy, sz] = f.wide ?? [1, 1, 1], back = Math.min(sx, sy, sz), { ra, rb } = f;
  const bx = (f.b[0] - ax) / sx, by = (f.b[1] - ay) / sy, bz = (f.b[2] - az) / sz;
  const l2 = Math.max(bx * bx + by * by + bz * bz, 1e-9), rr = ra - rb, a2 = l2 - rr * rr, il2 = 1 / l2, s = Math.sign(rr) * rr * rr;
  return (px, py, pz) => {
    const x = (px - ax) / sx, y = (py - ay) / sy, z = (pz - az) / sz;
    const t = x * bx + y * by + z * bz, u = t - l2, qx = x * l2 - bx * t, qy = y * l2 - by * t, qz = z * l2 - bz * t;
    const x2 = qx * qx + qy * qy + qz * qz, t2 = t * t * l2, u2 = u * u * l2, k = s * x2;
    if (Math.sign(u) * a2 * u2 > k) return (Math.sqrt(x2 + u2) * il2 - rb) * back;
    if (Math.sign(t) * a2 * t2 < k) return (Math.sqrt(x2 + t2) * il2 - ra) * back;
    return ((Math.sqrt(x2 * a2 * il2) + t * rr) * il2 - ra) * back;
  };
}

/** Smooth intersection: the larger of two distances, rounded over `k`. */
const roundMax = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + (h * h * k) / 4;
};

/** How far off the skin `open` looks for a neighbouring fold. */
const AIR = 0.03;

/** Field samples to a stint of meshing: about 10 ms on a laptop. */
const STINT = 26000;

export type SculptOptions = {
  /** How far forms melt into each other. */
  melt: number;
  /** How far one bone's hold fades into the next's. */
  hold?: number;
  hollows?: readonly Hollow[];
  /** The bone a bone on the lion's left answers to on its right, by index; bones on the middle answer to themselves. */
  mirror?: (bone: number) => number;
  /** A stand-in bone shared between two along z: all `rear` behind `from`, all `front` past `to`. */
  shared?: { bone: number; rear: number; front: number; from: number; to: number };
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function sculpt(forms: readonly Form[], { melt, hold = melt, hollows = [], mirror = (b) => b, shared }: SculptOptions) {
  const shapes = forms.map(distanceTo), cuts = hollows.map((h) => ({ d: distanceTo(h), soft: h.soft }));
  const all = forms.map((_, i) => i);

  const field = (x: number, y: number, z: number, near: readonly number[] = all) => {
    let least = Infinity;
    const d = field.scratch;
    for (let i = 0; i < near.length; i++) least = Math.min(least, (d[i] = shapes[near[i]](x, y, z)));
    let sum = 0;
    for (let i = 0; i < near.length; i++) {
      const e = (d[i] - least) / melt;
      if (e < 12) sum += Math.exp(-e);
    }
    let out = least - melt * Math.log(sum);
    for (const c of cuts) out = roundMax(out, -c.d(x, y, z), c.soft);
    return out;
  };
  field.scratch = new Float64Array(forms.length);

  /** The way out of the skin at a point; returns the distance there. */
  const facing = (x: number, y: number, z: number, out: Float64Array, near: readonly number[] = all) => {
    const e = 1e-3;
    const a = field(x + e, y - e, z - e, near), b = field(x - e, y - e, z + e, near), c = field(x - e, y + e, z - e, near), d = field(x + e, y + e, z + e, near);
    const nx = a - b - c + d, ny = -a - b + c + d, nz = -a + b - c + d, l = Math.hypot(nx, ny, nz) || 1;
    out[0] = nx / l; out[1] = ny / l; out[2] = nz / l; out[3] = l / (4 * e);
    return (a + b + c + d) / 4;
  };

  /** The four bones that hold a point, and their shares. */
  const held = (x: number, y: number, z: number, bones: Uint16Array | number[], shares: Float32Array | number[], at = 0, near: readonly number[] = all) => {
    let least = Infinity;
    const d = field.scratch, sums = new Map<number, number>();
    for (let i = 0; i < near.length; i++) least = Math.min(least, (d[i] = shapes[near[i]](x, y, z)));
    const add = (b: number, w: number) => w > 0 && sums.set(b, (sums.get(b) ?? 0) + w);
    for (let i = 0; i < near.length; i++) {
      const w = Math.exp((least - d[i]) / hold), b = forms[near[i]].bone;
      if (w < 1e-3) continue;
      if (shared && b === shared.bone) {
        const k = smooth(shared.from, shared.to, z);
        add(shared.rear, w * (1 - k));
        add(shared.front, w * k);
      } else add(b, w);
    }
    const top = [...sums].sort((p, q) => q[1] - p[1] || p[0] - q[0]).slice(0, 4), total = top.reduce((n, t) => n + t[1], 0);
    for (let i = 0; i < 4; i++) {
      bones[at + i] = top[i]?.[0] ?? 0;
      shares[at + i] = (top[i]?.[1] ?? 0) / total;
    }
  };

  /** Mesh the skin inside x 0…reach, y and z between the bounds, on a grid of `cell`; it stops now and then (a few ms of work) for whoever is loading a page. */
  function* meshing(reach: number, [y0, y1]: readonly [number, number], [z0, z1]: readonly [number, number], cell: number): Generator<void, Skin> {
    let work = 0;
    const enough = (n: number) => (work += n) > STINT && ((work = 0), true);
    const B = 4, blocks = (l: number) => Math.ceil(l / cell / B);
    const bx = blocks(reach), by = blocks(y1 - y0), bz = blocks(z1 - z0), nx = bx * B + 1, ny = by * B + 1, nz = bz * B + 1;
    const value = new Float32Array(nx * ny * nz), node = (i: number, j: number, k: number) => (i * ny + j) * nz + k;
    const half = (B * cell * Math.sqrt(3)) / 2, near = new Map<number, number[]>(), blockOf = (i: number, j: number, k: number) => ((i / B) | 0) * by * bz + ((j / B) | 0) * bz + ((k / B) | 0);
    // Coarse first: only blocks the skin may pass through are worked out node by node, against the forms that can reach them.
    for (let I = 0; I < bx; I++)
      for (let J = 0; J < by; J++) {
        for (let K = 0; K < bz; K++) {
          const cx = (I + 0.5) * B * cell, cy = y0 + (J + 0.5) * B * cell, cz = z0 + (K + 0.5) * B * cell, d = field(cx, cy, cz);
          const skin = Math.abs(d) < half * 1.8 + melt;
          let some = all;
          if (skin) {
            let least = Infinity;
            const ds = shapes.map((s) => s(cx, cy, cz));
            for (const v of ds) least = Math.min(least, v);
            some = all.filter((i) => ds[i] < least + 3.4 * half + 7 * melt);
            near.set(I * by * bz + J * bz + K, some);
          }
          const ei = I === bx - 1 ? B : B - 1, ej = J === by - 1 ? B : B - 1, ek = K === bz - 1 ? B : B - 1;
          for (let i = 0; i <= ei; i++) for (let j = 0; j <= ej; j++) for (let k = 0; k <= ek; k++) {
            const a = I * B + i, b = J * B + j, c = K * B + k;
            value[node(a, b, c)] = skin ? field(a * cell, y0 + b * cell, z0 + c * cell, some) : d;
          }
          if (skin) work += 64;
        }
        if (enough(bz)) yield;
      }
    // One vertex in every cell the skin passes through, at the mean of its crossings, then drawn onto the skin.
    const id = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1), cellAt = (i: number, j: number, k: number) => (i * (ny - 1) + j) * (nz - 1) + k;
    const pos: number[] = [], nor: number[] = [], opens: number[] = [], bones: number[] = [], shares: number[] = [];
    const v = new Float64Array(8), n = new Float64Array(4), one = [0, 0, 0, 0], part = [0, 0, 0, 0];
    for (let i = 0; i < nx - 1; i++) for (let j = 0; j < ny - 1; j++) for (let k = 0; k < nz - 1; k++) {
      if (k === 0 && enough(nz / 16)) yield;
      let inside = 0;
      for (let c = 0; c < 8; c++) if ((v[c] = value[node(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]) < 0) inside++;
      if (inside === 0 || inside === 8) continue;
      let x = 0, y = 0, z = 0, m = 0;
      for (let c = 0; c < 8; c++) for (let axis = 0; axis < 3; axis++) {
        const o = c | (1 << axis);
        if (o === c || v[c] < 0 === v[o] < 0) continue;
        const t = v[c] / (v[c] - v[o]);
        x += (c & 1) + (axis === 0 ? t : 0);
        y += ((c >> 1) & 1) + (axis === 1 ? t : 0);
        z += (c >> 2) + (axis === 2 ? t : 0);
        m++;
      }
      x = (i + x / m) * cell; y = y0 + (j + y / m) * cell; z = z0 + (k + z / m) * cell;
      const some = near.get(blockOf(i, j, k)) ?? all;
      for (let pass = 0; pass < 2; pass++) {
        const d = facing(x, y, z, n, some), step = Math.max(-0.5 * cell, Math.min(0.5 * cell, d / Math.max(n[3], 0.3)));
        x = Math.max(0, x - n[0] * step); y -= n[1] * step; z -= n[2] * step;
      }
      facing(x, y, z, n, some);
      held(x, y, z, one, part, 0, some);
      id[cellAt(i, j, k)] = pos.length / 3;
      pos.push(x, y, z);
      nor.push(n[0], n[1], n[2]);
      opens.push(Math.min(1, field(x + n[0] * AIR, y + n[1] * AIR, z + n[2] * AIR, some) / AIR));
      bones.push(...one);
      shares.push(...part);
      work += 16;
    }
    const count = pos.length / 3, tris: number[] = [];
    // A quad across every edge the skin crosses, and its mirror; an edge on the middle joins the halves.
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
      if (flip) tris.push(a, c, b, a, d, c);
      else tris.push(a, b, c, a, c, d);
    };
    const get = (i: number, j: number, k: number) => (i >= 0 ? id[cellAt(i, j, k)] : id[cellAt(-1 - i, j, k)] + count);
    for (let i = 0; i < nx - 1; i++) for (let j = 1; j < ny - 1; j++) for (let k = 1; k < nz - 1; k++) {
      const s = value[node(i, j, k)] < 0;
      const both = (a: number, b: number, c: number, d: number, flip: boolean, pair: boolean) => {
        quad(a, b, c, d, flip);
        if (pair) quad(a + count, b + count, c + count, d + count, !flip);
      };
      if (s !== value[node(i + 1, j, k)] < 0) both(get(i, j - 1, k - 1), get(i, j, k - 1), get(i, j, k), get(i, j - 1, k), !s, true);
      if (s !== value[node(i, j + 1, k)] < 0) both(get(i - 1, j, k - 1), get(i - 1, j, k), get(i, j, k), get(i, j, k - 1), !s, i > 0);
      if (s !== value[node(i, j, k + 1)] < 0) both(get(i - 1, j - 1, k), get(i, j - 1, k), get(i, j, k), get(i - 1, j, k), !s, i > 0);
    }
    const position = new Float32Array(count * 6), normal = new Float32Array(count * 6), skinIndex = new Uint16Array(count * 8), skinWeight = new Float32Array(count * 8), open = new Float32Array(count * 2);
    for (let i = 0; i < count; i++)
      for (const [o, side] of [[i, 1], [i + count, -1]]) {
        position.set([side * pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]], 3 * o);
        normal.set([side * nor[3 * i], nor[3 * i + 1], nor[3 * i + 2]], 3 * o);
        open[o] = opens[i];
        for (let b = 0; b < 4; b++) {
          skinIndex[4 * o + b] = side > 0 ? bones[4 * i + b] : mirror(bones[4 * i + b]);
          skinWeight[4 * o + b] = shares[4 * i + b];
        }
      }
    return { position, normal, index: Uint32Array.from(tris), skinIndex, skinWeight, open };
  }
  const mesh = (...args: Parameters<typeof meshing>): Skin => {
    const m = meshing(...args);
    let step = m.next();
    while (!step.done) step = m.next();
    return step.value;
  };

  return { field: (x: number, y: number, z: number) => field(x, y, z), facing: (x: number, y: number, z: number, out: Float64Array) => facing(x, y, z, out), held, mesh, meshing };
}
