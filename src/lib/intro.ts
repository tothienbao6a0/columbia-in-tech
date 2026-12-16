/*
 * The home intro, as a storyboard. One clock (ms); every frame is a pure
 * function of t, so any moment can be drawn (dev: ?intro=900 freezes there).
 *
 * The site's own motion, said once: soft. The words of the line rise into
 * place one after another, out of a little blur, the way every row on the
 * site arrives; then the Join button rises and the planet springs in below.
 * (It used to snap words together from torn strips; Bao, Dec 2026: "i dont
 * like the glitch animation appear in hero".)
 *
 *    0ms   paper
 *  150ms   the first word starts to rise; each next one 70 ms later
 * ~1100    the Join button rises; the planet springs in (Walk)
 * ~1750    every word is at rest
 */
export const INTRO = {
  /** When the first word starts, and the gap between words, ms. */
  start: 150,
  wordGap: 70,
  /** How long one word takes to settle, ms; how far below (em) and how blurred (px) it starts. */
  rise: 900,
  lift: 0.32,
  blur: 8,
  /** The Join button: this long after the last word starts, for `join` ms. */
  joinAfter: 250,
  join: 600,
} as const;

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const easeOutQuint = (x: number) => 1 - Math.pow(1 - clamp01(x), 5);
/** Progress 0–1 through a beat starting at `at` that lasts `duration`. */
export const beat = (t: number, at: number, duration: number) => clamp01((t - at) / duration);

export type Plan = { starts: number[]; joinAt: number; end: number };

/** The timeline for n words. */
export function plan(n: number): Plan {
  const starts = Array.from({ length: n }, (_, i) => INTRO.start + i * INTRO.wordGap);
  const last = starts[n - 1] ?? INTRO.start;
  const joinAt = last + INTRO.joinAfter;
  return { starts, joinAt, end: Math.max(joinAt + INTRO.join, last + INTRO.rise) };
}

export type WordFrame = {
  /** 0–1. */
  opacity: number;
  /** How far below its place, em. */
  y: number;
  /** Blur, px. */
  blur: number;
};

/** Word i at time t. Opacity leads the rise a little, so a word is legible before it lands. */
export function wordFrame(t: number, i: number, p: Plan): WordFrame {
  const k = beat(t, p.starts[i], INTRO.rise);
  const e = easeOutQuint(k);
  return {
    opacity: easeOutQuint(Math.min(1, k * 1.6)),
    y: INTRO.lift * (1 - e) + 0, // (+ 0: no −0 at rest)
    blur: INTRO.blur * (1 - e) + 0,
  };
}
