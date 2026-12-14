/**
 * Light falloff for the hero colonnade. A virtual light source sits at a
 * horizontal position; each column is lit by how close its centre is to it.
 * Pure: the component measures and writes, this only computes.
 */

/** Smooth cosine falloff: 1 at distance 0, 0 at or beyond `radius`. */
export function falloff(distance: number, radius: number): number {
  if (radius <= 0) return 0;
  const d = Math.abs(distance) / radius;
  if (d >= 1) return 0;
  return 0.5 + 0.5 * Math.cos(Math.PI * d);
}

/** Light level per column centre (any unit) for a light at `x` (same unit). */
export function lightLevels(centres: readonly number[], x: number, radius: number): number[] {
  return centres.map((c) => Math.round(falloff(c - x, radius) * 1000) / 1000);
}

/**
 * Position of the one-time intro sweep at progress `t` in [0, 1]: travels from
 * just left of the colonnade to just right of it so every column lights once.
 */
export function sweepPosition(t: number, width: number, radius: number): number {
  const c = Math.min(1, Math.max(0, t));
  const eased = c < 0.5 ? 2 * c * c : 1 - (-2 * c + 2) ** 2 / 2;
  return -radius + (width + 2 * radius) * eased;
}

/** Exponential approach toward a target, for pointer smoothing. `k` in (0, 1]. */
export function approach(current: number, target: number, k: number): number {
  const next = current + (target - current) * k;
  return Math.abs(target - next) < 0.5 ? target : next;
}

/**
 * Where the light goes when the pointer leaves: out through the edge nearer to
 * where the light is now, so it never crosses the whole colonnade to get out.
 */
export function exitTarget(x: number, width: number, radius: number): number {
  return x < width / 2 ? -radius * 2 : width + radius * 2;
}
