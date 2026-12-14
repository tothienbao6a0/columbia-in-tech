import { describe, expect, it } from 'vitest';
import {
  formatEventDate,
  initials,
  mailto,
  sortEventsNewestFirst,
  splitPledge,
} from './initiatives';

describe('sortEventsNewestFirst', () => {
  it('orders by date descending and does not mutate input', () => {
    const input = [
      { name: 'a', date: '2019-07-20' },
      { name: 'b', date: '2024-03-01' },
      { name: 'c', date: '2021-11' },
    ];
    const out = sortEventsNewestFirst(input);
    expect(out.map((e) => e.name)).toEqual(['b', 'c', 'a']);
    expect(input[0].name).toBe('a');
  });

  it('sinks unparseable dates to the end in input order', () => {
    const out = sortEventsNewestFirst([
      { name: 'x', date: 'TBD' },
      { name: 'a', date: '2018-01-01' },
      { name: 'y', date: '' },
      { name: 'b', date: '2020' },
    ]);
    expect(out.map((e) => e.name)).toEqual(['b', 'a', 'x', 'y']);
  });

  it('keeps input order for equal dates', () => {
    const out = sortEventsNewestFirst([
      { name: 'a', date: '2020-05-01' },
      { name: 'b', date: '2020-05-01' },
    ]);
    expect(out.map((e) => e.name)).toEqual(['a', 'b']);
  });
});

describe('formatEventDate', () => {
  it('returns out-of-range dates as written instead of rolling them over', () => {
    expect(formatEventDate('2024-13')).toBe('2024-13');
    expect(formatEventDate('2024-02-30')).toBe('2024-02-30');
    expect(formatEventDate('2024-00')).toBe('2024-00');
    expect(formatEventDate('2024-02-29')).toBe('Feb 2024');
  });

  it('sinks an impossible date rather than sorting it as a later month', () => {
    const sorted = sortEventsNewestFirst([
      { name: 'bad', date: '2024-13' },
      { name: 'ok', date: '2024-06' },
    ]);
    expect(sorted.map((e) => e.name)).toEqual(['ok', 'bad']);
  });

  it('formats month and year in UTC', () => {
    expect(formatEventDate('2024-01-01')).toBe('Jan 2024');
    expect(formatEventDate('2019-12')).toBe('Dec 2019');
  });
  it('returns unparseable input unchanged', () => {
    expect(formatEventDate('Summer 2019')).toBe('Summer 2019');
  });
});

describe('mailto', () => {
  it('encodes the subject', () => {
    expect(mailto('team@columbiaintech.com', 'CIT Grant proposal')).toBe(
      'mailto:team@columbiaintech.com?subject=CIT%20Grant%20proposal',
    );
  });
  it('omits subject when absent', () => {
    expect(mailto('a@b.c')).toBe('mailto:a@b.c');
  });
});

describe('splitPledge', () => {
  it('splits the figure from the qualifier', () => {
    expect(splitPledge('$100,000+ over ten years')).toEqual({ figure: '$100,000+', rest: 'over ten years' });
  });
  it('falls back to the whole string when there is no figure', () => {
    expect(splitPledge('a lot')).toEqual({ figure: 'a lot', rest: '' });
  });
});

describe('initials', () => {
  it('takes first and last word', () => {
    expect(initials('Angela McNeal')).toBe('AM');
    expect(initials('Shruti Van Dyke Gandhi')).toBe('SG');
  });
  it('takes one letter per person for pairs', () => {
    expect(initials('Alaz Sengul & Martin Hunt')).toBe('AM');
  });
  it('handles single and empty names', () => {
    expect(initials('Cher')).toBe('C');
    expect(initials('  ')).toBe('');
  });
});
