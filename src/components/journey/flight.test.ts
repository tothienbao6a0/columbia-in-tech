import { describe, expect, it } from 'vitest';
import { journey } from '@/data/site';
import { horizon, wayAt } from '../demo3/flight';
import { STILLS, TOTAL, WORDS, altitudeAt, cameraAt, dayAt, dipAt, glide, lineFor, stopAt, wordAt } from './flight';

const desk = { w: 1440, h: 900 }, phone = { w: 390, h: 844 };
const along = (step: number) => Array.from({ length: Math.floor(TOTAL / step) + 1 }, (_, i) => i * step);

describe('the words', () => {
  it('are as many as there are stops to say them', () => expect(WORDS).toHaveLength(journey.length));
  it('are up one at a time, each whole for at least half a screen', () => {
    for (const s of along(0.01)) expect(WORDS.filter((_, i) => wordAt(i, s) > 0).length).toBeLessThanOrEqual(1);
    WORDS.forEach((_, i) => expect(along(0.01).filter((s) => wordAt(i, s) === 1).length).toBeGreaterThan(30));
    expect(wordAt(0, 0)).toBe(1);
    expect(wordAt(WORDS.length - 1, TOTAL)).toBe(1);
  });
  it('have, where nothing may move, a picture each, taken while they are up', () => {
    expect(STILLS).toHaveLength(WORDS.length);
    STILLS.forEach((s, i) => {
      expect(wordAt(i, s)).toBe(1);
      expect(stopAt(s)).toBe(i);
    });
  });
});

describe('the flight', () => {
  it('never parks: every tenth of a screen takes us on, by ground or by height', () => {
    for (const s of along(0.1).slice(1)) {
      const a = cameraAt(s - 0.1, desk), b = cameraAt(s, desk);
      expect(b.z).toBeGreaterThan(a.z);
      expect(Math.hypot(b.z - a.z, b.y - a.y)).toBeGreaterThan(0.3);
    }
  });
  it('never jumps: nothing about the camera changes by more than a little in a hundredth of a screen', () => {
    for (const view of [desk, phone]) for (const s of along(0.01).slice(1)) {
      const a = cameraAt(s - 0.01, view), b = cameraAt(s, view);
      expect(b.z - a.z).toBeLessThan(0.5);
      expect(Math.abs(b.y - a.y)).toBeLessThan(0.12);
      expect(Math.abs(b.pitch - a.pitch)).toBeLessThan(0.02);
      expect(Math.abs(b.roll - a.roll)).toBeLessThan(0.02);
      expect(Math.abs(b.sun.bearing - a.sun.bearing)).toBeLessThan(0.03);
    }
  });
  it('is on demo 3\'s own way at every time of day, and starts before it and ends after it', () => {
    expect(dayAt(0)).toBeLessThan(-1.5);
    expect(dayAt(TOTAL)).toBe(9);
    for (const s of along(0.25)) expect(cameraAt(s, desk).z).toBeCloseTo(wayAt(dayAt(s)), 9);
  });
  it('goes up only after the bridge, from where demo 3 flies to the top of the air, and the horizon sinks with it', () => {
    expect(altitudeAt(0)).toBeCloseTo(2.2);
    expect(altitudeAt(7)).toBeCloseTo(2.2);
    expect(altitudeAt(9)).toBeCloseTo(55);
    expect(dipAt(0)).toBe(0);
    expect(dipAt(420)).toBeGreaterThan(0.33);
    expect(cameraAt(TOTAL, desk).pitch).toBeLessThan(cameraAt(4, desk).pitch);
  });
  it('keeps the horizon under the words', () => {
    const lines = WORDS.map(() => 0.8);
    STILLS.slice(0, 4).forEach((s) => expect(horizon(cameraAt(s, desk, { lines }))).toBeGreaterThan(0.74));
    expect(lineFor(300, 900)).toBeCloseTo(0.5);
    expect(lineFor(5000, 900)).toBe(0.86);
  });
});

it('glides through its points without turning back or overshooting', () => {
  const points = [[0, 0], [1, 1], [2, 1.1], [3, 5]] as const;
  for (const [x, y] of points) expect(glide(x, points)).toBeCloseTo(y);
  for (let x = 0.01; x <= 3; x += 0.01) expect(glide(x, points)).toBeGreaterThanOrEqual(glide(x - 0.01, points));
  expect(glide(-1, points)).toBe(0);
  expect(glide(9, points)).toBe(5);
});
