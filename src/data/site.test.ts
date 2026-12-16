import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { council, fellowship, pastSpeakers, portraits } from './site';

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
