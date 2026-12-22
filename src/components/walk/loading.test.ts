import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { box } from './kit';
import { entranceStep, joinTerrains, slices, turn } from './loading';
import { STAGE } from './stage';
import { buildTerrain } from './terrain';
import { onLoop, propFrame } from './world';

describe('the entrance clock', () => {
  const secondsToAppear = (fps: number) => {
    let t = -1, frames = 0;
    while (t < STAGE.appearSeconds) (t = entranceStep(t, 1000 / fps)), frames++;
    return (frames - 1) / fps;
  };

  it('takes the same time however slowly the page draws', () => {
    // To within a frame. On the game's capped step, 2 frames a second took 9 s.
    for (const fps of [60, 10, 2]) expect(Math.abs(secondsToAppear(fps) - STAGE.appearSeconds), `${fps} fps`).toBeLessThanOrEqual(1 / fps + 1e-9);
  });

  it('starts at its first frame, whatever came before it, and survives a long pause', () => {
    expect(entranceStep(-1, 4000)).toBe(0);
    expect(entranceStep(0.1, 60_000)).toBeLessThan(STAGE.appearSeconds);
    expect(entranceStep(0.1, -5)).toBe(0.1);
  });
});

describe('building in slices', () => {
  it('cuts a list without losing any', () => {
    expect(slices([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(slices([], 2)).toEqual([]);
  });

  it('gives the turn back', async () => {
    await expect(turn()).resolves.toBeUndefined();
  });

  it('answers for the whole terrain, as one built at once would', () => {
    const frame = propFrame({ prop: 'x', s: 40, offset: 6 });
    const placed = [box(0, 0, 0, 4, 3, 4, 'brick'), box(0, 3, 0, 2, 2, 2, 'granite'), box(1, 0, 1, 3, 1, 3, 'limestone')].map((part) => ({ frame, part }));
    const whole = buildTerrain(THREE, placed), list = slices(placed, 1).map((s) => buildTerrain(THREE, s));
    const joined = joinTerrains(list);
    expect(joined.count).toBe(whole.count);
    const byTop = (s: readonly { top: number; bottom: number }[]) => s.map((x) => ({ ...x })).sort((a, b) => a.top - b.top);
    for (const [s, offset] of [[40, 6], [41, 7], [44, 6], [60, 0]]) {
      const dir = onLoop(s, offset).dir;
      expect(byTop(joined.spansAt(dir, 0.3))).toEqual(byTop(whole.spansAt(dir, 0.3)));
    }
    expect(joined.spansAt(onLoop(40, 6).dir).length).toBeGreaterThan(0);
  });
});
