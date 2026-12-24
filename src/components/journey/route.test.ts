import { describe, expect, it } from 'vitest';
import { journey } from '@/data/site';
import { dayAt } from '../demo3/flight';
import { FLIGHT, TOTAL, WORDS, dayOf, placeOf, heldAt, sceneAt, toneAt, wordAt } from './route';

const steps = Array.from({ length: 1201 }, (_, i) => (i / 1200) * TOTAL);

describe('the way there', () => {
  it('has a place for every stop, and shows one at a time', () => {
    expect(WORDS).toHaveLength(journey.length);
    for (const s of steps) expect(WORDS.filter((_, i) => wordAt(i, s) > 0).length).toBeLessThanOrEqual(1);
  });
  it('opens and ends with words, and holds each long enough to read', () => {
    expect(wordAt(0, 0)).toBe(1);
    expect(wordAt(WORDS.length - 1, TOTAL)).toBe(1);
    WORDS.forEach((_, i) => expect(steps.filter((s) => wordAt(i, s) > 0.95).length * (TOTAL / 1200)).toBeGreaterThan(0.4));
  });
  it('never turns back', () => {
    expect(dayOf(0)).toBe(0);
    expect(dayOf(TOTAL)).toBe(7);
    steps.reduce((before, s) => (expect(dayOf(s)).toBeGreaterThanOrEqual(before), dayOf(s)), 0);
  });
  it('finds the place in the flight for a time of day', () => {
    for (const day of [0.5, 1.4, 3, 5.7, 6.9]) expect(dayAt(FLIGHT, placeOf(day))).toBeCloseTo(day, 4);
  });
  it('always has something to show, and only leaves a picture through its cloud', () => {
    for (const s of steps) {
      const { campus, future, flight } = sceneAt(s);
      if (campus.shown < 1 && future.shown < 1) expect(flight).toBe(true);
      if (campus.shown < 1 && campus.shown > 0) expect(campus.cloud).toBeGreaterThan(0.95);
      if (future.shown < 1 && future.shown > 0) expect(future.cloud).toBe(1);
    }
    expect(sceneAt(0).campus).toEqual({ shown: 1, cloud: 0, way: 0 });
    expect(sceneAt(TOTAL).future).toEqual({ shown: 1, cloud: 0, way: 1 });
  });
  it('sets the first words dark on pale stone, the rest white on the sky and in the dark room', () => {
    WORDS.forEach((_, i) => {
      const tones = new Set(steps.filter((s) => wordAt(i, s) > 0).map(toneAt));
      expect([...tones]).toEqual([i === 0 ? 'dark' : 'light']);
    });
  });
  it('never lets a picture leave the edge of the screen bare', () => {
    // Sized about a point 80% of the way down (Journey.module.css): what it gains above covers what it drops.
    for (const layer of ['campus', 'future'] as const) for (let way = 0; way <= 1; way += 0.05) {
      const { scale, down } = heldAt(layer, way);
      expect((scale - 1) * 80).toBeGreaterThanOrEqual(down - 1e-9);
    }
    expect(heldAt('future', 1)).toEqual({ scale: 1, down: 0 });
  });
});
