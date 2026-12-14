import { describe, expect, it } from 'vitest';
import { initials, splitAccent } from './initials';

describe('initials', () => {
  it.each([
    ['Kevin Zhang', 'KZ'],
    ['Shruti Van Dyke Gandhi', 'SG'],
    ['Maya', 'M'],
    ['  amesh   sarecha ', 'AS'],
    ['Jean-Denis Greze', 'JG'],
    ['', ''],
  ])('%s -> %s', (name, out) => {
    expect(initials(name)).toBe(out);
  });
});

describe('splitAccent', () => {
  it('splits around the accent phrase', () => {
    expect(
      splitAccent('Great careers and companies are not built in isolation.', 'not built in isolation.'),
    ).toEqual({ lead: 'Great careers and companies are ', accent: 'not built in isolation.', tail: '' });
  });
  it('falls back to the whole text when the phrase is missing', () => {
    expect(splitAccent('Hello world', 'nope')).toEqual({ lead: 'Hello world', accent: '', tail: '' });
    expect(splitAccent('Hello world', '')).toEqual({ lead: 'Hello world', accent: '', tail: '' });
  });
});
