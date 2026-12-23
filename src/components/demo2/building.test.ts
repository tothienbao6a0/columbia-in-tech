import { describe, expect, it } from 'vitest';
import { ASPECT, type Box, build, follow, openings } from './building';

const SIZES = [[1440, 900], [1434, 1010], [1215, 1280], [820, 1180], [390, 844], [844, 390], [1920, 1080], [320, 568], [1024, 768], [2560, 1440], [600, 900], [599, 900], [900, 700]] as const;
const hit = (a: Box, b: Box) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;

describe.each(SIZES)('the building at %ix%i', (w, h) => {
  const b = build({ w, h }, 29, 18), holes = openings(b), p = b.place;
  const lit = holes.filter((o) => b.bands[o.band]!.kind !== 'glass');
  const words = [p.line, p.label, ...p.names, p.work, ...p.logos, p.origin, p.ask, p.foot];

  it('never puts a word in front of a lit window', () => {
    for (const word of words) for (const hole of lit) expect(hit(word, hole)).toBe(false);
  });
  it('never puts one word on another', () => {
    words.forEach((a, i) => words.slice(i + 1).forEach((c) => expect(hit(a, c)).toBe(false)));
  });
  it('keeps every word and window on the page', () => {
    for (const box of [...words, ...holes]) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.w).toBeLessThanOrEqual(w + 0.5);
      expect(box.y + box.h).toBeLessThanOrEqual(b.height + 0.5);
    }
  });
  it('stacks its storeys down to the pavement without a gap', () => {
    let y = b.roof;
    for (const band of b.bands) { expect(band.y).toBeCloseTo(y); y += band.h; }
    expect(b.ground).toBeCloseTo(y);
  });
  it('puts each name under its own window, and each logo on its own pane', () => {
    const under = holes.filter((o) => b.bands[o.band]!.kind === 'people'), panes = holes.filter((o) => b.bands[o.band]!.kind === 'glass');
    expect(p.names).toHaveLength(29);
    expect(p.logos).toHaveLength(18);
    p.names.forEach((n, i) => { expect(n.x - under[i]!.x).toBeLessThan(8); expect(n.y).toBeGreaterThan(under[i]!.y + under[i]!.h); });
    p.logos.forEach((l, i) => { expect(l.x).toBeCloseTo(panes[i]!.x); expect(l.y).toBeCloseTo(panes[i]!.y); });
  });
  it('gives people windows the shape of their rooms', () => {
    for (const o of holes) if (['crown', 'people'].includes(b.bands[o.band]!.kind)) expect(o.h / o.w).toBeCloseTo(ASPECT);
  });
});

const DESKTOPS = [[1440, 900], [1434, 1010], [1920, 1080], [2560, 1440], [1215, 1280]] as const;
it.each(DESKTOPS)('shows two whole rows of windows in the opening and the top of a third at %ix%i', (w, h) => {
  const third = build({ w, h }, 29, 18).bands.filter((x) => x.kind === 'crown')[2]!;
  expect(third.y).toBeLessThan(h * 0.99);
});
it.each(DESKTOPS)('shows all the people on one screen at %ix%i, in type of 15px or more', (w, h) => {
  const b = build({ w, h }, 29, 18), rows = b.bands.filter((x) => x.kind === 'people');
  expect(rows.at(-1)!.y + rows.at(-1)!.h - rows[0]!.y).toBeLessThanOrEqual(h);
  expect(b.type.name).toBeGreaterThanOrEqual(15);
});
it.each(DESKTOPS)('shows the ask, the door and the pavement together at %ix%i', (w, h) => {
  const b = build({ w, h }, 29, 18);
  expect(b.height - b.place.ask.y).toBeLessThanOrEqual(h);
});

it('keeps the reader at the same place when the window changes shape', () => {
  const wide = build({ w: 1440, h: 900 }, 29, 18), phone = build({ w: 390, h: 844 }, 29, 18);
  for (const part of ['label', 'work', 'origin', 'ask'] as const) expect(follow(wide, phone, wide.place[part].y)).toBeCloseTo(phone.place[part].y);
  expect(follow(phone, wide, follow(wide, phone, 1234))).toBeCloseTo(1234);
  expect(follow(wide, phone, wide.height)).toBeCloseTo(phone.height);
});
