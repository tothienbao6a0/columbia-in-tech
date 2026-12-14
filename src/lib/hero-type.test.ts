import { describe, expect, it } from 'vitest';
import {
  AXIS_LIMITS,
  MID_INTENSITY,
  REST_EPSILON,
  ambient,
  axesAt,
  axesDefaults,
  axesVars,
  falloff,
  readingPosition,
  splitGlyphs,
  stepSprings,
  sweep,
  sweepDefaults,
  targetIntensity,
} from './hero-type';

describe('axesAt', () => {
  it('maps intensity onto weight and roundness, clamped', () => {
    expect(axesAt(0)).toEqual({ wght: axesDefaults.minWght, rond: axesDefaults.minRond });
    expect(axesAt(1)).toEqual({ wght: axesDefaults.maxWght, rond: axesDefaults.maxRond });
    expect(axesAt(-3)).toEqual(axesAt(0));
    expect(axesAt(7)).toEqual(axesAt(1));
    expect(axesAt(0.5, { minWght: 200, maxWght: 600, minRond: 10, maxRond: 30 })).toEqual({ wght: 400, rond: 20 });
  });

  it('keeps the defaults inside Allo’s axes, with a mid frame between them', () => {
    expect(axesDefaults.minWght).toBeGreaterThanOrEqual(AXIS_LIMITS.wght[0]);
    expect(axesDefaults.maxWght).toBeLessThanOrEqual(AXIS_LIMITS.wght[1]);
    expect(axesDefaults.minRond).toBeGreaterThanOrEqual(AXIS_LIMITS.rond[0]);
    expect(axesDefaults.maxRond).toBeLessThanOrEqual(AXIS_LIMITS.rond[1]);
    const mid = axesAt(MID_INTENSITY).wght;
    expect(mid).toBeGreaterThan(axesDefaults.minWght);
    expect(mid).toBeLessThan(axesDefaults.maxWght);
  });

  it('renders as CSS custom properties', () => {
    expect(axesVars(0)).toEqual({ '--w': String(axesDefaults.minWght), '--r': String(axesDefaults.minRond) });
  });
});

describe('falloff', () => {
  it('is 1 at the cursor, 0 at the radius and beyond, and falls monotonically', () => {
    expect(falloff(0, 0, 2)).toBe(1);
    expect(falloff(2, 0, 2)).toBe(0);
    expect(falloff(5, 0, 2)).toBe(0);
    let prev = 1;
    for (let d = 0.1; d < 2; d += 0.1) {
      const f = falloff(d, 0, 2);
      expect(f).toBeLessThanOrEqual(prev);
      prev = f;
    }
  });

  it('counts vertical distance more than horizontal', () => {
    expect(falloff(0, 1, 2)).toBeLessThan(falloff(1, 0, 2));
  });

  it('is 0 with no radius', () => {
    expect(falloff(0, 0, 0)).toBe(0);
  });
});

describe('sweep', () => {
  it('is silent before it starts and after it ends', () => {
    expect(sweep(0.5, -0.1)).toBe(0);
    expect(sweep(0.5, sweepDefaults.duration + 0.1)).toBe(0);
  });

  it('starts and ends off the sentence', () => {
    expect(sweep(0, 0)).toBeLessThan(0.01);
    expect(sweep(1, sweepDefaults.duration)).toBeLessThan(0.01);
  });

  it('travels in reading order', () => {
    const peakTime = (s: number) => {
      let best = 0;
      let bestT = 0;
      for (let t = 0; t <= sweepDefaults.duration; t += 0.01) {
        const v = sweep(s, t);
        if (v > best) [best, bestT] = [v, t];
      }
      return { best, bestT };
    };
    const a = peakTime(0.1);
    const b = peakTime(0.5);
    const c = peakTime(0.9);
    expect(a.bestT).toBeLessThan(b.bestT);
    expect(b.bestT).toBeLessThan(c.bestT);
    expect(b.best).toBeGreaterThan(0.99);
  });
});

describe('ambient', () => {
  it('stays within [0, amp] and moves through the text over time', () => {
    for (let t = 0; t < 10; t += 0.37) {
      const v = ambient(0.3, t);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(0.7 + 1e-9);
    }
    expect(ambient(0.3, 0)).not.toBeCloseTo(ambient(0.3, 1.5), 3);
  });

  it('rests most glyphs light between crests', () => {
    let light = 0;
    for (let i = 0; i < 100; i++) if (ambient(i / 99, 0) < 0.2) light++;
    expect(light).toBeGreaterThan(50);
  });
});

describe('stepSprings', () => {
  it('settles every glyph on its target', () => {
    const x = new Float32Array([0, 1, 0.4]);
    const v = new Float32Array(3);
    const t = new Float32Array([1, 0, 0.4]);
    let r = 1;
    for (let k = 0; k < 120; k++) r = stepSprings(x, v, t, 1 / 60);
    expect(r).toBeLessThan(REST_EPSILON);
    expect(x[0]).toBeCloseTo(1, 2);
    expect(x[1]).toBeCloseTo(0, 2);
  });

  it('overshoots only a little (liquid, not bouncy)', () => {
    const x = new Float32Array([0]);
    const v = new Float32Array(1);
    const t = new Float32Array([1]);
    let peak = 0;
    for (let k = 0; k < 120; k++) {
      stepSprings(x, v, t, 1 / 60);
      peak = Math.max(peak, x[0]);
    }
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThan(1.05);
  });

  it('gives the same result for one long frame as for several short ones, and ignores a stall', () => {
    const a = { x: new Float32Array([0]), v: new Float32Array(1) };
    const b = { x: new Float32Array([0]), v: new Float32Array(1) };
    const t = new Float32Array([1]);
    stepSprings(a.x, a.v, t, 1 / 20);
    for (let k = 0; k < 3; k++) stepSprings(b.x, b.v, t, 1 / 60);
    expect(a.x[0]).toBeCloseTo(b.x[0], 5);
    const c = { x: new Float32Array([0]), v: new Float32Array(1) };
    stepSprings(c.x, c.v, t, 30);
    expect(Number.isFinite(c.x[0])).toBe(true);
    expect(c.x[0]).toBeLessThan(1.1);
  });

  it('is still when already at rest', () => {
    expect(stepSprings(new Float32Array([0.5]), new Float32Array(1), new Float32Array([0.5]), 1 / 60)).toBe(0);
  });
});

describe('composition', () => {
  it('takes the strongest influence and clamps it', () => {
    expect(targetIntensity(0.2, 0.7, 0.1)).toBe(0.7);
    expect(targetIntensity(0, 0, 0)).toBe(0);
    expect(targetIntensity(2, 0, 0)).toBe(1);
  });

  it('spreads reading positions from 0 to 1', () => {
    expect(readingPosition(0, 10)).toBe(0);
    expect(readingPosition(9, 10)).toBe(1);
    expect(readingPosition(0, 1)).toBe(0);
  });
});

describe('splitGlyphs', () => {
  const sentence = "Where Columbia's minds define what's next.";

  it('keeps words whole and numbers glyphs in reading order', () => {
    const words = splitGlyphs(sentence);
    expect(words.map((w) => w.map((g) => g.char).join(''))).toEqual(sentence.split(' '));
    const flat = words.flat();
    expect(flat.map((g) => g.index)).toEqual(flat.map((_, i) => i));
    expect(flat.length).toBe(sentence.replace(/ /g, '').length);
  });

  it('marks the accent phrase', () => {
    const words = splitGlyphs(sentence, sentence.indexOf("what's"));
    expect(words.at(-2)!.every((g) => g.accent)).toBe(true);
    expect(words.at(-1)!.every((g) => g.accent)).toBe(true);
    expect(words[0].some((g) => g.accent)).toBe(false);
  });

  it('collapses repeated spaces', () => {
    expect(splitGlyphs('a  b').map((w) => w.length)).toEqual([1, 1]);
  });
});
