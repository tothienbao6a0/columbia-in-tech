import { describe, expect, it } from 'vitest';
import { GLYPHS, INTRO, decodeLetter, findWord, flightAt, flightStart, introEnd, joinAt, landAt, lockAt, wordGlitch, wordStarts } from './intro';

const words = "Where Columbia's sharpest minds in tech converge to define what's next.".split(' ');
const pivot = findWord(words, 'converge');

describe('intro storyboard', () => {
  it('finds the verb and starts the words in order, the rest waiting for it to land', () => {
    expect(pivot).toBe(6);
    const s = wordStarts(words.length, pivot);
    for (let i = 1; i < s.length; i++) expect(s[i]).toBeGreaterThan(s[i - 1]);
    const land = landAt(s, pivot);
    expect(s[pivot + 1]).toBeLessThan(land); // the next word starts just before the landing
    expect(land - s[pivot + 1]).toBeLessThan(INTRO.wordGapAfter * 2);
  });
  it('decodes a letter: hidden, then scrambling through glyphs, then locked to the real one', () => {
    const start = 500;
    expect(decodeLetter('c', start, 0, 400, 1).opacity).toBe(0);
    const mid = decodeLetter('c', start, 3, start + 60, 1);
    expect(GLYPHS).toContain(mid.char);
    expect(mid.opacity).toBeGreaterThan(0);
    expect(decodeLetter('c', start, 3, lockAt(start, 3), 1)).toEqual({ char: 'c', opacity: 1 });
  });
  it('locks letters left to right', () => {
    const t = lockAt(0, 2) + 1;
    expect(decodeLetter('a', 0, 2, t, 1).char).toBe('a');
    expect(decodeLetter('z', 0, 5, t, 1).char).not.toBe('z'); // still a scramble glyph (z is not in GLYPHS)
  });
  it('is deterministic: the same moment draws the same frame', () => {
    expect(decodeLetter('x', 100, 1, 160, 4)).toEqual(decodeLetter('x', 100, 1, 160, 4));
    expect(wordGlitch(100, 5, 230, 2)).toEqual(wordGlitch(100, 5, 230, 2));
  });
  it('glitches a word only while it decodes, and less as it settles', () => {
    expect(wordGlitch(100, 5, 50, 1)).toEqual({ dx: 0, split: 0, skew: 0 });
    expect(wordGlitch(100, 5, 100 + 5000, 1)).toEqual({ dx: 0, split: 0, skew: 0 });
    expect(wordGlitch(100, 5, 120, 1).split).toBeGreaterThan(wordGlitch(100, 5, 500, 1).split);
  });
  it('gathers the verb from all round the page and lands every letter on one frame, with a swell', () => {
    const s = wordStarts(words.length, pivot);
    const land = landAt(s, pivot);
    const n = words[pivot].length;
    const starts = Array.from({ length: n }, (_, i) => flightStart(i, n, 1440, 900, 3));
    for (const st of starts) expect(Math.hypot(st.dx, st.dy)).toBeGreaterThan(200); // scattered
    for (let i = 0; i < n; i++) {
      const f = flightAt(starts[i], i, s[pivot], land, land);
      expect(Math.hypot(f.dx, f.dy)).toBeLessThan(0.5); // every letter home at once
      expect(f.blur).toBeLessThan(0.01);
    }
    expect(flightAt(starts[0], 0, s[pivot], land, land + INTRO.swell / 2).scale).toBeGreaterThan(1);
    expect(flightAt(starts[0], 0, s[pivot], land, land + INTRO.swell * 2).scale).toBeCloseTo(1, 9);
  });
  it('raises the Join button after the last word and is over in under three seconds', () => {
    const s = wordStarts(words.length, pivot);
    const last = words[words.length - 1].length;
    expect(joinAt(s, last)).toBeGreaterThan(s[s.length - 1]);
    expect(introEnd(s, last)).toBe(joinAt(s, last) + INTRO.join);
    expect(introEnd(s, last)).toBeLessThan(3000);
  });
});
