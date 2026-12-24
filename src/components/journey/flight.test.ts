import { describe, expect, it } from 'vitest';
import { journey } from '@/data/site';
import { R } from '../walk/world';
import { CAMPUS, REST, SHIP, TOTAL, WORDS, axes, inSite, lensFor, looking, poseAt, shiftFor, spaceAt, stopAt, toneAt, wordAt } from './flight';

const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => (i / n) * TOTAL);
const dot = (a: readonly number[], b: readonly number[]) => a.reduce((sum, v, i) => sum + v * b[i]!, 0);

describe('the words', () => {
  it('has a time for every stop, the first up at the start and the last at the end', () => {
    expect(WORDS).toHaveLength(journey.length);
    expect(REST).toHaveLength(journey.length);
    expect(wordAt(0, 0)).toBe(1);
    expect(wordAt(journey.length - 1, TOTAL)).toBe(1);
  });
  it('never shows two at once, and shows each in full where its picture is taken', () => {
    for (const s of steps(2000)) expect(WORDS.filter((_, i) => wordAt(i, s) > 0).length).toBeLessThan(2);
    REST.forEach((s, i) => expect([wordAt(i, s), stopAt(s)]).toEqual([1, i]));
  });
  it('is on its own picture whenever a stop can be read', () => {
    for (const s of steps(800)) WORDS.forEach((_, i) => wordAt(i, s) > 0 && expect(stopAt(s)).toBe(i));
  });
  it('turns the words light only once the sky is dark', () => {
    expect([toneAt(0), toneAt(7), toneAt(TOTAL)]).toEqual(['dark', 'dark', 'light']);
    expect(spaceAt(WORDS[3]![1])).toBe(0);
    expect(spaceAt(WORDS[4]![0])).toBe(1);
  });
});

describe('the flight', () => {
  it('never jumps, and never cuts from one look to another', () => {
    const n = 4000;
    let before = poseAt(0);
    for (const s of steps(n).slice(1)) {
      const now = poseAt(s), moved = Math.hypot(...now.eye.map((v, i) => v - before.eye[i]!));
      expect(moved / (before.alt + 20)).toBeLessThan(0.02);
      expect(Math.acos(Math.min(1, Math.abs(dot(now.turn, before.turn)))) * 2).toBeLessThan(0.012);
      before = now;
    }
  });
  it('stays over the ground, and over the campus', () => {
    for (const s of steps(1000)) {
      const { eye, alt } = poseAt(s);
      expect(alt).toBeGreaterThan(4);
      const d = eye.map((v, i) => v - CAMPUS.origin[i]!) as [number, number, number], z = dot(d, CAMPUS.z) / CAMPUS.scale, y = dot(d, CAMPUS.y) / CAMPUS.scale, x = dot(d, CAMPUS.x) / CAMPUS.scale;
      if (z > -10 && z < 60 && Math.abs(x) < 60) expect(y).toBeGreaterThan(52); // clear of the dome
    }
  });
  it('keeps its head up but for the turn at the top', () => {
    for (const s of steps(1000)) {
      const { eye, turn, alt } = poseAt(s);
      if (alt < 60) expect(dot(axes(turn).up, eye) / Math.hypot(...eye)).toBeGreaterThan(0.5);
    }
  });
  it('ends with the ship ahead, clear of the planet', () => {
    const { eye, turn } = poseAt(TOTAL), { to } = axes(turn);
    const d = SHIP.origin.map((v, i) => v - eye[i]!);
    expect(dot(d, to) / Math.hypot(...d)).toBeGreaterThan(0.99);
    for (const x of [-24, 0, 24]) expect(Math.hypot(...inSite(SHIP, x, -9, 0))).toBeGreaterThan(R + 12);
  });
});

it('turns to look where it is told', () => {
  for (const to of [[1, 0, 0], [0, 0, 1], [-0.6, 0.64, 0.48], [0, 0.8, -0.6]] as const) {
    const a = axes(looking([...to], [0, 1, 0]));
    to.forEach((v, i) => expect(a.to[i]).toBeCloseTo(v));
    expect(a.up[1]).toBeGreaterThan(0);
    expect(Math.abs(a.right[1]!)).toBeLessThan(1e-9);
  }
});

it('opens the lens on a tall window, and leaves the words their side of a wide one', () => {
  expect(lensFor(1.6)).toBe(40);
  expect(lensFor(0.46)).toBeGreaterThan(60);
  expect(shiftFor(1.6)[0]).toBeCloseTo(0.17);
  expect(shiftFor(0.46)[0]).toBe(0);
});
