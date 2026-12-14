import { describe, expect, it } from 'vitest';
import { INTRO, convergeAt, glitchAt, introEnd, joinAt, spreadOf, wordFrame, wordStarts } from './intro';

const n = "Where Columbia's sharpest minds in tech converge to define what's next.".split(' ').length;

describe('intro storyboard', () => {
  it('cuts the words in one at a time, whole', () => {
    const s = wordStarts(n);
    for (let i = 1; i < n; i++) expect(s[i] - s[i - 1]).toBe(INTRO.wordGap);
    expect(wordFrame(s[3] - 1, 3, n).opacity).toBe(0); // not yet
    expect(wordFrame(s[3] + INTRO.burst, 3, n).opacity).toBe(1); // in, and clean
    expect(wordFrame(s[3] + INTRO.burst, 3, n).ghost).toBe(0);
  });
  it('glitches each word as it arrives, decaying to clean', () => {
    const at = 1000;
    const early = glitchAt(at + 20, at, INTRO.burst, 3);
    const late = glitchAt(at + INTRO.burst * 0.8, at, INTRO.burst, 3);
    expect(early.ghost).toBeGreaterThan(late.ghost);
    expect(Math.abs(early.redX)).toBeGreaterThan(0);
    expect(early.redX).toBeLessThan(0); // red to the left, cyan to the right
    expect(early.cyanX).toBeGreaterThan(0);
    for (const [top, bottom] of [early.redBand, early.cyanBand]) expect(top + bottom).toBeLessThan(100); // a visible slice
    expect(glitchAt(at + INTRO.burst, at, INTRO.burst, 3)).toEqual({ opacity: 1, dx: 0, ghost: 0, redX: 0, cyanX: 0, redBand: [0, 100], cyanBand: [0, 100], block: null });
  });
  it('flashes a corrupted block across some words early in the burst, never at rest', () => {
    let blocks = 0;
    for (let seed = 0; seed < 40; seed++) for (let t = 0; t < INTRO.burst; t += INTRO.tick) if (glitchAt(1000 + t, 1000, INTRO.burst, seed).block) blocks++;
    expect(blocks).toBeGreaterThan(6);
    expect(glitchAt(1000 + INTRO.burst, 1000, INTRO.burst, 1).block).toBeNull();
    for (let seed = 0; seed < 40; seed++) for (let t = 0; t < INTRO.impact; t += INTRO.tick) expect(glitchAt(1000 + t, 1000, INTRO.impact, seed, false).block).toBeNull();
  });
  it('is deterministic: the same moment draws the same frame', () => {
    expect(wordFrame(777, 4, n)).toEqual(wordFrame(777, 4, n));
  });
  it('lands the words loose, then converges the whole line into place at once', () => {
    const { from, land } = convergeAt(n);
    expect(from).toBeGreaterThan(wordStarts(n)[n - 1] + INTRO.burst); // every word is in first
    expect(Math.abs(spreadOf(0, n))).toBeGreaterThan(1); // the ends start well out
    expect(wordFrame(from - 1, 0, n).x).toBeCloseTo(spreadOf(0, n), 9);
    for (let i = 0; i < n; i++) expect(wordFrame(land, i, n).x).toBeCloseTo(0, 9);
    expect(spreadOf((n - 1) / 2, n)).toBe(0); // symmetric about the centre
  });
  it('hits the whole line with one more glitch on impact, then settles', () => {
    const { land } = convergeAt(n);
    for (let i = 0; i < n; i++) {
      expect(wordFrame(land + 10, i, n).ghost).toBeGreaterThan(0);
      expect(wordFrame(land + 10, i, n).opacity).toBeGreaterThan(0); // never vanishes on impact
      expect(wordFrame(land + INTRO.impact, i, n).ghost).toBe(0);
    }
  });
  it('raises the Join button on impact and is over in about three seconds', () => {
    expect(joinAt(n)).toBeGreaterThan(convergeAt(n).land);
    expect(introEnd(n)).toBeLessThan(3300);
  });
});
