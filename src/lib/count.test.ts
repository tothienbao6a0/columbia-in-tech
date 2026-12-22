import { describe, expect, it } from 'vitest';
import { stats } from '../data/site';
import { formatStat, isYear, statBody } from './count';

describe('formatStat', () => {
  it('groups counts and keeps prefix and suffix', () => {
    expect(formatStat({ value: 2500, suffix: '+', label: '' })).toBe('2,500+');
    expect(formatStat({ value: 100000, prefix: '$', suffix: '+', label: '' })).toBe('$100,000+');
    expect(formatStat({ value: 150, suffix: '+', label: '' })).toBe('150+');
  });

  it('renders a founding year without a thousands separator', () => {
    expect(formatStat({ value: 2017, label: 'Founded' })).toBe('2017');
  });

  it('formats every real stat in site.ts as expected', () => {
    expect(stats.map((s) => formatStat(s))).toEqual(['2,500+', '150+', '12', '$100,000+']);
  });
});

describe('isYear', () => {
  it('only treats bare four-digit integers as years', () => {
    expect(isYear({ value: 2017 })).toBe(true);
    expect(isYear({ value: 2500, suffix: '+' })).toBe(false);
    expect(isYear({ value: 150 })).toBe(false);
    expect(isYear({ value: 12000 })).toBe(false);
  });
});

describe('statBody', () => {
  it('drops the affixes but keeps grouping for a count that looks like a year', () => {
    expect(statBody({ value: 2500, suffix: '+', label: '' })).toBe('2,500');
    expect(statBody({ value: 100000, prefix: '$', suffix: '+', label: '' })).toBe('100,000');
  });
  it('leaves a bare year ungrouped', () => {
    expect(statBody({ value: 2017, label: '' })).toBe('2017');
  });
});
