import { describe, expect, it } from 'vitest';
import { type Lay, bandFor, light, place, reach, sharpness, sweep } from './layout';
import { LEAF, cast, leaves, uncast } from './light';

describe('bandFor', () => {
  it('always covers the screen, wherever the page is', () => {
    let band;
    for (const scroll of [0, 120, 500, 900, 4000, 4100, 3300, 60, 0]) {
      band = bandFor(scroll, 900, 5000, band);
      expect(band.top).toBeLessThanOrEqual(scroll);
      expect(band.top + band.height).toBeGreaterThanOrEqual(scroll + 900);
      expect(band.top + band.height).toBeLessThanOrEqual(5000);
    }
  });
  it('stays put for a small scroll', () => {
    const band = bandFor(1000, 900, 5000);
    expect(bandFor(1060, 900, 5000, band)).toBe(band);
  });
  it('is the page itself when the page is short', () => {
    expect(bandFor(0, 900, 1000)).toEqual({ top: 0, height: 1000 });
  });
  it('follows a page that got shorter', () => {
    const band = bandFor(4000, 900, 5000);
    const next = bandFor(1100, 900, 2000, band);
    expect(next.top + next.height).toBeLessThanOrEqual(2000);
  });
});

it('puts each card down the same way every time, never far off', () => {
  for (let i = 0; i < 40; i++) {
    const { tilt, x, y, kind } = place(i);
    expect(place(i)).toEqual({ tilt, x, y, kind });
    expect(Math.abs(tilt)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(x)).toBeLessThanOrEqual(0.3);
    expect([0, 1, 2, 3]).toContain(kind);
  }
});

describe('light', () => {
  type Box = [x: number, y: number, w: number, h: number];
  type Words = Record<'headline' | 'work' | 'story' | 'ask', Box[]>;
  const said: Record<string, Words> = {
    wide: { headline: [[1.5, 29, 45, 7]], work: [[1.5, 83, 40, 4], [1.5, 99.3, 36, 3]], story: [[8, 128.5, 43, 8.4]], ask: [[1.5, 156, 14, 3], [1.5, 159, 15.4, 3], [1.5, 162, 8.5, 3], [1.5, 166, 4.5, 2.4]] },
    phone: { headline: [[1.5, 50, 21, 8]], work: [[1.5, 170, 22, 28]], story: [[1.5, 243, 21, 12]], ask: [[1.5, 281, 17, 10]] },
  };
  const words = (name: string) => Object.fromEntries(Object.entries(said[name]!).map(([k, boxes]) => [k, reach(boxes.map(([x, y, w, h]) => ({ x, y, w, h })))])) as Lay['words'];
  const wide: Lay = { width: 60, plate: { x: 46, y: 11.4 }, all: { top: 37.5, height: 37.5 }, cup: true, origin: { top: 112.5, height: 37.5 }, words: words('wide') };
  const phone: Lay = { width: 28, plate: { x: 28.4, y: 19 }, all: { top: 60, height: 85 }, cup: false, origin: { top: 225, height: 48 }, words: words('phone') };
  const place: Record<string, [number, number]> = { wide: [41, 169], phone: [18, 317] };
  const sunAt = (lay: Lay, x: number, y: number) => {
    const [a, b] = uncast(x, y);
    return light(lay).panes.some(([pa, pb, ha, hb]) => Math.abs(a - pa) < ha && Math.abs(b - pb) < hb);
  };
  it.each([['wide', wide], ['phone', phone]] satisfies [string, Lay][])('has the sun on the plate and on the place kept for you: %s', (name, lay) => {
    expect(sunAt(lay, lay.plate.x, lay.plate.y)).toBe(true);
    expect(sunAt(lay, ...place[name]!)).toBe(true);
  });
  it.each([['wide', wide], ['phone', phone]])('keeps its panes whole, apart and few enough to draw: %s', (_, lay) => {
    const { panes } = light(lay);
    expect(panes.length).toBeLessThanOrEqual(16);
    for (const p of panes) expect(p.every(Number.isFinite) && p[2] > 0 && p[3] > 0).toBe(true);
  });
  it.each([['wide', wide], ['phone', phone]] satisfies [string, Lay][])('lets no bar cross a word, but for the thin one through the story: %s', (name, lay) => {
    const { panes } = light(lay), { headline, work, story, ask } = said[name]!;
    const lit = (x: number, y: number) => { const [a, b] = uncast(x, y); return panes.some(([pa, pb, ha, hb]) => Math.abs(a - pa) < ha - 0.7 && Math.abs(b - pb) < hb - 0.7); };
    for (const [x, y, w, h] of [...headline, ...work, ...ask]) for (let i = 0; i <= 20; i++) for (const j of [0, 0.5, 1]) expect(lit(x + (w * i) / 20, y + h * j)).toBe(true);
    for (const [x, y, w, h] of story) {
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) expect(lit(x + w * i, y + h * j)).toBe(true);
      expect(lit(x + w / 2, y + h / 2)).toBe(false);
    }
  });
  it('turns gold at the story', () => {
    expect(light(wide).late[0]).toBe(131.25);
  });
});

it('knows how far down the page a branch reaches, whatever the wind', () => {
  const branch = { x: 65, y: 60, turn: 0.62, length: 7.6, bend: -0.35, leaves: 6, leaf: 5, soft: 1, seed: 11 };
  const [top, bottom] = sweep(branch), out = new Float32Array(LEAF * 13);
  expect(bottom - top).toBeLessThan(25);
  for (let time = 0; time < 60; time += 0.7) {
    const n = leaves([branch], time, out);
    for (let i = 0; i < n; i++) {
      const [a, b, angle, length] = out.subarray(i * LEAF) as unknown as [number, number, number, number];
      for (const end of [-1, 1]) {
        const [, y] = cast(a + end * Math.cos(angle) * length, b + end * Math.sin(angle) * length);
        expect(y > top && y < bottom).toBe(true);
      }
    }
  }
});

it('gives a slow machine fewer pixels, down to a limit, and a quick one all of them', () => {
  expect(sharpness(1, 16.7)).toBe(1);
  expect(sharpness(1, 33)).toBe(0.75);
  expect(sharpness(0.75, 60)).toBe(0.75);
});
