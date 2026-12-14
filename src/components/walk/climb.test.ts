import { describe, expect, it } from 'vitest';
import { BODY, airPhase, createBody, floorOf, stepBody, wallOf } from './climb';

const dt = 1 / 60;

describe('climbing body', () => {
  it('walks up a stair without jumping', () => {
    const b = createBody();
    for (let i = 0; i < 30; i++) stepBody(b, 0.3, null, true, false, dt);
    expect(b.alt).toBeCloseTo(0.3, 2);
    expect(b.airborne).toBe(false);
  });
  it('reads stairs as floor and a façade as a wall, and walks under an arch', () => {
    const spans = [{ bottom: 0, top: 0.3 }, { bottom: 0, top: 12 }];
    expect(floorOf(spans, 0)).toBeCloseTo(0.3);
    expect(wallOf(spans, 0)).toBe(12);
    expect(wallOf([{ bottom: 3, top: 3.6 }], 0)).toBeNull();
  });
  it('climbs a wall it is pushed into, all the way over the top, and only while pushed', () => {
    const b = createBody();
    for (let i = 0; i < 60; i++) stepBody(b, 0, 8, true, false, dt);
    expect(b.alt).toBeGreaterThan(3);
    const held = b.alt;
    stepBody(b, 0, 8, false, false, dt); // let go: it falls
    expect(b.alt).toBeLessThan(held);
    // As the host does: the wall stops being one once its top is within a step, and the next step lands on the roof.
    const c = createBody();
    for (let i = 0; i < 400; i++) {
      const wall = wallOf([{ bottom: 0, top: 8 }], c.alt);
      stepBody(c, wall === null ? 8 : 0, wall, true, false, dt);
    }
    expect(c.alt).toBeCloseTo(8, 5);
  });
  it('falls off a roof and lands on the ground below', () => {
    const b = createBody();
    b.alt = 10;
    for (let i = 0; i < 240; i++) stepBody(b, 0, null, false, false, dt);
    expect(b.alt).toBe(0);
    expect(b.airborne).toBe(false);
  });
  it('jumps as high as BODY.jump and comes back down', () => {
    const b = createBody();
    let peak = 0;
    stepBody(b, 0, null, false, true, dt);
    for (let i = 0; i < 200; i++) {
      stepBody(b, 0, null, false, false, dt);
      peak = Math.max(peak, b.alt);
      if (b.airborne) expect(airPhase(b)).toBeGreaterThanOrEqual(0.15);
    }
    expect(peak).toBeGreaterThan(BODY.jump * 0.95);
    expect(peak).toBeLessThan(BODY.jump * 1.05);
    expect(b.alt).toBe(0);
    expect(airPhase(b)).toBe(-1);
  });
  it('lands a jump on a roof it clears', () => {
    const b = createBody();
    stepBody(b, 0, null, false, true, dt);
    let over = false; // once the paws are above the roof, the roof is underneath
    for (let i = 0; i < 200; i++) {
      over ||= b.alt > 2.2;
      stepBody(b, over ? 2 : 0, null, false, false, dt);
    }
    expect(b.alt).toBeCloseTo(2, 5);
  });
});

describe('climbing in the real world', () => {
  it('walks up to Low Library and climbs it', async () => {
    const THREE = await import('three');
    const { buildWorld } = await import('./layout');
    const { buildTerrain } = await import('./terrain');
    const { createGame, stepGame } = await import('./game');
    const { onLoop } = await import('./world');
    const { stepInWorld, wallAt } = await import('./climb');
    const terrain = buildTerrain(THREE, buildWorld());
    const start = onLoop(0, 0); // mid College Walk, on Low's axis, facing it
    const game = createGame(start.dir, start.right, 0);
    game.idleFor = 0;
    const b = createBody();
    let peak = 0;
    for (let i = 0; i < 60 * 20; i++) {
      stepGame(game, { forward: 1, turn: 0 }, dt, [], start.dir, (p) => wallAt(terrain, p, b.alt));
      stepInWorld(b, terrain, game.pos, game.heading, true, true, false, dt);
      peak = Math.max(peak, b.alt);
    }
    expect(peak).toBeGreaterThan(6); // up the steps and onto (or up) the library
  }, 60_000);
});
