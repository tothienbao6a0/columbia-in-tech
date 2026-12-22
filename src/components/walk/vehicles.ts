/**
 * The cars, vans and buses of both cities: one model of each, drawn where it
 * is parked (props/details.ts parkedCar) and where it drives (life.ts). None
 * is any maker's; each is a type you would know across the street.
 *
 * A model is a few parts of its own shapes (kit.ts `car:…`): the body, its
 * four wheels, and what it carries. vehicle-body.ts has the arithmetic and
 * vehicle-mesh.ts makes the geometry. The nose points +x and the kerb side is
 * +z; metres. Every kind that parks fits one kerb space, CAR.
 */
import type { Part, Tone, VehicleShape } from './kit';
import { createMesh, flares, knots, onDeck, shell, skinOf, type Coat, type Col, type Knots, type Mesh, type MeshData, type P3, type Shell, type Sides, type Skin } from './vehicle-body';

/** The kerb space every parked kind fits, and the saloon's own heights: length, width, wheel, sill, shoulder, roof. */
export const CAR = { L: 4.5, W: 1.76, wheel: 0.64, sill: 0.24, shoulder: 0.93, roof: 1.46 } as const;
export const BUS = { L: 9, W: 2.45, wheel: 0.92, sill: 0.34, roof: 2.86 } as const;

export const PARKED_KINDS = ['sedan', 'hatch', 'ev', 'suv', 'wagon', 'pickup', 'van', 'taxi'] as const;
export type ParkedKind = (typeof PARKED_KINDS)[number];
export type VehicleKind = ParkedKind | 'bus';
/** What a car carries, each a shape of its own. */
export type Load = 'rack' | 'surfboard' | 'bikes';

/* ── Colours the car's own paint does not touch ──────────────────── */

const linear = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
const flat = (hex: string): Coat => [...linear(hex), 0];
const PAINT: Coat = [1, 1, 1, 1];
const GLASS: Coat = [...linear('#566874'), -1]; // the tone and sky reflection of every other window
const DARK = flat('#2e3638'), WELL = flat('#1f2628'), CLAD = flat('#4a5355'), CHROME = flat('#c9cdc8'), RIM = flat('#d3d5cf');
const LAMP = flat('#f6ecd2'), TAIL = flat('#c04a3c'), AMBER = flat('#dc9a4a'), PLATE = flat('#efe7d3');
const YELLOW = flat('#ecd049'), CREAM = flat('#f1e9d6'), WOOD = flat('#9a6f4a'), BLUE = flat('#8fc0e0');

/* ── Shells ──────────────────────────────────────────────────────── */

type Cabin = { belt: number; roof: number; f: [number, number]; r: [number, number]; h: [number, number]; fc?: [number, number]; rc?: [number, number]; crown?: number };
const cabin = (c: Cabin): Shell => ({
  nose: [[c.belt, c.f[0]], [c.roof, c.f[1]]],
  tail: [[c.belt, c.r[0]], [c.roof, c.r[1]]],
  half: [[c.belt, c.h[0]], [c.roof, c.h[1]]],
  fc: c.fc ?? [0.16, 0.34],
  rc: c.rc ?? [0.16, 0.26],
  low: c.belt,
  top: [[-9, c.roof], [9, c.roof]],
  bevel: 0.05,
  crown: c.crown ?? 0.04,
});

/** The sides of a car, as half its width: tucked under at the sill, full at the waist, leaning in to the shoulder. */
const FLANK: Knots = [[0.24, 0.81], [0.36, 0.86], [0.56, 0.88], [0.78, 0.872], [1.1, 0.83]];

type Model = {
  body: Shell;
  cabin: Shell | null;
  axles: [number, number];
  wheel: number;
  /** Where the lion can stand on the roof: x from and to. */
  roof: [number, number];
  /** The shades over the wheels, glass, lamps and lines; `coarse` leaves out what cannot be seen from afar. */
  dress(m: Mesh, k: { body: Skin; cabin: Skin; sh: Shell; top: Shell; coarse: boolean }): void;
};

type BodyOpts = Partial<Shell> & { L: number; wheel?: number; axles: [number, number]; arch?: number };
const body = ({ L, wheel = CAR.wheel, axles, arch, ...o }: BodyOpts): Shell => ({
  nose: [[0.24, L / 2 - 0.1], [0.34, L / 2 - 0.01], [0.5, L / 2], [0.56, L / 2 - 0.06], [0.8, L / 2 - 0.13]],
  tail: [[0.24, -L / 2 + 0.1], [0.34, -L / 2 + 0.01], [0.52, -L / 2], [0.58, -L / 2 + 0.06], [0.95, -L / 2 + 0.1]],
  half: FLANK,
  fc: [0.34, 0.42],
  rc: [0.26, 0.34],
  low: CAR.sill,
  top: [[-L / 2, 0.9], [L / 2, 0.7]],
  bevel: 0.05,
  crown: 0.05,
  arches: axles.map((x) => ({ x, y: wheel / 2, r: arch ?? wheel / 2 + 0.06 })),
  ...o,
});

/* ── What every car wears ────────────────────────────────────────── */

const range = (from: number, to: number): Col[] => [{ a: from }, { a: to }];
/** Glass in a cabin: the windscreen, the rear window, and side windows between pillars (each from–to along the side, 2 to 3). */
function glaze(m: Mesh, k: Skin, sh: Shell, o: { front?: number; rear?: number; sides: readonly (readonly [number, number])[]; low?: number; high?: number; coarse: boolean }) {
  const belt = sh.low, roof = sh.top[0]![1], lo = belt + (o.low ?? 0.09), hi = roof - (o.high ?? 0.1), c = 0.05, off = o.coarse ? 0.03 : 0.008;
  if (o.front !== 0) m.patch(k, range(0, o.front ?? 1.45), lo, hi, GLASS, { off });
  if (o.rear !== 0) m.patch(k, [{ a: o.rear ?? 3.6 }, { a: 5 }], lo + 0.02, hi, GLASS, { off });
  for (const [a, b] of o.coarse ? [[o.sides[0]![0], o.sides[o.sides.length - 1]![1]] as const] : o.sides) {
    const n = Math.min(0.06, (b - a) / 4); // corners cut, so no window is a plain box
    m.patch(k, [{ a }, { a: a + n }, { a: b - n }, { a: b }], [lo + c * 0.4, lo, lo, lo + c * 0.4], [hi - c, hi, hi, hi - c], GLASS, { off });
  }
}

const SEAM = 0.02;
/** Doors down both sides: a line at each x, a handle behind each of the first ones, a sill line under them. */
function doors(m: Mesh, k: Skin, lines: readonly number[], handles: readonly number[], lo: number, hi: number, handle: Coat = CHROME) {
  for (const x of lines) m.patch(k, [{ x: x + SEAM / 2 }, { x: x - SEAM / 2 }], lo, hi, DARK, { off: 0.006 });
  m.patch(k, [{ x: lines[0]! }, { x: lines[lines.length - 1]! }], lo - SEAM, lo, DARK, { off: 0.006 });
  for (const x of handles) m.patch(k, [{ x: x + 0.1 }, { x: x - 0.1 }], hi - 0.13, hi - 0.085, handle, { off: 0.03, edge: true });
}

function plate(m: Mesh, k: Skin, end: 1 | -1, y: number) {
  const across = (z: number): Col[] => (end > 0 ? [{ z: 0, end }, { z, end }] : [{ z, end }, { z: 0, end }]);
  m.patch(k, across(0.24), y - 0.075, y + 0.075, DARK, { off: 0.012 });
  m.patch(k, across(0.215), y - 0.053, y + 0.053, PLATE, { off: 0.018 });
  m.patch(k, across(0.13), y - 0.016, y + 0.018, CLAD, { off: 0.022 }); // a bar where the number would be
}

/** Door mirrors on their stalks. */
function mirrors(m: Mesh, x: number, y: number, z: number, k: Coat, s = 1) {
  m.cuboid(x - 0.05, x + 0.06 * s, y, y + 0.13 * s, z + 0.02, z + 0.18 * s, k, [1, -1]);
  m.cuboid(x - 0.02, x + 0.02, y - 0.05, y + 0.03, z - 0.06, z + 0.05, DARK, [1, -1]);
}

function wipers(m: Mesh, k: Skin, sh: Shell) {
  const y = sh.low + 0.1;
  m.patch(k, [{ a: 0.1 }, { a: 0.95 }], [y, y + 0.06], [y + 0.022, y + 0.082], DARK, { off: 0.016 });
}

/** Lamps in a dark surround: columns nose to tail, heights. */
function lamp(m: Mesh, k: Skin, cols: [Col, Col], lo: number, hi: number, coat: Coat, coarse: boolean, rim = 0.02) {
  if (!coarse) {
    const grow = (c: Col, d: number): Col => ('a' in c ? { a: c.a + d * 2 } : 'z' in c ? { z: c.z - d * c.end, end: c.end } : { x: c.x - d });
    m.patch(k, [grow(cols[0], -rim), grow(cols[1], rim)], lo - rim, hi + rim, DARK, { off: 0.01 });
  }
  m.patch(k, cols, lo, hi, coat, { off: coarse ? 0.04 : 0.018 });
}

/** Shut lines of a bonnet from the cowl to the nose. */
function bonnet(m: Mesh, sh: Shell, cowl: number, nose: number, z: number) {
  onDeck(m, sh, cowl, nose, z, z + SEAM, DARK);
  onDeck(m, sh, nose, nose + SEAM, 0, z + SEAM, DARK, 0.012);
}

/* ── The models ──────────────────────────────────────────────────── */

const AXLES: [number, number] = [1.36, -1.34];

/** The three-box saloon, shared by the family car and the cab. */
const saloon = (roof: number) => ({
  body: body({ L: 4.5, axles: AXLES, top: [[-2.25, 0.86], [-2.14, 0.93], [-1.5, 0.96], [0.95, 0.93], [1.65, 0.85], [2.1, 0.75], [2.25, 0.7]] }),
  cabin: cabin({ belt: 0.9, roof, f: [1.02, 0.3], r: [-1.62, -0.98], h: [0.8, 0.62] }),
  axles: AXLES,
  wheel: CAR.wheel,
  roof: [-0.98, 0.3] as [number, number],
});

const sedan: Model = {
  ...saloon(CAR.roof),
  dress(m, { body: b, cabin: c, sh, top, coarse }) {
    glaze(m, c, top, { sides: [[2.03, 2.43], [2.49, 2.86]], coarse });
    lamp(m, b, [{ a: 0.72 }, { a: 1.62 }], 0.575, 0.685, LAMP, coarse);
    lamp(m, b, [{ a: 3.3 }, { a: 4.35 }], 0.66, 0.79, TAIL, coarse);
    if (coarse) return;
    m.patch(b, range(0, 0.56), 0.57, 0.68, DARK);
    m.patch(b, range(0, 0.52), 0.615, 0.635, CHROME, { off: 0.016 });
    m.patch(b, range(0, 0.85), 0.28, 0.35, DARK);
    doors(m, b, [0.88, -0.14, -0.98], [0, -0.86], 0.34, 0.9);
    bonnet(m, sh, 1.0, 2.05, 0.66);
    onDeck(m, sh, -2.12, -1.66, 0.62, 0.62 + SEAM, DARK, 0.006);
    m.patch(b, [{ z: 0.62 + SEAM, end: -1 }, { z: 0, end: -1 }], 0.6, 0.62, DARK, { off: 0.006 });
    plate(m, b, 1, 0.43), plate(m, b, -1, 0.72);
    mirrors(m, 0.72, 0.98, 0.76, PAINT);
    wipers(m, c, top);
  },
};

const taxi: Model = {
  ...saloon(1.5),
  dress(m, { body: b, cabin: c, sh, top, coarse }) {
    glaze(m, c, top, { sides: [[2.03, 2.43], [2.49, 2.86]], coarse });
    lamp(m, b, [{ a: 0.78 }, { a: 1.55 }], 0.575, 0.685, LAMP, coarse);
    lamp(m, b, [{ a: 3.3 }, { a: 4.3 }], 0.64, 0.8, TAIL, coarse);
    // The light on the roof, amber at its ends.
    m.cuboid(-0.42, -0.14, 1.53, 1.69, 0, 0.34, CREAM, [1, -1]);
    m.cuboid(-0.4, -0.16, 1.54, 1.68, 0.34, 0.4, AMBER, [1, -1]);
    // The checker band down both sides, over the arches.
    const y = 0.735, q = 0.075;
    m.patch(b, [{ x: 1.76 }, { x: -1.82 }], y, y + 2 * q, coarse ? CLAD : CREAM, { off: coarse ? 0.03 : 0.008 });
    if (coarse) return;
    m.cuboid(-0.46, -0.1, 1.5, 1.54, 0, 0.42, DARK, [1, -1]);
    const n = 40, w = 3.58 / n;
    for (let i = 0; i < n; i++) m.patch(b, [{ x: 1.76 - i * w }, { x: 1.76 - (i + 1) * w }], y + (i % 2) * q, y + ((i % 2) + 1) * q, DARK, { off: 0.014 });
    m.patch(b, range(0, 0.62), 0.57, 0.68, DARK);
    for (const h of [0.6, 0.64]) m.patch(b, range(0, 0.6), h, h + 0.016, CHROME, { off: 0.016 });
    m.patch(b, range(0, 2), 0.36, 0.47, CLAD, { off: 0.035, edge: true });
    m.patch(b, range(3, 5), 0.36, 0.48, CLAD, { off: 0.035, edge: true });
    doors(m, b, [0.88, -0.14, -0.98], [0, -0.86], 0.34, 0.735, DARK);
    bonnet(m, sh, 1.0, 2.05, 0.66);
    plate(m, b, 1, 0.42), plate(m, b, -1, 0.66);
    mirrors(m, 0.72, 0.98, 0.76, DARK);
    wipers(m, c, top);
  },
};

const hatch: Model = {
  body: body({ L: 3.8, axles: [1.2, -1.2], fc: [0.42, 0.5], rc: [0.3, 0.4], top: [[-1.9, 0.92], [0.95, 0.92], [1.5, 0.82], [1.8, 0.7], [1.9, 0.64]] }),
  cabin: cabin({ belt: 0.89, roof: 1.5, f: [1.12, 0.42], r: [-1.74, -1.36], h: [0.8, 0.62], fc: [0.2, 0.42], rc: [0.2, 0.36] }),
  axles: [1.2, -1.2],
  wheel: CAR.wheel,
  roof: [-1.4, 0.4],
  dress(m, { body: b, cabin: c, sh, top, coarse }) {
    glaze(m, c, top, { sides: [[2.03, 2.5], [2.56, 2.84]], coarse });
    lamp(m, b, [{ a: 1.02 }, { a: 1.72 }], 0.52, 0.63, LAMP, coarse);
    lamp(m, b, [{ a: 3.25 }, { a: 3.85 }], 0.6, 0.82, TAIL, coarse);
    if (coarse) return;
    m.patch(b, range(0, 0.72), 0.3, 0.42, DARK);
    for (const z of [0.34, 0.38]) m.patch(b, range(0, 0.7), z, z + 0.014, CLAD, { off: 0.014 });
    m.patch(b, range(0, 0.5), 0.555, 0.585, DARK);
    doors(m, b, [0.94, -0.36], [-0.18], 0.34, 0.88);
    bonnet(m, sh, 1.1, 1.68, 0.6);
    m.patch(b, [{ z: 0.6, end: -1 }, { z: 0, end: -1 }], 0.54, 0.56, DARK, { off: 0.006 });
    plate(m, b, 1, 0.48), plate(m, b, -1, 0.7);
    mirrors(m, 0.82, 0.98, 0.76, PAINT);
    wipers(m, c, top);
  },
};

/** No grille, one arc from nose to tail, a bar of light across each end, a glass roof. */
const ev: Model = {
  body: body({
    L: 4.3,
    axles: [1.4, -1.36],
    nose: [[0.24, 2.06], [0.36, 2.14], [0.56, 2.15], [0.8, 2.06]],
    tail: [[0.24, -2.04], [0.36, -2.13], [0.6, -2.15], [0.95, -2.1]],
    fc: [0.5, 0.56],
    rc: [0.4, 0.5],
    top: [[-2.15, 0.93], [-1.9, 0.98], [1.15, 0.93], [1.7, 0.83], [2.05, 0.7], [2.15, 0.64]],
    bevel: 0.07,
  }),
  cabin: cabin({ belt: 0.9, roof: 1.5, f: [1.42, 0.38], r: [-2.0, -0.92], h: [0.8, 0.6], fc: [0.24, 0.46], rc: [0.24, 0.4] }),
  axles: [1.4, -1.36],
  wheel: 0.68,
  roof: [-0.95, 0.4],
  dress(m, { body: b, cabin: c, sh, top, coarse }) {
    glaze(m, c, top, { sides: [[2.06, 2.45], [2.5, 2.88]], coarse, front: 1.5, rear: 3.5 });
    onDeck(m, top, -0.8, 0.24, 0, 0.44, GLASS, coarse ? 0.03 : 0.012);
    lamp(m, b, [{ a: 0 }, { a: 1.7 }], 0.585, 0.625, LAMP, coarse, 0.018);
    lamp(m, b, [{ a: 3.3 }, { a: 5 }], 0.74, 0.785, TAIL, coarse, 0.018);
    m.patch(b, [{ x: 0.95 }, { x: -0.92 }], 0.24, 0.35, CLAD, { off: coarse ? 0.03 : 0.014 });
    if (coarse) return;
    m.patch(b, range(0, 1.3), 0.27, 0.36, DARK);
    m.patch(b, [{ a: 3.6 }, { a: 5 }], 0.27, 0.42, CLAD);
    doors(m, b, [0.94, -0.12, -0.9], [], 0.36, 0.88);
    for (const x of [0.02, -0.78]) m.patch(b, [{ x: x + 0.1 }, { x: x - 0.1 }], 0.785, 0.815, CLAD, { off: 0.01 }); // handles sunk flush
    bonnet(m, sh, 1.42, 1.86, 0.56);
    m.patch(b, [{ x: 1.5 }, { x: 1.36 }], 0.76, 0.84, DARK, { off: 0.006, sides: [-1] }); // the charging flap
    m.patch(b, [{ x: 1.485 }, { x: 1.375 }], 0.775, 0.825, PAINT, { off: 0.011, sides: [-1] });
    plate(m, b, 1, 0.46), plate(m, b, -1, 0.56);
    mirrors(m, 0.86, 0.99, 0.76, DARK);
    wipers(m, c, top);
  },
};

const suv: Model = {
  body: body({
    L: 4.4,
    wheel: 0.74,
    axles: [1.34, -1.34],
    low: 0.32,
    nose: [[0.32, 2.1], [0.42, 2.19], [0.58, 2.2], [0.64, 2.15], [1.0, 2.11]],
    tail: [[0.32, -2.1], [0.42, -2.19], [0.6, -2.2], [0.66, -2.14], [1.05, -2.1]],
    half: [[0.32, 0.83], [0.44, 0.87], [0.64, 0.88], [0.88, 0.872], [1.2, 0.83]],
    fc: [0.24, 0.34],
    rc: [0.2, 0.28],
    top: [[-2.2, 1.04], [0.95, 1.05], [1.75, 1.0], [2.08, 0.95], [2.2, 0.9]],
  }),
  cabin: cabin({ belt: 1.0, roof: 1.68, f: [1.06, 0.56], r: [-2.08, -1.82], h: [0.8, 0.67] }),
  axles: [1.34, -1.34],
  wheel: 0.74,
  roof: [-1.85, 0.55],
  dress(m, { body: b, cabin: c, sh, top, coarse }) {
    glaze(m, c, top, { sides: [[2.03, 2.33], [2.38, 2.67], [2.72, 2.94]], coarse, rear: 3.7 });
    lamp(m, b, [{ a: 0.76 }, { a: 1.6 }], 0.74, 0.88, LAMP, coarse);
    lamp(m, b, [{ a: 3.2 }, { a: 4.12 }], 0.72, 0.98, TAIL, coarse);
    if (coarse) return void m.patch(b, [{ x: 0.9 }, { x: -0.9 }], 0.32, 0.45, CLAD, { off: 0.03 });
    m.patch(b, range(0, 0.62), 0.68, 0.89, DARK);
    for (const z of [0.2, 0.44]) m.patch(b, [{ z: z - 0.02, end: 1 }, { z: z + 0.02, end: 1 }], 0.69, 0.88, CHROME, { off: 0.016 }); // an upright grille
    m.patch(b, range(0, 1.98), 0.34, 0.56, CLAD, { off: 0.03, edge: true });
    m.patch(b, range(3.02, 5), 0.34, 0.58, CLAD, { off: 0.03, edge: true });
    m.patch(b, range(0, 0.7), 0.36, 0.42, CHROME, { off: 0.045, edge: true });
    m.patch(b, [{ x: 0.86 }, { x: -0.86 }], 0.32, 0.46, CLAD, { off: 0.025, edge: true });
    flares(m, sh, 0.075, 0.028, CLAD);
    doors(m, b, [0.84, -0.12, -0.92], [0.04, -0.78], 0.48, 1.0);
    bonnet(m, sh, 1.08, 1.98, 0.64);
    m.patch(b, [{ z: 0.62, end: -1 }, { z: 0, end: -1 }], 0.62, 0.64, DARK, { off: 0.006 });
    plate(m, b, 1, 0.5), plate(m, b, -1, 0.82);
    // Roof rails on their feet.
    m.cuboid(-1.6, 0.36, 1.75, 1.79, 0.55, 0.6, DARK, [1, -1]);
    for (const x of [-1.6, -0.64, 0.3]) m.cuboid(x, x + 0.07, 1.66, 1.76, 0.55, 0.6, DARK, [1, -1]);
    mirrors(m, 0.82, 1.1, 0.77, DARK, 1.15);
    wipers(m, c, top);
  },
};

/** An old long-roofed estate: square corners, round lamps, chrome bumpers, a wooden flank. */
const wagon: Model = {
  body: body({
    L: 4.42,
    axles: [1.36, -1.26],
    nose: [[0.24, 2.12], [0.34, 2.17], [0.56, 2.18], [0.84, 2.16]],
    tail: [[0.24, -2.12], [0.34, -2.17], [0.56, -2.18], [0.95, -2.14]],
    half: [[0.24, 0.83], [0.36, 0.87], [0.56, 0.88], [0.78, 0.875], [1.1, 0.84]],
    fc: [0.1, 0.14],
    rc: [0.1, 0.14],
    top: [[-2.2, 0.93], [0.9, 0.91], [2.0, 0.85], [2.2, 0.82]],
    bevel: 0.035,
    crown: 0.03,
  }),
  cabin: cabin({ belt: 0.88, roof: 1.44, f: [0.94, 0.46], r: [-2.12, -1.86], h: [0.81, 0.7], fc: [0.1, 0.2], rc: [0.08, 0.14] }),
  axles: [1.36, -1.26],
  wheel: CAR.wheel,
  roof: [-1.88, 0.45],
  dress(m, { body: b, cabin: c, sh, top, coarse }) {
    glaze(m, c, top, { sides: [[2.03, 2.3], [2.34, 2.6], [2.64, 2.95]], coarse, front: 1.3, rear: 3.75 });
    // The wooden flank in its pale frame.
    m.patch(b, [{ x: 1.9 }, { x: -2.0 }], 0.745, 0.83, coarse ? WOOD : CREAM, { off: coarse ? 0.03 : 0.01 });
    if (!coarse) for (const [p, q] of [[0.98, -0.88]] as const) m.patch(b, [{ x: p }, { x: q }], 0.4, 0.75, CREAM, { off: 0.01 });
    m.patch(b, [{ x: 1.86 }, { x: -1.96 }], 0.76, 0.815, WOOD, { off: coarse ? 0.035 : 0.016 });
    m.patch(b, [{ x: 0.94 }, { x: -0.84 }], 0.43, 0.77, WOOD, { off: coarse ? 0.035 : 0.016 });
    if (coarse) return void lamp(m, b, [{ a: 4.2 }, { a: 4.6 }], 0.64, 0.8, TAIL, coarse);
    m.patch(b, range(0, 1), 0.58, 0.76, DARK);
    for (const y of [0.62, 0.665, 0.71]) m.patch(b, range(0, 0.58), y, y + 0.018, CHROME, { off: 0.016 });
    m.round(b, 0.6, 0.67, 0.115, 1, CHROME, 0.02);
    m.round(b, 0.6, 0.67, 0.088, 1, LAMP, 0.032);
    lamp(m, b, [{ z: 0.78, end: -1 }, { z: 0.6, end: -1 }], 0.6, 0.82, TAIL, coarse);
    m.patch(b, range(0, 2.1), 0.4, 0.52, CHROME, { off: 0.07, edge: true });
    m.patch(b, range(2.92, 5), 0.4, 0.52, CHROME, { off: 0.07, edge: true });
    doors(m, b, [0.86, -0.02, -0.86], [0.12, -0.72], 0.36, 0.88);
    bonnet(m, sh, 0.98, 2.06, 0.7);
    m.patch(b, [{ z: 0.56, end: -1 }, { z: 0, end: -1 }], 0.86, 0.88, DARK, { off: 0.006 });
    plate(m, b, 1, 0.3), plate(m, b, -1, 0.68);
    mirrors(m, 0.68, 0.95, 0.78, CHROME, 0.8);
    wipers(m, c, top);
  },
};

const pickup: Model = {
  body: body({
    L: 4.5,
    wheel: 0.76,
    axles: [1.42, -1.36],
    low: 0.36,
    nose: [[0.36, 2.16], [0.46, 2.23], [0.62, 2.24], [0.68, 2.19], [1.02, 2.15]],
    tail: [[0.36, -2.2], [0.46, -2.23], [1.1, -2.23]],
    half: [[0.36, 0.84], [0.48, 0.87], [0.68, 0.88], [0.9, 0.875], [1.2, 0.85]],
    fc: [0.18, 0.28],
    rc: [0.07, 0.09],
    top: [[-2.25, 1.03], [1.0, 1.03], [1.8, 0.99], [2.1, 0.95], [2.25, 0.9]],
    bevel: 0.04,
    bed: { x: -0.5, floor: 0.78, wall: 0.1 },
  }),
  cabin: cabin({ belt: 0.98, roof: 1.68, f: [1.1, 0.62], r: [-0.44, -0.34], h: [0.81, 0.68], rc: [0.07, 0.14] }),
  axles: [1.42, -1.36],
  wheel: 0.76,
  roof: [-0.36, 0.6],
  dress(m, { body: b, cabin: c, sh, top, coarse }) {
    glaze(m, c, top, { sides: [[2.05, 2.62], [2.7, 2.95]], coarse, rear: 3.85 });
    lamp(m, b, [{ a: 0.72 }, { a: 1.5 }], 0.72, 0.88, LAMP, coarse);
    lamp(m, b, [{ a: 3.1 }, { a: 4.12 }], 0.64, 0.94, TAIL, coarse, 0.015);
    if (coarse) return;
    m.patch(b, range(0, 0.6), 0.69, 0.9, DARK);
    m.patch(b, range(0, 0.6), 0.775, 0.815, CHROME, { off: 0.02 });
    m.patch(b, range(0, 1.9), 0.42, 0.6, CHROME, { off: 0.05, edge: true });
    m.patch(b, range(3.4, 5), 0.42, 0.56, CHROME, { off: 0.07, edge: true });
    flares(m, sh, 0.06, 0.024, PAINT);
    m.patch(b, [{ x: 0.9 }, { x: -0.86 }], 0.37, 0.44, DARK, { off: 0.05, edge: true }); // a running board
    doors(m, b, [0.88, -0.36], [-0.2], 0.47, 0.98);
    m.patch(b, [{ x: -0.49 }, { x: -0.52 }], 0.45, 1.0, DARK, { off: 0.006 }); // the gap between cab and bed
    bonnet(m, sh, 1.14, 2.02, 0.64);
    for (const z of [0.72]) m.patch(b, [{ z: z + SEAM, end: -1 }, { z, end: -1 }], 0.6, 1.0, DARK, { off: 0.006 });
    m.patch(b, [{ z: 0.12, end: -1 }, { z: 0, end: -1 }], 0.88, 0.94, DARK, { off: 0.01 });
    plate(m, b, 1, 0.51), plate(m, b, -1, 0.7);
    // Ribs along the bed's floor, and a crate and a tarp roll riding in it.
    for (const z of [0.12, 0.36, 0.6]) m.cuboid(-2.1, -0.62, 0.78, 0.8, z - 0.03, z + 0.03, CLAD, [1, -1]);
    m.cuboid(-1.25, -0.68, 0.8, 1.22, -0.62, -0.02, WOOD);
    m.cuboid(-1.27, -0.66, 1.07, 1.13, -0.64, 0, CREAM);
    mirrors(m, 0.86, 1.08, 0.78, DARK, 1.25);
    wipers(m, c, top);
  },
};

/** A delivery van: a tall blank box behind a short nose, a sliding door on the kerb side, a stripe. */
const van: Model = {
  body: body({
    L: 4.44,
    wheel: 0.68,
    axles: [1.42, -1.3],
    nose: [[0.24, 2.1], [0.34, 2.19], [0.54, 2.2], [0.6, 2.14], [1.0, 2.04]],
    tail: [[0.24, -2.16], [0.34, -2.21], [1.1, -2.2]],
    fc: [0.3, 0.4],
    rc: [0.08, 0.1],
    top: [[-2.22, 1.06], [1.3, 1.06], [1.72, 1.0], [2.08, 0.88], [2.2, 0.82]],
  }),
  cabin: cabin({ belt: 1.0, roof: 2.02, f: [1.62, 0.94], r: [-2.2, -2.14], h: [0.835, 0.75], fc: [0.24, 0.4], rc: [0.08, 0.12], crown: 0.05 }),
  axles: [1.42, -1.3],
  wheel: 0.68,
  roof: [-2.12, 0.9],
  dress(m, { body: b, cabin: c, sh, top, coarse }) {
    const off = coarse ? 0.03 : 0.008;
    m.patch(c, range(0, 1.45), 1.1, 1.74, GLASS, { off });
    m.patch(c, [{ a: 2.02 }, { a: 2.08 }, { a: 2.24 }, { a: 2.26 }], [1.1, 1.08, 1.08, 1.1], [1.6, 1.72, 1.72, 1.68], GLASS, { off });
    lamp(m, b, [{ a: 0.95 }, { a: 1.72 }], 0.64, 0.8, LAMP, coarse);
    lamp(m, b, [{ a: 3.3 }, { a: 4.1 }], 0.66, 0.98, TAIL, coarse, 0.015);
    m.patch(c, [{ x: 0.42 }, { x: -2.1 }], 1.14, 1.3, BLUE, { off });
    if (coarse) return;
    for (const z of [0.1]) m.patch(c, [{ z: z + 0.5, end: -1 }, { z, end: -1 }], 1.26, 1.72, GLASS); // the back doors' windows
    m.patch(b, range(0, 0.74), 0.62, 0.78, DARK);
    m.patch(b, range(0, 0.7), 0.685, 0.71, CHROME, { off: 0.016 });
    m.patch(b, range(0, 1.98), 0.28, 0.52, CLAD, { off: 0.03, edge: true });
    m.patch(b, range(3.05, 5), 0.28, 0.44, CLAD, { off: 0.04, edge: true });
    m.patch(b, [{ x: 0.98 }, { x: -0.86 }], 0.44, 0.54, CLAD, { off: 0.022, edge: true });
    doors(m, b, [1.0, 0.46], [0.6], 0.34, 1.05, DARK);
    m.patch(c, [{ x: 0.47 }, { x: 0.45 }], 1.03, 1.94, DARK, { off: 0.006 });
    // The sliding door and its rail, on the kerb side.
    m.patch(b, [{ x: -0.8 }, { x: -0.82 }], 0.72, 1.05, DARK, { off: 0.006, sides: [1] });
    m.patch(c, [{ x: -0.8 }, { x: -0.82 }], 1.03, 1.94, DARK, { off: 0.006, sides: [1] });
    m.patch(b, [{ x: -0.8 }, { x: -2.0 }], 0.98, 1.01, DARK, { off: 0.01, sides: [1] });
    m.patch(b, [{ x: 0.36 }, { x: 0.16 }], 0.9, 0.945, DARK, { off: 0.03, edge: true, sides: [1] });
    bonnet(m, sh, 1.62, 2.0, 0.6);
    // Back doors: the line between them, hinges, a handle.
    m.patch(b, [{ z: SEAM / 2, end: -1 }, { z: 0, end: -1 }], 0.46, 1.05, DARK, { off: 0.006 });
    m.patch(c, [{ z: SEAM / 2, end: -1 }, { z: 0, end: -1 }], 1.03, 1.9, DARK, { off: 0.006 });
    m.patch(b, [{ z: 0.2, end: -1 }, { z: 0.06, end: -1 }], 0.94, 0.985, DARK, { off: 0.03, edge: true });
    plate(m, b, 1, 0.4), plate(m, b, -1, 0.74);
    mirrors(m, 1.12, 1.16, 0.79, DARK, 1.4);
    wipers(m, c, top);
  },
};

/** A city bus: a wall of windows, two doors on the kerb side, a blank lit box over the windscreen, units on its roof. */
const bus: Model = (() => {
  const { L, W, wheel, sill, roof } = BUS, f = L / 2, axles: [number, number] = [2.28, -2.35];
  const sh: Shell = {
    nose: [[sill, f - 0.08], [0.6, f], [1.2, f - 0.01], [roof, f - 0.16]],
    tail: [[sill, -f + 0.08], [0.6, -f], [roof, -f + 0.06]],
    half: [[sill, W / 2 - 0.05], [0.6, W / 2], [1.3, W / 2], [roof, W / 2 - 0.08]],
    fc: [0.24, 0.5],
    rc: [0.16, 0.24],
    low: sill,
    top: [[-f, roof], [f, roof]],
    bevel: 0.12,
    crown: 0.07,
    arches: axles.map((x) => ({ x, y: wheel / 2, r: wheel / 2 + 0.09 })),
  };
  return {
    body: sh,
    cabin: null,
    axles,
    wheel,
    roof: [-f + 0.2, f - 0.3],
    dress(m, { body: b, coarse }) {
      const off = coarse ? 0.05 : 0.01, lo = 1.34, hi = 2.36;
      m.patch(b, range(0, 1.6), 1.12, 2.28, GLASS, { off });
      m.patch(b, [{ a: 4.05 }, { a: 5 }], 1.6, 2.3, GLASS, { off });
      m.patch(b, [{ a: 2 }, { a: 3 }], 0.98, 1.16, BLUE, { off });
      m.patch(b, [{ a: 3 }, { a: 5 }], 0.98, 1.16, BLUE, { off });
      lamp(m, b, [{ a: 0.9 }, { a: 1.5 }], 0.7, 0.86, LAMP, coarse);
      lamp(m, b, [{ a: 3.6 }, { a: 4.3 }], 0.72, 1.0, TAIL, coarse);
      // The destination box: lit, with nothing written.
      m.patch(b, range(0, 1.35), 2.36, 2.68, DARK, { off: off + 0.004 });
      m.patch(b, range(0, 0.98), 2.42, 2.62, AMBER, { off: off + 0.012 });
      if (coarse) return void m.patch(b, [{ x: 4.0 }, { x: -4.1 }], lo, hi, GLASS, { off });
      // Windows: seven bays down the road side; on the kerb side they stand between the doors.
      const bays = (x0: number, x1: number, n: number, sides: Sides) => {
        for (let i = 0; i < n; i++) {
          const w = (x0 - x1) / n, p = x0 - i * w - 0.045, q = x0 - (i + 1) * w + 0.045;
          m.patch(b, [{ x: p }, { x: p - 0.06 }, { x: q + 0.06 }, { x: q }], [lo + 0.05, lo, lo, lo + 0.05], [hi - 0.05, hi, hi, hi - 0.05], GLASS, { off, sides });
          m.patch(b, [{ x: p }, { x: q }], hi - 0.3, hi - 0.275, DARK, { off: 0.016, sides }); // the top light that tips open
        }
      };
      bays(4.0, -4.1, 7, [-1]);
      bays(2.75, 0.35, 2, [1]);
      bays(-0.95, -4.1, 3, [1]);
      for (const x of [3.46, -0.3]) {
        m.patch(b, [{ x: x + 0.56 }, { x: x - 0.56 }], 0.42, 2.46, DARK, { off: 0.012, sides: [1] });
        for (const s of [0.265, -0.265]) m.patch(b, [{ x: x + s + 0.225 }, { x: x + s - 0.225 }], 0.54, 2.36, GLASS, { off: 0.02, sides: [1] });
        for (const s of [0.07, -0.07]) m.patch(b, [{ x: x + s + 0.016 }, { x: x + s - 0.016 }], 0.9, 1.9, AMBER, { off: 0.04, sides: [1] });
      }
      // Bumpers, skirt line, a rack for bikes folded on the nose, wipers.
      m.patch(b, range(0, 2.02), 0.38, 0.6, CLAD, { off: 0.05, edge: true });
      m.patch(b, range(2.98, 5), 0.38, 0.6, CLAD, { off: 0.05, edge: true });
      m.patch(b, [{ x: 1.66 }, { x: -1.74 }], 0.4, 0.44, DARK, { off: 0.008 });
      m.patch(b, [{ a: 0.12 }, { a: 0.8 }], [1.14, 1.3], [1.18, 1.34], DARK, { off: 0.03 });
      flares(m, sh, 0.06, 0.02, CLAD);
      plate(m, b, 1, 0.49), plate(m, b, -1, 0.86);
      // The engine's louvred door, and lamps high on each corner.
      for (const y of [1.24, 1.32, 1.4, 1.48]) m.patch(b, [{ a: 4.2 }, { a: 5 }], y, y + 0.035, DARK);
      m.patch(b, [{ a: 4.0 }, { a: 4.2 }], 2.5, 2.58, TAIL, { off: 0.014 });
      // Mirrors hung out ahead on arms.
      for (const s of SIDES2) {
        m.bar([f - 0.2, 2.5, s * 1.08], [f + 0.16, 2.42, s * 1.26], 0.05, DARK);
        m.cuboid(f + 0.1, f + 0.2, 2.0, 2.42, 1.15, 1.36, DARK, [s]);
      }
      // Roof: the air unit, its grille, a hatch.
      m.cuboid(-3.4, -1.3, roof + 0.02, roof + 0.26, 0, 0.72, CHROME, [1, -1]);
      m.cuboid(-3.15, -2.45, roof + 0.26, roof + 0.29, 0.12, 0.6, CLAD, [1, -1]);
      m.cuboid(-2.25, -1.55, roof + 0.26, roof + 0.29, 0.12, 0.6, CLAD, [1, -1]);
      m.cuboid(1.2, 1.9, roof + 0.02, roof + 0.13, 0, 0.36, CLAD, [1, -1]);
    },
  };
})();
const SIDES2 = [1, -1] as const;

const MODELS: Record<VehicleKind, Model> = { sedan, hatch, ev, suv, wagon, pickup, van, taxi, bus };

/* ── What they carry ─────────────────────────────────────────────── */

/** Loads sit on the roof at y = 0, or behind the tail at x = 0. */
const LOADS: Record<Load, (m: Mesh) => void> = {
  // Two crossbars on feet, and a box strapped to them.
  rack(m) {
    for (const x of [-0.6, 0.3]) {
      m.cuboid(x - 0.03, x + 0.03, 0.09, 0.13, 0, 0.62, DARK, [1, -1]);
      m.cuboid(x - 0.05, x + 0.05, -0.04, 0.1, 0.55, 0.62, DARK, [1, -1]);
    }
    m.cuboid(-0.72, 0.36, 0.13, 0.38, -0.5, 0.08, WOOD);
    for (const x of [-0.52, 0.16]) m.cuboid(x - 0.03, x + 0.03, 0.12, 0.395, -0.515, 0.095, CREAM);
  },
  surfboard(m) {
    for (const x of [-0.6, 0.3]) {
      m.cuboid(x - 0.03, x + 0.03, 0.08, 0.12, 0, 0.62, DARK, [1, -1]);
      m.cuboid(x - 0.05, x + 0.05, -0.04, 0.09, 0.55, 0.62, DARK, [1, -1]);
    }
    // The board: a long leaf with a stripe down it, its nose lifted, strapped on edge so the street sees its face.
    const n = 12, len = 2.4, lift = (t: number) => 0.04 + 1.6 * Math.max(0, t - 0.7) ** 2, lean = 0.95, c = Math.cos(lean), e = Math.sin(lean);
    const wide = (t: number) => 0.27 * Math.sin(Math.PI * Math.min(0.995, 0.06 + 0.93 * t)) ** 0.62;
    const at = (i: number, k: number, up: number): P3 => {
      const z = wide(i / n) * k, y = lift(i / n) + up;
      return [-len / 2 + (len * i) / n, 0.36 - z * e + y * c, 0.1 + z * c + y * e];
    };
    m.next();
    for (const s of SIDES2) {
      const strip = (i: number, [k0, up0]: [number, number], [k1, up1]: [number, number], k: Coat) => {
        const q = [at(i, s * k0, up0), at(i + 1, s * k0, up0), at(i + 1, s * k1, up1), at(i, s * k1, up1)] as const;
        if (s > 0) m.quad(q[0], q[1], q[2], q[3], k);
        else m.quad(q[3], q[2], q[1], q[0], k);
      };
      for (let i = 0; i < n; i++) {
        strip(i, [1, 0.05], [0.22, 0.065], CREAM);
        strip(i, [0.22, 0.065], [0, 0.065], TAIL);
        strip(i, [1, 0], [1, 0.05], CREAM);
        strip(i, [0.25, 0], [1, 0], BLUE);
        strip(i, [0, 0], [0.25, 0], CREAM);
      }
    }
    for (const x of [-0.6, 0.3]) m.bar([x, 0.1, 0.36], [x, 0.62, -0.08], 0.03, DARK);
  },
  // A bicycle hung across the tail on a rack.
  bikes(m) {
    const x = -0.12, y = 0.78, r = 0.29, a: P3 = [x, y, -0.48], b: P3 = [x, y, 0.48];
    for (const s of [0.24, -0.24]) m.bar([0.1, y - 0.12, s], [x - 0.02, y + 0.3, s], 0.045, DARK);
    m.hoop(a, r, 0.026, 'x', DARK), m.hoop(b, r, 0.026, 'x', DARK);
    const crank: P3 = [x, y - 0.02, 0.04], seat: P3 = [x, y + 0.36, 0.14], head: P3 = [x, y + 0.38, -0.34];
    for (const [p, q] of [[b, crank], [b, seat], [crank, seat], [crank, head], [seat, head], [head, a]] as const) m.bar(p, q, 0.04, TAIL);
    m.cuboid(x - 0.05, x + 0.05, y + 0.42, y + 0.46, 0.06, 0.27, DARK);
    m.bar(seat, [x, y + 0.43, 0.16], 0.03, DARK), m.bar(head, [x, y + 0.5, -0.36], 0.03, DARK);
    m.bar([x - 0.2, y + 0.5, -0.38], [x + 0.14, y + 0.5, -0.38], 0.035, DARK);
  },
};

/* ── A wheel ─────────────────────────────────────────────────────── */

/** A wheel's width over its diameter. */
const WHEEL_WIDTH = 0.32;
/** A wheel 1 m across standing at y = 0, its face toward +z: a tyre, a rim, five spokes, a hub. */
function wheelMesh(m: Mesh, coarse: boolean) {
  const n = coarse ? 8 : 18, w = WHEEL_WIDTH / 2;
  m.turned(coarse ? [[0.5, -w, DARK], [0.5, w, DARK], [0.33, w, RIM], [0, w, RIM]] : [[0.38, -w, DARK], [0.49, -w * 0.8, DARK], [0.49, w * 0.7, DARK], [0.45, w, DARK], [0.345, w, RIM], [0.3, w * 0.96, RIM], [0.285, w * 0.4, CLAD], [0, w * 0.4, CLAD]], 0.5, n);
  if (coarse) return;
  for (let i = 0; i < 5; i++) {
    m.next();
    const t = (i / 5) * Math.PI * 2 + Math.PI / 2, c = Math.cos(t), s = Math.sin(t);
    const at = (r: number, half: number, z: number): P3 => [c * r - s * half, 0.5 + s * r + c * half, z];
    m.quad(at(0.05, -0.05, w * 0.85), at(0.305, -0.038, w * 0.85), at(0.305, 0.038, w * 0.85), at(0.05, 0.05, w * 0.85), RIM);
  }
  m.next();
  m.turned([[0.085, w * 0.8, CHROME], [0.075, w * 1.05, CHROME], [0, w * 1.05, CHROME]], 0.5, 8);
}

/* ── From a shape's name to its triangles ────────────────────────── */

/** The height each shape is a unit of: a part's size y over this is the scale it is drawn at (vehicle-mesh.ts). */
const LOAD_UNIT = 0.4;
const shoulderOf = (kind: VehicleKind) => (kind === 'bus' ? BUS.roof : knots(MODELS[kind].body.top, 0));
const unitOf = (name: string) => (name === 'wheel' ? 1 : name in LOADS ? LOAD_UNIT : shoulderOf(name as VehicleKind));

const nameOf = (shape: VehicleShape) => shape.slice(4);
/** A vehicle shape's triangles, one unit high (see kit.ts); `coarse` is its silhouette, for when it is a few pixels tall. */
export function vehicleMesh(shape: VehicleShape, coarse = false): MeshData {
  const m = createMesh(), name = nameOf(shape), unit = unitOf(name);
  if (name === 'wheel') wheelMesh(m, coarse);
  else if (name in LOADS) LOADS[name as Load](m);
  else {
    const model = MODELS[name as VehicleKind];
    if (!model) throw new Error(`no vehicle shape ${shape}`);
    const paint = name === 'taxi' ? YELLOW : name === 'bus' ? CREAM : PAINT;
    shell(m, model.body, paint, WELL, coarse);
    if (model.cabin) shell(m, model.cabin, paint, WELL, coarse);
    // What is under it, so no daylight shows between the wheels.
    const [x0, x1] = [knots(model.body.tail, 0.5) + 0.3, knots(model.body.nose, 0.5) - 0.3];
    m.cuboid(x0, x1, model.body.low - 0.06, model.body.low + 0.08, 0, knots(model.body.half, 0.5) - 0.36, WELL, [1, -1]);
    const top = model.cabin ?? model.body;
    model.dress(m, { body: skinOf(model.body, coarse), cabin: skinOf(top, coarse), sh: model.body, top, coarse });
  }
  const data = m.done();
  return { ...data, position: data.position.map((v) => v / unit) };
}

/* ── From a kind to its parts ────────────────────────────────────── */

const roofOf = (kind: VehicleKind) => (MODELS[kind].cabin ?? MODELS[kind].body).top[0]![1];
/** How long and wide a kind's body is, and how high its roof, metres. */
export function sizeOf(kind: VehicleKind): { L: number; W: number; H: number } {
  const b = MODELS[kind].body, reach = (k: Knots) => Math.max(...k.map(([, v]) => Math.abs(v)));
  return { L: 2 * Math.max(reach(b.nose), reach(b.tail)), W: 2 * reach(b.half), H: roofOf(kind) };
}
export const wheelOf = (kind: VehicleKind) => ({ diameter: MODELS[kind].wheel, axles: MODELS[kind].axles });

/**
 * A vehicle's parts: its body, a core inside the cabin (never seen: it is the
 * roof's height for whoever climbs up, terrain.ts), four wheels, its load.
 */
export function vehicleParts(kind: VehicleKind, paint: Tone, load?: Load): Part[] {
  const model = MODELS[kind], { L, W, H } = sizeOf(kind), y = shoulderOf(kind);
  const parts: Part[] = [{ shape: `car:${kind}`, at: [0, 0, 0], size: [L, y, W], tone: paint }];
  if (model.cabin) {
    const [r, f] = model.roof;
    parts.push({ shape: 'box', at: [(r + f) / 2, y - 0.05, 0], size: [f - r - 0.1, H - y, 2 * knots(model.cabin.half, H) - 0.14], tone: 'iron' });
  }
  const d = model.wheel, w = WHEEL_WIDTH * d, z = knots(model.body.half, d / 2) - w / 2 - 0.012;
  for (const x of model.axles) for (const s of [1, -1]) parts.push({ shape: 'car:wheel', at: [x, 0, s * z], size: [d, d, w], ...(s < 0 ? { rot: [0, Math.PI, 0] as [number, number, number] } : {}), tone: 'asphalt' });
  if (load === 'bikes') parts.push({ shape: 'car:bikes', at: [-L / 2 + 0.02, 0, 0], size: [0.3, LOAD_UNIT, 1.6], tone: 'iron' });
  else if (load) parts.push({ shape: `car:${load}`, at: [(model.roof[0] + model.roof[1]) / 2 + 0.1, H + 0.03, 0], size: load === 'rack' ? [1.1, LOAD_UNIT, 1.24] : [2.5, LOAD_UNIT, 1.24], tone: 'cream' });
  return parts;
}

/* ── Who parks where ─────────────────────────────────────────────── */

export type Fit = { kind: ParkedKind; tone: Tone; load?: Load };
/** What stands at the kerbs of each city. */
export const KERB: Record<'new-york' | 'san-francisco', readonly Fit[]> = {
  'new-york': [
    { kind: 'sedan', tone: 'slate' },
    { kind: 'van', tone: 'limestone' },
    { kind: 'suv', tone: 'granite' },
    { kind: 'hatch', tone: 'copper' },
    { kind: 'wagon', tone: 'columbia', load: 'rack' },
    { kind: 'sedan', tone: 'bronze' },
    { kind: 'pickup', tone: 'red' },
    { kind: 'suv', tone: 'slate', load: 'bikes' },
  ],
  'san-francisco': [
    { kind: 'ev', tone: 'cream' },
    { kind: 'wagon', tone: 'copper', load: 'surfboard' },
    { kind: 'hatch', tone: 'columbia' },
    { kind: 'suv', tone: 'bronze', load: 'bikes' },
    { kind: 'pickup', tone: 'red' },
    { kind: 'ev', tone: 'columbia' },
    { kind: 'van', tone: 'cream' },
    { kind: 'hatch', tone: 'granite', load: 'surfboard' },
  ],
};
/** The same choice where only a paint is given: one of each kind, by turns. */
export const ANY_KERB: readonly Fit[] = [
  { kind: 'sedan', tone: 'slate' },
  { kind: 'hatch', tone: 'copper' },
  { kind: 'ev', tone: 'columbia' },
  { kind: 'wagon', tone: 'bronze', load: 'rack' },
  { kind: 'suv', tone: 'granite' },
];

/** The car at a kerb: spots are metres along the loop, so neighbours a street's width apart must still differ. */
export function fitFor(city: 'new-york' | 'san-francisco', spot: number): Fit {
  const list = KERB[city];
  const t = Math.round(spot) * 0.081; // a step that deals the plan's own kerbs out evenly
  return list[Math.floor((t - Math.floor(t)) * list.length)]!;
}

/* ── Who drives ──────────────────────────────────────────────────── */

/** The cars in traffic (life-motion.ts TRAFFIC), by their colour number: Broadway's, then San Francisco's. */
const DRIVEN: readonly { kind: ParkedKind; paint: string; load?: Load }[] = [
  { kind: 'sedan', paint: '#6d8296' },
  { kind: 'suv', paint: '#4d6284' },
  { kind: 'ev', paint: '#f1e9d6' },
  { kind: 'wagon', paint: '#8fa58a', load: 'surfboard' },
  { kind: 'pickup', paint: '#b5694f' },
];
export function drivenFit(car: { kind: 'sedan' | 'taxi' | 'bus'; color: number }): { kind: VehicleKind; paint: string; load?: Load } {
  if (car.kind !== 'sedan') return { kind: car.kind, paint: '#ffffff' };
  return DRIVEN[car.color % DRIVEN.length]!;
}

/** How far a wheel has turned about its own axle (which points out of the car on side 1, 1 right or −1 left), radians. */
export const wheelTurn = (distance: number, diameter: number, side: number) => ((-side * 2 * distance) / diameter) % (2 * Math.PI);
