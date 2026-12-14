/**
 * The home hero's intro, as numbers. The sentence's own verb is the story:
 * "converge" appears alone, stacked in sliced echoes over flashing grounds,
 * the echoes collapse into one word, the word lands in its place, and the
 * rest of the sentence converges onto it. Everything here is pure so it can
 * be tested; the component only turns these numbers into animations.
 */

/* ─────────────────────────────────────────────────────────
 * STORYBOARD (ms from the font being ready)
 *
 *     0   ink ground; "converge" stacked in 9 sliced echoes, drifting apart
 *   520   flash: Columbia blue ground, navy ink; echoes start to close in
 *   760   flash: navy ground, white ink; echoes collapse into one word
 *  1000   cut to the page; the word flies to its place in the sentence
 *  1080   every other word converges onto it from outside, nearest first,
 *         each arriving as three slices that close into one
 *  1900   sentence at rest; Join and the header come up
 * ───────────────────────────────────────────────────────── */

export const INTRO = {
  /** Echo rows above and below the centre row. */
  echoes: 4,
  /** Gap between echo rows, in em of the stacked word. */
  rowGap: 0.86,
  /** The stack spreads this much further apart over the opening beat. */
  drift: 0.18,
  stackCloseAt: 520,
  collapseAt: 760,
  landAt: 1000,
  landDuration: 620,
  wordsAt: 1080,
  /** Per unit of distance (in sentence widths) from the landing word. */
  wordStagger: 520,
  wordDuration: 760,
  /** How far (em) a word starts from its place, pushed away from the landing word. */
  wordReach: 2.4,
  restAt: 1900,
  joinAt: 1850,
} as const;

export type Flash = { at: number; ground: string; ink: string };

/** Ground and ink per beat. Colours are CSS custom properties from global.css. */
export const FLASHES: readonly Flash[] = [
  { at: 0, ground: 'var(--ink)', ink: 'var(--background)' },
  { at: INTRO.stackCloseAt, ground: 'var(--columbia)', ink: 'var(--columbia-ink)' },
  { at: INTRO.collapseAt, ground: 'var(--columbia-ink)', ink: 'var(--background)' },
  { at: INTRO.landAt, ground: 'transparent', ink: 'var(--columbia-ink)' },
];

/** The flash showing at time t. */
export function flashAt(t: number): Flash {
  let current = FLASHES[0];
  for (const f of FLASHES) if (t >= f.at) current = f;
  return current;
}

export type EchoRow = {
  /** Row index, −echoes..echoes; 0 is the word itself. */
  index: number;
  /** Vertical offset from the centre row, in em. */
  offset: number;
  /** clip-path inset from the top and bottom of the row, as fractions of its height. */
  clipTop: number;
  clipBottom: number;
  /** 0..1, outer rows fainter. */
  opacity: number;
};

/**
 * The stacked echoes: rows further from the centre are sliced thinner, the
 * slice alternating between the top and the bottom of the letters, so the
 * stack reads as afterimages of one word rather than copies of it.
 */
export function echoRows(echoes: number = INTRO.echoes, rowGap: number = INTRO.rowGap): EchoRow[] {
  const rows: EchoRow[] = [];
  for (let i = -echoes; i <= echoes; i++) {
    const d = Math.abs(i) / Math.max(1, echoes);
    // The main cut grows with distance; a lighter cut on the other side. The
    // outermost row keeps ~20% of the letter height, never none.
    const kept = 0.72 * (0.6 * d + 0.4 * d * d);
    const fromTop = (i + echoes) % 2 === 0;
    rows.push({
      index: i,
      offset: i * rowGap,
      clipTop: fromTop ? kept : kept * 0.35,
      clipBottom: fromTop ? kept * 0.35 : kept,
      opacity: 1 - 0.55 * d,
    });
  }
  return rows;
}

/** Where row `offset` sits at time t: drifts apart, then closes to the centre by the collapse. */
export function rowOffsetAt(offset: number, t: number): number {
  if (t <= INTRO.stackCloseAt) return offset * (1 + INTRO.drift * easeOutCubic(t / INTRO.stackCloseAt));
  const k = clamp01((t - INTRO.stackCloseAt) / (INTRO.collapseAt - INTRO.stackCloseAt));
  return offset * (1 + INTRO.drift) * (1 - easeInOutCubic(k));
}

export type Rect = { x: number; y: number; width: number; height: number };

/**
 * Transform taking `from` onto `to`: translate of centres, then a uniform
 * scale by width (the same word at two sizes; heights differ by line-height).
 */
export function flip(from: Rect, to: Rect) {
  const scale = from.width > 0 ? to.width / from.width : 1;
  return {
    dx: to.x + to.width / 2 - (from.x + from.width / 2),
    dy: to.y + to.height / 2 - (from.y + from.height / 2),
    scale,
  };
}

export type WordStart = { delay: number; dx: number; dy: number };

/**
 * Each word's entrance: it starts pushed away from the landing word along the
 * line between them (so the sentence closes in on "converge"), and arrives in
 * order of distance, nearest first.
 */
export function wordStarts(words: readonly Rect[], pivot: number, em: number, sentenceWidth: number): WordStart[] {
  const p = words[pivot];
  const pcx = p.x + p.width / 2, pcy = p.y + p.height / 2;
  return words.map((w, i) => {
    if (i === pivot) return { delay: 0, dx: 0, dy: 0 };
    const vx = w.x + w.width / 2 - pcx, vy = w.y + w.height / 2 - pcy;
    const len = Math.hypot(vx, vy) || 1;
    return {
      delay: Math.round((len / Math.max(1, sentenceWidth)) * INTRO.wordStagger),
      dx: (vx / len) * INTRO.wordReach * em,
      dy: (vy / len) * INTRO.wordReach * em,
    };
  });
}

/** Index of the word whose letters (ignoring punctuation) match `target`, or −1. */
export function findWord(words: readonly string[], target: string): number {
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  return words.findIndex((w) => norm(w) === norm(target));
}

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Fast out, long settle: the sentence's words arriving. */
export const easeOutQuint = (x: number) => 1 - Math.pow(1 - clamp01(x), 5);

/** Progress 0..1 of a beat that starts at `at` and lasts `duration`, at time t. */
export function beat(t: number, at: number, duration: number): number {
  return duration <= 0 ? (t >= at ? 1 : 0) : clamp01((t - at) / duration);
}

/** When the whole intro is over, given each word's delay. */
export function introEnd(delays: readonly number[]): number {
  return Math.max(INTRO.landAt + INTRO.landDuration, INTRO.wordsAt + Math.max(0, ...delays) + INTRO.wordDuration, INTRO.joinAt + 700);
}
export const easeOutCubic = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
export const easeInOutCubic = (x: number) => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
