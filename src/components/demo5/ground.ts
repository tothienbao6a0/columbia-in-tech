/*
 * Where nobody may stand. Words lie on the ground; a person is tall and so is
 * his shadow, so the forbidden ground is every spot from which either would
 * cross the words. All shapes are convex polygons, in metres.
 */
import { COS, HALF, type Point, type Rect, SHADOW, SIN, TALL, toGround } from './view';

export type Poly = Point[];

/** Convex hull, anticlockwise in x/z. */
export function hull(points: Point[]): Poly {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.z - b.z);
  const turn = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  const half = (list: Point[]) => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length > 1 && turn(out[out.length - 2]!, out[out.length - 1]!, p) <= 1e-9) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** The ground to keep clear round some words: `air` pixels on every side of them, of bodies and of shadows. */
export function keepOut(words: Rect, scale: number, air: number): Poly {
  const corners = ({ left, top, right, bottom }: Rect) =>
    [[left, top], [right, top], [right, bottom], [left, bottom]].map(([x, y]) => toGround(x!, y!, scale));
  const side = HALF * scale + air;
  const rise = TALL * COS * scale;
  const body = corners({ left: words.left - side, right: words.right + side, top: words.top - air - 0.1 * scale, bottom: words.bottom + air + rise });
  // The shadow is a strip from the feet: it touches the words when the feet are the words, moved back along it.
  // Its tip is thin and pale, so it may come a little nearer than a body.
  const near = HALF * 0.7 * scale + air * 0.5;
  const shade = corners({ left: words.left - near, right: words.right + near, top: words.top - near * SIN, bottom: words.bottom + near * SIN });
  const back = shade.map((p) => ({ x: p.x - SHADOW.x * TALL, z: p.z - SHADOW.z * TALL }));
  return hull([...body, ...shade, ...back]);
}

/** The same shape, `by` metres larger all round (corners stay corners). */
export function grow(poly: Poly, by: number): Poly {
  const n = poly.length;
  const out: Point[] = [];
  for (let i = 0; i < n; i++) {
    const a = poly[(i + n - 1) % n]!, b = poly[i]!, c = poly[(i + 1) % n]!;
    const u = unit(b.z - a.z, a.x - b.x), v = unit(c.z - b.z, b.x - c.x);
    const k = by / Math.max(0.35, 1 + u.x * v.x + u.z * v.z);
    out.push({ x: b.x + (u.x + v.x) * k, z: b.z + (u.z + v.z) * k });
  }
  return out;
}
const unit = (x: number, z: number): Point => {
  const l = Math.hypot(x, z) || 1;
  return { x: x / l, z: z / l };
};

export function inside(poly: Poly, x: number, z: number): boolean {
  for (let i = 0, n = poly.length; i < n; i++) {
    const a = poly[i]!, b = poly[i + 1 === n ? 0 : i + 1]!;
    if ((b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x) < 0) return false;
  }
  return true;
}

/** Move a point to just outside, by the shortest way. True if it was inside. */
export function pushOut(poly: Poly, p: Point): boolean {
  let best = Infinity, nx = 0, nz = 0;
  for (let i = 0, n = poly.length; i < n; i++) {
    const a = poly[i]!, b = poly[i + 1 === n ? 0 : i + 1]!;
    const ex = b.x - a.x, ez = b.z - a.z, l = Math.sqrt(ex * ex + ez * ez);
    const depth = (ex * (p.z - a.z) - ez * (p.x - a.x)) / l;
    if (depth < 0) return false;
    if (depth < best) {
      best = depth;
      nx = ez / l;
      nz = -ex / l;
    }
  }
  p.x += nx * (best + 1e-4);
  p.z += nz * (best + 1e-4);
  return true;
}

/** How far along a ray (unit direction) before it enters, or Infinity. Starting inside counts as 0. */
export function reach(poly: Poly, x: number, z: number, dx: number, dz: number): number {
  let enter = 0, leave = Infinity;
  for (let i = 0, n = poly.length; i < n; i++) {
    const a = poly[i]!, b = poly[i + 1 === n ? 0 : i + 1]!;
    const nx = b.z - a.z, nz = a.x - b.x; // outward
    const over = nx * (x - a.x) + nz * (z - a.z), rate = nx * dx + nz * dz;
    if (rate > -1e-12 && rate < 1e-12) {
      if (over > 0) return Infinity;
    } else {
      const t = -over / rate;
      if (rate < 0) enter = Math.max(enter, t);
      else leave = Math.min(leave, t);
      if (enter > leave) return Infinity;
    }
  }
  return enter;
}

/** How far a point is from a shape: 0 at its edge, less than 0 inside. */
export function away(poly: Poly, x: number, z: number): number {
  let near = Infinity, deep = -Infinity;
  for (let i = 0, n = poly.length; i < n; i++) {
    const a = poly[i]!, b = poly[i + 1 === n ? 0 : i + 1]!, ex = b.x - a.x, ez = b.z - a.z, l = ex * ex + ez * ez;
    const t = Math.min(1, Math.max(0, ((x - a.x) * ex + (z - a.z) * ez) / l));
    near = Math.min(near, Math.hypot(x - a.x - ex * t, z - a.z - ez * t));
    deep = Math.max(deep, (ez * (x - a.x) - ex * (z - a.z)) / Math.sqrt(l));
  }
  return deep > 0 ? near : -near;
}

/** Whether a straight walk from a to b stays out of every shape. */
export function clear(polys: Poly[], a: Point, b: Point): boolean {
  const l = Math.hypot(b.x - a.x, b.z - a.z);
  if (l < 1e-6) return true;
  const dx = (b.x - a.x) / l, dz = (b.z - a.z) / l;
  return polys.every((p) => reach(p, a.x, a.z, dx, dz) >= l);
}
