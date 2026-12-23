import { describe, expect, it } from 'vitest';
import { LEVELS, type Pace, pace, steady } from './pace';

const run = (p: Pace, ms: number, frames: number) => { for (let i = 0; i < frames; i++) p = pace(p, ms); return p; };

describe('pace', () => {
  it('stays in full on a machine that keeps up', () => expect(run(steady(), 16.7, 2000).level).toBe(0));
  it('draws less on one that does not, down to the last level and no further', () => {
    expect(run(steady(), 25, 14).level).toBe(1);
    expect(run(steady(), 60, 14).level).toBe(2);
    expect(run(steady(), 60, 2000).level).toBe(LEVELS.length - 1);
  });
  it('does not bounce: a level that was too dear is not tried again', () => expect(run(run(steady(), 25, 14), 16.7, 3000).level).toBe(1));
  it('takes no notice of a tab that was hidden', () => expect(run(steady(), 4000, 50).level).toBe(0));
});
