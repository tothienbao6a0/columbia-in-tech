import { describe, expect, it } from 'vitest';
import { stats } from '../data/site';
import {
  easedValue,
  easeOutQuart,
  formatStat,
  isYear,
  shouldCountUp,
  startValue,
  statBody,
  tickerBody,
} from './count';

describe('formatStat', () => {
  it('groups counts and keeps prefix and suffix', () => {
    expect(formatStat({ value: 2500, suffix: '+', label: '' })).toBe('2,500+');
    expect(formatStat({ value: 100000, prefix: '$', suffix: '+', label: '' })).toBe('$100,000+');
    expect(formatStat({ value: 150, suffix: '+', label: '' })).toBe('150+');
  });

  it('renders a founding year without a thousands separator', () => {
    expect(formatStat({ value: 2017, label: 'Founded' })).toBe('2017');
  });

  it('formats an intermediate value with the stat dressing', () => {
    expect(formatStat({ value: 100000, prefix: '$', suffix: '+', label: '' }, 41234.6)).toBe('$41,235+');
    expect(formatStat({ value: 2017, label: '' }, 2009)).toBe('2009');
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

describe('easing', () => {
  it('clamps and hits the endpoints', () => {
    expect(easeOutQuart(-1)).toBe(0);
    expect(easeOutQuart(0)).toBe(0);
    expect(easeOutQuart(1)).toBe(1);
    expect(easeOutQuart(2)).toBe(1);
  });

  it('is monotonic and front-loaded', () => {
    let prev = -1;
    for (let i = 0; i <= 20; i++) {
      const v = easeOutQuart(i / 20);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
    expect(easeOutQuart(0.5)).toBeGreaterThan(0.9);
  });

  it('easedValue lands exactly on target and starts at from', () => {
    expect(easedValue(2500, 0)).toBe(0);
    expect(easedValue(2500, 1)).toBe(2500);
    expect(easedValue(2500, 1.4)).toBe(2500);
    expect(easedValue(2017, 0, 2005)).toBe(2005);
    expect(Number.isInteger(easedValue(100000, 0.37))).toBe(true);
  });
});

describe('ticker', () => {
  it('rolls a year forward from shortly before it', () => {
    const founded = { value: 2017, label: '' };
    expect(startValue(founded)).toBe(2005);
    expect(tickerBody(founded, 0)).toBe('2005');
    expect(tickerBody(founded, 1)).toBe('2017');
  });

  it('counts other stats up from zero to the final number', () => {
    const pledge = { value: 100000, prefix: '$', suffix: '+', label: '' };
    expect(startValue(pledge)).toBe(0);
    expect(tickerBody(pledge, 0)).toBe('0');
    expect(tickerBody(pledge, 1)).toBe('100,000');
  });
});

describe('shouldCountUp', () => {
  it('counts up only when the band starts below the fold', () => {
    expect(shouldCountUp(1200, 800)).toBe(true);
  });

  it('keeps the real numbers when any of the band is already on screen', () => {
    // Partially in view at load, or restored scrolled past it.
    expect(shouldCountUp(600, 800)).toBe(false);
    expect(shouldCountUp(800, 800)).toBe(false);
    expect(shouldCountUp(-400, 800)).toBe(false);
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

describe('tickerBody', () => {
  it('lands on the grouped number with no affixes', () => {
    expect(tickerBody({ value: 2500, suffix: '+', label: '' }, 1)).toBe('2,500');
    expect(tickerBody({ value: 2500, suffix: '+', label: '' }, 0)).toBe('0');
  });
});
