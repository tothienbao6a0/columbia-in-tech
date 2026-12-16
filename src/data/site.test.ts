import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { council, fellowship, pastSpeakers, portraits, site } from './site';

describe('portraits', () => {
  it('points at files that exist in public/', () => {
    const missing = Object.values(portraits).filter((src) => !existsSync(join(process.cwd(), 'public', src)));
    expect(missing).toEqual([]);
  });
  it('names only people the site lists', () => {
    const known = new Set([...council.members, ...fellowship.mentors, ...pastSpeakers].map((p) => p.name));
    expect(Object.keys(portraits).filter((n) => !known.has(n))).toEqual([]);
  });
});

describe('share card', () => {
  // The card has the hero line baked into the picture (scripts/og/card.py). Its alt text carries the
  // line too, so changing site.tagline fails here until the card is re-rendered and the alt updated.
  it.each(['opengraph-image.alt.txt', 'twitter-image.alt.txt'])('%s carries the current hero line', (file) => {
    expect(readFileSync(join(process.cwd(), 'src/app', file), 'utf8')).toContain(site.tagline);
  });
});
