import { describe, expect, it } from 'vitest';
import { plan, dayAt, wordsAt } from './flight';
import { bridgeAt, cityAt, cloudAround, sunlight, thingAt } from './light';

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
  it('brings the bridge in only while the cloud hides it', () => {
    const first = days.find((d) => thingAt(d) === 1)!;
    expect(cloudAround(first, 1, false).white).toBe(1);
    expect(cloudAround(first, 1, true).veil).toBe(1);
    expect(bridgeAt(7, 1.6, false)).toMatchObject({ ahead: 8.8, shown: 1 });
  });
  it('is white wherever the origin line can be read, and clear before the last words', () => {
    for (let s = 0; s < flight.total; s += 0.005) {
      const words = wordsAt(flight, s), day = dayAt(flight, s);
      if (words.origin > 0.3) expect(cloudAround(day, 1, false).veil).toBeGreaterThan(0.6);
      if (words.end > 0) expect(cloudAround(day, 1, false).veil).toBe(0);
    }
  });
});
