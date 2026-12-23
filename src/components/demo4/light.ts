/*
 * The morning. Where the sun stands, the window it comes through, and the
 * leaves outside that window. Pure arithmetic: centimetres on the table, x to
 * the right and y down the page.
 */

const rad = (deg: number) => (deg * Math.PI) / 180;
/** The sun is up and to the right, low. The still lifes are rendered under this same sun (bake/shared.py). */
export const SUN = { azimuth: rad(37), elevation: rad(33) };
/** The camera leans this far from straight above. */
export const TILT = rad(14);

/** How far a shadow falls, and which way, for each centimetre of height. */
export const FALL: [number, number] = [-Math.cos(SUN.azimuth) / Math.tan(SUN.elevation), Math.sin(SUN.azimuth) / Math.tan(SUN.elevation)];

/** On the table a shadow is this much longer than what casts it, along the sun. */
export const STRETCH = 1 / Math.sin(SUN.elevation);
/** Across the light (sun's own plane) to the table: `a` runs away from the sun, `b` across it. */
export function cast(a: number, b: number): [x: number, y: number] {
  const c = Math.cos(SUN.azimuth), s = Math.sin(SUN.azimuth);
  return [-c * a * STRETCH - s * b, s * a * STRETCH - c * b];
}
/** The way back: which point across the light lands here. */
export function uncast(x: number, y: number): [a: number, b: number] {
  const c = Math.cos(SUN.azimuth), s = Math.sin(SUN.azimuth);
  return [(-c * x + s * y) / STRETCH, -s * x - c * y];
}

/** Always the same number for the same seed, 0 to 1. */
export function chance(seed: number) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** A branch outside the window. Lengths in cm across the light, `soft` is how blurred its shadow is. */
export type Branch = { x: number; y: number; turn: number; length: number; bend: number; leaves: number; leaf: number; soft: number; seed: number };
/** Numbers per leaf: a, b, angle, half length, half width, softness. */
export const LEAF = 6;

/**
 * The shadows of a set of branches at a moment, written into `out`; returns how
 * many. A branch leans with the wind from its base, and its leaves a little on
 * their own, the tip more than the base.
 */
export function leaves(branches: Branch[], time: number, out: Float32Array): number {
  let n = 0;
  const put = (a: number, b: number, angle: number, length: number, width: number, soft: number) => {
    if ((n + 1) * LEAF > out.length) return;
    out.set([a, b, angle, length, width, soft], n++ * LEAF);
  };
  for (const { x, y, turn, length, bend, leaves: count, leaf, soft, seed } of branches) {
    let [a, b] = uncast(x, y);
    const slow = time * (0.42 + 0.12 * chance(seed)) + seed * 2.4;
    const wind = 0.035 * Math.sin(slow) + 0.02 * Math.sin(slow * 2.3 + 1);
    const step = length / count;
    for (let i = 0; i < count; i++) {
      const t = i / count, own = seed * 31 + i;
      const along = turn + bend * t + wind * (0.35 + 1.3 * t);
      put(a + (Math.cos(along) * step) / 2, b + (Math.sin(along) * step) / 2, along, step * 0.62, 0.16 * (1 - 0.7 * t) + 0.03, soft * 0.8);
      a += Math.cos(along) * step;
      b += Math.sin(along) * step;
      const side = i % 2 ? 1 : -1;
      const flutter = 0.09 * Math.sin(time * (0.9 + chance(own)) + own) * (0.4 + t);
      const angle = along + side * (0.62 + 0.5 * chance(own + 0.3)) + flutter;
      const size = leaf * (0.72 + 0.5 * chance(own + 0.6)) * (1 - 0.35 * t * t);
      const broad = size * (0.13 + 0.1 * chance(own + 0.8));
      put(a + Math.cos(angle) * size * 0.55, b + Math.sin(angle) * size * 0.55, angle, size * 0.5, broad, soft * (0.8 + 0.7 * chance(own + 0.1)));
    }
    put(a + (Math.cos(turn + bend) * leaf) / 2, b + (Math.sin(turn + bend) * leaf) / 2, turn + bend + wind, leaf * 0.5, leaf * 0.12, soft);
  }
  return n;
}
