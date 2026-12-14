/*
 * The home intro, as a storyboard. One clock (ms); every frame is a pure
 * function of t, so any moment can be drawn (dev: ?intro=900 freezes there).
 *
 * The glitch is the story. A colour print has three plates (ink, red, cyan);
 * out of register they are three separate things, in register they are one.
 *
 *    0ms   paper
 *  200ms   "Where Columbia's sharpest minds in tech" cuts in, word by word,
 *          out of register: each word arrives in a burst of torn plates and
 *          stays misregistered, the line loose, the plates drifting apart:
 *          brilliant parts, not yet one thing
 * ~1060    "converge" cuts in, and with it every plate of every word slides
 *          into register and the line closes up: one beat, one snap
 * ~1760    "to define what's next." lands clean, word by word: no glitch,
 *          decisive (what is made when they converge)
 * ~2300    the Join button rises; the planet springs in below (Walk)
 */
export const INTRO = {
  /** When the first word cuts in, and the gap between the out-of-register words, ms. */
  start: 200,
  wordGap: 120,
  /** The verb follows the last of them after this long, ms. */
  pivotGap: 220,
  /** A word's arrival burst, ms. */
  burst: 260,
  /** Registration: begins this long after the verb cuts in, lasts `register` ms; then a last tremor. */
  registerAfter: 140,
  register: 560,
  snap: 120,
  /** The clean words after: the first this long after registration, then `cleanGap` apart, each rising over `rise` ms. */
  cleanAfter: 60,
  cleanGap: 95,
  rise: 300,
  /** The Join button rises this long after the last word starts, for `join` ms. */
  joinAfter: 220,
  join: 520,
  /** Out of register: the plates sit this far apart (em), drifting, and the words this much too far apart (em per word). */
  misregister: 0.15,
  spread: 0.32,
  /** The arrival burst: extra plate offset and jitter at full strength, em; it changes every `tick` ms. */
  split: 0.16,
  jitter: 0.09,
  tick: 42,
} as const;

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const easeOutQuint = (x: number) => 1 - Math.pow(1 - clamp01(x), 5);
export const easeOutCubic = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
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

/** The index of `target` among the words, ignoring case and punctuation (−1 if absent). */
export function findWord(words: readonly string[], target: string): number {
  const clean = (w: string) => w.toLowerCase().replace(/[^a-z]/g, '');
  return words.findIndex((w) => clean(w) === clean(target));
}

export type Plan = {
  /** The verb's index; words before it arrive out of register, words after it land clean. */
  pivot: number;
  starts: number[];
  /** Registration runs from `registerFrom` to `registered`. */
  registerFrom: number;
  registered: number;
  joinAt: number;
  end: number;
};

/** The whole timeline for n words with the verb at `pivot` (−1: no verb; everything simply lands clean). */
export function plan(n: number, pivot: number): Plan {
  const starts: number[] = [];
  let t: number = INTRO.start;
  for (let i = 0; i <= pivot; i++) {
    if (i === pivot && i > 0) t += INTRO.pivotGap - INTRO.wordGap;
    starts.push(t);
    t += INTRO.wordGap;
  }
  const registerFrom = pivot < 0 ? INTRO.start : starts[pivot] + INTRO.registerAfter;
  const registered = pivot < 0 ? INTRO.start : registerFrom + INTRO.register;
  t = pivot < 0 ? INTRO.start : registered + INTRO.cleanAfter;
  for (let i = pivot + 1; i < n; i++) {
    starts.push(t);
    t += INTRO.cleanGap;
  }
  const joinAt = (starts[n - 1] ?? registered) + INTRO.joinAfter;
  return { pivot, starts, registerFrom, registered, joinAt, end: joinAt + INTRO.join };
}

export type WordFrame = {
  opacity: number;
  /** Where the word sits, em: loose before registration (x), jitter (dx), and a rise for the clean words (dy). */
  x: number;
  dx: number;
  dy: number;
  /** The red and cyan plates: strength 0–1, offsets (em), and the band each shows (inset top/bottom, %). */
  ghost: number;
  redX: number;
  cyanX: number;
  redBand: [number, number];
  cyanBand: [number, number];
};

const FULL: [number, number] = [0, 0];
const HIDDEN: WordFrame = { opacity: 0, x: 0, dx: 0, dy: 0, ghost: 0, redX: 0, cyanX: 0, redBand: FULL, cyanBand: FULL };

/** How far into register the line is at t (0 = out, 1 = in), eased. */
export const registration = (t: number, p: Plan) => (p.pivot < 0 ? 1 : easeInOutCubic(beat(t, p.registerFrom, p.registered - p.registerFrom)));

/** Where word i of the out-of-register run sits before it closes up, em from its place. */
export const spreadOf = (i: number, pivot: number) => (i - pivot / 2) * INTRO.spread;

/** Word i at time t. */
export function wordFrame(t: number, i: number, p: Plan): WordFrame {
  const start = p.starts[i];
  if (t < start) return HIDDEN;

  if (i > p.pivot) {
    // After the verb: clean, decisive, a short rise.
    const r = easeOutCubic(beat(t, start, INTRO.rise));
    return { ...HIDDEN, opacity: r, dy: 0.22 * (1 - r) };
  }

  // Up to and including the verb: out of register until it brings them in.
  const reg = registration(t, p);
  const out = 1 - reg;
  const seed = i * 13.7 + 1;
  // The plates drift slowly while apart, never quite in step with a neighbour.
  const drift = 1 + 0.25 * Math.sin(t * 0.004 + seed);
  let redX = -INTRO.misregister * out * drift;
  let cyanX = INTRO.misregister * out * drift;
  let ghost = Math.min(1, out * 1.4);
  let dx = 0, opacity = 1;
  let redBand = FULL, cyanBand = FULL;

  // The arrival burst: torn plates, a jitter, a stutter.
  const a = (t - start) / INTRO.burst;
  if (a < 1) {
    const k = Math.pow(1 - a, 1.6);
    const tick = Math.floor((t - start) / INTRO.tick);
    const r = (o: number) => hash(seed + o, tick);
    const band = (o: number): [number, number] => {
      const top = r(o) * 70;
      const h = 18 + r(o + 0.5) * 50;
      return [top, Math.max(0, 100 - top - h)];
    };
    redX -= (0.3 + r(3.7)) * INTRO.split * k;
    cyanX += (0.3 + r(4.9)) * INTRO.split * k;
    dx = (r(2.3) * 2 - 1) * INTRO.jitter * k * (r(8.4) > 0.78 ? 2.2 : 1);
    ghost = 1;
    redBand = band(5.2);
    cyanBand = band(6.8);
    opacity = Math.min(1, a * 5) * (a < 0.45 && r(9.1) < 0.35 * (1 - a) ? 0.15 : 1);
  }
  // The snap: a last tremor as the plates lock.
  if (t >= p.registered && t < p.registered + INTRO.snap) {
    const k = 1 - (t - p.registered) / INTRO.snap;
    dx = (hash(seed + 11.3, Math.floor((t - p.registered) / 30)) * 2 - 1) * 0.03 * k;
  }
  if (reg >= 1) return { ...HIDDEN, opacity, dx };
  return { opacity, x: spreadOf(i, p.pivot) * out, dx, dy: 0, ghost, redX, cyanX, redBand, cyanBand };
}
