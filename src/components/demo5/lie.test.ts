import { describe, expect, it } from 'vitest';
import { LIES, MOST, gather, packed } from './lie';
import { eyeFor } from './view';

const SCREENS = [390 / 844, 820 / 1180, 1215 / 1280, 1434 / 1010, 1.6, 16 / 9, 844 / 390];
const every = (each: (folds: ReturnType<typeof gather>, half: [number, number], what: string) => void) => {
  for (const aspect of SCREENS) LIES.forEach((lie, i) => {
    const tall = eyeFor(aspect).tall / 2, half: [number, number] = [tall * aspect, tall];
    each(gather(aspect > 1 ? lie.wide : lie.tall, ...half), half, `sheet ${i} at ${aspect.toFixed(2)}`);
  });
};

describe('how the sheets lie', () => {
  it('begins no fold in view: each comes in from outside the picture', () => every((folds, [w, h], what) => {
    for (const f of folds) expect(Math.abs(f.x) > w || Math.abs(f.y) > h, what).toBe(true);
  }));
  it('has no fold so steep that the cloth would cross itself, and none thinner than its hem', () => every((folds, _, what) => {
    for (const f of folds) {
      expect(f.tall / (f.wide * 1.5), what).toBeLessThan(2.5);
      expect(f.wide, what).toBeGreaterThan(0.0062);
      expect(f.gone, what).toBeGreaterThan(f.sinks + 0.3);
    }
  }));
  it('lies the same way every time, and no two sheets alike', () => {
    const lies = LIES.map((l) => JSON.stringify(gather(l.wide, 0.8, 0.5)));
    expect(LIES.map((l) => JSON.stringify(gather(l.wide, 0.8, 0.5)))).toEqual(lies);
    expect(new Set(lies).size).toBe(LIES.length);
  });
  it('gives the shader twelve numbers for each fold it has room for', () => {
    const folds = gather(LIES[0]!.wide, 0.8, 0.5), out = packed(folds);
    expect(out).toHaveLength(MOST * 12);
    expect([...out.slice(12, 16)]).toEqual([folds[1]!.x, folds[1]!.y, folds[1]!.angle, folds[1]!.bend].map(Math.fround));
    expect(gather([{ ...LIES[0]!.wide[0]!, folds: 40 }], 0.8, 0.5)).toHaveLength(MOST);
  });
});
