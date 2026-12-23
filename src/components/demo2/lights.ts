/*
 * Who is in. Which room is behind each window, whether its lamp is on, and
 * the slow life of a building in the evening. Pure: the same building and
 * the same second always give the same lights.
 */
import type { Building } from './building';

export type Tenant = {
  band: number;
  col: number;
  /** Which room, and whether it is seen in a mirror (so one room makes two). */
  room: number;
  flip: boolean;
  /** How far to the side of the middle of its room the window stands, in widths of the opening. */
  stand: number;
  /** 0 dark, 1 lit. */
  lamp: number;
  /** -1 cooler to 1 warmer. */
  warmth: number;
  /** When it comes on, in seconds after nightfall begins. */
  at: number;
  /** The person whose window it is, or -1. */
  person: number;
  /** The windows it shares its evening with: in each group one lamp at a time goes on or off. -1 for a lamp that stays as it is. */
  group: number;
};

export function hash(a: number, b: number, c = 0): number {
  let h = Math.imul(a + 101, 374761393) ^ Math.imul(b + 7, 668265263) ^ Math.imul(c + 31, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 16), 1597334677);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** The crown is composed by hand, for it is the first thing seen: a bit over half are home. */
const CROWN = [
  [1, 0, 0.95, 1, 0, 0.9, 1, 0, 1],
  [0, 1, 0.9, 0, 0, 1, 0, 0.9, 0],
  [0.9, 1, 0, 1, 0, 0.8, 1, 0, 1],
];

/**
 * What each room is for looking at: how far right of its middle that stands and
 * how deep in the room, in metres. Windows are placed to frame it.
 */
export const SUBJECT: Record<string, [x: number, z: number]> = {
  gallery: [0.05, 3.2],
  meeting: [0.2, 3.4],
  lantern: [0, 2.8],
  bedroom: [0.1, 2.7],
  mantel: [0, 2.8],
};
/** Drawn curtains are a fine thing to come across once. */
export const ONCE = ['drawn'];
/** The rooms are made for openings this wide, in metres. */
const OPENING = 1.5;
/** As far to the side as a window may stand. */
export const ASIDE = 0.45;

/**
 * Where a window has to stand, and whether its room is mirrored, for the room's
 * subject to be in the middle of it. `slope` is how far sideways we look for
 * every metre we look in: windows at the edge of the screen are seen askance.
 */
export function frame([x, z]: readonly [number, number], slope: number): { stand: number; flip: boolean } {
  const [plain, mirrored] = [x, -x].map((at) => (at - slope * z) / OPENING) as [number, number], flip = Math.abs(mirrored) < Math.abs(plain);
  return { flip, stand: Math.max(-ASIDE, Math.min(ASIDE, flip ? mirrored : plain)) };
}

/** `busy` are the rooms with somebody in them, `once` those to light a single time, `subject` what each is for looking at. */
export type Rooms = { heroes: number[]; all: number[]; busy: number[]; once: number[]; subject: (readonly [number, number])[]; gathering: number; lobby: number };

export function tenants(b: Building, people: number, rooms: Rooms): Tenant[] {
  const all = rooms.all.length ? rooms.all : [0], heroes = rooms.heroes.length ? rooms.heroes : all;
  // Lit windows of the crown show the best rooms first, and others when those are used up.
  const shown = [...heroes, ...all.filter((x) => !heroes.includes(x) && !rooms.once.includes(x))];
  // Nobody sits in the dark: a room with somebody in it is only ever behind a lit window.
  const vacant = all.filter((x) => !rooms.busy.includes(x)), empty = vacant.length ? vacant : all;
  const out: Tenant[] = [], taken: { room: number; x: number; y: number; home: boolean }[] = [];
  let person = 0, crown = 0, group = 0;

  /* The room least seen from here: far from any other window onto the same one. A lit window minds only the other lit ones. */
  const choose = (from: number[], x: number, y: number, home: boolean, chance: (k: number) => number) => {
    let best = from[0]!, most = -1;
    from.forEach((room, k) => {
      let far = rooms.once.includes(room) && taken.some((t) => t.room === room) ? -1 : 30;
      for (const t of taken) if (t.room === room && (t.home || !home)) far = Math.min(far, Math.hypot(t.x - x, (t.y - y) * 1.3) * (rooms.busy.includes(room) ? 0.45 : 1)); // a face is remembered longer than a wall
      if (far + chance(k) * 0.5 > most) { most = far + chance(k) * 0.5; best = room; }
    });
    taken.push({ room: best, x, y, home });
    return best;
  };

  b.bands.forEach((band, i) => {
    if (!band.open) return;
    if (band.kind === 'quiet') group++;
    if (band.kind === 'people' && !person) taken.length = 0; // smaller windows, and a screen of their own
    const top = band.kind === 'crown' && crown < 2, lit = band.kind === 'crown' ? CROWN[crown++ % CROWN.length]! : [], cells = Array.from({ length: band.cols }, (_, col) => col);
    const chosen = new Map<number, number>();
    if (band.kind === 'wide' || band.kind === 'lobby') chosen.set(0, Math.max(0, band.kind === 'wide' ? rooms.gathering : rooms.lobby));
    // Whoever is home chooses first, so the best rooms are the ones with a light on.
    else for (const on of [true, false]) for (const col of cells) {
      const home = !!lit[col % 9];
      if (home === on) chosen.set(col, choose(home ? shown : band.kind === 'people' && person + col < people ? all : empty, col, i, home || band.kind === 'people', (k) => hash(i, col, k + 20) + (home && k < heroes.length ? 4 : 0)));
    }
    for (const col of cells) {
      const r = (k: number) => hash(i, col, k), mine = band.kind === 'people' && person < people;
      const single = band.kind !== 'wide' && band.kind !== 'lobby';
      let lamp = 1;
      if (band.kind === 'crown') lamp = lit[col % 9]!;
      else if (band.kind === 'quiet') lamp = (col * 3 + i) % 5 < 2 ? 0.65 + 0.4 * r(2) : 0;
      else if (mine) lamp = 0.72 + 0.4 * r(2);
      else if (single) lamp = 0;
      out.push({
        band: i, col, room: chosen.get(col)!, lamp,
        ...(single
          ? frame(rooms.subject[chosen.get(col)!] ?? [0, 2.4], (band.x + col * (band.win + b.bar) + band.win / 2 - b.view.w / 2) / (b.view.h * 1.6))
          : { flip: false, stand: 0 }),
        // About a third have paler bulbs, so the building is not all amber.
        warmth: !single ? 0.6 : r(5) < 0.34 ? -0.55 - 0.45 * r(9) : 0.1 + 0.9 * r(9),
        at: 0.1 + 0.75 * r(6),
        person: mine ? person++ : -1,
        // The two whole rows of the crown live as one, and every quiet floor by itself. Nobody is left sitting in the dark.
        group: rooms.busy.includes(chosen.get(col)!) ? -1 : top ? 0 : band.kind === 'quiet' ? group : -1,
      });
    }
  });
  return out;
}

/** Seconds the lamps take to come on at nightfall, and to change after that. */
const RISE = 0.35, FADE = 2.4;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => 1 - (1 - clamp(x)) ** 3;

/** When change `n` of a group begins: four to eight seconds after the one before. */
export const change = (group: number, n: number) => 5 + 6 * n + 2 * hash(group, n, 40);

/**
 * How bright every lamp is `t` seconds after nightfall. In each group a lamp
 * goes on or off, then goes back, then it is another one's turn, so the
 * building never strays by more than one window from how it was composed.
 */
export function lampsAt(who: Tenant[], t: number): number[] {
  const lamps = who.map(({ lamp, at }) => lamp * ease((t - at) / RISE));
  for (const group of new Set(who.map((w) => w.group))) {
    if (group < 0) continue;
    let n = Math.floor((t - 5) / 6);
    if (change(group, n) > t) n--;
    if (n < 0) continue;
    const turn = Math.floor(n / 2), own = who.flatMap((w, i) => (w.group === group ? [i] : [])).sort((a, c) => hash(a, 50) - hash(c, 50));
    const i = own[turn % own.length]!, k = clamp((t - change(group, n)) / FADE), soft = k * k * (3 - 2 * k), away = n % 2 ? 1 - soft : soft;
    lamps[i]! += ((who[i]!.lamp ? 0 : 0.85) - who[i]!.lamp) * away;
  }
  return lamps;
}
