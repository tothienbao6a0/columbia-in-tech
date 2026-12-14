/**
 * What stands where on Morningside: the street plan as data. Each entry
 * places a prop by distance along the loop (s) and offset from it; the
 * engine stands it up (rigid, facing the road, on a stone plinth) or lays
 * it along the road (bent to the curve). Also the letters' spots, the
 * delivery spot at Low Library's steps, and which ground is solid.
 */
import type { Part, Prop } from './kit';
import { butlerLibrary } from './props/butler-library';
import { campusHall } from './props/campus-hall';
import { collegeGate } from './props/college-gate';
import { collegeWalk } from './props/college-walk';
import { lowLibrary } from './props/low-library';
import { brownstoneRow, prewarApartment, riversideEdge, storefronts } from './props/broadway';
import { bench, bikeRack, halalCart, hedge, hydrant, lampPost, newsBox, planeTree, subwayEntrance, trashCan } from './props/street';
import { grantsTomb, morningsideStairs, riversideChurch, stJohnTheDivine, stPaulsChapel, tomsRestaurant } from './props/landmarks';
import { bikeDock, busShelter, cafeTables, flagpole, foodTruck, mailbox, planter, sidewalkShed, steamStack, streetSign, sundial, thinker, trafficLight } from './props/extra';
import { laundryLine, parkedCar, puddle, sawhorse, sloop, trafficCone, tugboat } from './props/details';
import type { PlacedPart } from './render';
import { K, LOOP, R, norm, onLoop, propFrame, zoneAt, type Placement, type Vec3 } from './world';

/** Home: the foot of Low Library's steps. With no one steering, the lion's rounds come back here. */
export const HUB = { s: 0, offset: 12 };

/** Stops on the lion's rounds when no one is steering, spread round the loop, on the road. */
const STOPS = 11;
export const TOUR: { s: number; offset: number }[] = Array.from({ length: STOPS }, (_, i) => {
  const s = 40 + ((LOOP - 80) * i) / (STOPS - 1);
  // Along Riverside the walkable lane is the promenade by the wall.
  const offset = zoneAt(s) === 'riverside' ? 4 : i % 2 ? 2.5 : -2.5;
  return { s, offset };
});

type Maker = (pl: Placement) => Prop;

const MAKERS: Record<string, Maker> = {
  lowLibrary: () => lowLibrary(),
  stJohnTheDivine: () => stJohnTheDivine(),
  riversideChurch: () => riversideChurch(),
  grantsTomb: () => grantsTomb(),
  tomsRestaurant: () => tomsRestaurant(),
  stPaulsChapel: () => stPaulsChapel(),
  morningsideStairs: () => morningsideStairs(),
  butlerLibrary: () => butlerLibrary(),
  campusHall: (pl) => campusHall({ seed: pl.seed ?? 1, ...(pl.opts ?? {}) }),
  collegeGate: () => collegeGate(),
  collegeWalk: (pl) => collegeWalk({ length: pl.opts?.length ?? 40, seed: pl.seed ?? 1 }),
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
  parkedCar: (pl) => parkedCar({ paint: pl.opts?.paint ?? 0, cab: !!pl.opts?.cab }),
  trafficCone: () => trafficCone(),
  sawhorse: () => sawhorse(),
  laundryLine: (pl) => laundryLine(pl.opts?.length ?? 6, pl.opts?.height ?? 8, pl.seed ?? 1),
  puddle: (pl) => puddle(pl.seed ?? 1),
  sloop: (pl) => sloop(pl.seed ?? 1),
  tugboat: () => tugboat(),
};

/** Props that are scenery, not walls: the lion walks past (trees block only at the trunk). */
const SOFT = new Set([
  'collegeWalk', 'riversideEdge', 'hedge', 'collegeGate', 'lampPost', 'bench', 'hydrant', 'trashCan', 'bikeRack', 'newsBox',
  'sundial', 'flagpole', 'mailbox', 'streetSign', 'trafficLight', 'sidewalkShed', 'bikeDock', 'cafeTables', 'planter', 'steamStack',
  'trafficCone', 'sawhorse', 'laundryLine', 'puddle',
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

/**
 * The campus halls, by name (McKim, Mead & White's family, one prop with
 * seeded variants). Raw plan units like RAW below: s before the K stretch,
 * offsets in metres; + is north of College Walk, − south. Low's axis is
 * s = 0; the Broadway gate is s = 70 (west), the Amsterdam gate s = 457 ≡ −77
 * (east). Each hall faces the walk, so the lawns and Low's axis stay open.
 */
export const HALLS = {
  // North of College Walk, east to west.
  /** Philosophy Hall, by Amsterdam; The Thinker sits on the lawn on its west side. */
  philosophy: { prop: 'campusHall', s: -62, offset: 24, seed: 2, opts: { bays: 9, storeys: 5 } },
  /** Kent Hall, east of Low Plaza, on the walk. */
  kent: { prop: 'campusHall', s: -34, offset: 24, seed: 3 },
  /** Earl Hall, up at the north-west corner of Low Plaza: small, three storeys. */
  earl: { prop: 'campusHall', s: 30, offset: 50, seed: 6, opts: { bays: 7, storeys: 3 } },
  /** Dodge Hall at the Broadway corner (Lewisohn stands just north of it, up Broadway). */
  dodge: { prop: 'campusHall', s: 50, offset: 24, seed: 7 },
  // South of College Walk, east to west: Van Am Quad by Amsterdam, then Journalism at Broadway.
  /** Hamilton Hall, at the Amsterdam corner, facing the walk. */
  hamilton: { prop: 'campusHall', s: -56, offset: -24, seed: 4, opts: { storeys: 6 } },
  /** John Jay Hall, south of Hamilton along Amsterdam: the tall one. */
  johnJay: { prop: 'campusHall', s: -62, offset: -52, seed: 8, opts: { bays: 9, storeys: 6 } },
  /** Hartley and Wallach, between Hamilton and John Jay on the east side of South Lawn. */
  hartleyWallach: { prop: 'campusHall', s: -36, offset: -48, seed: 9, opts: { bays: 9, storeys: 5 } },
  /** Journalism (Pulitzer Hall), at the Broadway corner. */
  journalism: { prop: 'campusHall', s: 52, offset: -24, seed: 5, opts: { bays: 9, storeys: 5 } },
  // Off campus, but the same family.
  /** Barnard's quad, north of 116th between Broadway and Claremont. */
  barnard: { prop: 'campusHall', s: 108, offset: 22, seed: 11, opts: { bays: 13, storeys: 5 } },
  /** The President's House, 60 Morningside Drive, at the north-west corner of 116th. */
  presidentsHouse: { prop: 'campusHall', s: 400, offset: 20, seed: 10, opts: { bays: 7, storeys: 3 } },
} satisfies Record<string, Placement>;

/**
 * Where the landmark props (props/landmarks.ts) go, raw plan units like
 * HALLS: each spot's (s, offset, scale) and the box around it that the plan
 * keeps clear (s0–s1 raw, o0–o1 metres). Scales are a starting point for a
 * prop built at true size; check footprint × scale against the box.
 */
export const LANDMARK_SPOTS = {
  /** North-east of Low, behind Kent Hall. */
  stPaulsChapel: { s: -30, offset: 53, scale: 0.6, box: { s0: -46, s1: -14, o0: 40, o1: 66 } },
  /** Broadway & 112th, on Broadway's east side: four blocks south, pulled up to the corner. */
  tomsRestaurant: { s: 78, offset: -24, scale: 0.7, box: { s0: 72, s1: 84, o0: -36, o1: -12 } },
  /** Riverside Drive at 120th–122nd: north up the drive from the 116th St corner, the river beside it. */
  riversideChurch: { s: 189.5, offset: 32, scale: 0.55, box: { s0: 180, s1: 199, o0: 22, o1: 48 } },
  /** Riverside Drive at 122nd, north of the church and on the river side of the drive. */
  grantsTomb: { s: 193.5, offset: 61, scale: 0.5, box: { s0: 188, s1: 199, o0: 50, o1: 72 } },
  /** The 116th St stairs up Morningside Park's cliff to Morningside Drive. */
  morningsideStairs: { s: 364, offset: 20.5, scale: 0.85, box: { s0: 352, s1: 376, o0: 9, o1: 32 } },
  /** Amsterdam & 112th, on the avenue's east side: south, across from the Hungarian Pastry Shop. */
  stJohnTheDivine: { s: 424, offset: -36, scale: 0.5, box: { s0: 410, s1: 438, o0: -62, o1: -14 } },
} as const;

/** Inside a landmark's reserved box (raw s, metres offset)? */
const inSpot = (s: number, offset: number) =>
  Object.values(LANDMARK_SPOTS).some(({ box: b }) => s >= b.s0 && s <= b.s1 && offset >= b.o0 && offset <= b.o1);

/**
 * Cars parked along 116th's kerbs, raw plan units like RAW: the front
 * wheels toward the traffic's way (nose +x). Each stands ≥ 20 m inside its
 * traffic track's ends (life-motion.ts TRAFFIC), clear of the crosswalks
 * and the hydrants, with its outer side 0.25 m off the kerb (offset ±6).
 */
export const PARKED: Placement[] = [
  { prop: 'parkedCar', s: 98, offset: 4.85, opts: { paint: 0 } }, // by Barnard, west of Broadway
  { prop: 'parkedCar', s: 104, offset: -4.85, opts: { cab: 1 } }, // a yellow cab waiting across the street
  { prop: 'parkedCar', s: 175, offset: 4.85, opts: { paint: 1 } }, // toward Riverside Drive
  { prop: 'parkedCar', s: 412, offset: 4.85, opts: { paint: 3 } }, // between Morningside Drive and Amsterdam
  { prop: 'parkedCar', s: 430, offset: -4.85, opts: { paint: 2 } }, // just short of Amsterdam
];

/**
 * A pulley laundry line strung across the gap between the two pre-war
 * apartments on 116th's south side west of Claremont (raw s 138 and 157):
 * from the first one's fire escape to the second one's blank party wall,
 * over the back of the gap, below the ghost sign. Raw plan units.
 */
export const LAUNDRY = { s: 147.84, offset: -23, length: 7.3, height: 8.8 } as const;

/**
 * The plan, zone by zone, s increasing. The loop is W 116th St carried
 * round the planet, walked west: College Walk from the Amsterdam gate to the
 * Broadway gate (north on the right), across Broadway and on along 116th
 * past Barnard and Claremont to Riverside Drive. There it turns left, south
 * down the river promenade: the Hudson on the right (west, the Palisades on
 * the horizon), Riverside Park inland on the left. The far side of the planet
 * is the seam where Manhattan's two edges meet: past the river the loop comes
 * up from the east, out of Morningside Park, over Morningside Drive and
 * Amsterdam Avenue and in by the Amsterdam gate, north on the right again.
 * Places a few blocks off 116th (Tom's, St. John's, Riverside Church) stand
 * on their own side of it, pulled close to the corner they belong to.
 */
const RAW: Placement[] = [
  // College Walk (W 116th St): Low Library north (right) up its steps with Alma Mater, Butler south (left) across South Lawn.
  ...strip('collegeWalk', -70 * K, 70 * K, 0, 40, 3).map((p) => ({ ...p, s: p.s / K })),
  { prop: 'lowLibrary', s: 0, offset: 32 }, // steps end ~13 m out: the hub (offset 12) is open ground
  { prop: 'butlerLibrary', s: 0, offset: -42 },
  HALLS.philosophy,
  HALLS.kent,
  HALLS.earl,
  HALLS.dodge,
  HALLS.hamilton,
  HALLS.johnJay,
  HALLS.hartleyWallach,
  HALLS.journalism,
  { prop: 'stPaulsChapel', s: -30, offset: 53, scale: 0.6 }, // LANDMARK_SPOTS.stPaulsChapel
  // Trees line the lawns, but the axis to Low's steps and Alma Mater stays open.
  ...streetRow(-58, 58, 14, 11, 'planeTree', 10).filter((p) => Math.abs(p.s) > 10),
  ...streetRow(-58, 58, 14, -11, 'planeTree', 30),
  { prop: 'hedge', s: -24, offset: 8.5, opts: { length: 10 } },
  { prop: 'hedge', s: 24, offset: 8.5, opts: { length: 10 } },
  { prop: 'hedge', s: -24, offset: -8.5, opts: { length: 10 } },
  { prop: 'hedge', s: 24, offset: -8.5, opts: { length: 10 } },
  { prop: 'bikeRack', s: 34, offset: -8, opts: { n: 5 } },
  { prop: 'sundial', s: -6, offset: -4.6 }, // in the walk, just off the Low–Butler axis
  { prop: 'flagpole', s: -16, offset: 14 },
  { prop: 'thinker', s: -49, offset: 16 }, // on the lawn west of Philosophy Hall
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

  // Broadway crosses just outside the gate (its crosswalk at s ≈ 85), the 116 St subway on both sides of it.
  { prop: 'trafficLight', s: 76, offset: -7.6 },
  { prop: 'streetSign', s: 74.5, offset: 7.4, seed: 1 },
  { prop: 'subwayEntrance', s: 79, offset: 8.2 }, // east side of Broadway, by Dodge
  { prop: 'subwayEntrance', s: 91, offset: 8.2 }, // west side, by Barnard
  { prop: 'tomsRestaurant', s: 78, offset: -24, scale: 0.7 }, // LANDMARK_SPOTS.tomsRestaurant
  // West along 116th: Barnard north to Claremont (crosswalk s ≈ 136), pre-war apartments to Riverside Drive (s ≈ 187).
  { prop: 'storefronts', s: 92, offset: -15, seed: 4, opts: { shops: 4 } }, // the shops on Broadway's south-west corner
  HALLS.barnard,
  { prop: 'prewarApartment', s: 120, offset: -20, seed: 1 },
  { prop: 'prewarApartment', s: 138, offset: -20, seed: 5 },
  { prop: 'prewarApartment', s: 152, offset: 20, seed: 3 },
  { prop: 'prewarApartment', s: 157, offset: -20, seed: 6 },
  { prop: 'prewarApartment', s: 170, offset: 20, seed: 7 },
  { prop: 'storefronts', s: 177, offset: -15, seed: 6, opts: { shops: 3 } },
  { prop: 'riversideChurch', s: 189.5, offset: 32, scale: 0.55 }, // LANDMARK_SPOTS.riversideChurch
  { prop: 'grantsTomb', s: 193.5, offset: 61, scale: 0.5 }, // LANDMARK_SPOTS.grantsTomb
  ...streetRow(82, 194, 12, 7.6, 'lampPost'),
  ...streetRow(88, 194, 12, -7.6, 'lampPost'),
  ...streetRow(86, 194, 14, -9, 'planeTree', 50),
  { prop: 'halalCart', s: 116, offset: 7.8 },
  { prop: 'hydrant', s: 140, offset: 7 },
  { prop: 'hydrant', s: 186, offset: -7 },
  { prop: 'newsBox', s: 110, offset: -7.2 },
  { prop: 'trashCan', s: 122, offset: 7 },
  { prop: 'trashCan', s: 152, offset: -7 },
  { prop: 'mailbox', s: 100, offset: 7.4 },
  { prop: 'foodTruck', s: 86, offset: 4.6 },
  { prop: 'busShelter', s: 128, offset: 8.6 }, // at the Claremont corner
  { prop: 'steamStack', s: 160, offset: 4.4 },
  { prop: 'bikeDock', s: 165, offset: -9.2, opts: { n: 8 } },
  { prop: 'trafficLight', s: 198, offset: 7.6 },
  // Street-name blades at Claremont and Riverside Drive, a puddle in the gutter, the laundry line across the gap behind.
  { prop: 'streetSign', s: 132.5, offset: -7.4, seed: 3 },
  { prop: 'streetSign', s: 193.5, offset: 7.4, seed: 4 },
  { prop: 'puddle', s: 146, offset: -5, seed: 1 },
  { prop: 'laundryLine', s: LAUNDRY.s, offset: LAUNDRY.offset, seed: 2, opts: { length: LAUNDRY.length, height: LAUNDRY.height } },
  // Parked at the kerbs (clear of the crosswalks, the hydrants and the traffic swinging past): by Barnard, and toward Riverside Drive.
  ...PARKED.filter((p) => zoneAt(p.s * K) === 'broadway'),

  // Riverside: the loop turns south down the promenade. The wall along the Hudson (right, west), the park inland (left).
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
  // Out on the Hudson, within the river wall's water (offset < 21): sloops at anchor and a tug. Their sails stand over
  // the wall and the curve, where the water does not.
  { prop: 'sloop', s: 224, offset: 15, seed: 1, turn: 0.35 },
  { prop: 'sloop', s: 240, offset: 21, seed: 4, turn: -0.5 },
  { prop: 'sloop', s: 258, offset: 14.5, seed: 2, turn: -0.25 },
  { prop: 'tugboat', s: 276, offset: 18, turn: 0.15 },
  { prop: 'sloop', s: 296, offset: 15, seed: 3, turn: 0.6 },
  { prop: 'sloop', s: 312, offset: 19.5, seed: 5, turn: -0.2 },

  // Morningside Park (s ≈ 320–378): the seam behind, the loop climbs out of the park's woods toward the cliff top.
  ...[
    ...streetRow(324, 376, 8, 9, 'planeTree', 90),
    ...streetRow(328, 376, 8, -9, 'planeTree', 110),
    ...streetRow(326, 376, 8, 16, 'planeTree', 130),
    ...streetRow(331, 376, 9, -17, 'planeTree', 150),
  ].filter((p) => !inSpot(p.s, p.offset)),
  ...streetRow(334, 374, 20, 7.6, 'bench'),
  { prop: 'morningsideStairs', s: 364, offset: 20.5, scale: 0.85 }, // LANDMARK_SPOTS.morningsideStairs
  // Morningside Drive along the cliff top (crosswalk s ≈ 386).
  { prop: 'trafficLight', s: 380, offset: 7.6 },
  { prop: 'streetSign', s: 391, offset: -7.4, seed: 2 },
  // 116th between Morningside Drive and Amsterdam: the President's House and Wien Hall north, apartments south.
  HALLS.presidentsHouse,
  { prop: 'prewarApartment', s: 419, offset: 20, seed: 13, opts: { houseNumber: 411 } }, // Wien Hall, 411 W 116th
  { prop: 'prewarApartment', s: 399, offset: -20, seed: 10 },
  { prop: 'stJohnTheDivine', s: 424, offset: -36, scale: 0.5 }, // LANDMARK_SPOTS.stJohnTheDivine
  ...streetRow(386, 446, 10, 9, 'planeTree', 170),
  ...streetRow(333, 446, 11, -7.6, 'lampPost'),
  { prop: 'hydrant', s: 384, offset: 7 },
  { prop: 'sidewalkShed', s: 419, offset: 9.6, opts: { length: 18 } },
  { prop: 'planter', s: 432, offset: 7.6, seed: 3 },
  { prop: 'mailbox', s: 410, offset: -7.4 },
  // Works by the sidewalk shed: a sawhorse and cones in the parking lane at its west end. A puddle, parked cars, Amsterdam's blade.
  { prop: 'sawhorse', s: 423.5, offset: 5.55 },
  { prop: 'trafficCone', s: 425.5, offset: 5.5 },
  { prop: 'trafficCone', s: 426.8, offset: 5.35 },
  { prop: 'puddle', s: 402, offset: 5, seed: 2 },
  { prop: 'streetSign', s: 436, offset: -7.4, seed: 5 },
  ...PARKED.filter((p) => zoneAt(p.s * K) === 'morningside'),
  // Amsterdam Avenue (crosswalk s ≈ 439): the Hungarian Pastry Shop on its west side at 111th, tables out front.
  { prop: 'storefronts', s: 446, offset: -15, seed: 12, opts: { shops: 2 } },
  { prop: 'cafeTables', s: 446, offset: -9.6, opts: { n: 3 } },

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

/** Every placement with its prop and the frame it stands in, as buildWorld draws them (signs.ts pastes on these). */
export const placedProps = (): readonly { pl: Placement; prop: Prop; frame: PlacedPart['frame'] }[] => resolved();

/** For tests: where a placement stands on the street plan. */
export const placementAt = (pl: Placement) => onLoop(pl.s, pl.offset);
