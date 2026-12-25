import { describe, expect, it } from 'vitest';
import { build } from './building';
import { ASIDE, change, frame, lampsAt, tenants } from './lights';

const rooms = { heroes: [0, 1, 2, 3, 4, 5, 6, 7], all: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], busy: [0, 3], once: [11], subject: [], gathering: 12, lobby: 13 };
const b = build({ w: 1440, h: 900 }, 29, 18), who = tenants(b, 29, rooms), kind = (i: number) => b.bands[who[i]!.band]!.kind;

describe('who is in', () => {
  it('gives every person one window, with the light on', () => {
    const theirs = who.filter((t) => t.person >= 0);
    expect(theirs.map((t) => t.person)).toEqual(Array.from({ length: 29 }, (_, i) => i));
    for (const t of theirs) expect(t.lamp).toBeGreaterThan(0.7);
  });
  it('never puts the same room beside or under itself on the people floors', () => {
    const at = new Map(who.filter((_, i) => kind(i) === 'people').map((t) => [`${t.band},${t.col}`, t.room]));
    for (const [key, room] of at) {
      const [band, col] = key.split(',').map(Number) as [number, number];
      expect(at.get(`${band},${col + 1}`)).not.toBe(room);
      expect(at.get(`${band + 1},${col}`)).not.toBe(room);
    }
  });
  it('never lights the same room twice in the two whole rows of the opening', () => {
    const top = b.bands.findIndex((x) => x.kind === 'crown'), lit = who.filter((t) => t.band - top < 2 && t.lamp > 0).map((t) => t.room);
    expect(new Set(lit).size).toBe(lit.length);
  });
  it('gives about a third of the people paler light', () => {
    const pale = who.filter((t) => t.person >= 0 && t.warmth < 0).length;
    expect(pale).toBeGreaterThanOrEqual(7);
    expect(pale).toBeLessThanOrEqual(13);
  });
  it('leaves nobody sitting in the dark', () => {
    for (const t of who) if (!t.lamp || t.group >= 0) expect(rooms.busy).not.toContain(t.room);
  });
  it('leaves the panes with company names dark', () => {
    who.forEach((t, i) => { if (kind(i) === 'glass') expect(t.lamp).toBe(0); });
  });
  it('lights a bit over half of the crown', () => {
    const crown = who.filter((_, i) => kind(i) === 'crown'), lit = crown.filter((t) => t.lamp > 0);
    expect(lit.length / crown.length).toBeGreaterThan(0.5);
    expect(lit.length / crown.length).toBeLessThan(0.75);
  });
  it('copes with no rooms at all', () => {
    for (const t of tenants(b, 29, { heroes: [], all: [], busy: [], once: [], subject: [], gathering: -1, lobby: -1 })) expect(t.room).toBe(0);
  });
});

describe('what a window frames', () => {
  const seen = (stand: number, flip: boolean, slope: number, z: number) => (flip ? -1 : 1) * (stand * 1.5 + slope * z);
  it('puts the subject of the room in its middle, however askance it is seen', () => {
    for (const slope of [-0.2, -0.05, 0, 0.12, 0.25]) for (const [x, z] of [[0.4, 2.2], [-0.5, 1.8], [0, 2]] as const) {
      const { stand, flip } = frame([x, z], slope);
      expect(seen(stand, flip, slope, z)).toBeCloseTo(x);
    }
  });
  it('never stands further aside than the room allows', () => {
    expect(Math.abs(frame([1.4, 3], -0.4).stand)).toBeLessThanOrEqual(ASIDE);
  });
  it('lights a room that is to be seen once only once', () => {
    expect(who.filter((t) => rooms.once.includes(t.room) && t.person >= 0).length).toBeLessThanOrEqual(1);
  });
});

describe('the lamps', () => {
  const composed = who.map((t) => t.lamp);
  it('are dark at nightfall and all up within 1.2 seconds', () => {
    expect(lampsAt(who, 0).every((l) => l === 0)).toBe(true);
    lampsAt(who, 1.2).forEach((l, i) => expect(l).toBeCloseTo(composed[i]!));
  });
  it('change every four to eight seconds', () => {
    for (let g = 0; g < 4; g++) for (let n = 0; n < 200; n++) {
      expect(change(g, n + 1) - change(g, n)).toBeGreaterThanOrEqual(4);
      expect(change(g, n + 1) - change(g, n)).toBeLessThanOrEqual(8);
    }
  });
  it('never jump, never leave a person dark, and never stray by more than one window a group', () => {
    const groups = new Set(who.map((t) => t.group).filter((g) => g >= 0));
    // The worst of each, and one expectation at the end: one for every lamp at every moment takes longer than the lamps.
    let before = lampsAt(who, 2), changed = 0, jump = 0, dark = 0;
    for (let s = 2; s < 300; s += 0.05) {
      const now = lampsAt(who, s);
      now.forEach((l, i) => {
        jump = Math.max(jump, Math.abs(l - before[i]!));
        if (who[i]!.person >= 0 && l !== composed[i]) dark++;
      });
      const away = now.filter((l, i) => Math.abs(l - composed[i]!) > 1e-9).length;
      changed = Math.max(changed, away);
      before = now;
    }
    expect(jump).toBeLessThan(0.05);
    expect(dark).toBe(0);
    expect(changed).toBeLessThanOrEqual(groups.size);
    expect(changed).toBeGreaterThan(0);
  });
});
