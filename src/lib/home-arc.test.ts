import { describe, expect, it } from 'vitest';
import {
  approach,
  arcDefaults,
  ENTRANCE_MIN_SCALE,
  entranceRank,
  spreadU,
  arcHeight,
  arcTile,
  parallax,
  pointerToUnit,
  poseTransform,
  slotProgress,
  smoothstep,
  wrap,
} from './home-arc';

const N = 11;

describe('wrap', () => {
  it('wraps negatives and overflows into [0, m)', () => {
    expect(wrap(1.25, 1)).toBeCloseTo(0.25);
    expect(wrap(-0.25, 1)).toBeCloseTo(0.75);
    expect(wrap(0, 1)).toBe(0);
  });
});

describe('smoothstep', () => {
  it('clamps and eases between edges', () => {
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 2)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5);
    expect(smoothstep(0, 1, 0.25)).toBeLessThan(0.25);
  });
});

describe('slotProgress', () => {
  it('spreads tiles evenly at t = 0, never on an end', () => {
    const us = Array.from({ length: N }, (_, i) => slotProgress(i, N, 0, 1));
    expect(us[0]).toBeCloseTo(0.5 / N);
    expect(us[N - 1]).toBeCloseTo(1 - 0.5 / N);
    for (let i = 1; i < N; i++) expect(us[i]! - us[i - 1]!).toBeCloseTo(1 / N);
  });

  it('loops: after n slots every tile is back where it started', () => {
    const speed = arcDefaults.speed;
    const period = N / speed;
    for (let i = 0; i < N; i++) {
      expect(slotProgress(i, N, period, speed)).toBeCloseTo(slotProgress(i, N, 0, speed));
    }
  });

  it('moves one slot per 1/speed seconds', () => {
    expect(slotProgress(3, N, 1 / arcDefaults.speed, arcDefaults.speed)).toBeCloseTo(
      slotProgress(4, N, 0, arcDefaults.speed),
    );
  });
});

describe('arcTile', () => {
  const still = Array.from({ length: N }, (_, i) => arcTile(i, N, 0));

  it('is symmetric about the centre line in the first frame', () => {
    for (let i = 0; i < N; i++) {
      const a = still[i]!;
      const b = still[N - 1 - i]!;
      expect(a.x).toBeCloseTo(-b.x);
      expect(a.y).toBeCloseTo(b.y);
      expect(a.rotate).toBeCloseTo(-b.rotate);
      expect(a.opacity).toBeCloseTo(b.opacity);
    }
  });

  it('puts the middle tile at the apex: centred, upright, full size, on top', () => {
    const mid = still[5]!;
    expect(mid.x).toBeCloseTo(0);
    expect(mid.y).toBeCloseTo(arcDefaults.tile / 2);
    expect(mid.rotate).toBeCloseTo(0);
    expect(mid.scale).toBeCloseTo(1);
    expect(mid.opacity).toBe(1);
    expect(Math.max(...still.map((p) => p.z))).toBe(mid.z);
  });

  it('runs left to right, falling away from the apex', () => {
    for (let i = 1; i < N; i++) expect(still[i]!.x).toBeGreaterThan(still[i - 1]!.x);
    for (let i = 1; i <= 5; i++) expect(still[i]!.y).toBeLessThan(still[i - 1]!.y);
  });

  it('ghosts the end tiles and shows the rest fully', () => {
    expect(still[0]!.opacity).toBeGreaterThan(0);
    expect(still[0]!.opacity).toBeLessThan(0.6);
    for (let i = 2; i < N - 2; i++) expect(still[i]!.opacity).toBe(1);
  });

  it('is invisible exactly where a tile wraps, so the jump never shows', () => {
    // Tile 0 reaches u = 1 (and wraps to 0) at this time.
    const t = (N - 0.5) / arcDefaults.speed;
    expect(arcTile(0, N, t - 1e-6).opacity).toBeLessThan(1e-3);
    expect(arcTile(0, N, t + 1e-6).opacity).toBeLessThan(1e-3);
  });

  it('keeps every pose, at any time, inside the box arcHeight describes', () => {
    const h = arcHeight();
    for (let step = 0; step < 200; step++) {
      for (let i = 0; i < N; i++) {
        const p = arcTile(i, N, step * 0.37);
        expect(p.y + (arcDefaults.tile * p.scale) / 2).toBeLessThanOrEqual(h);
        expect(Math.abs(p.x)).toBeLessThan(0.5);
        expect(p.scale).toBeGreaterThanOrEqual(arcDefaults.minScale);
        expect(p.scale).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('poseTransform', () => {
  it('writes container-width units with rounded numbers', () => {
    expect(poseTransform({ x: 0.123456, y: 0.05, rotate: -12.3456, scale: 0.91234 })).toBe(
      'translate3d(12.346cqw, 5cqw, 0) rotate(-12.35deg) scale(0.912)',
    );
  });
});

describe('pointer parallax', () => {
  const rect = { left: 100, top: 50, width: 400, height: 200 };

  it('maps the rect to [-1, 1] and clamps outside it', () => {
    expect(pointerToUnit(300, 150, rect)).toEqual({ x: 0, y: 0 });
    expect(pointerToUnit(100, 50, rect)).toEqual({ x: -1, y: -1 });
    expect(pointerToUnit(9999, -9999, rect)).toEqual({ x: 1, y: -1 });
  });

  it('is inert for a zero-size rect', () => {
    expect(pointerToUnit(10, 10, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ x: 0, y: 0 });
  });

  it('stays very slight', () => {
    const p = parallax({ x: 1, y: 1 });
    expect(Math.abs(p.x)).toBeLessThanOrEqual(16);
    expect(Math.abs(p.y)).toBeLessThanOrEqual(10);
    expect(Math.abs(p.rotate)).toBeLessThanOrEqual(1.5);
    expect(parallax({ x: 0, y: 0 })).toEqual({ x: 0, y: 0, rotate: 0 });
  });
});

describe('approach', () => {
  it('moves toward the target independent of frame rate', () => {
    const oneStep = approach(0, 1, 1 / 30, 4);
    let twoSteps = approach(0, 1, 1 / 60, 4);
    twoSteps = approach(twoSteps, 1, 1 / 60, 4);
    expect(oneStep).toBeCloseTo(twoSteps);
    expect(approach(0, 1, 0, 4)).toBe(0);
    expect(approach(0, 1, 100, 4)).toBeCloseTo(1);
  });
});

describe('entrance', () => {
  it('folds every tile into the apex at spread 0 and leaves slots alone at 1', () => {
    for (const u of [0, 0.1, 0.5, 0.93]) {
      expect(spreadU(u, 0)).toBe(0.5);
      expect(spreadU(u, 1)).toBeCloseTo(u);
    }
  });

  it('keeps an overshooting spring on the arc', () => {
    expect(spreadU(0.02, 1.2)).toBeGreaterThanOrEqual(0);
    expect(spreadU(0.98, 1.2)).toBeLessThanOrEqual(1);
  });

  it('spread 1 is exactly the resting pose, so the server frame is the final frame', () => {
    for (let i = 0; i < N; i++) expect(arcTile(i, N, 0, arcDefaults, 1)).toEqual(arcTile(i, N, 0));
  });

  it('starts hidden and small at the apex', () => {
    for (let i = 0; i < N; i++) {
      const p = arcTile(i, N, 0, arcDefaults, 0);
      expect(p.opacity).toBe(0);
      expect(p.x).toBeCloseTo(0);
      expect(p.scale).toBeCloseTo(ENTRANCE_MIN_SCALE);
    }
  });

  it('ranks the apex first, then neighbours outward in pairs', () => {
    const ranks = Array.from({ length: N }, (_, i) => entranceRank(i, N));
    expect(ranks).toEqual([5, 4, 3, 2, 1, 0, 1, 2, 3, 4, 5]);
  });
});
