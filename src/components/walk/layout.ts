/**
 * What stands where on Morningside: the street plan as data. Each entry
 * places a prop by distance along the loop (s) and offset from it; the
 * engine stands it up (rigid, facing the road, on a stone plinth) or lays
 * it along the road (bent to the curve). Also the letters' spots, the
 * delivery spot at Low Library's steps, and which ground is solid.
 */
import { cities } from '@/data/site';
import type { Part, Prop } from './kit';
import { butlerLibrary } from './props/butler-library';
import { campusHall } from './props/campus-hall';
import { collegeGate } from './props/college-gate';
import { collegeWalk } from './props/college-walk';
import { lowLibrary } from './props/low-library';
import { brownstoneRow, prewarApartment, riversideEdge, storefronts } from './props/broadway';
import { bench, bikeRack, halalCart, hedge, hydrant, lampPost, newsBox, planeTree, subwayEntrance, trashCan } from './props/street';
import { bikeDock, busShelter, cafeTables, flagpole, foodTruck, mailbox, planter, sidewalkShed, steamStack, streetSign, sundial, thinker, trafficLight } from './props/extra';
import type { PlacedPart } from './render';
import { K, LOOP, R, norm, onLoop, propFrame, zoneAt, type Placement, type Vec3 } from './world';

/** Where letters are delivered: the foot of Low Library's steps. */
export const HUB = { s: 0, offset: 12 };

/** One letter per alumni city, spread round the loop, on the road. */
export const LETTERS = cities
  .filter((c) => c.name !== 'New York')
  .map((c, i, all) => {
    const s = 40 + ((LOOP - 80) * i) / Math.max(1, all.length - 1);
    // Along Riverside the walkable lane is the promenade by the wall, so letters wait there.
    const offset = zoneAt(s) === 'riverside' ? 4 : i % 2 ? 2.5 : -2.5;
    return { city: c.name, s, offset };
  });

type Maker = (pl: Placement) => Prop;

const MAKERS: Record<string, Maker> = {
  lowLibrary: () => lowLibrary(),
  butlerLibrary: () => butlerLibrary(),
  campusHall: (pl) => campusHall({ seed: pl.seed ?? 1, ...(pl.opts ?? {}) }),
  collegeGate: () => collegeGate(),
  collegeWalk: (pl) => collegeWalk({ length: pl.opts?.length ?? 40, seed: pl.seed ?? 1 }),
  brownstoneRow: (pl) => brownstoneRow({ seed: pl.seed ?? 1, ...(pl.opts ?? {}) }),
  prewarApartment: (pl) => prewarApartment({ seed: pl.seed ?? 1 }),
  storefronts: (pl) => storefronts({ seed: pl.seed ?? 1, ...(pl.opts ?? {}) }),
  riversideEdge: (pl) => riversideEdge(pl.opts?.length ?? 40),
  planeTree: (pl) => planeTree(pl.seed ?? 1),
  hedge: (pl) => hedge(pl.opts?.length ?? 6),
  lampPost: () => lampPost(),
  bench: () => bench(),
  hydrant: () => hydrant(),
  trashCan: () => trashCan(),
  bikeRack: (pl) => bikeRack(pl.opts?.n ?? 4),
  subwayEntrance: () => subwayEntrance(),
  halalCart: () => halalCart(),
  newsBox: () => newsBox(),
  thinker: () => thinker(),
  sundial: () => sundial(),
  flagpole: () => flagpole(),
  mailbox: () => mailbox(),
  busShelter: () => busShelter(),
  streetSign: (pl) => streetSign(pl.seed ?? 1),
  trafficLight: () => trafficLight(),
  sidewalkShed: (pl) => sidewalkShed(pl.opts?.length ?? 12),
  bikeDock: (pl) => bikeDock(pl.opts?.n ?? 8),
  cafeTables: (pl) => cafeTables(pl.opts?.n ?? 4),
  foodTruck: () => foodTruck(),
  planter: (pl) => planter(pl.seed ?? 1),
  steamStack: () => steamStack(),
};

/** Props that are scenery, not walls: the lion walks past (trees block only at the trunk). */
const SOFT = new Set([
  'collegeWalk', 'riversideEdge', 'hedge', 'collegeGate', 'lampPost', 'bench', 'hydrant', 'trashCan', 'bikeRack', 'newsBox',
  'sundial', 'flagpole', 'mailbox', 'streetSign', 'trafficLight', 'sidewalkShed', 'bikeDock', 'cafeTables', 'planter', 'steamStack',
]);
/** Only big buildings get a base under them; small props sit on the ground as they are. */
const PLINTH_AREA = 60;
const TRUNK = 0.7;

function streetRow(from: number, to: number, every: number, offset: number, prop: string, seed0 = 1): Placement[] {
  const out: Placement[] = [];
  for (let s = from, i = 0; s <= to; s += every, i++) out.push({ prop, s, offset, seed: seed0 + i });
  return out;
}

/** Monuments shrink to tiny-planet scale; street furniture and the lion stay true size. */
const SCALE: Record<string, number> = { lowLibrary: 0.62, butlerLibrary: 0.6, campusHall: 0.72, prewarApartment: 0.74, brownstoneRow: 0.9, storefronts: 0.95 };

/** Laid-along strips, end to end, covering [from, to]. */
function strip(prop: string, from: number, to: number, offset: number, piece: number, seed0 = 1): Placement[] {
  const out: Placement[] = [];
  for (let s = from, i = 0; s < to - 1; s += piece, i++) out.push({ prop, s, offset, along: true, seed: seed0 + i, opts: { length: Math.min(piece, to - s) } });
  return out;
}

/** The plan, zone by zone, s increasing: College Walk → Broadway → Riverside → Morningside → back. */
const RAW: Placement[] = [
  // College Walk: Low Library north (right) up its steps, Butler south (left) across the lawns.
  ...strip('collegeWalk', -70 * K, 70 * K, 0, 40, 3).map((p) => ({ ...p, s: p.s / K })),
  { prop: 'lowLibrary', s: 0, offset: 32 }, // steps end ~13 m out: the hub (offset 12) is open ground
  { prop: 'butlerLibrary', s: 0, offset: -42 },
  { prop: 'campusHall', s: -44, offset: 24, seed: 2 },
  { prop: 'campusHall', s: 44, offset: 24, seed: 3 },
  { prop: 'campusHall', s: -44, offset: -26, seed: 4, opts: { storeys: 4 } },
  { prop: 'campusHall', s: 44, offset: -26, seed: 5, opts: { storeys: 4 } },
  // Trees line the lawns, but the axis to Low's steps and Alma Mater stays open.
  ...streetRow(-58, 58, 14, 11, 'planeTree', 10).filter((p) => Math.abs(p.s) > 10),
  ...streetRow(-58, 58, 14, -11, 'planeTree', 30),
  { prop: 'hedge', s: -24, offset: 8.5, opts: { length: 10 } },
  { prop: 'hedge', s: 24, offset: 8.5, opts: { length: 10 } },
  { prop: 'hedge', s: -24, offset: -8.5, opts: { length: 10 } },
  { prop: 'hedge', s: 24, offset: -8.5, opts: { length: 10 } },
  { prop: 'bikeRack', s: 34, offset: -8, opts: { n: 5 } },
  { prop: 'sundial', s: -14, offset: -5 },
  { prop: 'flagpole', s: -16, offset: 14 },
  { prop: 'thinker', s: 30, offset: 15 },
  { prop: 'planter', s: -30, offset: 7.8, seed: 1 },
  { prop: 'planter', s: 30, offset: -7.8, seed: 2 },
  { prop: 'cafeTables', s: -36, offset: -14, opts: { n: 3 } },
  // Asymmetric campus life: a food truck by the gate, bikes, bins and papers where people gather.
  { prop: 'foodTruck', s: 60, offset: 9.5 },
  { prop: 'bikeRack', s: -46, offset: 8, opts: { n: 4 } },
  { prop: 'newsBox', s: 62, offset: -7.6 },
  { prop: 'trashCan', s: 20, offset: 7.6 },
  { prop: 'trashCan', s: -38, offset: -7.6 },
  { prop: 'planter', s: 64, offset: 7.8, seed: 4 },
  { prop: 'collegeGate', s: 70, offset: 0, along: true },

  // Broadway: shops and pre-war apartments, the subway at 116th, a halal cart, hydrants and lamps.
  { prop: 'prewarApartment', s: 96, offset: 20, seed: 1 },
  { prop: 'storefronts', s: 128, offset: 15, seed: 2, opts: { shops: 4 } },
  { prop: 'prewarApartment', s: 168, offset: 20, seed: 3 },
  { prop: 'storefronts', s: 92, offset: -15, seed: 4, opts: { shops: 4 } },
  { prop: 'brownstoneRow', s: 130, offset: -18, seed: 5, opts: { houses: 4 } },
  { prop: 'storefronts', s: 170, offset: -15, seed: 6, opts: { shops: 4 } },
  ...streetRow(82, 194, 12, 7.6, 'lampPost'),
  ...streetRow(88, 194, 12, -7.6, 'lampPost'),
  ...streetRow(86, 194, 14, -9, 'planeTree', 50),
  { prop: 'subwayEntrance', s: 104, offset: -8.2 },
  { prop: 'halalCart', s: 116, offset: 7.8 },
  { prop: 'hydrant', s: 140, offset: 7 },
  { prop: 'hydrant', s: 186, offset: -7 },
  { prop: 'newsBox', s: 110, offset: -7.2 },
  { prop: 'trashCan', s: 122, offset: 7 },
  { prop: 'trashCan', s: 152, offset: -7 },
  { prop: 'trafficLight', s: 76, offset: -7.6 },
  { prop: 'streetSign', s: 78, offset: 7.4, seed: 1 },
  { prop: 'mailbox', s: 100, offset: 7.4 },
  { prop: 'foodTruck', s: 86, offset: 4.6 },
  { prop: 'busShelter', s: 148, offset: 8.6 },
  { prop: 'steamStack', s: 160, offset: 4.4 },
  { prop: 'bikeDock', s: 176, offset: -9.2, opts: { n: 8 } },
  { prop: 'trafficLight', s: 198, offset: 7.6 },

  // Riverside: the wall along the Hudson (right), the park's trees and benches inland (left).
  // Laid in reverse (each piece starts at its far end) so the wall's river side faces right, onto the Hudson;
  // the wall lands at offset ~8, on the ground's stone footing at the water's edge.
  ...strip('riversideEdge', 200 * K, 320 * K, 7.5, 40).map((p) => ({ ...p, s: (p.s + (p.opts?.length ?? 40)) / K, reverse: true })),
  ...streetRow(206, 316, 9, -10, 'planeTree', 70),
  ...streetRow(212, 312, 14, -6.5, 'bench'),
  // Park life inland of the promenade: an ice-cream truck, café tables, bikes, a flag.
  { prop: 'foodTruck', s: 236, offset: -12 },
  { prop: 'cafeTables', s: 262, offset: -12.5, opts: { n: 3 } },
  { prop: 'bikeDock', s: 288, offset: -11.5, opts: { n: 6 } },
  { prop: 'flagpole', s: 250, offset: -14 },
  { prop: 'trashCan', s: 274, offset: -7 },

  // Morningside: brownstone blocks both sides, trees and lamps.
  { prop: 'brownstoneRow', s: 336, offset: 18, seed: 7, opts: { houses: 4 } },
  { prop: 'brownstoneRow', s: 358, offset: 18, seed: 8, opts: { houses: 5 } },
  { prop: 'brownstoneRow', s: 382, offset: 18, seed: 9, opts: { houses: 4 } },
  { prop: 'brownstoneRow', s: 404, offset: 18, seed: 13, opts: { houses: 5 } },
  { prop: 'prewarApartment', s: 342, offset: -20, seed: 10 },
  { prop: 'brownstoneRow', s: 370, offset: -18, seed: 11, opts: { houses: 5 } },
  { prop: 'brownstoneRow', s: 396, offset: -18, seed: 14, opts: { houses: 4 } },
  { prop: 'storefronts', s: 424, offset: -15, seed: 12, opts: { shops: 3 } },
  ...streetRow(326, 446, 10, 9, 'planeTree', 90),
  ...streetRow(333, 446, 11, -7.6, 'lampPost'),
  { prop: 'hydrant', s: 360, offset: 7 },
  { prop: 'streetSign', s: 330, offset: -7.4, seed: 2 },
  { prop: 'sidewalkShed', s: 392, offset: 9.6, opts: { length: 18 } },
  { prop: 'cafeTables', s: 424, offset: -9.6, opts: { n: 4 } },
  { prop: 'planter', s: 352, offset: 7.6, seed: 3 },
  { prop: 'mailbox', s: 410, offset: -7.4 },

  // Back into campus through the Amsterdam gate.
  { prop: 'collegeGate', s: 457, offset: 0, along: true },
];

/**
 * The plan on the real planet: positions along the loop stretch by K (the
 * plan was drawn for an 85 m planet), monuments take their tiny-planet scale.
 */
export const PLAN: Placement[] = RAW.map((p) => ({ ...p, s: p.s * K, scale: p.scale ?? SCALE[p.prop] }));

/** Every placement's frame, and its prop. */
function resolve(plan: readonly Placement[]) {
  return plan.map((pl) => {
    const f = propFrame(pl);
    const prop = MAKERS[pl.prop](pl);
    const k = pl.along ? 1 : (pl.scale ?? 1);
    // A wide rigid prop stands on a chord of the curve: sink it a little so
    // its middle isn't perched and its ends don't hover (drop = half² / 2R).
    const half = Math.max(prop.footprint[0], prop.footprint[1]) * k;
    const sink = pl.along || SOFT.has(pl.prop) ? 0 : ((half * half) / (2 * R)) * 0.35;
    const origin = f.origin.map((v, i) => v - f.y[i] * sink) as Vec3;
    return { pl, prop, frame: { ...f, origin, bent: !!pl.along, scale: k } };
  });
}

let cache: ReturnType<typeof resolve> | null = null;
const resolved = () => (cache ??= resolve(PLAN));

/**
 * A base under a rigid prop, deep enough that its ends never float above the
 * curve. On campus it is a lawn terrace (Low and Butler really do stand on
 * raised lawns); on the streets it is pavement.
 */
function plinth(prop: Prop, s: number): Part {
  const [fx, fz] = prop.footprint;
  const campus = ['college-walk', 'campus-east'].includes(zoneAt(s));
  return { shape: 'box', at: [0, -6.03, 0], size: [fx * 2, 6, fz * 2], tone: campus ? 'grass' : 'paving' };
}

/** All parts, placed: what the renderer draws. */
export function buildWorld(): PlacedPart[] {
  const out: PlacedPart[] = [];
  for (const { pl, prop, frame } of resolved()) {
    for (const part of prop.parts) out.push({ frame, part });
    const area = 4 * prop.footprint[0] * prop.footprint[1] * (pl.scale ?? 1) ** 2;
    if (!pl.along && !SOFT.has(pl.prop) && pl.prop !== 'planeTree' && area > PLINTH_AREA) out.push({ frame, part: plinth(prop, pl.s) });
  }
  return out;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Is this ground solid (inside a building, or a tree trunk)? `p` is a unit direction. */
export function isBlocked(p: Vec3): boolean {
  const at = norm(p).map((v) => v * R) as Vec3;
  for (const { pl, prop, frame } of resolved()) {
    if (pl.along) continue;
    const v = sub(at, frame.origin);
    // Only props near this point: a footprint test alone would also catch the
    // far side of the planet, whose points project back onto (0, 0).
    if (Math.abs(dot(v, frame.y)) > 12) continue;
    const lx = dot(v, frame.x), lz = dot(v, frame.z);
    if (pl.prop === 'planeTree') {
      if (Math.hypot(lx, lz) < TRUNK) return true;
      continue;
    }
    if (SOFT.has(pl.prop)) continue;
    const k = pl.scale ?? 1;
    if (Math.abs(lx) < prop.footprint[0] * k - 0.3 && Math.abs(lz) < prop.footprint[1] * k - 0.3) return true;
  }
  return false;
}

/** For tests: where a placement stands on the street plan. */
export const placementAt = (pl: Placement) => onLoop(pl.s, pl.offset);
