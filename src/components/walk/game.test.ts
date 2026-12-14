import { describe, expect, it } from 'vitest';
import { FEEL, RULES, arc, autopilot, createGame, stepGame } from './game';
import type { Vec3 } from './world';

/** Lat/lon (degrees) to a unit vector: y north, lon 0 at +z, east +x. */
const latLonToVec3 = (lat: number, lon: number): [number, number, number] => {
  const la = (lat * Math.PI) / 180, lo = (lon * Math.PI) / 180;
  return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)];
};
const latOf = (p: Vec3) => (Math.asin(p[1]) * 180) / Math.PI;
const lonOf = (p: Vec3) => (Math.atan2(p[0], p[2]) * 180) / Math.PI;

const hub = latLonToVec3(40.81, -73.96);
const letters = [latLonToVec3(37.77, -122.42), latLonToVec3(42.36, -71.06)];
const north = latLonToVec3(90, 0);
const still = { forward: 0, turn: 0 };

describe('sprint', () => {
  const run = (input: { forward: number; turn: number; sprint?: boolean }) => {
    const s = createGame(latLonToVec3(0, 0), latLonToVec3(0, 90), 1);
    s.idleFor = 0; // the player has the lion: no autopilot
    const start = s.pos;
    for (let i = 0; i < 120; i++) stepGame(s, input, 1 / 60, [], hub);
    return arc(start, s.pos);
  };
  it('runs faster with Shift held, by the sprint factor', () => {
    const walk = run({ forward: 1, turn: 0 }), sprint = run({ forward: 1, turn: 0, sprint: true });
    expect(sprint / walk).toBeGreaterThan(RULES.sprint * 0.9);
    expect(sprint / walk).toBeLessThan(RULES.sprint * 1.05);
  });
  it('does not sprint backwards or standing still', () => {
    expect(run({ forward: -1, turn: 0, sprint: true })).toBeCloseTo(run({ forward: -1, turn: 0 }), 9);
    expect(run({ forward: 0, turn: 0, sprint: true })).toBe(0);
  });
});

describe('letters game', () => {
  it('walks along the surface at the walking speed, staying on the sphere', () => {
    const s = createGame(latLonToVec3(0, 0), north, 2);
    for (let i = 0; i < 12; i++) stepGame(s, { forward: 1, turn: 0 }, 1 / 60, letters, hub); // up to speed
    const start = [...s.pos] as Vec3;
    for (let i = 0; i < 60; i++) stepGame(s, { forward: 1, turn: 0 }, 1 / 60, letters, hub);
    expect(Math.hypot(...s.pos)).toBeCloseTo(1);
    expect(arc(start, s.pos)).toBeCloseTo(RULES.walk, 3);
    expect(s.pos[1]).toBeGreaterThan(0); // walked north
    expect(Math.abs(s.heading[0] * s.pos[0] + s.heading[1] * s.pos[1] + s.heading[2] * s.pos[2])).toBeLessThan(1e-9);
  });

  it('turns in place without moving', () => {
    const s = createGame(latLonToVec3(0, 0), north, 2);
    stepGame(s, { forward: 0, turn: 1 }, 0.1, letters, hub);
    expect(s.pos[2]).toBeCloseTo(1);
    expect(s.heading[1]).toBeLessThan(1);
  });

  it('picks up a letter on reaching its city and delivers it at Low Library', () => {
    const s = createGame(letters[1], north, 2);
    stepGame(s, { forward: 0, turn: 0.0001 }, 0.01, letters, hub);
    expect(s.carrying).toBe(1);
    s.pos = [...hub];
    stepGame(s, { forward: 0, turn: 0.0001 }, 0.01, letters, hub);
    expect(s.carrying).toBe(-1);
    expect(s.delivered[1]).toBe(true);
    expect(s.justDelivered).toBe(1);
    expect(s.celebrate).toBe(0);
    stepGame(s, still, 0.25, letters, hub);
    expect(s.celebrate).toBeCloseTo(0.25);
  });

  it('autopilot finishes a whole round on its own, then starts over after the encore', () => {
    const s = createGame(hub, north, 2);
    let delivered = 0;
    for (let i = 0; i < 60 * 900 && delivered < 2; i++) {
      stepGame(s, still, 1 / 60, letters, hub);
      if (s.justDelivered >= 0) delivered++;
    }
    expect(delivered).toBe(2);
    expect(s.finishedFor).toBeGreaterThanOrEqual(0);
    // Step until the encore ends; at that moment the round is fresh.
    for (let i = 0; i < 60 * (RULES.encore + 1) && s.finishedFor >= 0; i++) stepGame(s, still, 1 / 60, letters, hub);
    expect(s.finishedFor).toBe(-1);
    expect(s.delivered.every((d) => !d)).toBe(true);
  });

  it('does not walk into blocked ground', () => {
    const s = createGame(latLonToVec3(0, 0), north, 2);
    const start = [...s.pos];
    stepGame(s, { forward: 1, turn: 0 }, 0.5, letters, hub, () => true);
    expect(s.pos).toEqual(start);
    expect(s.moving).toBe(0);
  });

  it('hands control to the player at once, and back to the autopilot after the idle time', () => {
    const s = createGame(latLonToVec3(0, 0), north, 2);
    stepGame(s, { forward: 1, turn: 0 }, 0.1, letters, hub);
    expect(s.idleFor).toBe(0);
    for (let i = 0; i < 60 * (RULES.idle - 0.5); i++) stepGame(s, still, 1 / 60, letters, hub);
    expect(s.idleFor).toBeLessThan(RULES.idle);
    expect(s.moving).toBe(0); // the player let go; nobody is driving yet
    for (let i = 0; i < 60 * 1.5; i++) stepGame(s, still, 1 / 60, letters, hub);
    expect(s.idleFor).toBeGreaterThanOrEqual(RULES.idle);
    expect(s.moving).toBeGreaterThan(0);
    expect(autopilot(s, letters, hub).forward).toBeGreaterThan(0);
  });

  it('player speed answers at once: moving on the first frame, full speed within a tenth of a second, a short glide on release', () => {
    const s = createGame(latLonToVec3(0, 0), north, 2);
    s.idleFor = 0;
    stepGame(s, { forward: 1, turn: 0 }, 1 / 60, letters, hub);
    expect(s.moving).toBeGreaterThan(0);
    expect(s.speed01).toBeLessThan(1);
    for (let i = 0; i < 5; i++) stepGame(s, { forward: 1, turn: 0 }, 1 / 60, letters, hub);
    expect(s.speed01).toBe(1);
    stepGame(s, still, 1 / 60, letters, hub);
    expect(s.moving).toBeGreaterThan(0); // glides...
    for (let i = 0; i < 12; i++) stepGame(s, still, 1 / 60, letters, hub);
    expect(s.moving).toBe(0); // ...then stops, within 0.2 s
  });

  it('autopilot eases in from rest and never jerks its turning', () => {
    const s = createGame(hub, latLonToVec3(-90, 0), 2); // facing away from both letters
    const rates: number[] = [];
    let speeds = 0;
    for (let i = 0; i < 60 * 3; i++) {
      stepGame(s, still, 1 / 60, letters, hub);
      rates.push(s.nav!.turnRate);
      if (i === 11) speeds = s.speed01!;
    }
    expect(speeds).toBeLessThan(0.4); // 0.2 s in: still getting going
    for (let i = 1; i < rates.length; i++) expect(Math.abs(rates[i] - rates[i - 1])).toBeLessThanOrEqual(FEEL.turnAccel / 60 + 1e-9);
    expect(Math.max(...rates.map(Math.abs))).toBeGreaterThan(1); // but it did turn round
  });

  it('player input overrides the autopilot on the very step it arrives', () => {
    const s = createGame(latLonToVec3(0, 0), north, 2);
    for (let i = 0; i < 60 * 2; i++) stepGame(s, still, 1 / 60, letters, hub);
    expect(s.speed01).toBeGreaterThan(0.2);
    const before = [...s.heading] as Vec3;
    stepGame(s, { forward: 0, turn: -1 }, 1 / 60, letters, hub);
    expect(s.idleFor).toBe(0);
    expect(s.nav!.turnRate).toBe(-RULES.turn); // full turn now, no easing
    expect(arc(before, s.heading)).toBeGreaterThan(0.9 * RULES.turn / 60);
    stepGame(s, { forward: -0.5, turn: 0 }, 1 / 60, letters, hub);
    expect(s.nav!.turnRate).toBe(0); // and stops turning the moment the stick does
  });

  it('slides along a wall instead of stopping dead', () => {
    // A wall along latitude 0.5°; walk at it at 45°, heading north-east.
    const wall = (p: Vec3) => latOf(p) > 0.5;
    const ne = latLonToVec3(45, 90);
    const s = createGame(latLonToVec3(0.45, 0), [ne[0] - 0, ne[1], 0], 2);
    s.idleFor = 0;
    for (let i = 0; i < 60; i++) stepGame(s, { forward: 1, turn: 0 }, 1 / 60, letters, hub, wall);
    expect(latOf(s.pos)).toBeLessThanOrEqual(0.5);
    expect(lonOf(s.pos)).toBeGreaterThan(1); // carried on east along the wall
    expect(s.moving).toBeGreaterThan(0.3);
  });

  it('pauses a beat at a pickup, then sets off with it, and says where it is headed', () => {
    const s = createGame(latLonToVec3(42.36, -66), latLonToVec3(42.36, -160), 2);
    let picked = -1;
    for (let i = 0; i < 60 * 30 && picked < 0; i++) {
      stepGame(s, still, 1 / 60, letters, hub);
      if (s.carrying >= 0) picked = i;
    }
    expect(picked).toBeGreaterThanOrEqual(0);
    expect(s.target).toEqual(letters[1]); // headed for the letter on the step it got it...
    stepGame(s, still, 1 / 60, letters, hub);
    expect(s.target).toEqual(hub); // ...and home from the next
    let stood = 0;
    for (let i = 0; i < 72; i++) {
      stepGame(s, still, 1 / 60, letters, hub);
      expect(s.carrying).toBe(1);
      if (s.moving < 0.01) stood++;
    }
    // It glides to a stop, stands for the pause, then eases off again.
    expect(stood / 60).toBeGreaterThan(FEEL.pickupPause * 0.5);
    expect(stood / 60).toBeLessThan(FEEL.pickupPause + 0.3);
    expect(s.moving).toBeGreaterThan(0);
  });
});
