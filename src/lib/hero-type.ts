/**
 * The home hero's living type: every glyph of the tagline carries an
 * "intensity" from 0 (light, crisp) to 1 (heavy, round) that drives Allo's
 * `wght` and `ROND` axes. Intensity comes from the cursor's proximity, an
 * entrance wave that sweeps the sentence once, or (on touch screens) a slow
 * ambient wave; each glyph follows its target on a spring, so it reads liquid.
 *
 * Pure arithmetic only. Distances are in em of the headline's font size, so
 * nothing here knows about pixels, the DOM or time sources.
 */

export type Axes = { minWght: number; maxWght: number; minRond: number; maxRond: number };

/** Allo's ranges: wght 100–900, ROND 0–100. */
export const AXIS_LIMITS = { wght: [100, 900], rond: [0, 100] } as const;

export const axesDefaults: Axes = { minWght: 320, maxWght: 740, minRond: 0, maxRond: 100 };

/**
 * Intensity of the server-rendered (and reduced-motion) frame. Glyph widths are
 * reserved at this intensity, so lighter glyphs sit a touch loose and heavier
 * ones a touch tight, and nothing ever reflows.
 */
export const MID_INTENSITY = 0.3;

export const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Axis values for an intensity, rounded to what is worth re-rendering. */
export function axesAt(intensity: number, a: Axes = axesDefaults): { wght: number; rond: number } {
  const i = clamp01(intensity);
  return { wght: Math.round(lerp(a.minWght, a.maxWght, i)), rond: Math.round(lerp(a.minRond, a.maxRond, i)) };
}

/** CSS custom property values for an intensity, as the glyph spans read them. */
export function axesVars(intensity: number, a: Axes = axesDefaults): { '--w': string; '--r': string } {
  const { wght, rond } = axesAt(intensity, a);
  return { '--w': String(wght), '--r': String(rond) };
}

/**
 * Cursor influence on a glyph dx, dy em away: a cosine bell that is 1 at the
 * cursor and 0 at `radius`. Vertical distance counts a little more (`squash`),
 * so the swell stays mostly within a line instead of bleeding up and down.
 */
export function falloff(dx: number, dy: number, radius: number, squash = 1.35): number {
  if (radius <= 0) return 0;
  const d = Math.hypot(dx, dy * squash);
  return d >= radius ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * d) / radius);
}

export type Sweep = {
  /** Seconds for the crest to cross the sentence. */
  duration: number;
  /** Half-width of the crest, as a share of the sentence. */
  width: number;
};

export const sweepDefaults: Sweep = { duration: 1.7, width: 0.11 };

/** easeInOutSine: the crest gathers, travels, and leaves without a jolt. */
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;

/**
 * The entrance wave at t seconds, for a glyph at reading position s (0 first
 * glyph, 1 last). A single gaussian crest that starts off the left edge and
 * leaves off the right; 0 before it starts and after it has passed.
 */
export function sweep(s: number, t: number, o: Sweep = sweepDefaults): number {
  if (t < 0 || t > o.duration) return 0;
  const c = lerp(-2.5 * o.width, 1 + 2.5 * o.width, easeInOutSine(t / o.duration));
  const z = (s - c) / o.width;
  return Math.exp(-z * z);
}

export type Ambient = {
  /** Seconds for one crest to travel the whole sentence. */
  period: number;
  /** Crests across the sentence at once. */
  crests: number;
  /** Peak intensity. */
  amp: number;
};

export const ambientDefaults: Ambient = { period: 7, crests: 1.2, amp: 0.7 };

/**
 * The slow loop for screens with no hover: crests drifting through the text in
 * reading order. Sharpened sine, so most glyphs rest light between crests.
 */
export function ambient(s: number, t: number, o: Ambient = ambientDefaults): number {
  const phase = s * o.crests - t / o.period;
  const wave = 0.5 + 0.5 * Math.cos(2 * Math.PI * phase);
  return o.amp * wave ** 4;
}

/** Reading position of glyph i of n, 0 → 1. */
export const readingPosition = (i: number, n: number) => (n <= 1 ? 0 : i / (n - 1));

export type Spring = { stiffness: number; damping: number };

/** Slightly under-damped (critical is 2·√stiffness ≈ 26): a liquid settle, a whisper of overshoot. */
export const springDefaults: Spring = { stiffness: 170, damping: 20 };

/** Longest integration step; longer frames are split. */
export const MAX_DT = 1 / 60;

/**
 * Advance every glyph's spring toward its target by dt seconds (semi-implicit
 * Euler, substepped). Returns the largest remaining motion, |x − target| + |v|·0.05,
 * so the caller can stop the frame loop once everything is still.
 */
export function stepSprings(
  x: Float32Array,
  v: Float32Array,
  target: Float32Array,
  dt: number,
  s: Spring = springDefaults,
): number {
  const total = Math.min(Math.max(dt, 0), 0.1);
  const steps = Math.max(1, Math.ceil(total / MAX_DT));
  const h = total / steps;
  let residual = 0;
  for (let i = 0; i < x.length; i++) {
    let xi = x[i];
    let vi = v[i];
    const ti = target[i];
    for (let k = 0; k < steps; k++) {
      vi += (s.stiffness * (ti - xi) - s.damping * vi) * h;
      xi += vi * h;
    }
    x[i] = xi;
    v[i] = vi;
    residual = Math.max(residual, Math.abs(xi - ti) + Math.abs(vi) * 0.05);
  }
  return residual;
}

/** Below this, a glyph's change is invisible (under one wght unit) and the loop can rest. */
export const REST_EPSILON = 0.0015;

/**
 * One glyph's target: the strongest of the cursor, the entrance sweep and the
 * ambient loop. Everything rests at 0 (light) when nothing is acting on it.
 */
export function targetIntensity(pointer: number, sweepValue: number, ambientValue: number): number {
  return clamp01(Math.max(pointer, sweepValue, ambientValue));
}

/**
 * Split a sentence into words of glyphs for rendering, keeping each word
 * unbreakable and each glyph's reading index. `accentFrom` is the character
 * index where the accent phrase starts (or -1 for none).
 */
export type Glyph = { char: string; index: number; accent: boolean };

export function splitGlyphs(sentence: string, accentFrom = -1): Glyph[][] {
  const words: Glyph[][] = [];
  let index = 0;
  let offset = 0;
  for (const word of sentence.split(' ')) {
    if (word) {
      words.push(
        Array.from(word).map((char, k) => ({ char, index: index++, accent: accentFrom >= 0 && offset + k >= accentFrom })),
      );
    }
    offset += word.length + 1;
  }
  return words;
}
