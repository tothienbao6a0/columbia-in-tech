import { describe, expect, it } from 'vitest';
import { INTRO, findWord, plan, registration, wordFrame } from './intro';

const words = "Where Columbia’s sharpest minds in tech converge to define what’s next.".split(' ');
const pivot = findWord(words, 'converge');
const p = plan(words.length, pivot);

describe('intro storyboard', () => {
  it('finds the verb and times every word in order, with a breath before the verb', () => {
    expect(pivot).toBe(6);
    for (let i = 1; i < words.length; i++) expect(p.starts[i]).toBeGreaterThan(p.starts[i - 1]);
    expect(p.starts[pivot] - p.starts[pivot - 1]).toBe(INTRO.pivotGap);
  });
  it('brings the words before the verb in whole, one at a time, out of register, and keeps them so', () => {
    expect(wordFrame(p.starts[2] - 1, 2, p).opacity).toBe(0);
    for (let i = 0; i < pivot; i++) {
      const settled = wordFrame(p.starts[pivot] - 1, i, p); // after its own burst, before the verb
      expect(settled.opacity).toBe(1);
      expect(settled.ghost).toBeGreaterThan(0.9);
      expect(settled.redX).toBeLessThan(-0.1); // red plate one way, cyan the other
      expect(settled.cyanX).toBeGreaterThan(0.1);
    }
  });
  it('registers every plate of every word together when the verb arrives, and closes the line up', () => {
    const mid = (p.registerFrom + p.registered) / 2;
    expect(wordFrame(mid, 0, p).ghost).toBeGreaterThan(0);
    expect(Math.abs(wordFrame(mid, 0, p).x)).toBeLessThan(Math.abs(wordFrame(p.registerFrom, 0, p).x));
    for (let i = 0; i <= pivot; i++) {
      const done = wordFrame(p.registered + INTRO.snap, i, p);
      expect(done.ghost).toBe(0);
      expect(done.redX).toBe(0);
      expect(done.cyanX).toBe(0);
      expect(done.x).toBe(0);
      expect(done.dx).toBe(0);
      expect(done.opacity).toBe(1);
    }
    expect(registration(p.registered, p)).toBe(1);
  });
  it('lands the words after the verb clean, and only once the line has converged', () => {
    for (let i = pivot + 1; i < words.length; i++) {
      expect(p.starts[i]).toBeGreaterThan(p.registered);
      const f = wordFrame(p.starts[i] + 60, i, p);
      expect(f.ghost).toBe(0);
      expect(f.opacity).toBeGreaterThan(0);
      expect(wordFrame(p.starts[i] + INTRO.rise, i, p).dy).toBeCloseTo(0, 9);
    }
  });
  it('is deterministic, raises the Join button last, and is over in under three seconds', () => {
    expect(wordFrame(777, 3, p)).toEqual(wordFrame(777, 3, p));
    expect(p.joinAt).toBeGreaterThan(p.starts[words.length - 1]);
    expect(p.end).toBeLessThan(3000);
  });
  it('without the verb, simply lands the line clean', () => {
    const q = plan(4, -1);
    expect(q.starts).toHaveLength(4);
    expect(wordFrame(q.starts[0] + 50, 0, q).ghost).toBe(0);
  });
});
