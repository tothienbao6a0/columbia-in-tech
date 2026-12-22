import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildWorld, HUB, LANDMARKS } from './layout';
import type { Part } from './kit';
import type { PlacedPart, PropFrame } from './render';
import { buildTerrain } from './terrain';
import { R, onLoop, type Vec3 } from './world';

const at = (s: number, offset: number) => onLoop(s, offset);
const frameAt = (s: number, offset: number): PropFrame => {
  const f = at(s, offset);
  return { origin: f.dir.map((v) => v * R) as Vec3, x: f.forward, y: f.up, z: f.right };
};
const box = (size: [number, number, number], tone: Part['tone'] = 'granite', y = 0): Part => ({ shape: 'box', at: [0, y, 0], size, tone });

describe('terrain', () => {
  it('stands a box on the planet with its real top, and nothing beside it', () => {
    const t = buildTerrain(THREE, [{ frame: frameAt(40, 30), part: box([4, 3, 4]) }]);
    const on = t.spansAt(at(40, 30).dir);
    expect(on).toHaveLength(1);
    expect(on[0].top).toBeCloseTo(3, 1);
    expect(on[0].bottom).toBeCloseTo(0, 1);
    expect(t.spansAt(at(40, 34).dir)).toHaveLength(0);
    expect(t.spansAt(at(40, 32.1).dir, 0.3)).toHaveLength(1); // a wall reaches a little past its face
  });
  it('knows an arch overhead from a wall', () => {
    const t = buildTerrain(THREE, [{ frame: frameAt(10, 20), part: box([4, 0.6, 4], 'granite', 3) }]);
    const [s] = t.spansAt(at(10, 20).dir);
    expect(s.bottom).toBeCloseTo(3, 1);
    expect(s.top).toBeCloseTo(3.6, 1);
  });
  it('lets the lion through foliage and past thin poles', () => {
    const placed: PlacedPart[] = [
      { frame: frameAt(60, 25), part: box([3, 3, 3], 'leaf') },
      { frame: frameAt(60, 25), part: box([0.15, 4, 0.15], 'iron') },
    ];
    expect(buildTerrain(THREE, placed).count).toBe(0);
  });
  it('finds open ground at home and the Flatiron standing behind it', () => {
    const t = buildTerrain(THREE, buildWorld());
    const top = (offset: number) => Math.max(0, ...t.spansAt(at(HUB.s, offset).dir).map((s) => s.top));
    // The lion's goal, on the paved crossing, is low enough to walk onto; the building past the avenue is tall.
    expect(top(HUB.offset)).toBeLessThan(1.5);
    expect(top(LANDMARKS.flatiron.offset)).toBeGreaterThan(15);
  }, 30_000);
});
