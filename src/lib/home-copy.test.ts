import { describe, expect, it } from 'vitest';
import { membership, pages, site, stats } from '../data/site';
import { firstSentence, listPhrase, splitAccent, withShortLabels } from './home-copy';

describe('splitAccent', () => {
  it('splits the tagline before its accent phrase', () => {
    expect(splitAccent(site.tagline, pages.home.heroAccent)).toEqual([
      'Columbia alumni in tech,',
      'from New York to San Francisco.',
    ]);
  });

  it('splits the membership note', () => {
    expect(splitAccent(membership.note, 'you’re in.')).toEqual([
      'No application. If you’re eligible,',
      'you’re in.',
    ]);
  });

  it('falls back to the whole sentence when the accent is not its ending', () => {
    expect(splitAccent('Hello world.', 'nope')).toEqual(['Hello world.', '']);
    expect(splitAccent('  Hello world. ', '')).toEqual(['Hello world.', '']);
  });
});

describe('withShortLabels', () => {
  it('swaps labels by position and keeps values', () => {
    const out = withShortLabels(stats, ['A', 'B']);
    expect(out[0]).toEqual({ ...stats[0], label: 'A' });
    expect(out[1]!.label).toBe('B');
  });

  it('falls back to the full label when a short one is missing or blank', () => {
    const out = withShortLabels(stats, ['A', '  ']);
    expect(out[1]!.label).toBe(stats[1]!.label);
    expect(out[2]!.label).toBe(stats[2]!.label);
    expect(out).toHaveLength(stats.length);
  });
});

describe('firstSentence', () => {
  it('splits the site description after its first sentence', () => {
    const [first, rest] = firstSentence(site.description);
    expect(first).toBe('Columbia in Tech is a community of founders, operators, and investors in technology who went to Columbia.');
    expect(rest.startsWith('Open to undergraduate alumni')).toBe(true);
  });

  it('returns one sentence whole', () => {
    expect(firstSentence('  Just one. ')).toEqual(['Just one.', '']);
  });
});

describe('listPhrase', () => {
  it('joins with a serial comma', () => {
    expect(listPhrase(['A', 'B', 'C'])).toBe('A, B, and C');
  });
  it('joins two with "and" and leaves one alone', () => {
    expect(listPhrase(['A', 'B'])).toBe('A and B');
    expect(listPhrase(['A'])).toBe('A');
    expect(listPhrase([])).toBe('');
  });
});
