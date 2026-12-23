/*
 * How finely to draw. While a sheet moves, a machine that cannot keep up draws fewer pixels and fewer samples of
 * light; the moment it lies still it is drawn once, in full. No DOM here.
 */

/** Share of the full resolution along each side, and samples of shadow. */
export const LEVELS = [
  { scale: 1, taps: 12 },
  { scale: 0.85, taps: 10 },
  { scale: 0.72, taps: 8 },
  { scale: 0.6, taps: 6 },
  { scale: 0.48, taps: 5 },
] as const;

export type Pace = { level: number; frames: number; spent: number; good: number; /** A level found too dear, not to be tried again soon. */ dear: number };
export const steady = (level = 0): Pace => ({ level, frames: 0, spent: 0, good: 0, dear: -1 });

const LOOK = 14;

/** One more frame took `ms`. Slow for a while: a level down. Easily fast for a long while: one up, unless that one was too dear. */
export function pace(p: Pace, ms: number): Pace {
  if (ms > 250) return p; // the page was away, not slow
  const frames = p.frames + 1, spent = p.spent + ms;
  if (frames < LOOK) return { ...p, frames, spent };
  const mean = spent / frames;
  if (mean > 19.5 && p.level < LEVELS.length - 1) return { level: Math.min(LEVELS.length - 1, p.level + (mean > 34 ? 2 : 1)), frames: 0, spent: 0, good: 0, dear: p.level };
  const good = mean < 17.5 ? p.good + 1 : 0;
  if (good >= 12 && p.level > 0 && p.level - 1 !== p.dear) return { ...steady(p.level - 1), dear: p.dear };
  return { ...p, frames: 0, spent: 0, good };
}
