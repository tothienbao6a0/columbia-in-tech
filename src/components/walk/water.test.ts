import { describe, expect, it } from 'vitest';
import { groundShader, overWater } from './ground';
import { PIER, K, R, onLoop, type Vec3 } from './world';
import { RIPPLE, WAKE, WATER, bigSplash, crownAt, pawSplash, printAt, printSize, rippleAt, rippleLife, stepWake, wakeAt, type WakePoint } from './water';

describe('the bay he runs on', () => {
  it('is water past the wall, and not the promenade, the pier or the streets', () => {
    expect(overWater(onLoop(320, 9.5).dir)).toBe(true);
    expect(overWater(onLoop(320, 45).dir)).toBe(true);
    expect(overWater(onLoop(320, 7).dir)).toBe(false);
    expect(overWater(onLoop(((PIER.from + PIER.to) / 2) * K, 20).dir)).toBe(false);
    for (const o of [-40, 0, 30]) expect(overWater(onLoop(60, o).dir)).toBe(false);
  });
  it('leaves the page’s own ground without a word of it', () => {
    const rest = groundShader(['water']), played = groundShader(['water'], true);
    expect(rest.decl + rest.body).not.toMatch(/uPlayed|uRing|NRING|wavelets|rings\(|playedBay/);
    expect(rest.decl).toContain('vec3 bay(');
    expect(played.decl).toContain(`#define NRING ${RIPPLE.room}`);
    expect(played.decl).toContain('playedBay(s, off');
    expect(played.decl).not.toMatch(/undefined|NaN|\$\{/);
  });
});

describe('rings, crowns and drops', () => {
  it('open ever slower and thin away; a bigger one goes further and lasts longer', () => {
    let r = 0, step = Infinity;
    for (let i = 1; i < 20; i++) {
      const now = rippleAt((i / 20) * rippleLife(1), 1);
      expect(now.r).toBeGreaterThan(r);
      expect(now.r - r).toBeLessThan(step + 1e-9);
      if (i > 1) step = now.r - r;
      r = now.r;
    }
    expect(rippleAt(0.5, 3).r).toBeGreaterThan(rippleAt(0.5, 1).r);
    expect(rippleAt(rippleLife(1), 1).strong).toBe(0);
    expect(rippleAt(-1, 1).strong).toBe(0);
  });
  it('are a ring at a walk, a plume at a sprint, a column for a fall', () => {
    const walk = pawSplash(2), sprint = pawSplash(20), fall = bigSplash(1);
    expect(walk.crown).toBe(0);
    expect(sprint.crown).toBeGreaterThan(0.5);
    expect(fall.crown).toBeGreaterThan(2.5 * sprint.crown);
    expect([walk.drops, sprint.drops, fall.drops]).toEqual([walk.drops, sprint.drops, fall.drops].sort((a, b) => a - b));
  });
  it('stand the crown up quickly and let it down slowly', () => {
    expect(crownAt(0).h).toBe(0);
    expect(crownAt(0.3).h).toBeCloseTo(1);
    expect(crownAt(0.6).h).toBeLessThan(1);
    expect(crownAt(1).h).toBe(0);
  });
});

describe('the wake', () => {
  const run = (speed: number, seconds: number, wet = true, w: WakePoint[] = [], room = () => 3) => {
    for (let t = 0, dt = 1 / 60; t < seconds; t += dt) {
      const f = onLoop(320 + speed * t, 40);
      stepWake(w, f.dir, f.right as Vec3, speed, wet, R, room, dt);
    }
    return w;
  };
  it('opens behind a sprint, never for a walk or ashore, and closes up after him', () => {
    expect(run(3, 2)).toHaveLength(0);
    expect(run(18, 2, false)).toHaveLength(0);
    const w = run(18, 3);
    expect(w.length).toBeGreaterThan(20);
    expect(w.length).toBeLessThanOrEqual(WAKE.room);
    for (let i = 1; i < w.length; i++) expect(w[i].age).toBeLessThan(w[i - 1].age);
    run(0, WAKE.life + 0.1, false, w);
    expect(w).toHaveLength(0);
  });
  it('spreads as it ages, thin at both ends, and does not join two runs', () => {
    expect(wakeAt(1, 1).out).toBeGreaterThan(wakeAt(0.2, 1).out);
    expect(wakeAt(0, 1).thick).toBe(0);
    expect(wakeAt(WAKE.life, 1).thick).toBe(0);
    const w = run(18, 0.4), f = onLoop(380, 40);
    stepWake(w, f.dir, f.right as Vec3, 18, true, R, () => 3, 1 / 60);
    expect(w[w.length - 1].first).toBe(true);
  });
});

it('leaves wet prints for a few steps ashore, each smaller, each drying', () => {
  expect(printSize(0)).toBe(0);
  for (let i = 2; i <= WATER.prints; i++) expect(printSize(i)).toBeGreaterThan(printSize(i - 1));
  expect(printAt(1)).toBe(1);
  expect(printAt(6.5)).toBeLessThan(0.5);
  expect(printAt(60)).toBe(0);
});
