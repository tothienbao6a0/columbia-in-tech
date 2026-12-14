import { describe, expect, it } from 'vitest';
import { ALIGN, INTRO, ROW_OFFSET, SNAP, findWord, plan, rowShift, wordFrame } from './intro';

const words = "Where Columbia’s sharpest minds in tech converge to define what’s next.".split(' ');
const pivot = findWord(words, 'converge');
const p = plan(words.length, pivot);
const snapped = SNAP[SNAP.length - 1][0];
const aligned = ALIGN[ALIGN.length - 1][0];

describe('intro storyboard', () => {
  it('finds the verb and cuts every word in, whole, in order, with a beat before the verb', () => {
    expect(pivot).toBe(6);
    for (let i = 1; i < words.length; i++) expect(p.starts[i]).toBeGreaterThan(p.starts[i - 1]);
    expect(p.starts[pivot] - p.starts[pivot - 1]).toBe(INTRO.pivotGap);
    expect(wordFrame(p.starts[3] - 1, 3, 0, p).visible).toBe(false);
    expect(wordFrame(p.starts[3], 3, 0, p).visible).toBe(true);
  });
  it('snaps each word together from strips in hard steps: no in-between values', () => {
    const start = p.starts[2];
    const offsets = new Set<string>();
    for (let dt = 0; dt < snapped; dt += 5) offsets.add(JSON.stringify(wordFrame(start + dt, 2, 0, p).strips));
    expect(offsets.size).toBe(SNAP.length - 1); // exactly the stepped poses, nothing eased between
    expect(wordFrame(start, 2, 0, p).strips).toEqual(SNAP[0].slice(1));
    expect(wordFrame(start + snapped, 2, 0, p).strips).toBeNull(); // whole
  });
  it('tears the rows apart until the verb locks, then slams them into alignment in hard steps', () => {
    expect(rowShift(p.alignAt - 1, 0, p)).toBe(-ROW_OFFSET);
    expect(rowShift(p.alignAt - 1, 1, p)).toBe(ROW_OFFSET); // alternate rows go opposite ways
    expect(rowShift(p.alignAt + 60, 0, p)).toBeCloseTo(-ROW_OFFSET * ALIGN[1][1], 9); // the overshoot
    for (const row of [0, 1, 2]) expect(rowShift(p.alignAt + aligned, row, p)).toBe(0);
    expect(p.alignAt).toBeGreaterThan(p.starts[pivot] + snapped); // the verb is whole first
  });
  it('cuts the words after the verb in only once the rows are aligned', () => {
    for (let i = pivot + 1; i < words.length; i++) {
      expect(p.starts[i]).toBeGreaterThan(p.alignAt + aligned);
      expect(wordFrame(p.starts[i] + snapped, i, 2, p)).toEqual({ visible: true, strips: null, x: 0 });
    }
  });
  it('is deterministic, raises the Join button last, and is over in under three seconds', () => {
    expect(wordFrame(777, 3, 1, p)).toEqual(wordFrame(777, 3, 1, p));
    expect(p.joinAt).toBeGreaterThan(p.starts[words.length - 1]);
    expect(p.end).toBeLessThan(3000);
  });
  it('without the verb, the rows start aligned', () => {
    const q = plan(4, -1);
    expect(q.starts).toHaveLength(4);
    expect(rowShift(300, 0, q)).toBe(0);
  });
});
