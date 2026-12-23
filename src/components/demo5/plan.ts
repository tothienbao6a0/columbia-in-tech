/*
 * Who stands where. Takes the words as measured on the page and gives the
 * square: the ground nobody may stand on, the streets of walkers, and a place
 * for everyone who is standing. Pure; the same page always gives the same square.
 */
import { type Poly, away, inside, keepOut } from './ground';
import { type Lie, type Random, depth, random } from './random';
import { type Point, type Rect, SHADOW, TALL, metre, toGround } from './view';

type Words = Rect & { /** Pixels to keep clear on every side. */ air: number };
/** The page as measured, in pixels. */
export type Page = {
  width: number;
  height: number;
  words: Words[];
  /** The stretches of page people walk through, and how busy each is (people to a square metre, and the share of them standing). */
  streams: { top: number; bottom: number; density: number; standing: number; lie: Lie }[];
  /** The middle of the twelve. */
  friends?: { x: number; y: number };
  /** Where everyone gathers. */
  gather?: { top: number; bottom: number };
};
export type Spot = Point & {
  heading: number; talk: boolean; group: number;
  /** Which of the bodies they have, when it matters. */
  as?: number;
  /** Not there yet: the way they come, from where they start. */
  way?: Point[];
};
export type Stream = { top: number; bottom: number; walkers: number; lie: Lie };
export type Square = {
  scale: number;
  width: number;
  depth: number;
  walls: Poly[];
  streams: Stream[];
  /** Everyone with a place of their own, in a fixed order: passers-by who stopped, the twelve, the gathering. */
  spots: Spot[];
  /** Where the gathering begins in `spots`. */
  gathering: number;
};

/** Room past the edges, in metres. Shadows fall from right to left, so people just off the right still show. */
export const PAST = { left: 1.4, right: 5.2, top: 2.6 };
/** Closest two people in a crowd stand, and how many of them there are to a square metre. */
const ELBOW = 0.74, PRESS = 0.9;
/** Still on their way to the gathering. */
export const LATE = 8;

/** People standing together: a loose ring, facing in, nobody quite in place. */
function ring(n: number, centre: Point, group: number, rnd: Random): Spot[] {
  const turn = rnd() * 7, r = n < 3 ? 0.46 : 0.62;
  return Array.from({ length: n }, (_, i) => {
    const a = turn + ((i + (rnd() - 0.5) * 0.34) / n) * Math.PI * 2, far = r * (0.94 + rnd() * 0.2);
    const x = centre.x + Math.sin(a) * far, z = centre.z + Math.cos(a) * far;
    return { x, z, heading: Math.atan2(centre.x - x, centre.z - z) + (rnd() - 0.5) * 0.5, talk: true, group };
  });
}

/** The twelve: four loose threes in one ring, everyone facing everyone and no two alike. Longer down the page, so nobody hides anybody. */
export function twelve(centre: Point, group: number, rnd: Random): Spot[] {
  return Array.from({ length: 12 }, (_, i) => {
    const three = Math.floor(i / 3), a = 0.5 + (three * Math.PI) / 2 + ((i % 3) - 1) * 0.36 + (rnd() - 0.5) * 0.1, far = [1, 1.12, 0.9, 1.08][three]! + (i % 3 === 1 ? 0.2 : -0.04) + rnd() * 0.08;
    const x = centre.x + Math.sin(a) * far * 1.85, z = centre.z + Math.cos(a) * far * 2.35;
    return { x, z, heading: Math.atan2(centre.x - x, centre.z - z) + (rnd() - 0.5) * 0.6, talk: true, group, as: i };
  });
}

export function plan(page: Page, seed = 7): Square {
  const rnd = random(seed);
  const scale = metre(page.width);
  const ground = (x: number, y: number) => toGround(x, y, scale);
  const { x: width, z: deep } = ground(page.width, page.height);
  const walls = page.words.map((w) => keepOut(w, scale, w.air));
  const free = (p: Point, room = 0) => walls.every((w) => away(w, p.x, p.z) > room);
  const spots: Spot[] = [];
  let group = 1;

  const streams = page.streams.map(({ top, bottom, density, standing, lie }) => {
    const z0 = top <= 0 ? -PAST.top : ground(0, top).z, z1 = ground(0, bottom).z, w = width + PAST.left + PAST.right;
    let open = 0;
    const tries = 1500;
    for (let i = 0; i < tries; i++) if (free({ x: rnd() * w - PAST.left, z: z0 + rnd() * (z1 - z0) })) open++;
    const people = Math.round((open / tries) * w * (z1 - z0) * density);
    let still = Math.round(people * standing);
    for (let i = 0; i < 600 && still > 0; i++) {
      const p = { x: rnd() * width, z: Math.max(0, z0) + depth(lie, rnd) * (z1 - Math.max(0, z0)) }, n = Math.min(still, rnd() < 0.62 ? 2 : 3);
      // Nobody stands talking in a doorway, nor beside another knot.
      if (!free(p, 1.9) || spots.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 4.2)) continue;
      spots.push(...(n > 1 ? ring(n, p, group++, rnd) : [{ ...p, heading: rnd() * 6.28, talk: false, group: 0 }]));
      still -= n;
    }
    return { top: z0, bottom: z1, walkers: Math.round(people * (1 - standing)), lie };
  });

  if (page.friends) spots.push(...twelve(ground(page.friends.x, page.friends.y), group++, rnd));
  const first = spots.length;
  if (page.gather) {
    const { top, bottom } = page.gather, words = page.words.filter((w) => w.top > top && w.bottom < bottom);
    spots.push(...gathering({ z0: ground(0, top).z, z1: ground(0, bottom).z, width }, words, scale, group, rnd));
  }
  return { scale, width, depth: deep, walls, streams, spots, gathering: first };
}

/** The open way into the gathering: from beside the words out towards the sun, so that no shadow crosses it. */
type Lane = { from: Point; ux: number; uz: number; /** How far along the first of them may stop. */ stop: number };
function lane(words: Rect[], walls: Poly[], width: number, scale: number): Lane {
  const long = Math.hypot(SHADOW.x, SHADOW.z), ux = -SHADOW.x / long, uz = -SHADOW.z / long;
  const widest = words.reduce((a, b) => (b.right > a.right ? b : a)), end = toGround(widest.right, widest.bottom, scale);
  // Beside the last word if there is room; on a narrow page, under everything.
  if (width - end.x > 5) return { from: { x: end.x + 1.5, z: end.z + 0.3 }, ux, uz, stop: long * TALL };
  const x = 0.8, z = Math.max(...walls.flat().map((p) => p.z - ((p.x - x) * uz) / ux));
  return { from: { x, z: z + 1.1 }, ux, uz, stop: 0.6 };
}

/** Everyone who is there: as even as people are, turned towards the words, round open ground that nobody laid out. */
function gathering({ z0, z1, width }: { z0: number; z1: number; width: number }, words: Words[], scale: number, group: number, rnd: Random): Spot[] {
  if (!words.length) return [];
  const walls = words.map((w) => keepOut(w, scale, w.air)), way = lane(words, walls, width, scale);
  const left = Math.min(...words.map((w) => w.left)) / scale, right = Math.max(...words.map((w) => w.right)) / scale;
  const middle = words.reduce((s, w) => s + toGround(0, (w.top + w.bottom) / 2, scale).z, 0) / words.length;
  /** Metres from the edge of the open ground; less than 0 on it. */
  const edge = (x: number, z: number) => {
    // The words' shapes run together into one, a little larger here and smaller there.
    const all = -1.5 * Math.log(walls.reduce((s, w) => s + Math.exp(-Math.max(-9, away(w, x, z)) / 1.5), 0));
    const wander = Math.sin(x * 0.42 + 1.4 * Math.sin(z * 0.31)) + Math.sin(z * 0.66 + x * 0.23 + 2) * 0.7 + Math.sin(x * 1.3 - z * 0.9) * 0.3;
    const t = (x - way.from.x) * way.ux + (z - way.from.z) * way.uz, s = Math.abs((x - way.from.x) * way.uz - (z - way.from.z) * way.ux);
    const open = t < 0 ? Math.hypot(t, s) - 1.8 : s - 1.8 - 0.25 * Math.sin(t * 0.7) - Math.min(1.2, t * 0.05);
    return Math.min(all - 1 - wander * 0.6, open);
  };
  const face = (p: Point, loose: number) => {
    const quarter = (right - left) / 4, x = Math.min(right - quarter, Math.max(left + quarter, p.x));
    return Math.atan2(x - p.x, middle - p.z) + (rnd() - 0.5) * loose;
  };
  const out: Spot[] = [];
  for (let i = 0; i < LATE; i++) {
    const on = (t: number, s: number): Point => ({ x: way.from.x + way.ux * t + way.uz * s, z: way.from.z + way.uz * t - way.ux * s });
    const t = way.stop + Math.floor(i / 2) * 0.95 + rnd() * 0.3, s = (i % 2 ? 1 : -1) * (0.45 + rnd() * 0.4), home = on(t, s), far = (width + 1 - way.from.x) / way.ux;
    out.push({ ...home, heading: face(home, 0.5), talk: false, group: 0, way: [on(Math.max(t + 3, far * (0.45 + i * 0.16) + rnd() * 1.5), s * 0.8), on(t + 1.2, s), home] });
  }
  const grid = new Map<string, Point>(), w = width + PAST.left + PAST.right, count = Math.round(w * (z1 - z0) * PRESS);
  for (let i = 0; i < count * 40 && out.length < count; i++) {
    const p = { x: -PAST.left + rnd() * w, z: z0 + rnd() * (z1 - z0) };
    // Fewer at the back, and nobody behind them.
    const ragged = 2 + 1.3 * Math.sin(p.x * 0.31 + 1) + 0.9 * Math.sin(p.x * 0.83);
    if (rnd() > (Math.min(1, Math.max(0, p.z - z0 - ragged) / 9) * Math.min(1, Math.max(0, z1 - p.z - ragged) / 11)) ** 1.4) continue;
    const by = edge(p.x, p.z);
    if (by < 0 || (by < 1.1 && rnd() > 0.35 + by * 0.5) || walls.some((q) => inside(q, p.x, p.z))) continue;
    const cx = Math.floor(p.x / ELBOW), cz = Math.floor(p.z / ELBOW);
    let ok = !grid.has(`${cx},${cz}`);
    for (let a = -1; a < 2 && ok; a++) for (let b = -1; b < 2 && ok; b++) {
      const q = grid.get(`${cx + a},${cz + b}`);
      if (q && Math.hypot(q.x - p.x, q.z - p.z) < ELBOW) ok = false;
    }
    if (!ok) continue;
    grid.set(`${cx},${cz}`, p);
    // At the front they all look in; further back some talk to whoever is next to them.
    out.push({ ...p, heading: face(p, by > 3 && rnd() < 0.25 ? 4 : 0.9), talk: by > 1.5 && rnd() < 0.35, group });
  }
  return out;
}
