/*
 * The home intro, as a storyboard. One clock (ms); every frame is a pure
 * function of t, so any moment can be drawn (dev: ?intro=900 freezes there).
 *
 *    0ms   paper
 *  180ms   the line begins: each word arrives in turn and decodes in place,
 *          its letters cycling through glyphs and locking left to right,
 *          the word jittering and split in red and blue until it settles
 *   ~870   "converge" does not decode: its letters start scattered across
 *          the page, spun, scaled and blurred, and rush in to land on one
 *          frame together, with a small swell on impact (the verb, acted)
 * ~1800    the rest of the line decodes, quicker
 * ~2600    the Join button is up; the planet springs in below (Walk)
 */
export const INTRO = {
  /** When the first word starts, ms. */
  start: 180,
  /** Gap between word starts before and after the pivot, ms. */
  wordGap: 105,
  wordGapAfter: 85,
  /** A word decodes over this long; letters lock in turn, `letterLock` apart. */
  decode: 380,
  letterLock: 34,
  /** Glyphs change this often while scrambling, ms. */
  scrambleTick: 46,
  /** The pivot's flight: letters land together this long after it starts, ms. */
  flight: 940,
  /** And the swell when they land. */
  swell: 320,
  swellAmount: 0.06,
  /** The Join button rises after the last word, for this long. */
  joinDelay: 60,
  join: 520,
  /** Glitch: the most a word jitters (em), and its colour split (em), decaying as it decodes. */
  jitter: 0.08,
  split: 0.045,
} as const;

/** What the scramble cycles through: letters, digits and a little punctuation, all in Allo. */
export const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYabcdefghijkmnopqrstuvwxy0123456789#*+=/<>_';

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const easeOutCubic = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
export const easeOutQuint = (x: number) => 1 - Math.pow(1 - clamp01(x), 5);
export const easeInOutCubic = (x: number) => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
/** Progress 0–1 through a beat starting at `at` that lasts `duration`. */
export const beat = (t: number, at: number, duration: number) => clamp01((t - at) / duration);

/** A small deterministic hash to [0, 1): the same letter scrambles the same way every time. */
export function hash(a: number, b: number): number {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function findWord(words: readonly string[], target: string): number {
  const t = target.toLowerCase();
  return words.findIndex((w) => w.toLowerCase().replace(/[^a-z']/g, '') === t);
}

/** When each word starts: before the pivot at `wordGap`; after it, just before its letters land, at `wordGapAfter`. */
export function wordStarts(count: number, pivot: number): number[] {
  const out: number[] = [];
  let t: number = INTRO.start;
  for (let i = 0; i < count; i++) {
    out.push(t);
    if (i === pivot) t += INTRO.flight - INTRO.wordGapAfter * 1.5;
    else t += i < pivot || pivot < 0 ? INTRO.wordGap : INTRO.wordGapAfter;
  }
  return out;
}

/** The moment the pivot's letters land, ms (−1 without a pivot). */
export const landAt = (starts: readonly number[], pivot: number) => (pivot < 0 ? -1 : starts[pivot] + INTRO.flight);

/** When the Join button starts to rise. */
export const joinAt = (starts: readonly number[], lastWordLetters: number) =>
  (starts[starts.length - 1] ?? 0) + INTRO.decode + lastWordLetters * INTRO.letterLock * 0.5 + INTRO.joinDelay;

/** When the intro is over: the last word decoded and the Join button up. */
export const introEnd = (starts: readonly number[], lastWordLetters: number) => joinAt(starts, lastWordLetters) + INTRO.join;

export type LetterFrame = {
  /** The character to show: the real one once locked, a scramble glyph before (hidden before the word starts). */
  char: string;
  opacity: number;
};

/** When letter `index` of a word starting at `wordStart` locks to its real character. */
export const lockAt = (wordStart: number, index: number) => wordStart + INTRO.decode * 0.35 + index * INTRO.letterLock;

/** A decoding letter at time t: hidden, then scrambling, then locked to `real`. */
export function decodeLetter(real: string, wordStart: number, index: number, t: number, seed: number): LetterFrame {
  if (t < wordStart) return { char: real, opacity: 0 };
  if (t >= lockAt(wordStart, index)) return { char: real, opacity: 1 };
  const tick = Math.floor((t - wordStart) / INTRO.scrambleTick);
  const g = GLYPHS[Math.floor(hash(seed + index * 7.3, tick) * GLYPHS.length)];
  // Glyphs flicker in rather than pop.
  return { char: g, opacity: 0.35 + 0.65 * clamp01((t - wordStart - index * 18) / 90) };
}

export type Glitch = { dx: number; split: number; skew: number };

/** A decoding word's glitch at time t, in em (skew in degrees): a jitter and a colour split that decay as it settles. */
export function wordGlitch(wordStart: number, letters: number, t: number, seed: number): Glitch {
  const span = INTRO.decode + letters * INTRO.letterLock;
  const p = beat(t, wordStart, span);
  if (p <= 0 || p >= 1) return { dx: 0, split: 0, skew: 0 };
  const k = Math.pow(1 - p, 2);
  const tick = Math.floor((t - wordStart) / 40);
  const j = hash(seed, tick) * 2 - 1;
  // Now and then a hard slip; mostly a shiver.
  const slip = hash(seed + 3.1, tick) > 0.82 ? 2.2 : 1;
  return { dx: j * INTRO.jitter * k * slip, split: INTRO.split * k, skew: (hash(seed + 9.7, tick) * 2 - 1) * 6 * k };
}

export type Flight = { dx: number; dy: number; rot: number; scale: number; blur: number; opacity: number };
export type FlightStart = { dx: number; dy: number; rot: number; scale: number };

/** Where one of the verb's letters starts, in px from its place: scattered round the page so the word gathers from everywhere. */
export function flightStart(index: number, letters: number, viewW: number, viewH: number, seed: number): FlightStart {
  const a = (index / letters) * Math.PI * 2 + hash(seed, index) * 1.6;
  const r = 0.42 + hash(seed + 1.7, index) * 0.28;
  return {
    dx: Math.cos(a) * viewW * r,
    dy: Math.sin(a) * viewH * r,
    rot: (hash(seed + 4.2, index) * 2 - 1) * 70,
    scale: 0.55 + hash(seed + 5.9, index) * 1.6,
  };
}

/**
 * One of the verb's letters at time t: every letter lands at the same moment (`land`), later letters
 * leaving a little later; they rush in and swell together on impact.
 */
export function flightAt(start: FlightStart, index: number, pivotStart: number, land: number, t: number): Flight {
  const leave = pivotStart + index * 22;
  if (t < leave) return { ...start, blur: 10, opacity: 0 };
  const p = beat(t, leave, land - leave);
  const q = 1 - easeInOutCubic(p);
  const swell = t >= land ? Math.sin(Math.PI * clamp01((t - land) / INTRO.swell)) * INTRO.swellAmount : 0;
  return {
    dx: start.dx * q,
    dy: start.dy * q,
    rot: start.rot * q,
    scale: 1 + (start.scale - 1) * q + swell,
    blur: 10 * q * q,
    opacity: clamp01(p * 4),
  };
}
