import { describe, expect, it } from 'vitest';
import { INTRO, plan, wordFrame } from './intro';

const words = "Where Columbia’s sharpest minds in tech converge to define what’s next.".split(' ');
const p = plan(words.length);

describe('intro storyboard', () => {
  it('starts every word in order, one gap apart', () => {
    expect(p.starts[0]).toBe(INTRO.start);
    for (let i = 1; i < words.length; i++) expect(p.starts[i] - p.starts[i - 1]).toBe(INTRO.wordGap);
  });
  it('holds a word hidden, low and blurred until its start, then rises it smoothly to rest', () => {
    expect(wordFrame(p.starts[3] - 1, 3, p)).toEqual({ opacity: 0, y: INTRO.lift, blur: INTRO.blur });
    let prev = wordFrame(p.starts[3], 3, p);
    for (let dt = 20; dt <= INTRO.rise; dt += 20) {
      const f = wordFrame(p.starts[3] + dt, 3, p);
      expect(f.opacity).toBeGreaterThanOrEqual(prev.opacity);
      expect(f.y).toBeLessThanOrEqual(prev.y);
      expect(f.blur).toBeLessThanOrEqual(prev.blur);
      prev = f;
    }
    expect(wordFrame(p.starts[3] + INTRO.rise, 3, p)).toEqual({ opacity: 1, y: 0, blur: 0 });
  });
  it('makes a word legible before it lands', () => {
    const half = wordFrame(p.starts[0] + INTRO.rise / 4, 0, p);
    expect(half.opacity).toBeGreaterThan(0.9);
    expect(half.y).toBeGreaterThan(0);
  });
  it('raises the Join button after the last word starts and is over in under two seconds', () => {
    expect(p.joinAt).toBeGreaterThan(p.starts[words.length - 1]);
    expect(p.end).toBeGreaterThanOrEqual(p.starts[words.length - 1] + INTRO.rise);
    expect(p.end).toBeLessThan(2000);
  });
  it('handles an empty line', () => {
    expect(plan(0)).toEqual({ starts: [], joinAt: INTRO.start + INTRO.joinAfter, end: INTRO.start + INTRO.rise });
  });
});
