/**
 * Pantheon arc layout: where tile `i` of `n` sits at time `t` (seconds).
 * Pure: no DOM, no timers. All lengths are fractions of the arc's container
 * width, so the same pose renders at any size (the component maps them to
 * `cqw`). The server renders `t = 0`; the island advances `t` per frame.
 *
 * The arc is the top of a circle (apex up). Tiles slide along it, left to
 * right, and wrap; they fade out near both ends so the wrap is never seen.
 */

export type ArcOptions = {
  /** Total angle the arc sweeps, in degrees. */
  span: number;
  /** Circle radius, as a fraction of container width. */
  radius: number;
  /** Tile edge, as a fraction of container width. */
  tile: number;
  /** Portion of the arc (0–0.5) over which a tile fades in or out at each end. */
  fade: number;
  /** Scale of a tile at the very ends; the apex tile is 1. */
  minScale: number;
  /** How much a tile leans along the arc: 1 = fully tangent. */
  lean: number;
  /** Slots travelled per second. */
  speed: number;
};

export const arcDefaults: ArcOptions = {
  span: 96,
  radius: 0.62,
  tile: 0.074,
  fade: 0.15,
  minScale: 0.8,
  lean: 0.8,
  speed: 1 / 6.5,
};

export type TilePose = {
  /** Position along the arc, [0, 1). */
  u: number;
  /** Horizontal offset of the tile centre from the arc's centre line. */
  x: number;
  /** Vertical offset of the tile centre below the apex. */
  y: number;
  /** Lean, in degrees. */
  rotate: number;
  scale: number;
  opacity: number;
  /** Stacking order: tiles nearer the apex sit on top. */
  z: number;
};

/** Positive modulo: wraps any real into [0, m). */
export function wrap(value: number, m: number): number {
  const r = value % m;
  return r < 0 ? r + m : r;
}

/** Hermite smoothstep, clamped. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x < edge0 ? 0 : 1;
  const k = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return k * k * (3 - 2 * k);
}

/** Where tile `i` is along the arc at time `t`. At t = 0 tiles sit mid-slot. */
export function slotProgress(i: number, n: number, t: number, speed: number): number {
  return wrap((i + 0.5 + t * speed) / n, 1);
}

/**
 * Entrance: every tile starts folded into the apex and fans out along the arc.
 * `spread` 0 = at the apex, 1 = in its slot (a spring may overshoot a little;
 * the result stays on the arc). Clamped so no tile leaves [0, 1].
 */
export function spreadU(u: number, spread: number): number {
  return Math.min(1, Math.max(0, 0.5 + (u - 0.5) * spread));
}

/** Smallest scale a tile grows from while it unfolds. */
export const ENTRANCE_MIN_SCALE = 0.55;

/**
 * Entrance order: the apex tile first, then its neighbours outward in pairs.
 * Returns the rank (0, 1, 1, 2, 2…) a stagger multiplies.
 */
export function entranceRank(i: number, n: number): number {
  return Math.round(Math.abs(i - (n - 1) / 2));
}

export function arcTile(
  i: number,
  n: number,
  t: number,
  opts: ArcOptions = arcDefaults,
  spread = 1,
): TilePose {
  const u = spread === 1 ? slotProgress(i, n, t, opts.speed) : spreadU(slotProgress(i, n, t, opts.speed), spread);
  const angle = (u - 0.5) * opts.span;
  const theta = (angle * Math.PI) / 180;
  const x = opts.radius * Math.sin(theta);
  const y = opts.radius * (1 - Math.cos(theta)) + opts.tile / 2;
  // 1 at the apex, 0 at either end.
  const centrality = 1 - (2 * u - 1) ** 2;
  const grow = ENTRANCE_MIN_SCALE + (1 - ENTRANCE_MIN_SCALE) * Math.min(1, Math.max(0, spread));
  const scale = (opts.minScale + (1 - opts.minScale) * centrality) * grow;
  const edge = Math.min(u, 1 - u);
  const opacity = smoothstep(0, opts.fade, edge) * smoothstep(0, 0.4, spread);
  return {
    u,
    x,
    y,
    rotate: angle * opts.lean,
    scale,
    opacity,
    z: Math.round(centrality * 100),
  };
}

/** Height of the box that holds every pose, as a fraction of its width. */
export function arcHeight(opts: ArcOptions = arcDefaults): number {
  const sagitta = opts.radius * (1 - Math.cos(((opts.span / 2) * Math.PI) / 180));
  // A leaning square needs more than its edge; leave room for the hover lift.
  return sagitta + opts.tile * 1.5;
}

/** The CSS transform for a pose, in container-width units. */
export function poseTransform(pose: Pick<TilePose, 'x' | 'y' | 'rotate' | 'scale'>): string {
  const r = (v: number, d = 3) => Number(v.toFixed(d));
  return `translate3d(${r(pose.x * 100)}cqw, ${r(pose.y * 100)}cqw, 0) rotate(${r(pose.rotate, 2)}deg) scale(${r(pose.scale)})`;
}

/** Pointer position inside a rect, mapped to [-1, 1] on each axis and clamped. */
export function pointerToUnit(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { x: number; y: number } {
  const clamp = (v: number) => Math.min(1, Math.max(-1, v));
  if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
  return {
    x: clamp(((clientX - rect.left) / rect.width) * 2 - 1),
    y: clamp(((clientY - rect.top) / rect.height) * 2 - 1),
  };
}

/** The whole arc's parallax shift for a unit pointer: a few pixels, a hair of tilt. */
export function parallax(
  unit: { x: number; y: number },
  strength = { x: 14, y: 8, rotate: 1.2 },
): { x: number; y: number; rotate: number } {
  return { x: unit.x * strength.x, y: unit.y * strength.y, rotate: unit.x * strength.rotate };
}

/** Frame-rate-independent approach: how far to move toward a target this frame. */
export function approach(current: number, target: number, dtSeconds: number, rate: number): number {
  return current + (target - current) * (1 - Math.exp(-dtSeconds * rate));
}
