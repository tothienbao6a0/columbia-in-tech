import { describe, expect, it } from 'vitest';
import { THROUGH, plan, dayAt, wayAt, wordsAt } from './flight';
import { LANDFALL, bridgeAt, cityAt, cloudAround, rockiesAt, sunlight, thingAt } from './light';

const flight = plan(true, true);
const days = Array.from({ length: 701 }, (_, i) => i / 100);

describe('the light', () => {
  it('reddens as the sun goes down', () => {
    const [high, low] = [sunlight(0.3), sunlight(0.036)];
    expect(low[0] / low[2]).toBeGreaterThan((high[0] / high[2]) * 2);
  });
  it('has New York at the start, the bridge at the end and never both', () => {
    expect(thingAt(0)).toBe(2);
    expect(thingAt(7)).toBe(1);
    expect(cityAt(1.75, 1.6).shown).toBe(0);
  });
  it('changes the mountains for the bridge only once the mountains have gone behind the bank of cloud', () => {
    const first = days.find((d) => thingAt(d) === 1)!;
    expect(thingAt(first - 0.02)).toBe(3);
    for (const d of [first - 0.01, first]) {
      expect(rockiesAt(d, false)).toBe(0);
      expect(cloudAround(d, 1, false).walls).toBe(1);
    }
    expect(bridgeAt(7, 1.6, false)).toMatchObject({ ahead: 8.8, shown: 1 });
  });
  it('fades one into the other for reduced motion, which has no cloud to hide them', () => {
    expect(cloudAround(5.46, 1, true)).toEqual({ swell: 0, white: 0, walls: 0 });
    expect(rockiesAt(5.46, true)).toBe(0);
    expect(bridgeAt(5.47, 1.6, true).shown).toBe(0);
  });
  it('never closes over us again once we are up, so no screen is empty', () => {
    for (const d of days) expect(cloudAround(d, 1, false)).toMatchObject({ swell: 0, white: 0 });
  });
  it('has us out of the city before the names, and out of the cloud before the last words', () => {
    for (let s = 0; s < flight.total; s += 0.005) {
      const words = wordsAt(flight, s), day = dayAt(flight, s);
      if (words.people > 0.5) expect(cityAt(day, 1.6).ahead).toBeLessThan(-6);
      if (words.end > 0) expect(cloudAround(day, 1, false).walls).toBeLessThan(0.05);
    }
  });
  it('passes the Rockies on the way, and has not run out of them when the cloud closes', () => {
    expect(wayAt(THROUGH)).toBeGreaterThan(LANDFALL);
    expect(wayAt(THROUGH)).toBeLessThan(LANDFALL + 10);
  });
});
