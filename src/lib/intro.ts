/*
 * The home intro, as a storyboard. One clock (ms); every frame is a pure
 * function of t, so any moment can be drawn (dev: ?intro=900 freezes there).
 *
 * One crisp idea at two scales: slices snapping into alignment. Solid ink
 * only, hard steps, no easing, no blur.
 *
 *    0ms   paper
 *  200ms   the words cut in one at a time: each arrives as three horizontal
 *          strips knocked out of line, which snap into alignment in hard
 *          digital steps (~130 ms). Meanwhile the headline's rows sit offset
 *          in opposite directions: the sentence itself is torn into strips
 * ~1100    "converge" cuts in, and as it locks the rows slam into alignment
 *          in the same hard steps: the sentence converges
 * ~1500    "to define what's next." cuts in on the aligned line
 * ~2100    the Join button rises; the planet springs in below (Walk)
 */
export const INTRO = {
  /** When the first word cuts in, the gap between words, and the gap after the rows align, ms. */
  start: 200,
  wordGap: 110,
  afterGap: 95,
  /** The beat before the verb, and how long after the verb cuts in the rows align. */
  pivotGap: 200,
  alignAfter: 150,
  /** The Join button: this long after the last word, for `join` ms. */
  joinAfter: 200,
  join: 520,
} as const;

/**
 * A word's arrival, as hard steps: [ms from arrival, top strip, middle strip, bottom strip] offsets in em.
 * The strips start far out of line and snap in, overshooting once, then hold aligned.
 */
export const SNAP: readonly (readonly [number, number, number, number])[] = [
  [0, -0.32, 0.46, -0.2],
  [45, 0.14, -0.18, 0.26],
  [90, -0.05, 0.06, -0.08],
  [130, 0, 0, 0],
];

/** The rows' alignment, as hard steps: [ms from the verb locking, fraction of the row offset left]. */
export const ALIGN: readonly (readonly [number, number])[] = [
  [0, 1],
  [55, -0.42],
  [105, 0.16],
  [150, 0],
];

/** How far apart the headline's rows sit before they align, em: alternate rows go opposite ways. */
export const ROW_OFFSET = 0.55;

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const easeOutQuint = (x: number) => 1 - Math.pow(1 - clamp01(x), 5);
/** Progress 0–1 through a beat starting at `at` that lasts `duration`. */
export const beat = (t: number, at: number, duration: number) => clamp01((t - at) / duration);

/** The index of `target` among the words, ignoring case and punctuation (−1 if absent). */
export function findWord(words: readonly string[], target: string): number {
  const clean = (w: string) => w.toLowerCase().replace(/[^a-z]/g, '');
  return words.findIndex((w) => clean(w) === clean(target));
}

export type Plan = { pivot: number; starts: number[]; alignAt: number; joinAt: number; end: number };

/** The timeline for n words with the verb at `pivot` (−1: no verb, the rows simply start aligned). */
export function plan(n: number, pivot: number): Plan {
  const starts: number[] = [];
  let t: number = INTRO.start;
  for (let i = 0; i <= pivot; i++) {
    if (i === pivot && i > 0) t += INTRO.pivotGap - INTRO.wordGap;
    starts.push(t);
    t += INTRO.wordGap;
  }
  const alignAt = pivot < 0 ? -Infinity : starts[pivot] + INTRO.alignAfter;
  t = pivot < 0 ? INTRO.start : alignAt + ALIGN[ALIGN.length - 1][0] + 40;
  for (let i = pivot + 1; i < n; i++) {
    starts.push(t);
    t += INTRO.afterGap;
  }
  const joinAt = (starts[n - 1] ?? INTRO.start) + SNAP[SNAP.length - 1][0] + INTRO.joinAfter;
  return { pivot, starts, alignAt, joinAt, end: joinAt + INTRO.join };
}

/** The step in force at `dt` ms into a stepped sequence (the last one once it is over). */
function stepAt<T extends readonly number[]>(steps: readonly T[], dt: number): T {
  let s = steps[0];
  for (const step of steps) if (dt >= step[0]) s = step;
  return s;
}

export type WordFrame = {
  visible: boolean;
  /** The three strips' offsets (em), or null once the word is whole. */
  strips: [number, number, number] | null;
  /** The whole word's offset (em): its row's, until the rows align. */
  x: number;
};

/** The offset of row r at time t, em. */
export function rowShift(t: number, row: number, p: Plan): number {
  if (p.pivot < 0) return 0;
  const side = row % 2 === 0 ? -1 : 1;
  const f = t < p.alignAt ? 1 : stepAt(ALIGN, t - p.alignAt)[1];
  return side * ROW_OFFSET * f + 0; // (+ 0: no −0 once aligned)
}

/** Word i (on headline row `row`) at time t. */
export function wordFrame(t: number, i: number, row: number, p: Plan): WordFrame {
  const start = p.starts[i];
  if (t < start) return { visible: false, strips: null, x: 0 };
  const [, top, mid, bot] = stepAt(SNAP, t - start);
  const whole = top === 0 && mid === 0 && bot === 0;
  return { visible: true, strips: whole ? null : [top, mid, bot], x: rowShift(t, row, p) };
}
