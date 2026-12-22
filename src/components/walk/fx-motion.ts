/*
 * The dust, speed lines, letters and light of the letter run, as numbers:
 * how big a puff is at an age, where a streak runs, how a letter hangs and
 * flies to the hand. fx.ts draws them; nothing here touches three.js.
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
 * Streak `i` of `n` at a distance run of `gone` metres: out at the side of the
 * way (never across the lion or its path), coming at you as fast as it goes.
 */
export function streakAt(i: number, n: number, gone: number, rush: number, out: Streak): Streak {
  const a = (i * 0.61803) % 1, b = (i * 0.75488 + 0.31) % 1, c = (i * 0.56984 + 0.17) % 1;
  const span = 34, z = 26 - ((gone * (1.25 + 0.5 * c) + (i / n) * span) % span);
  const side = i & 1 ? 1 : -1;
  out.x = side * (2.6 + 2.6 * a);
  out.y = 0.15 + 3.6 * b * b;
  out.z = z;
  // Fades in far off and out behind, so none pops.
  const seen = smooth(clamp01((26 - z) / 6)) * smooth(clamp01((z + 8) / 4));
  out.len = (2.2 + 3.4 * c) * rush;
  out.w = 0.034 * rush * seen;
  return out;
}

/** The ring a roar or a hard landing sends along the ground: radius in metres and how solid it is, at `t` seconds. */
export function ringAt(t: number, speed: number, life: number, out: { r: number; k: number }) {
  const u = clamp01(t / life);
  out.r = 0.6 + speed * life * (1 - Math.pow(1 - u, 1.7)) * 0.6;
  out.k = t < 0 || t >= life ? 0 : 1 - u * u;
  return out;
}

export type LetterPose = { rise: number; sway: number; tilt: number; size: number; pull: number };
/** Seconds a caught letter takes to leap up over the lion's back and drop into the satchel. */
export const POCKET = 0.36;
/**
 * A letter hanging (bobbing, swaying a little either side of facing you, so it
 * always shows its flap), or caught: `pull` 0..1 is how far to the satchel it
 * has flown. `sway` and `tilt` are radians from square on.
 */
export function letterAt(time: number, phase: number, caught: number, called: number, out: LetterPose): LetterPose {
  out.rise = 0.12 * Math.sin(time * 2.4 + phase);
  out.sway = 0.42 * Math.sin(time * 1.7 + phase);
  out.tilt = 0.13 * Math.sin(time * 2.1 + phase * 1.7);
  out.size = 1;
  out.pull = 0;
  if (called >= 0) {
    // Called, it shivers and comes; the rush catches it when it is due.
    out.pull = 0.9 * smooth(clamp01(called / 0.6));
    out.tilt += 0.35 * Math.sin(called * 40) * (1 - out.pull);
  }
  if (caught >= 0) {
    // Snatched: it is with the lion at once, turns over at the top of a hop, and is gone into the bag.
    const u = clamp01(caught / POCKET);
    out.pull = Math.max(out.pull, 1 - (1 - u) ** 3);
    out.rise += 0.95 * Math.sin(Math.PI * Math.min(1, u * 1.08)) * (1 - 0.3 * u);
    out.tilt += Math.PI * 2 * smooth(u);
    out.size = u < 0.3 ? 1 + 0.15 * smooth(u / 0.3) : u >= 1 ? 0 : 1.15 - 0.85 * smooth((u - 0.3) / 0.7);
  }
  return out;
}

/** Scraps thrown off a catch, and how long they last, seconds. */
export const SCRAPS = 6, SCRAP_LIFE = 0.42;
/** Scrap `i`, `t` seconds after: which way out it has gone (across the view and up, metres) and its size, against a letter's. */
export function scrapAt(i: number, t: number, out: { x: number; y: number; size: number; turn: number }) {
  const u = clamp01(t / SCRAP_LIFE), a = (i / SCRAPS) * Math.PI * 2 + 0.5, far = (0.75 + 0.35 * ((i * 0.618) % 1)) * (1 - (1 - u) ** 2.5);
  out.x = Math.cos(a) * far;
  out.y = Math.sin(a) * far + 0.25 * u - 0.7 * u * u;
  out.turn = a + u * 5;
  out.size = t < 0 || u >= 1 ? 0 : 0.24 * (1 - u * u);
  return out;
}

/** The light over an address: how wide and bright, breathing, quicker as the clock runs down; `left` 0..1. */
export function beaconAt(time: number, left: number, since: number, out: { wide: number; bright: number }) {
  const rate = 2.2 + 4 * (1 - left);
  const open = smooth(clamp01(since / 0.5));
  out.wide = open * (1 + 0.07 * Math.sin(time * rate));
  out.bright = open * (0.8 + 0.2 * Math.sin(time * rate));
  return out;
}
