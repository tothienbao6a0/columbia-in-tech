import { describe, expect, it } from 'vitest';
import { FLASHES, INTRO, beat, echoRows, findWord, flashAt, flip, introEnd, rowOffsetAt, wordStarts } from './intro';

describe('intro', () => {
  it('stacks echoes that thin and fade away from the centre', () => {
    const rows = echoRows();
    expect(rows).toHaveLength(INTRO.echoes * 2 + 1);
    const centre = rows.find((r) => r.index === 0)!;
    expect(centre.offset).toBe(0);
    expect(centre.clipTop + centre.clipBottom).toBe(0);
    expect(centre.opacity).toBe(1);
    const outer = rows[0];
    expect(outer.clipTop + outer.clipBottom).toBeGreaterThan(0.5);
    expect(outer.clipTop + outer.clipBottom).toBeLessThan(1); // never fully hidden
    expect(outer.opacity).toBeLessThan(centre.opacity);
    // Slices alternate between top and bottom.
    expect(Math.sign(rows[0].clipTop - rows[0].clipBottom)).toBe(-Math.sign(rows[1].clipTop - rows[1].clipBottom));
  });

  it('drifts the stack apart, then closes it onto the centre by the collapse', () => {
    expect(rowOffsetAt(1, 0)).toBe(1);
    expect(rowOffsetAt(1, INTRO.stackCloseAt)).toBeCloseTo(1 + INTRO.drift);
    expect(rowOffsetAt(1, INTRO.collapseAt)).toBeCloseTo(0);
    expect(rowOffsetAt(-2, INTRO.collapseAt + 500)).toBeCloseTo(0);
  });

  it('flashes through the beats in order and ends on the page', () => {
    expect(flashAt(0)).toBe(FLASHES[0]);
    expect(flashAt(INTRO.stackCloseAt + 1)).toBe(FLASHES[1]);
    expect(flashAt(99999).ground).toBe('transparent');
    for (let i = 1; i < FLASHES.length; i++) expect(FLASHES[i].at).toBeGreaterThan(FLASHES[i - 1].at);
  });

  it('flips one rect onto another, scaling by width', () => {
    // Same word, different line-heights: the heights disagree, the widths do not.
    const f = flip({ x: 0, y: 0, width: 100, height: 50 }, { x: 200, y: 100, width: 40, height: 18 });
    expect(f.dx).toBe(170);
    expect(f.dy).toBe(84);
    expect(f.scale).toBeCloseTo(0.4);
  });

  it('pushes words away from the pivot and brings the nearest in first', () => {
    const r = (x: number, y = 0) => ({ x, y, width: 10, height: 10 });
    const words = [r(0), r(40), r(100), r(140)];
    const s = wordStarts(words, 2, 10, 150);
    expect(s[2]).toEqual({ delay: 0, dx: 0, dy: 0 });
    expect(s[1].dx).toBeLessThan(0); // left of the pivot starts further left
    expect(s[3].dx).toBeGreaterThan(0);
    expect(s[1].delay).toBeLessThan(s[0].delay);
    expect(Math.hypot(s[0].dx, s[0].dy)).toBeCloseTo(INTRO.wordReach * 10);
  });

  it('finds a word ignoring case and punctuation', () => {
    expect(findWord(['Where', "Columbia's", 'converge', 'next.'], 'converge')).toBe(2);
    expect(findWord(['next.'], 'NEXT')).toBe(0);
    expect(findWord(['a'], 'b')).toBe(-1);
  });

  it('measures beats and the end of the intro', () => {
    expect(beat(0, 100, 200)).toBe(0);
    expect(beat(200, 100, 200)).toBe(0.5);
    expect(beat(999, 100, 200)).toBe(1);
    expect(beat(100, 100, 0)).toBe(1);
    expect(introEnd([0, 300])).toBe(Math.max(INTRO.wordsAt + 300 + INTRO.wordDuration, INTRO.joinAt + 700));
  });
});
