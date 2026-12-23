import { describe, expect, it } from 'vitest';
import { REACH, THROUGH, cameraAt, dayAt, fitType, horizon, key, lineFor, listScroll, namesAt, pictureSize, plan, scrollFor, sunLine, wordsAt } from './flight';

const SIZES = [[1440, 900], [1215, 1280], [820, 1180], [390, 844], [844, 390], [1920, 1080], [1434, 1010], [1210, 935]] as const;
const flight = plan(true, true);
const steps = Array.from({ length: 1201 }, (_, i) => (i / 1200) * flight.total);

describe('the running order', () => {
  it('is five short beats: nothing takes more than about a screen to get past', () => {
    expect(flight.beats.map((b) => b.kind)).toEqual(['people', 'work', 'origin', 'end']);
    expect(flight.beats[0]!.at).toBeLessThanOrEqual(1);
    for (const b of flight.beats) expect(b.span).toBeLessThanOrEqual(1);
    expect(flight.total + 1).toBeGreaterThan(5);
    expect(flight.total + 1).toBeLessThan(6);
  });
  it('closes up when a list is empty', () => {
    const short = plan(false, false);
    expect(short.beats.map((b) => b.kind)).toEqual(['origin', 'end']);
    expect(wordsAt(short, 1)).toMatchObject({ people: 0, work: 0 });
    expect(dayAt(short, short.total)).toBe(7);
  });
  it('runs from morning to sunset without turning back', () => {
    expect(dayAt(flight, 0)).toBe(0);
    expect(dayAt(flight, flight.total)).toBe(7);
    steps.reduce((before, s) => {
      expect(dayAt(flight, s)).toBeGreaterThanOrEqual(before);
      return dayAt(flight, s);
    }, 0);
  });
  it('shows one thing at a time', () => {
    for (const s of steps) {
      expect(Object.values(wordsAt(flight, s)).filter((x) => x > 0.004).length).toBeLessThanOrEqual(1);
    }
  });
  it('holds each beat still and whole for most of its time', () => {
    const whole = (part: 'people' | 'work' | 'origin') => steps.filter((s) => wordsAt(flight, s)[part] === 1).length / steps.length * flight.total;
    expect(whole('people')).toBeGreaterThan(0.6);
    expect(whole('work')).toBeGreaterThan(0.5);
    expect(whole('origin')).toBeGreaterThan(0.3);
    expect(wordsAt(flight, flight.total).end).toBe(1);
  });
  it('scrolls names that do not fit with the page, all the way, while they are up', () => {
    const extra = 0.4, long = plan(true, true, extra), b = long.beats[0]!;
    expect(listScroll(flight, flight.beats[0]!.at + 0.9, 0)).toBe(0);
    expect(listScroll(long, b.at, extra)).toBe(0);
    for (const s of steps) if (listScroll(long, s, extra) > 0 && listScroll(long, s, extra) < extra) expect(wordsAt(long, s).people).toBe(1);
    expect(listScroll(long, namesAt(long, extra, 1), extra)).toBeCloseTo(extra);
    expect(wordsAt(long, namesAt(long, extra, 0)).people).toBe(1);
  });
});

describe('the camera', () => {
  it('arrives with the sun dead ahead and holds still for reduced motion', () => {
    const view = { w: 1440, h: 900 };
    expect(cameraAt(flight, flight.total, view).sun.bearing).toBe(0);
    const a = cameraAt(flight, 0, view, { still: true }), b = cameraAt(flight, flight.total, view, { still: true });
    expect([a.y, a.z, a.pitch]).toEqual([b.y, b.z, b.pitch]);
    expect(new Set(steps.map((s) => cameraAt(flight, s, view, { still: true }).pitch)).size).toBe(2);
  });
  it('keeps the sun out of the frame as long as the companies need its place, and brings it round without a jump', () => {
    for (const [w, h] of SIZES)
      for (const s of steps.filter((x) => dayAt(flight, x) < THROUGH)) {
        const c = cameraAt(flight, s, { w, h }, { aside: true });
        if (wordsAt(flight, s).work > 0 || dayAt(flight, s) < 4.9) expect(-Math.tan(c.sun.bearing)).toBeGreaterThan(c.fov[0]);
        const next = cameraAt(flight, s + 0.005, { w, h }, { aside: true });
        expect(Math.abs(next.sun.bearing - c.sun.bearing)).toBeLessThan(0.05);
      }
  });
  it('only ever goes forward, and keeps the wings level while names, companies or the last words are up', () => {
    const view = { w: 1440, h: 900 };
    steps.reduce((before, s) => {
      const c = cameraAt(flight, s, view), words = wordsAt(flight, s);
      expect(c.z).toBeGreaterThanOrEqual(before);
      if (words.people + words.work + words.origin + words.end > 0.05) expect(Math.abs(c.roll)).toBeLessThan(0.01);
      return c.z;
    }, 0);
  });
  it('can give the companies a horizon of their own', () => {
    const c = cameraAt(flight, flight.beats[1]!.at, { w: 390, h: 844 }, { line: 0.93, workLine: 0.8 });
    expect(horizon(c)).toBeCloseTo(0.8, 2);
  });
  it('puts the horizon under whatever the words need, and the cities stand still in the air', () => {
    for (const [w, h] of SIZES)
      for (const bottom of [0.4, REACH.good, REACH.most]) {
        const line = lineFor(bottom * h, h), c = cameraAt(flight, flight.beats[1]!.at, { w, h }, { line });
        expect(horizon(c)).toBeCloseTo(line, 2);
        expect(line).toBeGreaterThan(bottom + 0.07);
        expect(sunLine(flight, { w, h }, { line })).toBeLessThan(line * h);
      }
  });
});

describe('sizes', () => {
  it('finds the largest type that fits, and never goes under the least', () => {
    expect(fitType(34, 13, 200, (px) => px * 8)).toBe(25);
    expect(fitType(34, 13, 9999, (px) => px * 8)).toBe(34);
    expect(fitType(34, 13, 10, (px) => px * 8)).toBe(13);
    expect(fitType(9.6, 13, 9999, () => 0)).toBe(13);
  });
  it('gives the picture the proportions of the box it fills, whatever the window becomes', () => {
    for (const [w, h] of [...SIZES, [3840, 2160], [2560, 700]])
      for (const ratio of [1, 1.5, 2, 3])
        for (const quality of [1, 0.45]) {
          const p = pictureSize({ w, h }, ratio, quality);
          expect(Math.abs(p.w / p.h / (w / h) - 1)).toBeLessThan(0.01);
          expect(Math.abs(p.cloudW / p.cloudH / (w / h) - 1)).toBeLessThan(0.02);
          expect(p.w * p.h).toBeLessThan(4.3e6);
          expect(p.cloudW % 2 + p.cloudH % 2).toBe(0);
        }
  });
  it('survives a box with no size and no pixel ratio', () => {
    expect(pictureSize({ w: 0, h: 0 }, 0, 1)).toEqual({ w: 1, h: 1, cloudW: 2, cloudH: 2 });
  });
  it('keeps the moment when the window changes height', () => {
    for (const from of [935, 390]) for (const to of [1010, 844]) {
      const s = scrollFor(5.2, 0, from) / from;
      expect(scrollFor(s, 0, to) / to).toBeCloseTo(5.2);
    }
  });
});

it('eases between keys and holds past the ends', () => {
  const keys = [[0, 1], [2, 3]] as const;
  expect([-1, 0, 1, 2, 9].map((x) => key(x, keys))).toEqual([1, 1, 2, 3, 3]);
});
