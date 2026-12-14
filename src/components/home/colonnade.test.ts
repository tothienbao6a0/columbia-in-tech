import { describe, expect, it } from 'vitest';
import { approach, exitTarget, falloff, lightLevels, sweepPosition } from './colonnade';

describe('falloff', () => {
  it('is 1 under the light and 0 at the radius', () => {
    expect(falloff(0, 100)).toBe(1);
    expect(falloff(100, 100)).toBe(0);
    expect(falloff(-250, 100)).toBe(0);
    expect(falloff(50, 100)).toBeCloseTo(0.5);
  });

  it('is symmetric and safe with a zero radius', () => {
    expect(falloff(30, 100)).toBe(falloff(-30, 100));
    expect(falloff(0, 0)).toBe(0);
  });
});

describe('lightLevels', () => {
  it('lights only columns within the radius', () => {
    expect(lightLevels([0, 100, 200, 300], 100, 100)).toEqual([0, 1, 0, 0]);
  });
});

describe('sweepPosition', () => {
  it('starts and ends fully outside the colonnade', () => {
    expect(sweepPosition(0, 1000, 120)).toBe(-120);
    expect(sweepPosition(1, 1000, 120)).toBe(1120);
    expect(sweepPosition(0.5, 1000, 120)).toBe(500);
    expect(sweepPosition(9, 1000, 120)).toBe(1120);
  });
});

describe('approach', () => {
  it('moves part of the way and snaps when close', () => {
    expect(approach(0, 100, 0.25)).toBe(25);
    expect(approach(99.8, 100, 0.25)).toBe(100);
  });
});

describe('exitTarget', () => {
  it('leaves through the edge nearer the light', () => {
    expect(exitTarget(100, 1000, 120)).toBe(-240);
    expect(exitTarget(900, 1000, 120)).toBe(1240);
  });

  it('keeps a light that just finished the sweep on the right', () => {
    // End of the intro sweep sits at width + radius; leaving must not drag it back across.
    expect(exitTarget(sweepPosition(1, 1000, 120), 1000, 120)).toBe(1240);
  });
});
