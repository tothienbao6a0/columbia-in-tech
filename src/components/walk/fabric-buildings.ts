/**
 * What stands on the lots of the outer town (fabric.ts) and of the margin
 * (margin.ts): whole buildings in few, bold parts, dressed for their city.
 *
 *   New York       cast-iron lofts, brick tenements over shops, brownstones
 *                  behind stoops, apartment houses, stepped towers, glass.
 *   San Francisco  gabled and false-fronted victorians over garages, bay-
 *                  windowed flats, stucco under a mission parapet, glass.
 *
 * Detail follows how near anyone gets (`Detail`). The saving that pays for
 * it: a wall is one sheet of glass with piers and floors laid over it, and
 * each of those runs right through the building, so one part dresses the
 * front and the back. A 3-bay, 3-storey facade is 11 parts, not 36 windows.
 *
 * Every building is authored facing −z on y = 0, its base sunk a metre (its
 * corners stand on a curve), and turned round by `turned` when its street is
 * on the other side. On a party side nothing stands more than 5 cm proud:
 * neighbours are 12 cm apart. Faces that differ in tone stand at least 5 cm
 * apart, so nothing flickers from orbit.
 */
import { box, cone, cylinder, mulberry32, pyramid, sphere, steps, wedge, type Part, type Tone, soft } from './kit';
import type { Cover } from './masses';
import type { City } from './world';

/** street: stood in front of. near: across the avenue or down a side street. far: seen over roofs and from orbit. */
export type Detail = 'street' | 'near' | 'far';

export type Site = {
  city: City;
  kind: 'rowhouse' | 'slab';
  w: number;
  d: number;
  storeys: number;
  /** Height of the walls, metres. */
  h: number;
  /** Which way (z) the street front faces. */
  front: 1 | -1;
  /** Which end (x) faces an avenue: −1, 1, or 0 mid-block. */
  corner: -1 | 0 | 1;
  /** What hides the ends at x−, x+ (masses.ts coverOf); where it is not known, all but the top two storeys. */
  cover?: readonly [Cover, Cover];
  detail: Detail;
  /** Small screens: one thing on the roof. */
  lean?: boolean;
  seed: number;
};

type Rng = () => number;
const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length] as T;
const SIDES = [-1, 1] as const;

/** Turn parts half round about y: a building authored facing −z faces +z. */
export const turned = (parts: Part[]): Part[] =>
  parts.map((p) => {
    const [rx, ry, rz] = p.rot ?? [0, 0, 0];
    const at: Part['at'] = [-p.at[0], p.at[1], -p.at[2]];
    // Ry(π)·Rx(a)·Ry(b)·Rz(c) = Rx(−a)·Ry(π + b)·Rz(c); an unrotated box, cylinder, cone or pyramid is its own half turn.
    return p.rot || p.shape === 'wedge' ? { ...p, at, rot: [-rx, ry + Math.PI, rz] } : { ...p, at };
  });

/** A block of building: centre and plan size. */
type Mass = { x: number; z: number; w: number; d: number };
/** Which walls a part dresses: front and back at once, both ends at once, the front alone, or the end at x ±. */
type Wall = 'through' | 'across' | 'front' | -1 | 1;

/** A part laid on a mass's wall: centred `u` along it, `proud` metres out. */
function on(m: Mass, wall: Wall, u: number, y: number, wu: number, h: number, proud: number, tone: Tone): Part {
  if (wall === 'through') return box(m.x + u, y, m.z, wu, h, m.d + 2 * proud, tone);
  if (wall === 'across') return box(m.x, y, m.z + u, m.w + 2 * proud, h, wu, tone);
  const tuck = 0.3, t = proud + tuck, c = (proud - tuck) / 2;
  if (wall === 'front') return box(m.x + u, y, m.z - m.d / 2 - c, wu, h, t, tone);
  return box(m.x + wall * (m.w / 2 + c), y, m.z + u, t, h, wu, tone);
}

type Grid = { y: number; floors: number; fh: number; bays: number; wall: Tone; trim: Tone; look: 'punched' | 'piers' | 'bands'; sills?: boolean; rails?: boolean; plain?: boolean };

/** The same for a mass that stands free: each part runs round all four walls, so four facades cost little more than one. */
function gridRound(m: Mass, g: Grid): Part[] {
  const ring = (y: number, h: number, proud: number, tone: Tone) => box(m.x, y, m.z, m.w + 2 * proud, h, m.d + 2 * proud, tone);
  const top = g.floors * g.fh, out: Part[] = [ring(g.y + 0.3, top - 0.5, 0.06, 'glass')];
  for (let f = 0; f <= g.floors; f++) {
    const y0 = f ? g.y + f * g.fh - 0.5 : g.y, y1 = f < g.floors ? g.y + f * g.fh + 0.9 : g.y + top;
    out.push(ring(y0, y1 - y0, 0.14, g.wall));
  }
  return g.look === 'bands' ? out : out.concat(piers(m, 'through', g), piers(m, 'across', { ...g, bays: baysFor(m.d, 4) }));
}

/** Bays that suit a wall `length` metres long. */
const baysFor = (length: number, each: number) => Math.max(1, Math.min(6, Math.round((length - 0.6) / each)));

/**
 * Windows in a wall: a sheet of glass, the wall's piers and floors laid over it.
 * `punched` puts the floors out in front with a stone sill course (masonry),
 * `piers` runs the uprights past them (lofts, towers), `bands` has no piers.
 */
function grid(m: Mass, wall: Wall, g: Grid): Part[] {
  const L = (wall === 'through' || wall === 'front' ? m.w : m.d) - 0.06, top = g.floors * g.fh;
  if (g.plain) {
    // Seen over the roofs: the glass is cut to the windows' own field, and only what divides it is laid over.
    const field = L - 1.3, out = [on(m, wall, 0, g.y + 0.9, field, top - 1.4, 0.06, 'glass')];
    for (let f = 1; f < g.floors; f++) out.push(on(m, wall, 0, g.y + f * g.fh - 0.5, field + 0.1, 1.4, 0.13, g.wall));
    for (let i = 1; i < g.bays; i++) out.push(on(m, wall, field * (i / g.bays - 0.5), g.y + 0.86, Math.min(1.1, (field / g.bays) * 0.4), top - 1.32, 0.2, g.wall));
    return out;
  }
  const punched = g.look === 'punched';
  // Masonry ends in bare wall; the other looks close with a pier at each end.
  const out: Part[] = [on(m, wall, 0, g.y + 0.3, L - (punched ? 1.5 : 0.5), top - 0.5, 0.06, 'glass')];
  const head = g.look === 'bands' ? 1.25 : 1.4;
  for (let f = 0; f <= g.floors; f++) {
    // Each storey's glass runs from 0.9 m over its floor to `head` below the next one's window.
    const y0 = f ? g.y + f * g.fh + 0.9 - head : g.y, y1 = f < g.floors ? g.y + f * g.fh + 0.9 : g.y + top;
    out.push(on(m, wall, 0, y0, L, y1 - y0, punched ? 0.18 : 0.12, g.wall));
    if (g.sills && f < g.floors) out.push(on(m, wall, 0, y1 - 0.08, L - 0.02, 0.18, 0.28, g.trim));
    if (g.rails && f < g.floors) out.push(on(m, wall, 0, y1 + (g.fh - head) * 0.52, L - 0.6, 0.09, 0.1, g.trim));
  }
  return g.look === 'bands' ? out : out.concat(piers(m, wall, g));
}

/** The uprights of a grid: one between each pair of bays and, but in masonry, one at each end. */
function piers(m: Mass, wall: Wall, g: Grid): Part[] {
  const L = (wall === 'through' || wall === 'front' ? m.w : m.d) - 0.06, top = g.floors * g.fh, punched = g.look === 'punched';
  const out: Part[] = [];
  const pw = punched ? Math.min(1.15, (L / g.bays) * 0.42) : 0.42, end = 0.6, field = punched ? L - 1.5 : L;
  for (let i = 0; i <= g.bays; i++) {
    const inner = i > 0 && i < g.bays;
    if (punched && !inner) continue;
    const u = inner ? field * (i / g.bays - 0.5) : (i ? 1 : -1) * (L / 2 - end / 2 - 0.01);
    out.push(on(m, wall, u, g.y + 0.02, inner ? pw : end, top - 0.04, punched ? 0.13 : 0.26, g.wall));
  }
  return out;
}

/** A moulding round the street sides at height y, `out` metres proud: along the front, and round a corner. */
const moulding = (s: Site, y: number, h: number, out: number, tone: Tone, through = false): Part => {
  const x = s.corner * (out / 2 - 0.02), w = s.w + 0.08 + (s.corner ? out - 0.04 : 0);
  return through ? box(x, y, 0, w, h, s.d + 2 * out, tone) : box(x, y, (0.5 - out) / 2 - s.d / 2, w, h, out + 0.5, tone);
};

/** A thin bar between two points in a plane z = const. */
function bar(z: number, x0: number, y0: number, x1: number, y1: number, deep: number, t: number, tone: Tone): Part {
  const dx = x1 - x0, dy = y1 - y0;
  return { shape: 'box', at: [(x0 + x1) / 2, (y0 + y1) / 2, z], size: [Math.hypot(dx, dy), t, deep], rot: [0, 0, Math.atan2(dy, dx)], tone };
}

/** Balconies on every floor from y up, stairs zigzagging between them, a drop ladder. */
function fireEscape(x: number, zf: number, w: number, y: number, floors: number, fh: number): Part[] {
  const out: Part[] = [], deep = 0.95, zo = zf - 0.24 - deep;
  for (let f = 0; f < floors; f++) {
    const yf = y + f * fh + 0.35;
    out.push(box(x, yf, zf - 0.2 - deep / 2, w, 0.12, deep, 'iron'), box(x, yf + 0.9, zo, w, 0.09, 0.09, 'iron'), box(x, yf + 0.5, zo, w, 0.06, 0.06, 'iron'));
    const s = f % 2 ? -1 : 1;
    if (f + 1 < floors) out.push(bar(zo + 0.35, x - s * w * 0.32, yf + 0.1, x + s * w * 0.3, yf + fh, 0.5, 0.12, 'iron'));
  }
  for (const s of SIDES) out.push(box(x + s * (w / 2 - 0.05), y + 0.35, zo + 0.02, 0.1, (floors - 1) * fh + 0.95, 0.1, 'iron'));
  out.push(box(x + w * 0.3, 2.5, zo + 0.1, 0.4, y - 2.1, 0.07, 'iron'));
  return out;
}

/* ── Roofs ────────────────────────────────────────────────────────── */

/** A water tank on its frame. */
const tank = (x: number, y: number, z: number, dia: number): Part[] => [
  box(x, y, z, dia * 0.72, 1.7, dia * 0.72, 'iron'),
  box(x, y + 1.7, z, dia + 0.3, 0.16, dia + 0.3, 'iron'),
  cylinder(x, y + 1.86, z, dia, dia * 0.98, 'bark'),
  cone(x, y + 1.86 + dia * 0.98, z, dia + 0.3, dia * 0.4, 'iron'),
];
const bulkhead = (x: number, y: number, z: number, tone: Tone, cap: Tone): Part[] => [box(x, y, z, 2.5, 2.3, 2.9, tone), box(x, y + 2.3, z, 2.8, 0.18, 3.2, cap)];
const skylight = (x: number, y: number, z: number, w: number): Part[] => [box(x, y, z, w + 0.24, 0.35, 1.9, 'granite'), wedge(x, y + 0.35, z, w, 0.65, 1.6, 'glass')];
const chimney = (x: number, y: number, z: number, h: number): Part[] => [box(x, y, z, 0.7, h, 1.1, 'brick'), box(x, y + h, z, 0.86, 0.16, 1.26, 'limestone')];
const fans = (x: number, y: number, z: number): Part[] => [box(x, y, z, 2.2, 1.1, 1.5, 'granite'), cylinder(x, y + 1.1, z, 1.2, 0.2, 'iron')];
/** A planted terrace. */
const garden = (x: number, y: number, z: number, w: number, d: number): Part[] => [box(x, y, z, w, 0.22, d, 'grass'), sphere(x - w * 0.25, y + 0.05, z, 1.5, 'leafDeep', 0.9), sphere(x + w * 0.24, y + 0.05, z + d * 0.12, 1.15, 'leaf', 0.9)];

/** What a flat roof carries: things toward the back, off the street's sight line, as many as there is room for. */
function roofscape(s: Site, r: Rng, m: Mass, y: number, wall: Tone, trim: Tone): Part[] {
  const ny = s.city === 'new-york', side = r() < 0.5 ? -1 : 1;
  const out: Part[] = [box(m.x, y - 0.05, m.z, m.w - 0.7, 0.14, m.d - 0.7, pick(r, ny ? ROOF : ROOF_SF))];
  const yr = y + 0.06, zb = m.z + Math.max(0, m.d / 2 - 2.2), xa = m.x + side * Math.max(0, m.w / 2 - 1.9), xb = m.x - side * Math.max(0, m.w / 2 - 1.9), zf = m.z - m.d * 0.16;
  const wide = m.w > 8.4, whole = s.detail === 'far' ? 1 : 2; // far off, a skylight's kerb and a chimney's cap go
  const things: Part[][] = [];
  if (ny) {
    if (wide && s.storeys >= 4 && r() < 0.62) things.push(tank(xa, yr, zb - 0.1, 2.5));
    else if (r() < 0.6) things.push(chimney(m.x + side * (m.w / 2 - 0.7), yr, zb, 1.6).slice(0, whole));
    if (wide) things.push(bulkhead(xb, yr, zb, wall === 'brick' ? 'brick' : 'cream', trim));
    else if (r() < 0.55) things.push(bulkhead(xb + side * 0.4, yr, zb, wall, trim));
    if (r() < 0.4) things.push(skylight(m.x + side * m.w * 0.12, yr, zf, Math.min(2.8, m.w * 0.4)).slice(-whole));
    else if (wide) things.push(r() < 0.5 ? garden(m.x, yr, zf, m.w * 0.5, m.d * 0.34) : fans(m.x + side * m.w * 0.2, yr, zf));
    if (!things.length) things.push(skylight(xb, yr, zf, 1.9).slice(-whole));
  } else {
    things.push(skylight(xb, yr, zf, 1.7).slice(-whole));
    if (r() < 0.55) things.push([wedge(m.x + side * m.w * 0.16, yr, m.z + m.d * 0.14, Math.min(m.w * 0.5, 5), 0.8, 2.6, 'glass')]); // solar panels
    if (wide) things.push(r() < 0.5 ? garden(m.x, yr, zb - 0.6, m.w * 0.42, 2.8) : bulkhead(xa, yr, zb, 'cream', trim));
  }
  return out.concat(...things.slice(0, s.lean ? 1 : s.detail === 'street' ? 3 : 2));
}

/* ── Tones ────────────────────────────────────────────────────────── */

const ROOF: readonly Tone[] = ['slate', 'asphalt', 'granite', 'slate', 'bark'];
const ROOF_SF: readonly Tone[] = ['granite', 'slate', 'limestone', 'asphalt'];
const NY_ROW: readonly Tone[] = ['brownstone', 'brick', 'brownstone', 'brick', 'limestone', 'brick', 'cream'];
const NY_SLAB: readonly Tone[] = ['brick', 'limestone', 'brick', 'granite', 'brownstone', 'cream', 'brick'];
const SF_ROW: readonly Tone[] = ['cream', 'columbia', 'copper', 'limestone', 'red', 'cream', 'columbia', 'slate'];
const SF_SLAB: readonly Tone[] = ['cream', 'limestone', 'columbia', 'cream', 'copper'];
const AWNING: readonly Tone[] = ['columbia', 'slate', 'copper', 'red', 'cream', 'leafDeep'];
const trimOf = (wall: Tone): Tone => (wall === 'cream' || wall === 'limestone' || wall === 'granite' ? 'slate' : 'cream');
const stoneOf = (wall: Tone): Tone => (wall === 'cream' || wall === 'limestone' ? 'granite' : 'limestone');

/* ── Street level ─────────────────────────────────────────────────── */

const SHOP = 3.55;

/** Shops along the street front: glass over a stall riser, a door, a fascia, an awning; glass round the corner. */
function shopfront(s: Site, r: Rng, m: Mass, frame: Tone): Part[] {
  const L = m.w - 0.7, street = s.detail === 'street', hand = r() < 0.5 ? -1 : 1;
  const out: Part[] = [
    on(m, 'front', 0, 0.5, L, 2.45, 0.08, 'glass'),
    on(m, 'front', 0, -1, m.w - 0.1, 1.55, 0.16, frame),
    moulding(s, 2.95, 0.6, 0.34, frame),
  ];
  if (s.corner) out.push(on(m, s.corner, -m.d * 0.12, 0.7, m.d * 0.6, 2.2, 0.08, 'glass'), on(m, s.corner, -m.d * 0.12, -1, m.d * 0.6 + 0.4, 1.75, 0.16, frame));
  if (s.corner && s.detail !== 'far') for (const u of [-0.42, -0.22, -0.02, 0.18]) out.push(on(m, s.corner, m.d * u, 0.6, 0.26, 2.34, 0.18, frame));
  if (!street && s.detail === 'far') return out;
  const n = Math.max(2, Math.round(L / 2.7)), pitch = L / n;
  for (let i = 0; i <= n; i++) out.push(on(m, 'front', -L / 2 + i * pitch, -0.9, 0.36, 3.86, 0.24, frame));
  const door = hand * (L / 2 - pitch / 2);
  out.push(on(m, 'front', door, -0.3, 1.25, 2.75, 0.2, 'bark'), on(m, 'front', door, 1.0, 0.8, 1.2, 0.27, 'glass'));
  // An awning over the windows, clear of the door.
  const tone = pick(r, AWNING);
  out.push(soft(wedge(-hand * (pitch / 2), 2.35, m.z - m.d / 2 - 0.86, L - pitch - 0.3, 0.75, 1.2, tone)));
  return out;
}

/** The foot of a wall on an avenue: a plinth, and framed windows over it. */
const foot = (s: Site, m: Mass, trim: Tone): Part[] =>
  s.corner ? [on(m, s.corner, 0, -1, m.d - 0.06, 1.5, 0.14, trim), on(m, s.corner, 0, 0.95, m.d * 0.56, 1.7, 0.08, trim), on(m, s.corner, -m.d * 0.145, 1.1, m.d * 0.24, 1.4, 0.14, 'glass'), on(m, s.corner, m.d * 0.145, 1.1, m.d * 0.24, 1.4, 0.14, 'glass')] : [];

/** A bracketed cornice at the top of the front. */
function cornice(s: Site, y: number, tone: Tone, deep = 0.75): Part[] {
  const out = [moulding(s, y - 0.12, 0.34, deep, tone), moulding(s, y - 0.95, 0.2, 0.36, tone)];
  if (s.detail !== 'street') return out.slice(0, s.detail === 'near' ? 2 : 1);
  const n = Math.min(5, Math.max(3, Math.round(s.w / 2.2)));
  for (let i = 0; i < n; i++) out.push(on({ x: 0, z: 0, w: s.w, d: s.d }, 'front', (s.w - 0.5) * (i / (n - 1) - 0.5), y - 0.82, 0.28, 0.72, deep - 0.18, tone));
  return out;
}

/** What hides an end of a building. */
const coverAt = (s: Site, side: 1 | -1): Cover => s.cover?.[side < 0 ? 0 : 1] ?? ([0, 1, 2].map(() => s.h * (1 - 2 / s.storeys)) as unknown as Cover);
/** An end nothing hides. */
const bare = (c: Cover) => Math.max(...c) < 1;

/**
 * Windows on the ends that show. On an avenue, a full facade. An end nothing hides: a plainer one, down to its foot.
 * Any other: a window on every floor wherever the neighbour stops short, over its roof or behind it.
 */
function ends(s: Site, m: Mass, g: Grid): Part[] {
  const out: Part[] = [];
  if (s.corner) out.push(...grid(m, s.corner, { ...g, bays: baysFor(m.d, s.detail === 'far' ? 4 : 3), rails: false }));
  for (const [i, side] of SIDES.entries()) {
    if (side === s.corner) continue;
    const c = s.cover?.[i] ?? coverAt(s, side), ground = g.y > 2;
    if (bare(c)) {
      out.push(...grid(m, side, { ...g, bays: baysFor(m.d, 3.6), look: g.look === 'piers' ? 'punched' : g.look, rails: false, sills: false }));
      if (ground) out.push(on(m, side, 0, -1, m.d - 0.06, 1.5, 0.14, g.trim), ...(s.detail === 'far' ? [-0.2, 0.2] : [-0.29, 0, 0.29]).map((u) => on(m, side, m.d * u, 1.0, m.d * 0.17, 1.6, 0.12, u ? 'glass' : 'bark')));
      continue;
    }
    if (s.detail === 'far') {
      // Seen over roofs: a tall stair window in each third that shows, two for the three of them where one roof runs along.
      const top = g.y + g.floors * g.fh - 0.5, even = Math.max(...c) - Math.min(...c) < 1;
      const thirds = c.map((hidden, k) => [(k + 0.5) / 3 - 0.5, hidden] as const);
      const at = s.lean ? [even ? [0, c[0]] as const : thirds.reduce((a, b) => (b[1] < a[1] ? b : a))] : !even ? thirds : [[-0.2, c[0]] as const, [0.2, c[0]] as const];
      for (const [u, hidden] of at) {
        const y = Math.max(hidden + 0.3, 1);
        if (top - y > 1) out.push(on(m, side, m.d * u, y, Math.min(1.4, m.d * 0.14), top - y, 0.06, 'glass'));
      }
      continue;
    }
    // The columns stand in the thirds of the depth, from the street (−z) back.
    c.forEach((hidden, k) => {
      const u = m.d * ((k + 0.5) / 3 - 0.5), w = Math.min(1.7, m.d * 0.17);
      if (ground && hidden < 0.6) out.push(on(m, side, u, 1.0, w, 1.6, 0.06, 'glass'));
      for (let f = 0; f < g.floors; f++) {
        const y = g.y + f * g.fh + 0.8;
        if (y > hidden - 0.2) out.push(on(m, side, u, y, w, Math.min(1.8, g.fh - 1.1), 0.06, 'glass'));
      }
    });
  }
  return out;
}

/** The foot of the back wall: a door to the yard and a window each side of it. The floors above have the front's windows, run through. */
const yardside = (s: Site): Part[] => {
  const n = Math.max(1, Math.round((s.w - 2) / 5)), pitch = s.w / (n + 1), z = s.d / 2 + 0.05;
  const out = [box(-s.w / 2 + 0.95, -0.4, z, 1.05, 2.6, 0.5, 'bark')];
  for (let i = 1; i <= n + 1; i++) out.push(box(-s.w / 2 + 0.95 + (i * (s.w - 2)) / (n + 1), 1.1, z, Math.min(1.7, pitch * 0.55), 1.5, 0.5, 'glass'));
  return out;
};

const body = (m: Mass, y0: number, y1: number, tone: Tone) => box(m.x, y0, m.z, m.w, y1 - y0, m.d, tone);

/* ── New York ─────────────────────────────────────────────────────── */

/** Cast-iron loft: iron piers over glass, shops below, a deep cornice, a fire escape. */
function loft(s: Site, r: Rng): Part[] {
  const m: Mass = { x: 0, z: 0, w: s.w, d: s.d };
  const wall = pick(r, ['brick', 'brownstone', 'brick'] as const), iron = pick(r, ['cream', 'limestone', 'copper', 'granite', 'cream'] as const);
  const floors = s.storeys - 1, fh = (s.h - SHOP - 0.5) / floors;
  const g: Grid = { y: SHOP, floors, fh, bays: baysFor(s.w, 2.7), wall: iron, trim: iron, look: 'piers', rails: s.detail === 'street', plain: s.detail === 'far' };
  const out = [body(m, -1, s.h, wall), ...grid(m, 'through', g), ...ends(s, m, { ...g, wall, trim: iron, look: 'punched' }), ...shopfront(s, r, m, iron), ...cornice(s, s.h, iron, 0.95)];
  if (s.detail === 'street' && r() < 0.7) out.push(...fireEscape((r() < 0.5 ? -1 : 1) * s.w * 0.22, -s.d / 2, Math.min(4, s.w * 0.36), SHOP, floors, fh));
  return out.concat(roofscape(s, r, m, s.h, wall, iron));
}

/** Brick over a shop: punched windows, stone sills, a pressed-metal cornice, the fire escape down the middle. */
function tenement(s: Site, r: Rng, wall: Tone): Part[] {
  const m: Mass = { x: 0, z: 0, w: s.w, d: s.d };
  const trim = pick(r, [stoneOf(wall), 'cream', 'granite'] as const), metal = pick(r, ['copper', 'cream', 'iron', trim] as const);
  const floors = s.storeys - 1, fh = (s.h - SHOP - 0.3) / floors;
  const g: Grid = { y: SHOP, floors, fh, bays: baysFor(s.w, 2.1), wall, trim: trim === wall ? 'granite' : trim, look: 'punched', sills: true, rails: s.detail === 'street', plain: s.detail === 'far' };
  const out = [body(m, -1, s.h, wall), ...grid(m, 'through', g), ...ends(s, m, g), ...shopfront(s, r, m, metal), ...cornice(s, s.h + 0.1, metal)];
  if (s.detail === 'street' && r() < 0.75) out.push(...fireEscape(0, -s.d / 2, s.w * 0.56, SHOP, floors, fh));
  return out.concat(roofscape(s, r, m, s.h, wall, trim));
}

/** A brownstone: a stoop to the parlour floor, a hooded door, a planted areaway. */
function brownstone(s: Site, r: Rng, wall: Tone): Part[] {
  const m: Mass = { x: 0, z: 0, w: s.w, d: s.d }, zf = -s.d / 2, hand = r() < 0.5 ? -1 : 1;
  const trim = stoneOf(wall), lid = pick(r, ['iron', 'copper', trim] as const), bays = baysFor(s.w, 2.1), y0 = 0.75, fh = (s.h - y0 - 0.3) / s.storeys;
  const g: Grid = { y: y0, floors: s.storeys, fh, bays, wall, trim, look: 'punched', sills: true, rails: s.detail === 'street', plain: s.detail === 'far' };
  const out = [body(m, -1, s.h, wall), ...grid(m, 'through', g), ...ends(s, m, g), ...cornice(s, s.h + 0.1, lid)];
  const x = hand * (s.w / 2) * (1 - 1 / bays), land = 1.05;
  if (s.detail === 'far') out.push(on(m, 'through', 0, -1, s.w - 0.06, 1.7, 0.16, trim), on(m, 'front', x, 0.4, 1.3, 2.7, 0.3, lid));
  else {
    out.push(on(m, 'front', x, land, 1.6, 2.75, 0.34, trim), on(m, 'front', x, land, 1.05, 2.3, 0.4, pick(r, ['bark', 'iron', 'columbia', 'red'] as const)), on(m, 'front', x, land + 2.75, 2.0, 0.28, 0.7, trim));
    const run = s.detail === 'street' ? 0.3 : 0.4, n = s.detail === 'street' ? 4 : 3;
    out.push(box(x, -0.6, zf - 0.3, 1.7, 0.6 + land - 0.02, 0.5, trim), ...steps(x, 0, zf - 0.25 - n * run, 1.5, n, land / (n + 1), run, trim));
    for (const e of SIDES) out.push(box(x + e * 0.86, -0.6, zf - 0.25 - (n * run) / 2, 0.22, 1.25, n * run + 0.1, trim));
    out.push(box(-hand * s.w * 0.17, -0.5, zf - 0.8, s.w * 0.52, 0.72, 0.6, trim), box(-hand * s.w * 0.17, 0.2, zf - 0.8, s.w * 0.52 - 0.2, 0.42, 0.44, 'leafDeep'));
  }
  return out.concat(roofscape(s, r, m, s.h, wall, trim));
}

/** An apartment house: a stone base, a canopy to the kerb, brick above, a penthouse. */
function apartments(s: Site, r: Rng, wall: Tone): Part[] {
  const m: Mass = { x: 0, z: 0, w: s.w, d: s.d }, zf = -s.d / 2, trim = stoneOf(wall);
  const y0 = 3.7, floors = s.storeys - 1, fh = (s.h - y0 - 0.4) / floors;
  const g: Grid = { y: y0, floors, fh, bays: baysFor(s.w, s.detail === 'far' ? 3.4 : 2.6), wall, trim, look: 'punched', sills: true, rails: s.detail === 'street', plain: s.detail === 'far' };
  const stone: Mass = { ...m, w: s.w + 0.08, d: s.d + 0.36 };
  const out = [body(m, -1, s.h, wall), box(0, -1, 0, stone.w, y0 + 0.9, stone.d, trim), ...grid(m, 'through', g), ...ends(s, m, g), ...cornice(s, s.h + 0.1, trim, 0.6)];
  out.push(moulding(s, y0 - 0.12, 0.26, 0.42, trim === 'granite' ? 'limestone' : 'granite', true));
  if (s.corner) out.push(on(stone, s.corner, 0, 0.9, s.d * 0.66, 1.9, 0.05, 'glass'));
  if (s.detail === 'far') out.push(on(stone, 'front', 0, 0.7, s.w - 2, 2.1, 0.06, 'glass'));
  else {
    for (const e of SIDES) out.push(on(stone, 'front', e * (s.w * 0.25 + 0.55), 0.95, s.w / 2 - 2.1, 1.9, 0.06, 'glass'), on(stone, 'front', e * (s.w * 0.25 + 0.55), 0.8, s.w / 2 - 1.8, 0.18, 0.16, wall), on(stone, 'front', e * (s.w * 0.25 + 0.55), 0.9, 0.55, 2.0, 0.12, trim));
    out.push(on(stone, 'front', 0, -0.4, 1.9, 3.1, 0.08, 'bark'), on(stone, 'front', 0, 0.3, 1.4, 2.1, 0.13, 'glass'));
    out.push(box(0, 2.72, zf - 0.8, 2.3, 0.4, 1.2, pick(r, ['columbia', 'leafDeep', 'red'] as const)));
    for (const e of SIDES) out.push(cylinder(e * 1.0, -0.4, zf - 1.3, 0.1, 3.15, 'iron'), sphere(e * 1.75, 0.35, zf - 0.75, 0.8, 'leafDeep'), box(e * 1.75, -0.4, zf - 0.75, 0.6, 0.95, 0.6, 'granite'));
  }
  return out.concat(roofscape(s, r, m, s.h, wall, trim));
}

/** A tall one: it steps in as the zoning law asked, or stands up in glass. */
function tower(s: Site, r: Rng, wall: Tone): Part[] {
  const out: Part[] = [], trim = stoneOf(wall);
  const cut = [0.52 + r() * 0.12, 0.86], glass = r() < 0.3;
  const y = [0, s.h * cut[0]!, s.h * cut[1]!, s.h + 1.2];
  const skin: Tone = glass ? pick(r, ['cream', 'granite', 'slate'] as const) : wall;
  for (let i = 0; i < 3; i++) {
    const k = glass ? [1, 0.82, 0.6][i]! : [1, 0.76, 0.5][i]!;
    const m: Mass = { x: 0, z: 0, w: s.w * k, d: s.d * k }, y0 = i ? y[i]! : 3.7, floors = Math.max(1, Math.round((y[i + 1]! - y0 - 0.3) / CAP_FLOOR));
    const g: Grid = { y: y0, floors, fh: (y[i + 1]! - y0 - 0.2) / floors, bays: baysFor(m.w, 3), wall: skin, trim, look: glass ? 'bands' : 'piers', plain: !glass };
    out.push(body(m, i ? y[i]! - 0.4 : -1, y[i + 1]!, glass ? 'glass' : wall));
    // Every wall of a step shows over the roofs; the foot's party walls where nothing hides them.
    if (i) out.push(...gridRound(m, g));
    else {
      out.push(...grid(m, 'through', g));
      out.push(...ends(s, m, g));
    }
    out.push(box(0, y[i + 1]! - 0.1, 0, m.w + (i ? 0.7 : 0.08), 0.45, m.d + 0.7, trim), box(0, y[i + 1]! + 0.3, 0, m.w - 0.7, 0.13, m.d - 0.7, pick(r, ROOF)));
  }
  out.push(...(s.detail === 'far' ? (['front', ...SIDES.filter((e) => e === s.corner)] as Wall[]).map((e) => on({ x: 0, z: 0, w: s.w, d: s.d }, e, 0, 0.6, (e === 'front' ? s.w : s.d) - 1.4, 2.6, 0.08, 'glass')) : shopfront(s, r, { x: 0, z: 0, w: s.w, d: s.d }, trim)));
  const top = y[3]! + 0.36, w = s.w * 0.36, d = s.d * 0.36, end = r();
  if (glass) out.push(box(0, top, 0, w, 2, d, 'granite'), cylinder(0, top + 2, 0, 0.3, 6, 'iron'));
  else if (end < 0.4) out.push(box(0, top, 0, w, 1.6, d, wall), pyramid(0, top + 1.6, 0, w + 0.6, 4.6, d + 0.6, 'copper'));
  else if (end < 0.75) out.push(...tank(0, top, 0, 2.7));
  else out.push(box(0, top, 0, w, 2.4, d, trim), box(0, top + 2.4, 0, w * 0.55, 1.6, d * 0.55, wall));
  return out;
}
const CAP_FLOOR = 3.3;

/* ── San Francisco ────────────────────────────────────────────────── */

/** A square bay window up the front from y0 to y1: its windows wrap the sides, painted floors between them. */
function bay(m: Mass, x: number, w: number, y0: number, y1: number, floors: number, paint: Tone, trim: Tone, detail: Detail): Part[] {
  const proj = 0.95, zf = m.z - m.d / 2, fh = (y1 - y0) / floors, z = zf - proj / 2 + 0.15, D = proj + 0.3;
  const out: Part[] = [box(x, y0, z, w, y1 - y0, D, paint)];
  for (let f = 0; f < floors; f++) {
    const y = y0 + f * fh + 0.62, h = fh - 1.15;
    out.push(box(x, y, z, w - 0.44, h, D + 0.14, 'glass'));
    if (detail !== 'far') out.push(box(x, y, z + 0.1, w + 0.14, h, proj - 0.5, 'glass'), box(x, y + h + 0.06, z, w + 0.3, 0.2, D + 0.3, trim));
  }
  if (detail !== 'far') out.push(box(x, y0 + 0.1, z, 0.16, y1 - y0 - 0.3, D + 0.24, trim)); // the mullion up the middle
  if (detail === 'street') out.push(box(x, y0 - 0.1, z, w + 0.2, 0.2, D + 0.2, trim));
  return out;
}

/** A gable whose end faces the street: painted wall in the triangle, dark slopes over it. */
function streetGable(m: Mass, y: number, rise: number, paint: Tone, roof: Tone): Part[] {
  const slope = (e: 1 | -1, w: number, h: number, d: number, tone: Tone): Part => ({ shape: 'wedge', at: [m.x - (e * w) / 4, y, m.z], size: [d, h, w / 2], rot: [0, (e * Math.PI) / 2, 0], tone });
  return [...SIDES.map((e) => slope(e, m.w - 0.06, rise, m.d + 0.1, paint)), ...SIDES.map((e) => slope(e, m.w + 0.08, rise + 0.32, m.d - 0.5, roof))];
}

/** A painted house over its garage: a bay beside the door, a steep gable or a bracketed false front. */
function victorian(s: Site, r: Rng, paint: Tone): Part[] {
  const m: Mass = { x: 0, z: 0, w: s.w, d: s.d }, zf = -s.d / 2, hand = r() < 0.5 ? -1 : 1, trim: Tone = paint === 'cream' || paint === 'limestone' ? pick(r, ['slate', 'copper'] as const) : 'cream';
  const base = 2.95, floors = s.storeys - 1, top = s.h, fh = (top - base - 0.35) / floors, gabled = r() < 0.58;
  const bx = -hand * s.w * 0.19, bw = Math.min(3.4, s.w * 0.5), dx = hand * s.w * 0.29;
  const out: Part[] = [body(m, -1, top, paint), ...bay(m, bx, bw, base, top - 0.35, floors, paint, trim, s.detail)];
  for (let f = 0; f < floors; f++) {
    // The window over the door, and its pair on the back.
    const y = base + f * fh + 0.62;
    if (s.detail !== 'far') out.push(on(m, 'through', dx, y - 0.14, 1.35, fh - 0.85, 0.06, trim));
    out.push(on(m, 'through', dx, y, 0.95, fh - 1.15, 0.12, 'glass'));
    // Behind the bay, the back rooms' window: on the front the bay stands over it.
    if (s.detail !== 'far') out.push(on(m, 'through', bx, y, 1.7, fh - 1.15, 0.12, 'glass'));
  }
  out.push(...ends(s, m, { y: base, floors, fh, bays: baysFor(s.d, 3.6), wall: paint, trim, look: 'punched', sills: true, plain: s.detail === 'far' }));
  out.push(...foot(s, m, trim));
  // Street level: the garage under the bay, the front door up two steps.
  const garage: Tone = trim === 'cream' ? 'granite' : 'cream';
  out.push(on(m, 'front', bx, -0.5, bw - 0.5, 2.75, 0.14, garage));
  if (s.detail !== 'far') {
    out.push(on(m, 'front', bx, -0.5, bw - 0.1, 3.0, 0.07, trim), on(m, 'front', bx, 1.55, bw - 0.9, 0.36, 0.2, 'glass'), on(m, 'front', bx, 0.75, bw - 0.56, 0.08, 0.19, 'iron'));
    out.push(on(m, 'front', dx, 0.3, 1.5, 2.45, 0.1, trim), on(m, 'front', dx, 0.3, 1.05, 2.1, 0.17, pick(r, (['bark', 'iron', 'columbia', 'red'] as const).filter((x) => x !== paint))), on(m, 'front', dx, 2.62, 1.8, 0.24, 0.75, trim));
    out.push(box(dx, -0.5, zf - 0.4, 1.7, 0.66, 0.9, 'granite'), box(dx, -0.4, zf - 0.22, 1.5, 0.72, 0.5, 'granite'));
  }
  if (gabled) {
    const rise = Math.min(3.4, s.w * 0.52);
    out.push(...streetGable(m, top, rise, paint, paint === 'slate' ? 'granite' : 'slate'), moulding(s, top - 0.2, 0.32, 0.5, trim, true));
    if (s.detail !== 'far') out.push(on(m, 'front', 0, top + 0.5, 1.4, 1.5, 0.12, trim), on(m, 'front', 0, top + 0.62, 0.95, 1.2, 0.18, 'glass'));
    if (s.detail === 'street') out.push(cone(0, top + rise + 0.15, zf + 0.25, 0.3, 1.1, trim));
    if (r() < 0.6) out.push(...chimney(-hand * s.w * 0.27, top + 0.5, s.d * 0.18, 3));
  } else {
    out.push(on(m, 'front', 0, top - 0.3, s.w - 0.1, 1.1, 0.1, paint), ...cornice(s, top + 0.75, trim, 1.15));
    if (r() < 0.5 && s.detail !== 'far') out.push(on(m, 'front', 0, top + 0.95, s.w * 0.36, 0.6, 0.2, paint), on(m, 'front', 0, top + 1.55, s.w * 0.44, 0.22, 0.4, trim));
    out.push(...roofscape(s, r, m, top, paint, trim));
  }
  return out;
}

/** Flats: bays in a row up a painted or stucco front, garages under them, a mission parapet or a cornice. */
function flats(s: Site, r: Rng, paint: Tone): Part[] {
  const m: Mass = { x: 0, z: 0, w: s.w, d: s.d }, zf = -s.d / 2, trim = trimOf(paint);
  const base = 3.2, floors = s.storeys - 1, fh = (s.h - base - 0.5) / floors, n = s.w > 13.5 && s.detail !== 'far' ? 3 : 2, pitch = s.w / n, bw = Math.min(3.6, pitch * 0.58);
  const out: Part[] = [body(m, -1, s.h, paint)];
  for (let i = 0; i < n; i++) out.push(...bay(m, (i - (n - 1) / 2) * pitch, bw, base, s.h - 0.55, floors, paint, trim, s.detail === 'street' ? 'near' : 'far'));
  // Windows between the bays, on the back too.
  for (let i = 0; i < n - 1; i++) {
    const x = (i - (n - 2) / 2) * pitch;
    out.push(on(m, 'through', x, base + 0.5, 1.1, s.h - base - 1.3, 0.06, 'glass'));
  }
  for (let f = 0; f <= floors; f++) out.push(on(m, 'through', 0, base + f * fh - 0.42, s.w - 0.1, 0.84, 0.13, f ? paint : trim));
  out.push(...ends(s, m, { y: base, floors, fh, bays: baysFor(s.d, 3.6), wall: paint, trim, look: 'punched', sills: true, plain: s.detail === 'far' }));
  if (s.detail === 'far' || r() < 0.45) out.push(...shopfront(s, r, m, trim));
  else {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * pitch;
      out.push(on(m, 'front', x, -0.5, bw - 0.2, 2.85, 0.08, trim), on(m, 'front', x, -0.5, bw - 0.6, 2.6, 0.15, trim === 'cream' ? 'granite' : 'cream'), on(m, 'front', x, 1.45, bw - 0.9, 0.36, 0.21, 'glass'));
    }
    out.push(...foot(s, m, trim));
    const x = n === 2 ? 0 : pitch / 2;
    out.push(on(m, 'front', x, -0.3, 1.5, 3.0, 0.12, trim), on(m, 'front', x, -0.3, 1.1, 2.6, 0.18, 'bark'), on(m, 'front', x, 2.6, 1.9, 0.26, 0.8, trim), box(x, -0.5, zf - 0.4, 1.8, 0.62, 0.9, 'granite'));
  }
  if (r() < 0.4) {
    // Mission revival: a stepped parapet, tiles over it.
    out.push(on(m, 'front', 0, s.h - 0.1, s.w - 0.1, 0.8, 0.1, paint), on(m, 'front', 0, s.h + 0.7, s.w * 0.42, 0.9, 0.1, paint), on(m, 'front', 0, s.h + 1.6, s.w * 0.46, 0.22, 0.3, 'red'));
    for (const e of SIDES) out.push(on(m, 'front', e * (s.w * 0.36), s.h + 0.7, s.w * 0.25, 0.2, 0.3, 'red'));
  } else out.push(...cornice(s, s.h + 0.1, trim, 1.15));
  return out.concat(roofscape(s, r, m, s.h, paint, trim));
}

/** South of Market: floors of glass between pale slabs, a planted roof. */
function modern(s: Site, r: Rng): Part[] {
  const m: Mass = { x: 0, z: 0, w: s.w, d: s.d }, edge = pick(r, ['cream', 'granite', 'limestone'] as const), warm = pick(r, ['bark', 'copper', 'slate'] as const);
  const base = 3.6, floors = s.storeys - 1, fh = (s.h - base - 0.2) / floors, side = s.corner ? -s.corner : r() < 0.5 ? -1 : 1;
  const out: Part[] = [body(m, -1, s.h, 'glass')];
  for (let f = 0; f <= floors; f++) out.push(on(m, 'through', 0, base + f * fh - 0.3, s.w + 0.08, 0.6, f % 2 ? 0.45 : 0.2, edge));
  // A solid stair tower, thin fins between the panes.
  out.push(on(m, 'through', side * (s.w / 2 - 1.35), -1, 2.6, s.h + 1.9, 0.48, warm));
  const n = s.detail === 'far' ? 3 : Math.min(6, Math.round(s.w / 2.2));
  for (let i = 0; i < n; i++) out.push(on(m, 'through', -side * 1.3 + (s.w - 2.9) * ((i + 0.5) / n - 0.5), -1, 0.18, s.h + 1, 0.14, edge));
  if (s.corner) for (let i = 0; i < 3; i++) out.push(on(m, s.corner, (i - 1) * s.d * 0.3, -1, 0.2, s.h + 1, 0.12, edge));
  for (let f = 0; f <= floors; f++) if (s.corner) out.push(on(m, s.corner, 0, base + f * fh - 0.25, s.d - 0.1, 0.5, 0.2, edge));
  for (const e of SIDES) {
    if (e === s.corner) continue;
    const hidden = Math.min(...coverAt(s, e));
    for (let f = 0; f <= floors; f++) if (base + f * fh - 0.3 > hidden) out.push(on(m, e, 0, base + f * fh - 0.25, s.d - 0.1, 0.5, 0.05, edge));
    if (bare(coverAt(s, e))) for (let i = 0; i < 4; i++) out.push(on(m, e, (i / 3 - 0.5) * (s.d - 0.4), -1, 0.24, s.h + 0.8, 0.12, edge));
  }
  if (s.detail !== 'far') out.push(on(m, 'front', -side * s.w * 0.2, -0.3, 1.8, 2.8, 0.12, 'iron'), on(m, 'front', -side * s.w * 0.2, 2.6, 2.8, 0.2, 1.0, warm), on(m, 'front', -side * 1.4, -1, s.w - 3.2, 1.4, 0.16, edge));
  return out.concat(roofscape(s, r, m, s.h, edge, edge));
}

/** The building a site gets, facing its street. */
export function buildingParts(s: Site): Part[] {
  const r = mulberry32(s.seed), roll = r();
  // Authored facing −z; `turned` swaps the ends, so hand it the ends swapped.
  const flip = s.front === 1;
  const site: Site = flip ? { ...s, front: -1, corner: -s.corner as Site['corner'], cover: s.cover && [s.cover[1], s.cover[0]] } : s;
  let parts: Part[];
  if (s.city === 'new-york') {
    const wall = pick(r, s.kind === 'slab' ? NY_SLAB : NY_ROW);
    if (s.kind === 'slab') parts = s.storeys > 7 ? tower(site, r, wall) : roll < 0.5 ? loft(site, r) : apartments(site, r, wall);
    else parts = roll < 0.5 && s.storeys > 2 ? tenement(site, r, wall) : brownstone(site, r, wall);
  } else {
    if (s.kind === 'slab') parts = roll < 0.3 ? modern(site, r) : flats(site, r, pick(r, SF_SLAB));
    else parts = victorian(site, r, pick(r, SF_ROW));
  }
  if (s.detail !== 'far') parts = parts.concat(yardside(s));
  return flip ? turned(parts) : parts;
}
