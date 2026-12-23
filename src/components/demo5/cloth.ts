/*
 * The recorded silk, and the arithmetic of the scroll. A sheet was simulated once (bake/sim.ts), lying down,
 * then drawn away by its far edge (silk.bin), or thrown over from a corner (throw.bin); each holds its shape at a few dozen moments. Any scroll
 * position is a shape between two of them, so the page runs backward as well as forward. No DOM here.
 */

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** The smallest step the file can hold, in screen heights: along the table, along it, and up from it. */
export const STEP = [1 / 2048, 1 / 2048, 1 / 4096] as const;

export type Cloth = {
  /** Points across and up. */
  nu: number;
  nv: number;
  /** Across and up, laid flat. */
  size: [number, number];
  keys: number;
  /** x, y, z and how open to the light, for every point at every key. */
  points: Float32Array;
  /** Light reaching the sheet beneath, for every key: `gu` by `gv` over `FLOOR`. */
  gu: number;
  gv: number;
  floor: Uint8Array;
};

/** The part of the table the light on the sheet beneath is recorded over. */
export const FLOOR = { x0: -1.4, x1: 1.4, y0: -0.8, y1: 0.8 };

/** Undoes bake/pack.ts: whole numbers, each stored as its difference from a guess, split into low and high bytes. */
export function decode(file: ArrayBuffer): Cloth {
  const [nu, nv, keys, gu, gv, wide, tall] = new Uint16Array(file, 0, 7) as unknown as [number, number, number, number, number, number, number];
  const n = nu * nv, all = n * 3 * keys, low = new Uint8Array(file, 16, all), high = new Uint8Array(file, 16 + all, all), shade = new Uint8Array(file, 16 + all * 2, n * keys);
  const whole = new Int32Array(all), points = new Float32Array(n * 4 * keys);
  for (let a = 0, at = 0; a < 3; a++) for (let k = 0; k < keys; k++) for (let i = 0; i < n; i++, at++) {
    const zig = low[at]! | (high[at]! << 8), left = (zig >>> 1) ^ -(zig & 1), o = a * n * keys + k * n + i;
    whole[o] = left + guess(whole, o, n, k, i, nu);
    points[(k * n + i) * 4 + a] = whole[o]! * STEP[a]!;
  }
  for (let i = 0, was = 0; i < n * keys; i++) { was = (was + shade[i]!) & 63; points[i * 4 + 3] = was / 63; }
  const floor = new Uint8Array(gu * gv * keys), left = new Uint8Array(file, 16 + all * 2 + n * keys, floor.length);
  for (let i = 0, was = 0; i < floor.length; i++) { was = (was + left[i]!) & 63; floor[i] = Math.round((was / 63) * 255); }
  return { nu, nv, size: [wide / 1000, tall / 1000], keys, points, gu, gv, floor };
}

/** What a value would be if the point had moved as its neighbours did. */
export function guess(whole: Int32Array, o: number, n: number, k: number, i: number, nu: number): number {
  const moving = (p: number, q: number) => (q === 0 ? 0 : whole[p - n]!);
  const here = moving(o, k), left = i % nu > 0, down = i >= nu;
  if (left && down) return here + (whole[o - 1]! - moving(o - 1, k)) + (whole[o - nu]! - moving(o - nu, k)) - (whole[o - nu - 1]! - moving(o - nu - 1, k));
  if (left) return here + whole[o - 1]! - moving(o - 1, k);
  if (down) return here + whole[o - nu]! - moving(o - nu, k);
  return here;
}

/** The sheet at moment `at` (0 to keys - 1), into `out`: a smooth curve in time through the recorded shapes. */
export function shapeAt(cloth: Cloth, at: number, out: Float32Array): void {
  const { nu, nv, keys, points } = cloth, n = nu * nv * 4, t = clamp(at, 0, keys - 1), k = Math.min(Math.floor(t), keys - 2), f = t - k;
  const a = Math.max(0, k - 1) * n, b = k * n, c = (k + 1) * n, d = Math.min(keys - 1, k + 2) * n;
  const f2 = f * f, f3 = f2 * f, wa = -0.5 * f3 + f2 - 0.5 * f, wb = 1.5 * f3 - 2.5 * f2 + 1, wc = -1.5 * f3 + 2 * f2 + 0.5 * f, wd = 0.5 * f3 - 0.5 * f2;
  for (let i = 0; i < n; i++) out[i] = points[a + i]! * wa + points[b + i]! * wb + points[c + i]! * wc + points[d + i]! * wd;
}

/** Light on the sheet beneath at the same moment. */
export function floorAt(cloth: Cloth, at: number, out: Uint8Array): void {
  const { gu, gv, keys, floor } = cloth, n = gu * gv, t = clamp(at, 0, keys - 1), k = Math.min(Math.floor(t), keys - 2), f = t - k;
  for (let i = 0; i < n; i++) out[i] = floor[k * n + i]! * (1 - f) + floor[(k + 1) * n + i]! * f + 0.5;
}

/**
 * A band round the edge of the sheet, as one strip: each point of the edge, then the same point one whole sheet further
 * out. `nu` by `nv` steps; at a corner it turns.
 */
export function hemOf(nu: number, nv: number): Float32Array {
  const out: number[] = [], add = (x: number, y: number, dx: number, dy: number) => out.push(x, y, x + dx, y + dy);
  const sides = [[0, 0, 1, 0, nu], [1, 0, 0, 1, nv], [1, 1, -1, 0, nu], [0, 1, 0, -1, nv]] as const;
  for (const [x, y, ax, ay, steps] of sides) {
    // Out is to the right of the way round.
    for (let k = 0; k <= steps; k++) add(x + (ax * k) / steps, y + (ay * k) / steps, ay, -ax);
    add(x + ax, y + ay, (ay + ax) * Math.SQRT1_2, (ay - ax) * Math.SQRT1_2);
  }
  add(0, 0, 0, -1);
  return new Float32Array(out);
}

/* ── The scroll, in screens ── */

/** How long a sheet lies still, and how long it takes to draw away. */
export const REST = 0.24, DRAW = 0.9;

export const totalFor = (sheets: number) => (sheets - 1) * (REST + DRAW) + 0.02;

/** Which sheet is on top, and how far it has been drawn away (0 lying, 1 gone). */
export function momentAt(s: number, sheets: number): { top: number; drawn: number } {
  const top = clamp(Math.floor(s / (REST + DRAW)), 0, sheets - 1);
  return { top, drawn: top === sheets - 1 ? 0 : clamp((s - top * (REST + DRAW) - REST) / DRAW) };
}

/**
 * How far along its recording a sheet is. A thrown one starts beyond the edge of the screen, so it hurries at first: whatever
 * way it leaves, the first touch of the wheel shows.
 */
export const alongOf = (by: number, drawn: number) => (by === 1 ? 1 - (1 - drawn) ** 1.35 : drawn);
/** How much is left of the folds it rested in: pulled, they are drawn out soon; thrown, it keeps them till the hand has crossed it. */
export const foldsLeft = (by: number, drawn: number) => 1 - (by === 1 ? smooth(0.2, 0.9, drawn) * 0.75 : smooth(0.02, 0.4, drawn));

/** How far a thrown sheet has been hauled taut from its corner: once the hand is out of the picture, its pull shows in the folds of the reverse. */
export const hauledBy = (by: number, drawn: number) => (by === 1 ? smooth(0.3, 0.56, drawn) : 0);

/** Where a sheet lies at rest. */
export const restOf = (sheet: number) => sheet * (REST + DRAW) + REST * 0.4;
