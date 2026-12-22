import { describe, expect, it } from 'vitest';
import { FEEL, RULES, arc, createGame, resumeRounds, stepGame } from './game';
import { R, type Vec3 } from './world';

/** Lat/lon (degrees) to a unit vector: y north, lon 0 at +z, east +x. */
const latLonToVec3 = (lat: number, lon: number): [number, number, number] => {
  const la = (lat * Math.PI) / 180, lo = (lon * Math.PI) / 180;
  return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)];
};

const hub = latLonToVec3(40.81, -73.96);
const letters = [latLonToVec3(37.77, -122.42), latLonToVec3(42.36, -71.06)];
const north = latLonToVec3(90, 0);

describe('letters game', () => {
  it('lopes along the surface, on the sphere, no faster than its walk, and counts the metres', () => {
    const s = createGame(hub, north, 2);
    for (let i = 0; i < 120; i++) stepGame(s, 1 / 60, letters, hub);
    const start = [...s.pos] as Vec3, from = s.travel;
    for (let i = 0; i < 60; i++) stepGame(s, 1 / 60, letters, hub);
    expect(Math.hypot(...s.pos)).toBeCloseTo(1);
    expect(arc(start, s.pos)).toBeLessThanOrEqual(RULES.walk + 1e-9);
    expect(arc(start, s.pos)).toBeGreaterThan(RULES.walk * 0.5);
    expect(s.travel - from).toBeGreaterThanOrEqual(arc(start, s.pos) * R - 1e-6);
    expect(Math.abs(s.heading[0] * s.pos[0] + s.heading[1] * s.pos[1] + s.heading[2] * s.pos[2])).toBeLessThan(1e-9);
  });

  it('does not walk into blocked ground', () => {
    const s = createGame(hub, north, 2);
    const start = [...s.pos];
    for (let i = 0; i < 30; i++) stepGame(s, 1 / 60, letters, hub, () => true);
    expect(s.pos).toEqual(start);
    expect(s.moving).toBe(0);
  });

  it('takes the lion over at the speed it was going, with nothing remembered of its old way', () => {
    const s = createGame(hub, north, 2);
    for (let i = 0; i < 60; i++) stepGame(s, 1 / 60, letters, hub);
    s.nav!.path = [{ s: 0, offset: 0 }];
    resumeRounds(s, 3); // it was sprinting: faster than the rounds ever go
    expect(s.nav!.vel).toBe(1);
    expect(s.nav!.path).toBeNull();
    stepGame(s, 1 / 60, letters, hub);
    expect(s.moving).toBeGreaterThan(0.9);
  });

  it('picks up a letter on reaching its city and delivers it home', () => {
    const s = createGame(letters[1], north, 2);
    stepGame(s, 0.01, letters, hub);
    expect(s.carrying).toBe(1);
    s.pos = [...hub];
    stepGame(s, 0.01, letters, hub);
    expect(s.carrying).toBe(-1);
    expect(s.delivered[1]).toBe(true);
    expect(s.justDelivered).toBe(1);
    expect(s.celebrate).toBe(0);
    stepGame(s, 0.25, letters, hub);
    expect(s.celebrate).toBeCloseTo(0.25);
  });

  it('autopilot finishes a whole round on its own, then starts over after the encore', () => {
    const s = createGame(hub, north, 2);
    let delivered = 0;
    for (let i = 0; i < 60 * 900 && delivered < 2; i++) {
      stepGame(s, 1 / 60, letters, hub);
      if (s.justDelivered >= 0) delivered++;
    }
    expect(delivered).toBe(2);
    expect(s.finishedFor).toBeGreaterThanOrEqual(0);
    // Step until the encore ends; at that moment the round is fresh.
    for (let i = 0; i < 60 * (RULES.encore + 1) && s.finishedFor >= 0; i++) stepGame(s, 1 / 60, letters, hub);
    expect(s.finishedFor).toBe(-1);
    expect(s.delivered.every((d) => !d)).toBe(true);
  });

  it('autopilot eases in from rest and never jerks its turning', () => {
    const s = createGame(hub, latLonToVec3(-90, 0), 2); // facing away from both letters
    const rates: number[] = [];
    let speeds = 0;
    for (let i = 0; i < 60 * 3; i++) {
      stepGame(s, 1 / 60, letters, hub);
      rates.push(s.nav!.turnRate);
      if (i === 11) speeds = s.speed01!;
    }
    expect(speeds).toBeLessThan(0.4); // 0.2 s in: still getting going
    for (let i = 1; i < rates.length; i++) expect(Math.abs(rates[i] - rates[i - 1])).toBeLessThanOrEqual(FEEL.turnAccel / 60 + 1e-9);
    expect(Math.max(...rates.map(Math.abs))).toBeGreaterThan(1); // but it did turn round
  });

  it('pauses a beat at a pickup, then sets off with it, and says where it is headed', () => {
    const s = createGame(latLonToVec3(42.36, -66), latLonToVec3(42.36, -160), 2);
    let picked = -1;
    for (let i = 0; i < 60 * 30 && picked < 0; i++) {
      stepGame(s, 1 / 60, letters, hub);
      if (s.carrying >= 0) picked = i;
    }
    expect(picked).toBeGreaterThanOrEqual(0);
    expect(s.target).toEqual(letters[1]); // headed for the letter on the step it got it...
    stepGame(s, 1 / 60, letters, hub);
    expect(s.target).toEqual(hub); // ...and home from the next
    let stood = 0;
    for (let i = 0; i < 72; i++) {
      stepGame(s, 1 / 60, letters, hub);
      expect(s.carrying).toBe(1);
      if (s.moving < 0.01) stood++;
    }
    // It glides to a stop, stands for the pause, then eases off again.
    expect(stood / 60).toBeGreaterThan(FEEL.pickupPause * 0.5);
    expect(stood / 60).toBeLessThan(FEEL.pickupPause + 0.3);
    expect(s.moving).toBeGreaterThan(0);
  });
});
