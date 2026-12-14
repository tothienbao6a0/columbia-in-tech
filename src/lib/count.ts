/**
 * Count-up ticker math for the community stats. Pure: no DOM, no timers.
 * The component feeds it a progress value `t` in [0, 1] and writes the string.
 */
import type { Stat } from '../data/site';

/**
 * A bare four-digit integer with no prefix or suffix reads as a calendar year
 * ("Founded 2017"), which must never be grouped as "2,017".
 */
export function isYear(stat: Pick<Stat, 'value' | 'prefix' | 'suffix'>): boolean {
  return (
    !stat.prefix &&
    !stat.suffix &&
    Number.isInteger(stat.value) &&
    stat.value >= 1000 &&
    stat.value <= 9999
  );
}

const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** "2,500+", "$100,000+", "2017". `value` defaults to the stat's own target. */
export function formatStat(stat: Stat, value: number = stat.value): string {
  const n = Math.round(value);
  const body = isYear(stat) ? String(n) : grouped.format(n);
  return `${stat.prefix ?? ''}${body}${stat.suffix ?? ''}`;
}

/** Where the ticker starts. Years roll forward a short way, like an odometer; counts start at zero. */
export function startValue(stat: Stat): number {
  return isYear(stat) ? Math.max(0, stat.value - 12) : 0;
}

/** Ease-out quart: fast start, long settle. Clamped to [0, 1]. */
export function easeOutQuart(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - (1 - c) ** 4;
}

/** The integer to display at progress `t`. Lands exactly on `target` at t >= 1. */
export function easedValue(target: number, t: number, from = 0): number {
  if (t >= 1) return target;
  return Math.round(from + (target - from) * easeOutQuart(t));
}

/** One frame of the ticker for a stat: the string to show at progress `t`. */
export function tickerFrame(stat: Stat, t: number): string {
  return formatStat(stat, easedValue(stat.value, t, startValue(stat)));
}

/**
 * Whether the ticker may roll the stats back and count up. Only when the band
 * starts fully below the fold: anyone who can already see the real numbers
 * must never watch them flip to zero.
 */
export function shouldCountUp(bandTop: number, viewportHeight: number): boolean {
  return bandTop > viewportHeight;
}
