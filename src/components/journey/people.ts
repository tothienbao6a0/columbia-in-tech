/*
 * Who is met on the way through About, as plain data: on Low's steps, at brunch
 * on Broadway, by the bay; and the table brunch is at. No three.js here.
 */
import { box, cylinder, mulberry32, type Part } from '../walk/kit';
import { treadAt } from './campus';
import { CAMPUS, type Site, inSite, siteAt } from './flight';

/** Someone's place: at x, y, z in a site's own axes, turned `face` radians from its z toward its x. */
export type Place = { site: Site; x: number; y: number; z: number; face: number; sit?: number; talk?: boolean; glass?: boolean };

const r = mulberry32(17);
const at = (site: Site, x: number, y: number, z: number, face: number, more: Partial<Place> = {}): Place => ({ site, x, y, z, face, ...more });
/** A few in a circle, talking. */
const ring = (site: Site, x: number, z: number, n: number, rad: number, from: number, y = 0): Place[] =>
  Array.from({ length: n }, (_, i) => {
    const a = from + (i / n) * 6.283 + (r() - 0.5) * 0.4, d = rad * (0.92 + r() * 0.2);
    return at(site, x + d * Math.sin(a), y, z + d * Math.cos(a), a + Math.PI + (r() - 0.5) * 0.4, { talk: i % 2 === 0, glass: r() < 0.4 });
  });

/** The campus at the size of people: the same place in true metres. */
const LOW: Site = { ...CAMPUS, scale: 1 };
const k = CAMPUS.scale;
const onSteps = (x: number, z: number, turn = 0, more: Partial<Place> = {}) => at(LOW, x * k, treadAt(z) * k, z * k, Math.PI + turn, { sit: 0.42, ...more });

const students: Place[] = [
  onSteps(-7, -31, 0.2, { talk: true }), onSteps(-9.4, -31, -0.3), onSteps(-8.4, -29.4, 0.1, { glass: true }),
  onSteps(5.4, -32, 0.3, { talk: true }), onSteps(7.6, -32, -0.4), onSteps(15, -30, -0.2, { glass: true }), onSteps(17.2, -30, 0.3, { talk: true }),
  onSteps(-16.5, -20.5, 0.25), onSteps(-14.4, -20.5, -0.35, { talk: true }), onSteps(11, -19.5, 0.3), onSteps(13.2, -19.5, -0.3, { talk: true }), onSteps(9, -20.6, 0, { glass: true }),
  onSteps(26, -36, 0.2), onSteps(28.3, -36, -0.3, { talk: true }), onSteps(-27, -36, 0, { talk: true }),
  ...ring(LOW, -9.5, -27, 4, 0.8, 0.3), ...ring(LOW, 13, -30, 3, 0.72, 1.2), ...ring(LOW, -19, -31.5, 3, 0.7, 2), ...ring(LOW, 6.5, -24, 2, 0.6, 1.5),
];

/** Brunch: a long table on the pavement outside the diner. */
export const TABLE: Site = siteAt(75.4, -13.6, 0.02);
const LONG = 5.9, SEATS = 5;
const friends: Place[] = [-1, 1].flatMap((s) => Array.from({ length: SEATS }, (_, i) => at(TABLE, s * 0.82, 0, ((i + 0.5) / SEATS - 0.5) * LONG, (-s * Math.PI) / 2 + (r() - 0.5) * 0.5, { sit: 0.46, talk: (i + (s > 0 ? 1 : 0)) % 2 === 0, glass: r() < 0.5 })));
friends.push(at(TABLE, 0.1, 0, -LONG / 2 - 0.95, 0.15, { talk: true, glass: true }), at(TABLE, -0.2, 0, LONG / 2 + 0.62, Math.PI, { sit: 0.46 }));

export const table: readonly Part[] = (() => {
  const out: Part[] = [box(0, 0.7, 0, 0.95, 0.06, LONG + 0.3, 'cream'), box(0, 0.62, 0, 1, 0.1, LONG + 0.35, 'columbia')];
  for (const s of [-1, 1]) for (const z of [-2.5, 0, 2.5]) out.push(box(s * 0.38, 0, z, 0.07, 0.64, 0.07, 'bark'));
  for (let i = 0; i < SEATS; i++)
    for (const s of [-1, 1]) {
      const z = ((i + 0.5) / SEATS - 0.5) * LONG, x = s * 0.88;
      out.push(box(x, 0.4, z, 0.44, 0.05, 0.44, 'bark'), box(x + s * 0.22, 0.42, z, 0.05, 0.5, 0.44, 'bark'));
      for (const u of [-1, 1]) for (const v of [-1, 1]) out.push(box(x + u * 0.18, 0, z + v * 0.18, 0.04, 0.4, 0.04, 'bark'));
      out.push(cylinder(s * 0.3, 0.76, z, 0.28, 0.02, 'limestone'), cylinder(s * 0.3, 0.78, z, 0.19, 0.03, i % 2 ? 'bronze' : 'red'), cylinder(s * 0.16, 0.76, z + 0.2, 0.075, 0.12, i % 3 ? 'columbia' : 'bronze'));
    }
  for (const z of [-1.9, 0.1, 1.8]) out.push(cylinder(0, 0.76, z, 0.12, 0.22, 'glass'), { shape: 'sphere', at: [0, 0.94, z], size: [0.3, 0.26, 0.3], tone: z ? 'leaf' : 'red' });
  return out;
})();

/** By the bay, a hike's end: some look at the bridge, some at each other. */
export const BAY: Site = siteAt(228, 2.6, 0.02);
const hikers: Place[] = [
  ...ring(BAY, 0.4, -1.5, 4, 0.8, 0.6), ...ring(BAY, -0.6, 3.2, 3, 0.72, 0.2), ...ring(BAY, 2.6, 5.4, 2, 0.6, 1),
  at(BAY, -2.9, 0, 1.2, -1.2, { glass: true }), at(BAY, -2.9, 0, 2, -1.7, { talk: true }), at(BAY, -2.8, 0, 6.6, -1.3),
];

/** At which points of the scroll each lot can be seen. */
export const LOTS: readonly { from: number; to: number; people: readonly Place[] }[] = [
  { from: -1, to: 1.7, people: students },
  { from: 1.3, to: 4.3, people: friends },
  { from: 5.5, to: 8, people: hikers },
];

/** The lion is at every stop, before us: where, and which way it faces. */
export const LION: readonly { from: number; site: Site; x: number; y: number; z: number; face: number }[] = [
  { from: -1, site: LOW, x: -5.4, y: 0, z: -26.4, face: Math.PI - 0.7 },
  { from: 1.5, site: TABLE, x: 2.9, y: 0, z: -2.5, face: -1.9 },
  { from: 4.9, site: BAY, x: -1.4, y: 0, z: -4.4, face: -0.9 },
];
export const placeIn = (p: { site: Site; x: number; y: number; z: number }) => inSite(p.site, p.x, p.y, p.z);
