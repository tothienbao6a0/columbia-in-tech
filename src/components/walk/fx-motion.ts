/*
 * The dust, speed lines, rings and falling leaves, as numbers: how big a puff
 * is at an age, where a streak runs, how a leaf comes down. fx.ts draws them;
 * nothing here touches three.js.
 */
export const DUST = { life: 0.5, size: 0.24 } as const;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** A puff's size (0..1 of its own) at `u` of its life: bursts out, hangs, shrinks to nothing. */
export const puffSize = (u: number) => (u <= 0 || u >= 1 ? 0 : u < 0.22 ? 0.35 + 0.65 * Math.sin((u / 0.22) * (Math.PI / 2)) : 1 - smooth((u - 0.22) / 0.78));

/** How strongly the speed lines show at a speed (m/s): none at a run, all at a flat-out sprint. */
export const rushAt = (speed: number) => smooth(clamp01((speed - 11.5) / 8));

export type Streak = { x: number; y: number; z: number; len: number; w: number };
/**
 * Streak `i` of `n` at a distance run of `gone` metres: a dash low over the
 * ground at the side of the way (never across the lion, his path or the sky,
 * where they read as telephone wires), going by as fast as he goes.
 */
export function streakAt(i: number, n: number, gone: number, rush: number, out: Streak): Streak {
  const a = (i * 0.61803) % 1, b = (i * 0.75488 + 0.31) % 1, c = (i * 0.56984 + 0.17) % 1;
  const span = 34, z = 26 - ((gone * (1.25 + 0.5 * c) + (i / n) * span) % span);
  const side = i & 1 ? 1 : -1;
  out.x = side * (2.6 + 2.6 * a);
  out.y = 0.05 + 1.1 * b * b * b;
  out.z = z;
  // Fades in far off and out behind, so none pops.
  const seen = smooth(clamp01((26 - z) / 6)) * smooth(clamp01((z + 8) / 4));
  out.len = (2.2 + 3.4 * c) * rush;
  out.w = 0.042 * rush * seen;
  return out;
}

/** The ring a roar or a hard landing sends along the ground: radius in metres and how solid it is, at `t` seconds. */
export function ringAt(t: number, speed: number, life: number, out: { r: number; k: number }) {
  const u = clamp01(t / life);
  out.r = 0.6 + speed * life * (1 - Math.pow(1 - u, 1.7)) * 0.6;
  out.k = t < 0 || t >= life ? 0 : 1 - u * u;
  return out;
}

/**
 * The rush at the edge of the frame: strokes drawn in from the rim, as a comic
 * draws speed. How far stroke `i` of `n` comes in from the rim (0..1 of the way
 * it may), at `time`: each breathes on its own beat, slowly enough never to flicker.
 */
export const EDGE = { strokes: 60, /** Where the longest may reach, in half-diagonals from the middle: he and the way ahead stay clear. */ inmost: 0.58 } as const;
export function edgeAt(i: number, time: number, amount: number): number {
  const a = (i * 0.61803) % 1, b = (i * 0.75488 + 0.2) % 1;
  return clamp01(amount * (0.35 + 0.65 * a) * (0.72 + 0.28 * Math.sin(time * (5 + 5 * b) + a * 40)));
}
/** How much of the edge shows: only flat out, more with a head of steam, all of it for a moment on a `burst` (0..1). */
export const edgeFor = (speed: number, flow: number, burst: number) => clamp01(smooth(clamp01((speed - 13) / 7)) * (0.28 + 0.62 * flow) + burst);

/** A leaf shaken out of a tree, `t` seconds after: how far down from where it hung, how far it has swung to a side, and its tumble. Down `h` metres it lies there, then is gone. */
export const LEAF = { fall: 1.7, lie: 1.6 } as const;
export function shedAt(t: number, seed: number, h: number, out: { down: number; swing: number; turn: number; size: number }) {
  const rate = LEAF.fall * (0.75 + 0.5 * seed), lands = h / rate, u = Math.min(t, lands);
  out.down = u * rate;
  out.swing = 0.55 * Math.sin(u * (2.2 + seed) + seed * 9) * Math.min(1, u);
  out.turn = u * (3 + 3 * seed) + seed * 6;
  out.size = t < 0 ? 0 : Math.min(1, t * 8) * (1 - smooth(clamp01((t - lands) / LEAF.lie)));
  return out;
}
