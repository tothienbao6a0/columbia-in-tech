/**
 * What stands where in the two cities: the street plan as data. Each entry
 * places a prop by distance along the loop (s) and offset from it; the
 * engine stands it up (rigid, facing the road, on a stone plinth) or lays
 * it along the road (bent to the curve). Also the letters' spots, the
 * delivery spot at the Flatiron crossing, and which ground is solid.
 */
import type { Part, Prop } from './kit';
import { brownstoneRow, prewarApartment, riversideEdge, storefronts } from './props/broadway';
import { bench, bikeRack, halalCart, hedge, hydrant, lampPost, newsBox, planeTree, subwayEntrance, trashCan } from './props/street';
import { tomsRestaurant } from './props/toms-restaurant';
import { bikeDock, busShelter, cafeTables, flagpole, foodTruck, mailbox, planter, sidewalkShed, steamStack, streetSign, trafficLight } from './props/extra';
import { laundryLine, parkedCar, puddle, sawhorse, sloop, trafficCone, tugboat } from './props/details';
import { brooklynTower, chryslerBuilding, empireState, flatiron, loftBuilding, officeTower, washingtonArch } from './props/new-york';
import { promenade } from './props/promenade';
import { cableCar, ferryBuilding, goldenGate, paintedLadies, palmTree, salesforceTower, transamerica, victorianRow } from './props/san-francisco';
import type { PlacedPart } from './render';
import { CAP, fabricSolidAt } from './fabric';
import { AVENUE, JUNCTIONS, K, PIER, R, SIDE, SIDE_STREETS, cityAt, latitudeAt, latitudeSlope, loopGap, norm, onLoop, onPier, outOfPark, propFrame, sideStreetAt, toStreet, wrap, zoneAt, type Placement, type SideStreet, type Vec3 } from './world';

/** Home: the paved crossing in front of the Flatiron. With no one steering, the lion's rounds come back here. */
export const HUB = { s: 0, offset: 12 };

/**
 * The letters' spots, raw plan s and offset: what the lion's rounds call at. Half wait on the loop, half down
 * a side street or round the corner on a perimeter avenue, so fetching them means turning off.
 */
export const TOUR: { s: number; offset: number }[] = [
  { s: 26, offset: 1.4 }, // the square's walk
  { s: 40, offset: 52 }, // round the block east of the square
  { s: 108, offset: -2.5 }, // Broadway, in the first bend
  { s: 136, offset: -50 }, // down a street of brownstones
  { s: 160, offset: 85 }, // on the avenue behind the Empire State Building
  { s: 176, offset: 2.5 }, // Broadway again, out of the second bend
  { s: 243, offset: -46 }, // up from the Embarcadero
  { s: 284, offset: 4 }, // the promenade
  { s: 350, offset: -2.5 }, // the painted ladies
  { s: 386, offset: 50 }, // round the corner from them
  { s: 416, offset: -85 }, // the avenue behind downtown
  { s: 488, offset: -2 }, // the square's far end
].map((l) => ({ s: wrap(l.s * K), offset: l.offset }));

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

type Maker = (pl: Placement) => Prop;

const MAKERS: Record<string, Maker> = {
  flatiron: () => flatiron(),
  empireState: () => empireState(),
  chryslerBuilding: () => chryslerBuilding(),
  brooklynTower: () => brooklynTower(),
  washingtonArch: () => washingtonArch(),
  officeTower: (pl) => officeTower({ seed: pl.seed ?? 1 }),
  loftBuilding: (pl) => loftBuilding({ seed: pl.seed ?? 1 }),
  goldenGate: () => goldenGate(),
  transamerica: () => transamerica(),
  ferryBuilding: () => ferryBuilding(),
  salesforceTower: () => salesforceTower(),
  paintedLadies: (pl) => paintedLadies({ seed: pl.seed ?? 1 }),
  victorianRow: (pl) => victorianRow({ seed: pl.seed ?? 1 }),
  cableCar: () => cableCar(),
  palmTree: (pl) => palmTree({ seed: pl.seed ?? 1 }),
  tomsRestaurant: () => tomsRestaurant(),
  promenade: (pl) => promenade({ length: pl.opts?.length ?? 40, seed: pl.seed ?? 1 }),
  brownstoneRow: (pl) => brownstoneRow({ seed: pl.seed ?? 1, ...(pl.opts ?? {}) }),
  prewarApartment: (pl) => prewarApartment({ seed: pl.seed ?? 1, ...(pl.opts ?? {}) }),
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
  parkedCar: (pl) => {
    // Which car it is goes by where it stands (`spot`, metres) and in which city, so no two streets park the same row.
    return parkedCar({ paint: pl.opts?.paint ?? 0, cab: !!pl.opts?.cab, spot: Math.round(pl.s), city: cityAt(pl.s) });
  },
  trafficCone: () => trafficCone(),
  sawhorse: () => sawhorse(),
  laundryLine: (pl) => laundryLine(pl.opts?.length ?? 6, pl.opts?.height ?? 8, pl.seed ?? 1),
  puddle: (pl) => puddle(pl.seed ?? 1),
  sloop: (pl) => sloop(pl.seed ?? 1),
  tugboat: () => tugboat(),
};

/**
 * A placement's prop, for a placement on the real planet (s in metres). Makers go by the seed and the options, so
 * it is built once for each (a parked car goes by its spot too, so the spot is in its key): fitting a row to the street asks for the same building at dozens of trial spots, and the world then draws that one.
 */
const props = new Map<string, Prop>();
function propOf(pl: Placement): Prop {
  const key = `${pl.prop}|${pl.seed}|${pl.opts ? JSON.stringify(pl.opts) : ''}${pl.prop === 'parkedCar' ? `|${Math.round(pl.s)}` : ''}`;
  let p = props.get(key);
  if (!p) props.set(key, (p = MAKERS[pl.prop](pl)));
  return p;
}

/** Props that are scenery, not walls: the lion walks past (trees block only at the trunk). */
const SOFT = new Set([
  'promenade', 'riversideEdge', 'hedge', 'lampPost', 'bench', 'hydrant', 'trashCan', 'bikeRack', 'newsBox',
  'flagpole', 'mailbox', 'streetSign', 'trafficLight', 'sidewalkShed', 'bikeDock', 'cafeTables', 'planter', 'steamStack',
  'trafficCone', 'sawhorse', 'laundryLine', 'puddle',
]);
/** Trees block only at the trunk. */
const TREES = new Set(['planeTree', 'palmTree']);
/** Bridges stand in the water: no pavement under them. */
const AFLOAT = new Set(['goldenGate', 'brooklynTower']);
/** Only big buildings get a base under them; small props sit on the ground as they are. */
const PLINTH_AREA = 60;
const TRUNK = 0.7;
/** The arch's piers across its width, metres in its own frame (props/new-york.ts washingtonArch). */
const ARCH_PIER = { x: 5.25, half: 2.2 } as const;

function streetRow(from: number, to: number, every: number, offset: number, prop: string, seed0 = 1): Placement[] {
  const out: Placement[] = [];
  for (let s = from, i = 0; s <= to; s += every, i++) out.push({ prop, s, offset, seed: seed0 + i });
  return out;
}

/** Landmarks and buildings shrink to tiny-planet scale; street furniture, palms, the cable car and the lion stay true size. */
const SCALE: Record<string, number> = {
  flatiron: 0.7,
  empireState: 1.05,
  chryslerBuilding: 0.95,
  brooklynTower: 0.88,
  washingtonArch: 0.66,
  officeTower: 0.58,
  loftBuilding: 0.62,
  tomsRestaurant: 0.7,
  prewarApartment: 0.6,
  brownstoneRow: 0.9,
  storefronts: 0.95,
  goldenGate: 0.86,
  transamerica: 0.92,
  ferryBuilding: 0.66,
  salesforceTower: 0.9,
  paintedLadies: 0.92,
  victorianRow: 0.92,
};

// ── Fitting buildings to the streets ─────────────────────────────────

/** A building's ground rectangle: the frame it stands in and its half-sizes there, metres. */
export type Rect = { frame: ReturnType<typeof propFrame>; hx: number; hz: number };
const lotOf = (pl: Placement): Rect => {
  const at = { ...pl, s: pl.s * K };
  const k = pl.scale ?? SCALE[pl.prop] ?? 1, [fx, fz] = propOf(at).footprint;
  return { frame: propFrame(at), hx: fx * k, hz: fz * k };
};

/** Do two buildings stand in each other, or nearer than `gap` metres? Separating axes in the ground plane (they are near neighbours). */
export function overlapping(a: Rect, b: Rect, gap = 0): boolean {
  const v = sub(b.frame.origin, a.frame.origin);
  if (Math.hypot(...v) > Math.hypot(a.hx, a.hz) + Math.hypot(b.hx, b.hz) + gap) return false;
  for (const axis of [a.frame.x, a.frame.z, b.frame.x, b.frame.z]) {
    const reach = (l: Rect) => l.hx * Math.abs(dot(l.frame.x, axis)) + l.hz * Math.abs(dot(l.frame.z, axis));
    if (Math.abs(dot(v, axis)) >= reach(a) + reach(b) + gap) return false;
  }
  return true;
}

/** Street-plan points round a building's outline: corners and the middles of its sides; the first three run along its front. */
export const outline = (l: Rect) =>
  [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].map(([u, w]) =>
    toStreet([0, 1, 2].map((i) => l.frame.origin[i] + l.frame.x[i] * u * l.hx + l.frame.z[i] * w * l.hz) as Vec3),
  );

type Row = { from: number; to: number; front: number; kinds: readonly string[]; seed?: number };

/**
 * Buildings shoulder to shoulder along one side of the road, raw s [from, to], `front` metres out to their
 * faces (its sign is the side): the kinds in turn, seeds counting up. The row breaks for every side street,
 * and round a bend each building turns with the road, standing back where a corner would come over the
 * sidewalk and clear of its neighbours' rears and of everything in `taken` (which it adds to). The slack in
 * each stretch is shared between its buildings.
 */
function terrace({ from, to, front, kinds, seed = 1 }: Row, taken: Rect[]): Placement[] {
  const side = Math.sign(front), depth = Math.abs(front), out: Placement[] = [];
  const cuts = SIDE_STREETS.filter((x) => x.side === side).map((x) => loopGap(x.s, 0) < 0 && from < 0 ? loopGap(x.s, 0) / K : x.s / K);
  const w = (SIDE.half + 0.4) / K;
  const stretches: [number, number][] = [];
  let a = from;
  for (const c of cuts.sort((x, y) => x - y)) {
    if (c + w <= a || c - w >= to) continue;
    if (c - w > a) stretches.push([a, c - w]);
    a = c + w;
  }
  if (a < to) stretches.push([a, to]);

  const fill = ([lo, hi]: [number, number], gap: number) => {
    const row: { pl: Placement; lot: Rect }[] = [];
    let s = lo;
    for (let i = out.length; s < hi; i++) {
      const prop = kinds[i % kinds.length];
      const base: Placement = { prop, s: 0, offset: front, seed: seed + i, ...(prop === 'storefronts' ? { opts: { shops: 3 } } : {}) };
      const half = lotOf(base);
      let placed = false;
      for (let at = s + (half.hx * 0.7) / K; at < hi && !placed; at += 0.2) {
        let pl: Placement = { ...base, s: at, offset: side * (depth + half.hz) }, lot = lotOf(pl), pts = outline(lot);
        // Its face stands back until no corner of it is over the sidewalk.
        for (let n = 0; n < 3; n++) {
          const over = depth - 0.4 - Math.min(...pts.map((p) => p.offset * side));
          if (over <= 0) break;
          pl = { ...pl, offset: pl.offset + side * (over + 0.05) };
          pts = outline((lot = lotOf(pl)));
        }
        const ds = pts.map((p) => loopGap(p.s, at * K) / K + at);
        if (Math.min(...ds) < lo) continue;
        if (Math.max(...ds) > hi) break;
        if (taken.some((t) => overlapping(t, lot, 0.1)) || row.some((t) => overlapping(t.lot, lot, 0.1 + (t === row[row.length - 1] ? gap : 0)))) continue;
        row.push({ pl, lot });
        s = at;
        placed = true;
      }
      if (!placed) break;
    }
    return row;
  };
  for (const st of stretches) {
    let row = fill(st, 0);
    if (!row.length) continue;
    const end = Math.max(...outline(row[row.length - 1].lot).map((p) => loopGap(p.s, st[1] * K)));
    const spread = fill(st, (-end / row.length) * 0.9);
    if (spread.length === row.length) row = spread;
    out.push(...row.map((x) => x.pl));
    taken.push(...row.map((x) => x.lot));
  }
  return out;
}

/** Stand a prop on a side street: `out` metres of |offset| from the loop, `across` metres from the street's middle (+ toward +s), facing it. Raw plan units. */
function onStreet(x: SideStreet, prop: string, out: number, across: number, more: Partial<Placement> = {}): Placement {
  const offset = x.side * out, cos = Math.cos(latitudeAt(x.s, offset) / R), s = x.s + across / cos;
  // The street runs along its meridian whatever the loop's road does beside it.
  const bend = Math.atan2(latitudeSlope(s, offset), cos), way = x.side * Math.sign(across);
  return { prop, s: s / K, offset, turn: Math.atan2(way * Math.cos(bend), -way * Math.sin(bend)), ...more };
}

/** The houses that turn the corner: on both sides of every side street, behind the loop's own fronts, a row facing the street. Brownstones in New York, painted victorians in San Francisco. */
function sideRows(taken: Rect[]): Placement[] {
  const out: Placement[] = [];
  SIDE_STREETS.forEach((x, n) => {
    const kinds = cityAt(x.s) === 'new-york' ? ['brownstoneRow', 'loftBuilding'] : ['victorianRow', 'loftBuilding'];
    for (const way of [1, -1]) {
      place: for (const prop of kinds)
        for (let o = 32; o <= 62; o += 1) {
          const seed = 300 + n * 2 + (way > 0 ? 1 : 0);
          const opts = prop === 'brownstoneRow' ? { opts: { houses: 3 } } : {};
          const depth = lotOf({ prop, s: 0, offset: 1, seed, ...opts }).hz;
          const pl = onStreet(x, prop, o, way * (SIDE.half + 0.6 + depth), { seed, ...opts });
          const lot = lotOf(pl), pts = outline(lot).map((p) => Math.abs(p.offset));
          if (Math.min(...pts) < x.from + 6 || Math.max(...pts) > AVENUE.from - 2.5 || taken.some((t) => overlapping(t, lot, 0.3))) continue;
          out.push(pl);
          taken.push(lot);
          break place;
        }
    }
  });
  return out;
}

/** What stands along the side streets' sidewalks: trees and lamps by turns, a car or two at the kerb, and at each junction on the loop its signals and signs. */
function streetFurniture(): Placement[] {
  const out: Placement[] = [];
  SIDE_STREETS.forEach((x, n) => {
    const sf = cityAt(x.s) === 'san-francisco', lo = x.from + 9;
    for (let o = lo, i = 0; o < AVENUE.from - 5; o += 7, i++) {
      const across = (i % 2 ? 1 : -1) * 4.7;
      if (i % 4 < 2) out.push(onStreet(x, 'lampPost', o, across));
      else out.push(onStreet(x, sf ? 'palmTree' : 'planeTree', o, across, { seed: 400 + n * 10 + i }));
    }
    out.push(onStreet(x, 'parkedCar', lo + 12 + (n % 3) * 4, n % 2 ? 2.4 : -2.4, { opts: { paint: n % 4 } }));
    out.push(onStreet(x, 'parkedCar', lo + 27 + (n % 2) * 6, n % 2 ? -2.4 : 2.4, { opts: n % 5 === 1 ? { cab: 1 } : { paint: (n + 2) % 4 } }));
  });
  for (const j of JUNCTIONS) {
    const s = j / K, d = 6.1 / K;
    out.push({ prop: 'trafficLight', s: s - d, offset: 7.4 }, { prop: 'trafficLight', s: s + d, offset: -7.4 });
    out.push({ prop: 'streetSign', s: s + d, offset: 7.4, seed: 1 + Math.round(s) }, { prop: 'streetSign', s: s - d, offset: -7.4, seed: 2 + Math.round(s) });
  }
  return out;
}

/** The bay wall from s = from to `to` (metres), laid in reverse so its water side faces right: each piece starts at its far end and runs back to the last. */
function baywall(from: number, to: number): Placement[] {
  const n = Math.ceil((to - from) / 12), piece = (to - from) / n, at = 7.5;
  return Array.from({ length: n }, (_, i) => {
    const s = from + piece * (i + 1), a = onLoop(s, at), b = onLoop(s - piece, at).dir, back = sub(a.dir, b);
    return { prop: 'riversideEdge', s: s / K, offset: at, along: true, reverse: true, seed: i, turn: Math.atan2(dot(back, a.right), dot(back, a.forward)), opts: { length: R * Math.acos(Math.min(1, dot(a.dir, b))) } };
  });
}

/** Laid-along strips, end to end, covering [from, to]. */
function strip(prop: string, from: number, to: number, offset: number, piece: number, seed0 = 1): Placement[] {
  const out: Placement[] = [];
  for (let s = from, i = 0; s < to - 1; s += piece, i++) {
    // Round a bend each piece runs straight from its start to the next one's.
    const a = onLoop(s, offset), b = onLoop(Math.min(s + piece, to), offset).dir;
    const chord = sub(b, a.dir), turn = Math.atan2(dot(chord, a.right), dot(chord, a.forward));
    out.push({ prop, s, offset, along: true, seed: seed0 + i, turn, opts: { length: R * Math.acos(Math.min(1, dot(a.dir, b))) } });
  }
  return out;
}

/**
 * The landmarks, raw plan units: s before the K stretch, offsets in metres (+ right of travel, − left).
 * Right is the rim of the globe seen from orbit, so the silhouettes that name each city stand there.
 */
export const LANDMARKS = {
  // New York.
  /** On the square's axis, past the crossing and the avenue: its prow on the junction, turned to show a flank. */
  flatiron: { s: 0, offset: 39, turn: 0.42 },
  chryslerBuilding: { s: 146, offset: 44 },
  /** Up Broadway, over the lofts: it shares the horizon with the bridges. */
  empireState: { s: 173, offset: 38 },
  /** Across the walk from the Flatiron, at the end of its own path. */
  washingtonArch: { s: 0, offset: -42 },
  /** Broadway's corner diner. */
  tomsRestaurant: { s: 75.5, offset: -24 },
  /** In the water where Broadway ends, its deck coming ashore: New York hands over to San Francisco here. */
  brooklynTower: { s: 208, offset: 48, turn: 1.05 },
  // San Francisco.
  /** On its pier, the clock tower over the promenade. */
  ferryBuilding: { s: 232, offset: 24 },
  /** Out in the bay past the Ferry Building. */
  goldenGate: { s: 266, offset: 46, turn: 0.35 },
  salesforceTower: { s: 219.5, offset: -29 },
  /** At the head of the painted ladies' street. */
  transamerica: { s: 396, offset: 21 },
} satisfies Record<string, { s: number; offset: number; turn?: number }>;

const landmark = (prop: keyof typeof LANDMARKS): Placement => ({ prop, ...LANDMARKS[prop] });

/**
 * Cars parked along the streets' kerbs, raw plan units like RAW: the front
 * wheels toward the traffic's way (nose +x). Each stands ≥ 20 m inside its
 * traffic track's ends (life-motion.ts TRAFFIC), clear of the crosswalks
 * and the hydrants, with its outer side 0.25 m off the kerb (offset ±6).
 */
export const PARKED: Placement[] = [
  { prop: 'parkedCar', s: 103, offset: 4.85, opts: { paint: 0 } }, // in the first bend
  { prop: 'parkedCar', s: 117, offset: -4.85, opts: { cab: 1 } }, // a yellow cab waiting across the street
  { prop: 'parkedCar', s: 171, offset: 4.85, opts: { paint: 1 } }, // toward the water
  { prop: 'parkedCar', s: 410.5, offset: 4.85, opts: { paint: 3 } }, // in San Francisco, past the cable car
  { prop: 'parkedCar', s: 421, offset: -4.85, opts: { paint: 2 } }, // at the foot of the victorian row
];

/** The two pre-war apartments on Broadway's left side with a gap between them, raw s and offset. */
const PREWARS = [149, 166.5].map((s, i): Placement => ({ prop: 'prewarApartment', s, offset: -20.5, seed: 5 + i }));

/**
 * A pulley laundry line strung across that gap, over the back of it and below the ghost sign: from the first
 * one's fire escape (x = −16.45 in its own frame) to the second one's blank party wall (x = 15).
 */
export const LAUNDRY: Placement & { opts: { length: number; height: number } } = (() => {
  const HEIGHT = 8.8, BACK = 4.05, k = SCALE.prewarApartment!;
  const [a, b] = [-16.45, 15].map((x, i) => {
    const f = propFrame({ ...PREWARS[i]!, s: PREWARS[i]!.s * K });
    return [0, 1, 2].map((j) => f.origin[j]! + (f.x[j]! * x + f.z[j]! * BACK) * k + f.y[j]! * HEIGHT) as Vec3;
  }) as [Vec3, Vec3];
  const mid = toStreet([0, 1, 2].map((i) => a[i]! + b[i]!) as Vec3);
  const at = { prop: 'laundryLine', s: mid.s / K, offset: mid.offset, seed: 2 };
  // Its x runs from b to a: the turn that points it there.
  const span = sub(a, b), x = (turn: number) => dot(span, propFrame({ ...at, s: mid.s, turn }).x);
  // Measured at its own height: the walls lean apart with the curve, so the gap is wider than at the pavement.
  return { ...at, turn: Math.atan2(x(Math.PI / 2), x(0)), opts: { length: Math.hypot(...span), height: HEIGHT } };
})();

/** The street trees round the square: along the walk, and a second row at the avenue's kerb. */
const PARK_TREES: Placement[] = [
  // The axis to the Flatiron and the arch stays open, and the paths out to the side streets.
  ...streetRow(-58, 58, 14, 11, 'planeTree', 10),
  ...streetRow(-58, 58, 14, -11, 'planeTree', 30),
  ...streetRow(-51, 51, 17, 18.8, 'planeTree', 190),
  ...streetRow(-51, 51, 17, -18.8, 'planeTree', 210),
].filter((p) => Math.abs(p.s) > 10 && Math.abs(Math.abs(p.s) - 40) * K > 5 && outOfPark(p.s * K, p.offset) < -1);

/** Would this stand in a side street, or on the path that leads up to one across the Embarcadero's lawn? Raw plan units. */
function onRoadway(p: Placement): boolean {
  const at = sideStreetAt(p.s * K, p.offset);
  return !!at && Math.abs(at.across) < SIDE.half + 0.2 && Math.abs(p.offset) > (at.street.from > 6 ? at.street.from - 12.5 : 6);
}

/** What the plan places by hand, zone by zone, s increasing: out of the square, down Broadway to the water, along the
 * Embarcadero, up the painted ladies' street and back into the square. Two cities, one walk. */
const FIXED: Placement[] = [
  // ── New York: the square ──
  ...strip('promenade', -70 * K, 70 * K, 0, 40, 3).map((p) => ({ ...p, s: p.s / K })),
  landmark('flatiron'),
  landmark('washingtonArch'),
  // The square's four fronts, across the avenue: lofts and offices, an apartment house or two.
  ...PARK_TREES,
  { prop: 'hedge', s: -24, offset: 8.5, opts: { length: 10 } },
  { prop: 'hedge', s: 24, offset: 8.5, opts: { length: 10 } },
  { prop: 'hedge', s: -24, offset: -8.5, opts: { length: 10 } },
  { prop: 'hedge', s: 24, offset: -8.5, opts: { length: 10 } },
  { prop: 'bikeRack', s: 34, offset: -8, opts: { n: 5 } },
  { prop: 'flagpole', s: -16, offset: 14 },
  { prop: 'planter', s: -30, offset: 7.8, seed: 1 },
  { prop: 'planter', s: 30, offset: -7.8, seed: 2 },
  { prop: 'cafeTables', s: -36, offset: -14, opts: { n: 3 } },
  // A food truck, bikes, bins and papers where people gather.
  { prop: 'foodTruck', s: 59, offset: 9.5 },
  { prop: 'bikeRack', s: -46, offset: 8, opts: { n: 4 } },
  { prop: 'newsBox', s: 61, offset: -7.6 },
  { prop: 'trashCan', s: 20, offset: 7.6 },
  { prop: 'trashCan', s: -38, offset: -7.6 },
  { prop: 'planter', s: 70, offset: 7.8, seed: 4 },

  // ── New York: Broadway ──
  // The first crosswalk (s ≈ 85), the subway on both sides of it, the diner on the corner.
  { prop: 'subwayEntrance', s: 79, offset: 8.2 },
  { prop: 'subwayEntrance', s: 91, offset: 8.2 },
  landmark('tomsRestaurant'),
  // Down the right side: lofts, offices and shops, the Chrysler and Empire State Buildings over them. The left: apartment houses.
  landmark('chryslerBuilding'),
  landmark('empireState'),
  ...streetRow(82, 194, 12, 7.6, 'lampPost'),
  ...streetRow(88, 194, 12, -7.6, 'lampPost'),
  ...streetRow(86, 194, 14, -9, 'planeTree', 50),
  { prop: 'halalCart', s: 116, offset: 7.8 },
  { prop: 'hydrant', s: 145, offset: 7 },
  { prop: 'hydrant', s: 179, offset: -7 },
  { prop: 'newsBox', s: 110, offset: -7.2 },
  { prop: 'trashCan', s: 122, offset: 7 },
  { prop: 'trashCan', s: 152, offset: -7 },
  { prop: 'mailbox', s: 100, offset: 7.4 },
  { prop: 'foodTruck', s: 95.5, offset: 4.6 },
  { prop: 'busShelter', s: 128, offset: 8.6 },
  { prop: 'steamStack', s: 160, offset: 4.4 },
  { prop: 'bikeDock', s: 165, offset: -9.2, opts: { n: 8 } },
  { prop: 'puddle', s: 146, offset: -5, seed: 1 },
  // Parked at the kerbs, clear of the crosswalks, the hydrants and the traffic swinging past.
  ...PREWARS,
  LAUNDRY,
  ...PARKED.filter((p) => zoneAt(p.s * K) === 'broadway'),
  landmark('brooklynTower'),

  // ── San Francisco: the Embarcadero ──
  // The bay wall, laid in reverse (each piece starts at its far end) so its water side faces right; it opens at the
  // pier. It lands at offset ~8, on the ground's stone footing at the water's edge.
  ...[[200, PIER.from], [PIER.to, 320]].flatMap(([a, b]) => baywall(a * K, b * K)),
  landmark('ferryBuilding'),
  landmark('goldenGate'),
  ...streetRow(204, 317, 8, -10, 'palmTree', 70),
  ...[216, 222, 242, 248].map((s, i) => ({ prop: 'palmTree', s, offset: 11, seed: 90 + i })),
  ...streetRow(208, 312, 16, -6.5, 'bench'),
  // Downtown behind the palms.
  landmark('salesforceTower'),
  // Open past them, so the bridge shows from behind the town too: from orbit this side stands in front of it.
  // An ice-cream truck, café tables, bikes, a flag.
  { prop: 'foodTruck', s: 256, offset: -13.5 },
  { prop: 'cafeTables', s: 266, offset: -14, opts: { n: 3 } },
  { prop: 'bikeDock', s: 290, offset: -13, opts: { n: 6 } },
  { prop: 'flagpole', s: 234, offset: -14 },
  { prop: 'trashCan', s: 274, offset: -7 },
  // In the bay: sloops at anchor and a tug. Their sails stand over the wall and the curve, where the water does not.
  { prop: 'sloop', s: 206, offset: 17, seed: 1, turn: 0.35 },
  { prop: 'sloop', s: 260, offset: 21, seed: 4, turn: -0.5 },
  { prop: 'sloop', s: 270, offset: 14.5, seed: 2, turn: -0.25 },
  { prop: 'tugboat', s: 283, offset: 19, turn: 0.15 },
  { prop: 'sloop', s: 298, offset: 15, seed: 3, turn: 0.6 },
  { prop: 'sloop', s: 312, offset: 19.5, seed: 5, turn: -0.2 },

  // ── San Francisco: the painted ladies' street ──
  // The ladies on the right, the hilltop park they look out on across the road.
  ...streetRow(326, 376, 10, -12, 'planeTree', 110),
  ...streetRow(331, 376, 12, -24, 'planeTree', 150),
  ...streetRow(325, 372, 13, -36, 'planeTree', 130),
  ...streetRow(334, 374, 20, -8, 'bench'),
  // Downtown: the Pyramid, a cable car at the kerb, victorian rows both sides.
  landmark('transamerica'),
  { prop: 'cableCar', s: 402, offset: 5.05 },
  ...streetRow(386, 446, 12, 8.6, 'palmTree', 170),
  ...streetRow(333, 446, 11, -7.6, 'lampPost'),
  { prop: 'hydrant', s: 378.5, offset: 7 },
  { prop: 'sidewalkShed', s: 421, offset: 9, opts: { length: 9 } },
  { prop: 'planter', s: 432, offset: 7.6, seed: 3 },
  { prop: 'mailbox', s: 410, offset: -7.4 },
  // Works by the sidewalk shed: a sawhorse and cones in the parking lane at its far end.
  { prop: 'sawhorse', s: 424.2, offset: 5.55 },
  { prop: 'trafficCone', s: 425.5, offset: 5.5 },
  { prop: 'trafficCone', s: 426.8, offset: 5.35 },
  { prop: 'puddle', s: 393, offset: 5, seed: 2 },
  ...PARKED.filter((p) => zoneAt(p.s * K) === 'hillside'),
  // A café on the last corner, tables out front.
  { prop: 'storefronts', s: 448.5, offset: -20, seed: 12, opts: { shops: 2 } },
  { prop: 'cafeTables', s: 448.5, offset: -9.6, opts: { n: 3 } },
].filter((p) => p.along || !onRoadway(p));

/** Rows of buildings, filled in round what is placed by hand (terrace). */
const ROWS: Row[] = [
  // The square's four fronts, across the avenue: lofts and offices, an apartment house or two.
  { from: -69, to: -9, front: 29.5, kinds: ['loftBuilding', 'officeTower', 'loftBuilding', 'prewarApartment', 'officeTower'], seed: 1 },
  { from: 9, to: 69, front: 29.5, kinds: ['officeTower', 'loftBuilding', 'prewarApartment', 'loftBuilding', 'officeTower'], seed: 6 },
  { from: -69, to: -9, front: -29.5, kinds: ['officeTower', 'loftBuilding', 'loftBuilding', 'officeTower'], seed: 21 },
  { from: 9, to: 69, front: -29.5, kinds: ['loftBuilding', 'officeTower', 'loftBuilding'], seed: 32 },
  // Down Broadway: lofts, offices and shops, the Chrysler and Empire State Buildings over the right side.
  { from: 72.5, to: 198, front: 11.5, kinds: ['loftBuilding', 'officeTower', 'loftBuilding', 'storefronts', 'officeTower', 'loftBuilding'], seed: 41 },
  { from: 84, to: 198, front: -11.5, kinds: ['officeTower', 'loftBuilding', 'storefronts', 'loftBuilding'], seed: 61 },
  // Downtown behind the Embarcadero's palms; open past there, so the bridge shows from behind the town too.
  { from: 201, to: 214, front: -22, kinds: ['officeTower'], seed: 71 },
  { from: 284, to: 318, front: -22, kinds: ['officeTower', 'officeTower', 'loftBuilding'], seed: 80 },
  // The ladies on the right, the hilltop park they look out on across the road; then victorian rows both sides.
  { from: 321, to: 382, front: 10.5, kinds: ['paintedLadies'], seed: 1 },
  { from: 388, to: 442, front: 10.5, kinds: ['victorianRow'], seed: 3 },
  { from: 443, to: 451.5, front: 11.5, kinds: ['officeTower'], seed: 95 },
  { from: 388, to: 443, front: -10.5, kinds: ['victorianRow'], seed: 11 },
];

/** Everything, raw plan units: what is placed by hand, then the rows round it, the side streets' houses, and what lines the side streets. */
const RAW: Placement[] = (() => {
  const taken = FIXED.filter((p) => !p.along && !SOFT.has(p.prop) && !TREES.has(p.prop)).map(lotOf);
  const rows = ROWS.flatMap((row) => terrace(row, taken));
  return [...FIXED, ...rows, ...sideRows(taken), ...streetFurniture()];
})();

/**
 * The plan on the real planet: positions along the loop stretch by K (the
 * plan was drawn for an 85 m planet), buildings take their tiny-planet scale.
 */
export const PLAN: Placement[] = RAW.map((p) => ({ ...p, s: p.s * K, scale: p.scale ?? SCALE[p.prop] }));

/** Every placement's frame, and its prop. */
function resolve(plan: readonly Placement[]) {
  return plan.map((pl) => {
    const f = propFrame(pl);
    const prop = propOf(pl);
    const k = pl.along ? 1 : (pl.scale ?? 1);
    // A wide rigid prop stands on a chord of the curve: sink it a little so
    // its middle isn't perched and its ends don't hover (drop = half² / 2R).
    const half = Math.max(prop.footprint[0], prop.footprint[1]) * k;
    const sink = pl.along || SOFT.has(pl.prop) ? 0 : ((half * half) / (2 * R)) * 0.35;
    const origin = f.origin.map((v, i) => v - f.y[i] * sink) as Vec3;
    return { pl, prop, frame: { ...f, origin, bent: !!pl.along, scale: k, ...(TREES.has(pl.prop) ? { tree: true } : {}) } };
  });
}

let cache: ReturnType<typeof resolve> | null = null;
const resolved = () => (cache ??= resolve(PLAN));

/** A pavement base under a rigid prop, deep enough that its ends never float above the curve. */
function plinth(prop: Prop): Part {
  const [fx, fz] = prop.footprint;
  return { shape: 'box', at: [0, -6.03, 0], size: [fx * 2, 6, fz * 2], tone: 'paving' };
}

/** All parts, placed: what the renderer draws. */
export function buildWorld(): PlacedPart[] {
  const out: PlacedPart[] = [];
  for (const { pl, prop, frame } of resolved()) {
    for (const part of prop.parts) out.push({ frame, part });
    const area = 4 * prop.footprint[0] * prop.footprint[1] * (pl.scale ?? 1) ** 2;
    if (!pl.along && !SOFT.has(pl.prop) && !TREES.has(pl.prop) && !AFLOAT.has(pl.prop) && area > PLINTH_AREA) out.push({ frame, part: plinth(prop) });
  }
  return out;
}

/** The bay, past the promenade's wall and out to its far bank, except on the pier: nobody walks on water. */
const inBay = (s: number, offset: number) => offset > 7.4 && offset < 80 && zoneAt(s) === 'embarcadero' && !onPier(s, offset);

/** Is this ground solid (inside a building of the plan or of the city past the avenues, a tree trunk, the bay)? `p` is a unit direction. */
export function isBlocked(p: Vec3): boolean {
  const st = toStreet(p);
  if (inBay(st.s, st.offset)) return true;
  if (Math.abs(st.offset) > CAP.from) return fabricSolidAt(p);
  const at = norm(p).map((v) => v * R) as Vec3;
  for (const { pl, prop, frame } of resolved()) {
    if (pl.along) continue;
    const v = sub(at, frame.origin);
    // Only props near this point: a footprint test alone would also catch the
    // far side of the planet, whose points project back onto (0, 0).
    if (Math.abs(dot(v, frame.y)) > 12) continue;
    const lx = dot(v, frame.x), lz = dot(v, frame.z);
    if (TREES.has(pl.prop)) {
      if (Math.hypot(lx, lz) < TRUNK) return true;
      continue;
    }
    if (SOFT.has(pl.prop)) continue;
    const k = pl.scale ?? 1;
    // The arch is two piers with a way through between them.
    if (pl.prop === 'washingtonArch' && Math.abs(Math.abs(lx) / k - ARCH_PIER.x) > ARCH_PIER.half) continue;
    if (Math.abs(lx) < prop.footprint[0] * k - 0.3 && Math.abs(lz) < prop.footprint[1] * k - 0.3) return true;
  }
  return false;
}

/** Every placement with its prop and the frame it stands in, as buildWorld draws them (signs.ts pastes on these). */
export const placedProps = (): readonly { pl: Placement; prop: Prop; frame: PlacedPart['frame'] }[] => resolved();

/** The ground every solid thing of the plan covers, and the laundry line between the apartments: what the margin's own buildings keep clear of. */
export const standing = (): Rect[] =>
  resolved()
    .filter(({ pl }) => !pl.along && !TREES.has(pl.prop) && (!SOFT.has(pl.prop) || pl.prop === 'laundryLine'))
    .map(({ prop, frame }) => ({ frame, hx: prop.footprint[0] * frame.scale, hz: prop.footprint[1] * frame.scale }));

/** For tests: where a placement stands on the street plan. */
export const placementAt = (pl: Placement) => onLoop(pl.s, pl.offset);
