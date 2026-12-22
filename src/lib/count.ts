/** Formatting for the community's numbers. Pure: no DOM. */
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

/**
 * The number alone, without prefix or suffix: "2,500", "100,000", "2017".
 * Whether it is a year is judged on the whole stat, so "2500+" stays grouped.
 */
export function statBody(stat: Stat): string {
  return isYear(stat) ? String(stat.value) : grouped.format(stat.value);
}

/** "2,500+", "$100,000+", "2017". */
export function formatStat(stat: Stat): string {
  return `${stat.prefix ?? ''}${statBody(stat)}${stat.suffix ?? ''}`;
}
