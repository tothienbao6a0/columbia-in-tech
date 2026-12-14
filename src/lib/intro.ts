/*
 * The home intro, as a storyboard. One clock (ms); every frame is a pure
 * function of t, so any moment can be drawn (dev: ?intro=900 freezes there).
 *
 *    0ms   paper
 *  200ms   the words cut in one at a time, each with a burst of visual glitch
 *          (torn red and cyan slices, ghosts knocked sideways, a flicker),
 *          landing a little too far apart, the line loose
 * ~1800    the whole line converges: every word slides into its true place
 *          at once, and the line takes one last hit of glitch on impact
 * ~2500    the Join button rises; the planet springs in below (Walk)
 */
export const INTRO = {
  /** When the first word cuts in, and the gap between words, ms. */
  start: 200,
  wordGap: 135,
  /** How long a word's glitch burst lasts as it arrives, ms. */
  burst: 300,
  /** The line waits this long after the last word, then converges over `converge` ms. */
  hold: 140,
  converge: 620,
  /** The impact: one more burst over the whole line, ms. */
  impact: 240,
  /** How far apart the words sit before they converge (em per word from the line's centre). */
  spread: 0.34,
  /** The Join button rises during the impact, for this long. */
  join: 560,
  /** Glitch: ghost offset and jitter at full strength, em. */
  split: 0.2,
  jitter: 0.11,
  /** The glitch changes this often, ms. */
  tick: 42,
} as const;

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const easeOutQuint = (x: number) => 1 - Math.pow(1 - clamp01(x), 5);
export const easeInOutCubic = (x: number) => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
/** Progress 0–1 through a beat starting at `at` that lasts `duration`. */
export const beat = (t: number, at: number, duration: number) => clamp01((t - at) / duration);

/** A small deterministic hash to [0, 1): the same word glitches the same way every time. */
export function hash(a: number, b: number): number {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** When each word cuts in. */
export const wordStarts = (count: number) => Array.from({ length: count }, (_, i) => INTRO.start + i * INTRO.wordGap);

/** When the line starts to converge, and when it lands. */
export function convergeAt(count: number) {
  const from = INTRO.start + Math.max(0, count - 1) * INTRO.wordGap + INTRO.burst + INTRO.hold;
  return { from, land: from + INTRO.converge };
}

/** When the Join button starts to rise, and when the intro is over. */
export function joinAt(count: number) {
  return convergeAt(count).land + INTRO.impact * 0.4;
}
export const introEnd = (count: number) => joinAt(count) + INTRO.join;

/** Where word i of n sits before the line converges: pushed out from the centre, em. */
export const spreadOf = (i: number, n: number) => (i - (n - 1) / 2) * INTRO.spread;

/** How far the line has converged at t (0 = loose, 1 = in place), eased. */
export const convergeProgress = (t: number, count: number) => {
  const c = convergeAt(count);
  return easeInOutCubic(beat(t, c.from, c.land - c.from));
};

export type GlitchFrame = {
  /** The word's own opacity (it stutters in) and its jitter, em. */
  opacity: number;
  dx: number;
  /** Strength of the red and cyan ghosts, 0–1, their offsets (em), and the bands they show (inset top/bottom, %). */
  ghost: number;
  redX: number;
  cyanX: number;
  redBand: [number, number];
  cyanBand: [number, number];
  /** A corrupted block: a solid bar across part of the word (inset top/bottom, %), or null. */
  block: [number, number] | null;
};

const CLEAN: GlitchFrame = { opacity: 1, dx: 0, ghost: 0, redX: 0, cyanX: 0, redBand: [0, 100], cyanBand: [0, 100], block: null };

/**
 * A word's glitch at time t for a burst starting at `at` lasting `span` ms: hidden before, then a
 * stutter of torn ghosts decaying to clean. `seed` keeps each word's tears its own.
 */
export function glitchAt(t: number, at: number, span: number, seed: number, hiddenBefore = true): GlitchFrame {
  if (t < at) return hiddenBefore ? { ...CLEAN, opacity: 0 } : CLEAN;
  const p = (t - at) / span;
  if (p >= 1) return CLEAN;
  const k = Math.pow(1 - p, 1.6);
  const tick = Math.floor((t - at) / INTRO.tick);
  const r = (o: number) => hash(seed + o, tick);
  // A band: a slice of the word's height, somewhere, of varying thickness.
  const band = (o: number): [number, number] => {
    const top = r(o) * 75;
    const h = 15 + r(o + 0.5) * 45;
    return [top, Math.max(0, 100 - top - h)];
  };
  // It stutters in: dark frames early, fewer as it settles.
  const flicker = p < 0.45 && r(9.1) < 0.35 * (1 - p) ? 0.15 : 1;
  return {
    // Arriving, it fades up through the stutter; already there (the impact), it only stutters.
    opacity: (hiddenBefore ? Math.min(1, p * 5) : 1) * flicker,
    // Mostly a shiver; now and then a hard slip.
    dx: (r(2.3) * 2 - 1) * INTRO.jitter * k * (r(8.4) > 0.78 ? 2.4 : 1),
    ghost: k,
    redX: -(0.4 + r(3.7)) * INTRO.split * k,
    cyanX: (0.4 + r(4.9)) * INTRO.split * k,
    redBand: band(5.2),
    cyanBand: band(6.8),
    // Early in the burst, a solid bar flashes across part of the word now and then.
    // (Only on arrival: on the impact a bar over every word reads as strikethrough.)
    block: hiddenBefore && p < 0.5 && r(7.7) > 0.7 ? (([top, h]) => [top, Math.max(0, 100 - top - h)] as [number, number])([r(7.9) * 72, 6 + r(8.1) * 12]) : null,
  };
}

/** Everything about word i of n at time t: its glitch, and where it sits (em) before the line converges. */
export function wordFrame(t: number, i: number, n: number): GlitchFrame & { x: number } {
  const starts = wordStarts(n);
  const arrive = glitchAt(t, starts[i], INTRO.burst, i * 13.7 + 1);
  const { land } = convergeAt(n);
  const hit = glitchAt(t, land, INTRO.impact, i * 7.1 + 50, false);
  const g = t >= land ? hit : arrive;
  return { ...g, x: spreadOf(i, n) * (1 - convergeProgress(t, n)) };
}
