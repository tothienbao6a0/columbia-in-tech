import { describe, expect, it } from 'vitest';
import { Thrift } from './thrift';

/** A machine that needs `fixed` seconds a frame and `drawn` more at full sharpness, seen at whole screen refreshes. */
const run = (fixed: number, drawn: number, refresh = 1 / 60) => {
  const t = new Thrift();
  for (let i = 0; i < 900; i++) t.feed(Math.max(1, Math.ceil((fixed + drawn * t.level ** 2) / refresh - 1e-6)) * refresh);
  return t.level;
};

describe('Thrift', () => {
  it('leaves a machine that keeps up alone', () => expect(run(0.002, 0.008)).toBe(1));
  it('lowers the resolution until frames are in time', () => {
    const level = run(0.002, 0.02, 1 / 240);
    expect(level).toBeLessThan(1);
    expect(0.002 + 0.02 * level ** 2).toBeLessThan(1 / 48);
  });
  it('stays sharp where less would not be faster', () => expect(run(0.002, 0.004, 1 / 30)).toBe(1));
  it('takes no notice of a hidden tab', () => {
    const t = new Thrift();
    for (let i = 0; i < 200; i++) t.feed(2);
    expect(t.level).toBe(1);
  });
});
