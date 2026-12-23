/**
 * New York for working alumni: the Flatiron, the Empire State and Chrysler
 * buildings, a Brooklyn Bridge tower, the Washington Square arch, and two
 * seeded fillers for the blocks between them (office towers, SoHo lofts).
 *
 * Heights are compressed, not to scale with each other: at true proportions
 * the Empire State would be five Flatirons tall and leave the planet. What is
 * kept is the order (Empire State > Chrysler > Flatiron, with the fillers around the last)
 * and each building's silhouette.
 *
 * Facades are lean because the parts run right through the building. grid()
 * is a glass core wrapped by one box per spandrel course and crossed by one
 * box per pier line, so a floor costs one part for all four sides and a pier
 * line one part for two. Every layer stands at its own depth (core < course <
 * pier < corner < cap), so no two faces of different tones are coplanar.
 *
 * Plain data in metres, fronts facing −z (see ../kit.ts). Deterministic.
 */
import { box, cone, cylinder, dome, gable, mulberry32, pyramid, rowX, sphere, torus, wedge, type Part, type Prop, type Shape, type Tone, soft } from '../kit';
import { inscription, pediment, place, roll } from './classical';
import { downpipe, fireEscape, freightDoor, louvre, onFace, serviceDoor, wallLamp, wallWindow, type Face } from './walls';

const PI = Math.PI;
const LS: Tone = 'limestone';
const GR: Tone = 'granite';
const GL: Tone = 'glass';
const IR: Tone = 'iron';
const SL: Tone = 'slate';
const CR: Tone = 'cream';
const BZ: Tone = 'bronze';

type Rng = () => number;
const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length] as T;
const SIDES = [-1, 1] as const;

const collect = () => {
  const parts: Part[] = [];
  const add = (...xs: (Part | Part[])[]) => {
    for (const x of xs) parts.push(...(Array.isArray(x) ? x : [x]));
  };
  return { parts, add };
};

/* ── Bounds ──────────────────────────────────────────────────────── */

const LOCAL_Y: Record<Shape, [number, number]> = { box: [0, 1], cylinder: [0, 1], cone: [0, 1], sphere: [0, 1], dome: [0, 0.5], pyramid: [0, 1], wedge: [0, 1], torus: [-0.1, 0.1] };

/** A part's extent in the prop frame, as [min, max] per axis: its unit box, scaled, turned Euler XYZ about the base point. */
export function partBounds(p: Part): { min: [number, number, number]; max: [number, number, number] } {
  const [rx, ry, rz] = p.rot ?? [0, 0, 0];
  const min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const cx of [-0.5, 0.5])
    for (const cy of LOCAL_Y[p.shape])
      for (const cz of [-0.5, 0.5]) {
        let x = cx * p.size[0], y = cy * p.size[1], z = cz * p.size[2];
        [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
        [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
        [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
        for (const [i, v] of [x, y, z].entries()) {
          min[i] = Math.min(min[i]!, v + p.at[i]!);
          max[i] = Math.max(max[i]!, v + p.at[i]!);
        }
      }
  return { min, max };
}

/** The prop, with its footprint measured: the furthest any part reaches from the origin in x and in z, rounded up. */
function finish(name: string, parts: Part[]): Prop {
  let fx = 0, fz = 0;
  for (const { min, max } of parts.map(partBounds)) {
    fx = Math.max(fx, -min[0], max[0]);
    fz = Math.max(fz, -min[2], max[2]);
  }
  const up = (v: number) => Math.ceil(v * 10 - 1e-6) / 10;
  return { name, parts, footprint: [up(fx), up(fz)] };
}

/* ── Generic pieces ──────────────────────────────────────────────── */

/** A bar in the plane z = const from (ax, ay) to (bx, by), `t` thick and `d` deep. */
function barXY(z: number, ax: number, ay: number, bx: number, by: number, t: number, d: number, tone: Tone): Part {
  return { shape: 'box', at: [ax, ay, z], size: [t, Math.hypot(bx - ax, by - ay), d], rot: [0, 0, Math.atan2(ax - bx, by - ay)], tone };
}

/** A bar in the plane x = const from (ay, az) to (by, bz), `t` thick. */
function barYZ(x: number, ay: number, az: number, by: number, bz: number, t: number, tone: Tone): Part {
  return { shape: 'box', at: [x, ay, az], size: [t, Math.hypot(by - ay, bz - az), t], rot: [Math.atan2(bz - az, by - ay), 0, 0], tone };
}

/** A box w × d in plan sharing (x, z) with whatever it caps or courses. */
const course = (x: number, y: number, z: number, w: number, h: number, d: number, out: number, tone: Tone): Part => box(x, y, z, w + 2 * out, h, d + 2 * out, tone);

type Grid = {
  x?: number;
  z?: number;
  y: number;
  /** The glass core in plan. */
  w: number;
  d: number;
  floors: number;
  fh: number;
  /** Bays across the front and along the side; 0 leaves the ribbon windows unbroken. */
  nx: number;
  nz: number;
  /** Width of the piers, and of the corners (0: none, the glass turns the corner). */
  pier: number;
  corner: number;
  /** Height of the solid course at the foot of each floor. */
  band: number;
  tone: Tone;
  spandrel?: Tone;
  /** How far the piers stand proud of the glass (default 0.3). */
  proud?: number;
  /** Height of the roof slab over it all (default 0.5). */
  cap?: number;
  /** A sash rail round every storey, this far up it (0–1; default none): one part for all four sides. */
  rail?: number;
};

/** The four-sided facade described at the top of the file. Its roof is at gridTop(). */
function grid(g: Grid): Part[] {
  const { x = 0, z = 0, y, w, d, floors, fh, nx, nz, pier, corner, band, tone, spandrel = tone, proud = 0.3, cap = 0.5 } = g;
  const H = floors * fh;
  const out = [box(x, y, z, w, H, d, GL)];
  for (let i = 0; i < floors; i++) out.push(course(x, y + i * fh, z, w, band, d, proud * 0.45, spandrel));
  if (g.rail) for (let i = 0; i < floors; i++) out.push(course(x, y + (i + g.rail) * fh, z, w, 0.09, d, 0.05, tone === IR ? spandrel : tone));
  for (let i = 1; i < nx; i++) out.push(box(x - w / 2 + (w * i) / nx, y, z, pier, H, d + 2 * proud, tone));
  for (let i = 1; i < nz; i++) out.push(box(x, y, z - d / 2 + (d * i) / nz, w + 2 * proud, H, pier, tone));
  const c = proud + 0.06; // the corner's outer face
  if (corner) for (const sx of SIDES) for (const sz of SIDES) out.push(box(x + sx * (w / 2 + c - corner / 2), y, z + sz * (d / 2 + c - corner / 2), corner, H, corner, tone));
  out.push(course(x, y + H, z, w, cap, d, proud + 0.14, tone));
  return out;
}
const gridTop = (g: Grid) => g.y + g.floors * g.fh + (g.cap ?? 0.5);

/** One wall panel's worth of arch: the solid either side of the curve and one block over its crown, from the springing up to `top`. */
function archFill(cx: number, curve: readonly [number, number][], top: number, z: number, d: number, tone: Tone): Part[] {
  const half = curve[0]![0], crown = curve[curve.length - 1]![1];
  const out: Part[] = [box(cx, crown, z, 2 * half, top - crown, d, tone)];
  for (let i = 0; i + 1 < curve.length; i++) {
    const [xa, ya] = curve[i]!, [xb, yb] = curve[i + 1]!; // springing → crown: x falls, y rises
    for (const s of SIDES) {
      const xm = cx + (s * (xa + xb)) / 2;
      // The triangle over the chord hangs from yb with its right angle away from the opening; a plain block fills up to the crown.
      out.push({ shape: 'wedge', at: [xm, yb, z], size: [d, yb - ya, xa - xb], rot: [0, s < 0 ? -PI / 2 : PI / 2, PI], tone });
      if (crown - yb > 0.01) out.push(box(xm, yb, z, xa - xb, crown - yb, d, tone));
    }
  }
  return out;
}

/** The arch ring standing on that curve: a voussoir bar per chord, both sides. */
function archRing(cx: number, curve: readonly [number, number][], z: number, t: number, d: number, tone: Tone): Part[] {
  return curve.slice(1).flatMap(([xb, yb], i) => SIDES.map((s) => barXY(z, cx + s * curve[i]![0], curve[i]![1] - 0.05, cx + s * xb, yb + 0.05, t, d, tone)));
}

/** The rooftop water tank: cedar barrel and hoops on braced iron legs, 5.5 to 7 m tall. */
function waterTank(x: number, y: number, z: number, D = 2.6, leg = 1.7): Part[] {
  const s = D * 0.32, h = D * 0.98, yt = y + leg + 0.16;
  const out: Part[] = [];
  for (const sx of SIDES) for (const sz of SIDES) out.push(box(x + sx * s, y, z + sz * s, 0.18, leg, 0.18, IR));
  for (const sz of SIDES) out.push(barXY(z + sz * s, x - sz * s, y + 0.15, x + sz * s, y + leg - 0.1, 0.08, 0.08, IR));
  out.push(box(x, y + leg, z, D + 0.3, 0.16, D + 0.3, IR), cylinder(x, yt, z, D, h, 'bark'));
  for (const t of [0.1, 0.36, 0.7]) out.push(torus(x, yt + h * t, z, D + 0.12, 0.1, IR));
  out.push(cylinder(x, yt + h, z, D + 0.3, 0.12, IR), cone(x, yt + h + 0.12, z, D + 0.2, 0.95, 'bark'));
  return out;
}

/** A stair or lift bulkhead with its door facing −z and a coping. */
function bulkhead(x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone, cap: Tone): Part[] {
  return [box(x, y, z, w, h, d, tone), box(x, y + h, z, w + 0.24, 0.18, d + 0.24, cap), box(x - w * 0.2, y, z - d / 2, 0.85, Math.min(2, h - 0.25), 0.1, IR)];
}

/** A condenser with its fan. */
const condenser = (x: number, y: number, z: number): Part[] => [box(x, y, z, 1.7, 1.0, 1.3, GR), cylinder(x, y + 1.0, z, 0.95, 0.16, IR)];

/* ── 1. The Flatiron Building ────────────────────────────────────── */

/**
 * The wedge in plan: a round prow of radius r at zp, two sides opening at
 * `angle` either way from the axis, a flat back at zb.
 */
const WEDGE = { r: 1.05, zp: -11, zb: 10, angle: 0.235 } as const;
const [SIN, COS] = [Math.sin(WEDGE.angle), Math.cos(WEDGE.angle)];

/** One layer of the wedge from y, h tall, its outline moved out by o: a spine, two flanks and the prow. */
function layer(y: number, h: number, o: number, tone: Tone): Part[] {
  const r = WEDGE.r + o, zt = WEDGE.zp - r * SIN, zb = WEDGE.zb + o;
  const b = r * COS, L = zb - zt, zc = (zt + zb) / 2;
  const flank = (s: -1 | 1): Part => ({ shape: 'wedge', at: [s * b, y + h / 2, zc], size: [h, L * Math.tan(WEDGE.angle), L], rot: [0, 0, (-s * PI) / 2], tone });
  return [box(0, y, zc, 2 * b, h, L, tone), flank(-1), flank(1), cylinder(0, y, WEDGE.zp, 2 * r, h, tone)];
}

/** Length of a flank, from where it leaves the prow to the back corner. */
const FLANK = (WEDGE.zb - WEDGE.zp + WEDGE.r * SIN) / COS;

/** A point on flank s, t metres back from the prow and `out` metres off the wall, as [x, z]. */
const onFlank = (s: -1 | 1, t: number, out: number): [number, number] => [s * ((WEDGE.r + out) * COS + t * SIN), WEDGE.zp - (WEDGE.r + out) * SIN + t * COS];

/** A box on flank s whose outer face is `out` metres off the wall. */
function flankBox(s: -1 | 1, t: number, y: number, w: number, h: number, out: number, depth: number, tone: Tone): Part {
  const [x, z] = onFlank(s, t, out - depth / 2);
  return box(x, y, z, w, h, depth, tone, Math.atan2(-s * COS, SIN));
}

/** A round window head on flank s: a flattened dome bulging `out` metres off the wall. */
function flankHead(s: -1 | 1, t: number, y: number, dia: number, out: number, tone: Tone): Part {
  const [x, z] = onFlank(s, t, 0.03);
  return { shape: 'dome', at: [x, y, z], size: [dia, dia, 2 * out], rot: [0, Math.atan2(-s * COS, SIN), 0], tone };
}

/**
 * The Flatiron (Burnham, 1902): a wedge with its rounded prow to the front.
 * Base, shaft and capital as in a column: a rusticated limestone base over
 * shopfronts, seven storeys of tight windows, a two-storey arcade, then the
 * heavy bracketed cornice that overhangs the prow, and a balustraded parapet.
 */
export function flatiron(): Prop {
  const { parts, add } = collect();
  const back = WEDGE.zb;
  const bays = 10, pitch = (FLANK - 0.9) / bays;
  const lineAt = (i: number) => 0.45 + i * pitch;
  const backHalf = WEDGE.r * COS + FLANK * SIN;
  const backLine = (i: number) => -backHalf + 0.5 + ((2 * backHalf - 1) * i) / 5;

  /** Piers on every window line, all the way round: flanks, back, and two on the prow. */
  const piers = (y: number, h: number, w: number, out: number, tone: Tone, every = 1) => {
    for (let i = 0; i <= bays; i += every) for (const s of SIDES) add(flankBox(s, lineAt(i), y, w, h, out, 0.6, tone));
    for (let i = 0; i <= 5; i++) add(box(backLine(i), y, back + out - 0.3, w, h, 0.6, tone));
  };

  // Base: shopfronts between banded piers, two rusticated storeys over them.
  add(layer(0, 0.5, 0.3, GR), layer(0.5, 3.0, -0.2, GL));
  for (const y of [0.5, 1.3, 2.1]) piers(y, 0.68, 1.05, 0.24, LS, 2);
  piers(0.5, 3, 0.85, 0.12, LS, 2);
  // Shop glass: a stall riser and a transom right round, two posts to a bay, a hooded door midway down each flank.
  add(layer(0.5, 0.55, -0.1, GR), layer(2.62, 0.13, -0.1, IR));
  for (const i of [0, 2, 6, 8]) for (const t of [0.72, 1.28]) for (const s of SIDES) add(flankBox(s, lineAt(i + t), 0.5, 0.13, 2.6, -0.06, 0.2, IR));
  for (const i of [0.5, 1.5, 3.5, 4.5]) add(box(backLine(i), 0.5, back - 0.16, 0.13, 2.6, 0.2, IR));
  for (const s of SIDES) add(flankBox(s, lineAt(5), 0.5, 1.5, 2.5, -0.02, 0.2, BZ), flankBox(s, lineAt(5) - 0.36, 0.7, 0.55, 2.0, 0.03, 0.2, GL), flankBox(s, lineAt(5) + 0.36, 0.7, 0.55, 2.0, 0.03, 0.2, GL), flankBox(s, lineAt(5), 2.86, 2.4, 0.2, 0.95, 1.1, BZ));
  add(layer(3.1, 0.75, 0.2, LS), layer(3.85, 0.18, 0.42, LS));
  add(layer(4.03, 4.0, -0.2, GL));
  for (const y of [4.03, 5.85]) add(layer(y, 0.7, 0.08, LS));
  piers(4.03, 3.9, 1.15, 0.2, LS);
  add(layer(7.6, 0.5, 0.26, LS), layer(8.1, 0.22, 0.5, LS));

  // Shaft: seven storeys, windows punched between piers and courses.
  const y0 = 8.32, fh = 1.9, floors = 7, yArcade = y0 + floors * fh;
  add(layer(y0, floors * fh, -0.2, GL));
  for (let i = 0; i < floors; i++) add(layer(y0 + i * fh, 0.78, 0.02, LS));
  piers(y0, floors * fh, 0.8, 0.13, LS);
  // The three shallow oriels that ripple down each flank, and one on the back: a pane a storey, a moulded foot and head.
  const oh = 5 * fh, oy = y0 + fh - 0.1;
  for (const t of [1.5, 4.5, 7.5]) for (const s of SIDES) {
    add(flankBox(s, lineAt(t + 0.5), oy, pitch - 0.1, oh, 0.5, 0.7, LS), flankBox(s, lineAt(t + 0.5), oy - 0.35, pitch - 0.4, 0.35, 0.36, 0.6, LS), flankBox(s, lineAt(t + 0.5), oy + oh, pitch + 0.1, 0.22, 0.62, 0.8, LS));
    for (let f = 0; f < 5; f++) add(flankBox(s, lineAt(t + 0.5), oy + 0.62 + f * fh, pitch - 0.62, 1.12, 0.54, 0.3, GL));
  }
  add(box(0, oy, back + 0.2, 2.5, oh, 0.7, LS), box(0, oy - 0.35, back + 0.12, 2.1, 0.35, 0.6, LS), box(0, oy + oh, back + 0.26, 2.7, 0.22, 0.8, LS));
  for (let f = 0; f < 5; f++) for (const e of SIDES) add(box(e * 0.56, oy + 0.62 + f * fh, back + 0.45, 0.86, 1.12, 0.3, GL));
  for (const a of [-0.55, 0.55]) for (const [y, h] of [[4.03, 3.6], [y0, floors * fh], [yArcade + 0.4, 3.9]] as const) add(box(Math.sin(a) * WEDGE.r, y, WEDGE.zp - Math.cos(a) * WEDGE.r, 0.3, h, 0.3, LS, -a));

  // Capital: a string course, the arcade with its round heads, the cornice, the parapet.
  add(layer(yArcade, 0.4, 0.45, LS), layer(yArcade + 0.4, 3.9, -0.2, GL), layer(yArcade + 2.6, 1.7, 0.02, LS));
  piers(yArcade + 0.4, 3.9, 0.6, 0.2, LS);
  for (let i = 0; i < bays; i++) for (const s of SIDES) add(flankHead(s, lineAt(i + 0.5), yArcade + 2.6, pitch - 0.62, 0.09, GL));
  for (let i = 0; i < 5; i++) add({ shape: 'dome', at: [backLine(i + 0.5), yArcade + 2.6, back + 0.03], size: [1.4, 1.4, 0.18], tone: GL });
  const yc = yArcade + 4.3;
  add(layer(yc, 0.55, 0.4, LS));
  for (let i = 0; i <= 2 * bays; i++) for (const s of SIDES) add(flankBox(s, lineAt(i / 2), yc + 0.12, 0.34, 0.62, 1.05, 1.1, LS));
  for (let i = 0; i <= 10; i++) add(box(backLine(i / 2), yc + 0.12, back + 0.5, 0.34, 0.62, 1.1, LS));
  for (const a of [-1.1, -0.55, 0, 0.55, 1.1]) add(box(Math.sin(a) * (WEDGE.r + 0.5), yc + 0.12, WEDGE.zp - Math.cos(a) * (WEDGE.r + 0.5), 0.34, 0.62, 1.1, LS, -a));
  add(layer(yc + 0.55, 0.4, 1.3, LS), layer(yc + 0.95, 0.24, 1.55, CR));
  add(layer(yc + 1.19, 0.85, -0.1, LS), layer(yc + 2.04, 0.16, 0.05, LS));

  // Roof: the penthouse, the lift house, a flagpole over the prow.
  const roof = yc + 2.2;
  add(box(0, roof, 6, 5.6, 1.7, 4.6, LS), box(0, roof + 1.7, 6, 6, 0.2, 5, SL), box(-1.2, roof, 0.8, 1.6, 1.2, 1.8, 'brick'));
  add(cylinder(0, roof, -9.6, 0.14, 4.6, IR), sphere(0, roof + 4.5, -9.6, 0.3, BZ));
  // The door on the back street, and the prow's little glass shop.
  add(box(0, 0.5, back + 0.35, 1.7, 2.6, 0.5, BZ), box(0, 3.1, back + 0.5, 2.5, 0.3, 1.0, LS));
  for (const e of SIDES) add(box(e * 0.4, 0.75, back + 0.6, 0.55, 2.0, 0.06, GL), wallLamp({ axis: 'z', plane: back + 0.27, sign: 1 }, e * 1.35, 2.3));
  return finish('flatiron', parts);
}

/* ── 2. The Empire State Building ────────────────────────────────── */

/** The Empire State's tiers: glass core in plan, foot, storeys. Its mast tops out at EMPIRE_TOP. */
export const EMPIRE_TOP = 45;

/**
 * The Empire State Building (Shreve, Lamb & Harmon, 1931), stylised to 45 m:
 * a broad five-storey base, shoulders stepping back, the long shaft with its
 * notched corners and unbroken vertical piers, the stepped top, and the
 * winged mooring mast under its antenna.
 */
export function empireState(): Prop {
  const { parts, add } = collect();
  const common = { fh: 1.25, band: 0.42, pier: 0.5, corner: 1.1, tone: LS, spandrel: GR, proud: 0.26 } as const;
  const tiers: Grid[] = [
    { ...common, y: 0.5, w: 17.4, d: 12.6, floors: 4, nx: 11, nz: 8 },
    { ...common, y: 6, w: 14.6, d: 10.4, floors: 3, nx: 9, nz: 6, cap: 0.35 },
    { ...common, y: 10.1, w: 12.4, d: 8.6, floors: 3, nx: 8, nz: 5, cap: 0.35 },
    // The shaft is two crossed blocks, so its corners are notched all the way up.
    { ...common, y: 14.2, w: 10.2, d: 5.6, floors: 14, nx: 6, nz: 4, cap: 0.35 },
    { ...common, y: 14.2, w: 6.8, d: 7.4, floors: 15, nx: 5, nz: 4, cap: 0.45 },
    { ...common, y: 33.4, w: 5.2, d: 5.2, floors: 1, nx: 4, nz: 4, cap: 0.3 },
  ];
  add(box(0, 0, 0, 18.6, 0.5, 13.8, GR));
  for (const t of tiers) add(grid(t));

  // The Fifth Avenue entrance: a three-storey stone frame, tall glass, the bronze doors.
  const zf = -6.56;
  for (const s of SIDES) add(box(s * 1.75, 0.5, zf - 0.2, 0.9, 5.3, 0.6, LS), sphere(s * 1.75, 5.7, zf - 0.2, 0.7, GR));
  add(box(0, 4.7, zf - 0.16, 3.0, 1.1, 0.5, LS), box(0, 0.5, zf - 0.02, 2.6, 4.2, 0.3, GL));
  add(box(0, 0.5, zf - 0.14, 2.5, 1.5, 0.2, BZ), box(0, 2.0, zf - 0.6, 2.9, 0.16, 1.2, BZ));
  for (const x of [-0.65, 0, 0.65]) add(box(x, 2.16, zf - 0.12, 0.12, 2.54, 0.2, BZ));

  // The side-street and back doors: the same frame, smaller, one to a side.
  const doorway = (out: number): Part[] => [
    ...SIDES.flatMap((e) => [box(e * 1.25, 0.5, 0.02, 0.7, 3.5, 0.56, LS), box(e * 0.32, 0.5, -0.12, 0.52, 1.45, 0.14, BZ), box(e * 0.32, 0.8, -0.15, 0.32, 0.9, 0.14, GL)]),
    box(0, 3.3, 0, 1.9, 0.9, 0.46, LS), box(0, 0.5, 0.04, 1.9, 2.8, 0.3, GL), box(0, 2.0, -out / 2, 2.0, 0.16, out, BZ), box(0, 4.0, 0, 3.3, 0.24, 0.66, GR),
  ];
  add(place(doorway(0.33), 8.96, 0, -PI / 2), place(doorway(0.33), -8.96, 0, PI / 2), place(doorway(1.1), 0, 6.56, PI));
  // A bronze band over the shops, fluted corners, and blocks along the parapets of every step.
  add(course(0, 1.66, 0, 17.4, 0.2, 12.6, 0.3, BZ));
  for (const t of tiers.slice(0, 5)) {
    const H = t.floors * t.fh, o = 0.26 + 0.06 + 0.04;
    for (const e of SIDES) add(box(e * (t.w / 2 - 0.23), t.y, 0, 0.2, H - 0.3, t.d + 2 * o, GR), box(0, t.y, e * (t.d / 2 - 0.23), t.w + 2 * o, H - 0.3, 0.2, GR));
  }
  for (const t of tiers.slice(0, 3)) for (const sx of SIDES) for (const sz of SIDES) add(box(sx * (t.w / 2 - 0.25), gridTop(t) - 0.02, sz * (t.d / 2 - 0.25), 1.2, 0.5, 1.2, LS));
  for (const e of SIDES) add(box(0, gridTop(tiers[0]!) - 0.02, e * (tiers[0]!.d / 2 - 0.1), 4.2, 0.5, 0.7, LS), box(e * (tiers[0]!.w / 2 - 0.1), gridTop(tiers[0]!) - 0.02, 0, 0.7, 0.5, 3.2, LS));

  // The mooring mast: a stepped foot, four wings on a glazed drum, rings, dome, antenna.
  const m = gridTop(tiers[5]!);
  add(box(0, m, 0, 3.9, 0.7, 3.9, LS), cylinder(0, m + 0.7, 0, 2.0, 3.7, GL));
  for (const a of [0, PI / 2]) add(box(0, m + 0.7, 0, 3.1, 1.5, 0.5, GR, a), box(0, m + 2.2, 0, 2.6, 1.2, 0.44, GR, a), box(0, m + 3.4, 0, 2.2, 1.0, 0.36, GR, a));
  for (const a of [PI / 4, -PI / 4]) add(box(0, m + 0.7, 0, 2.2, 3.7, 0.2, GR, a));
  add(cylinder(0, m + 4.4, 0, 2.5, 0.35, GR), cylinder(0, m + 4.75, 0, 1.8, 0.5, GL), dome(0, m + 5.25, 0, 2.0, GR, 1.3));
  const a0 = m + 6.4;
  add(cylinder(0, a0, 0, 0.55, 1.3, GR), cylinder(0, a0 + 1.3, 0, 0.7, 0.14, GR), cone(0, a0 + 1.4, 0, 0.34, EMPIRE_TOP - a0 - 1.4, GR));
  return finish('empire-state', parts);
}

/* ── 3. The Chrysler Building ────────────────────────────────────── */

/**
 * The crown's tiers from the bottom: width, springing height above the
 * shaft, height of the arch. Each springs inside the one below it, where that
 * one is still wider, so nothing hangs in the air.
 */
const CROWN = [
  { w: 7.5, y: 0, h: 4.4 },
  { w: 6.8, y: 1.7, h: 4.5 },
  { w: 5.6, y: 3.5, h: 4.4 },
  { w: 4.4, y: 5.3, h: 4.2 },
  { w: 3.2, y: 7.1, h: 3.9 },
  { w: 2.1, y: 8.8, h: 3.5 },
] as const;

/** Half the width of crown tier `c` at height y above the shaft. */
const crownHalf = (c: { w: number; y: number; h: number }, y: number) => (c.w / 2) * Math.sqrt(Math.max(0, 1 - ((y - c.y) / c.h) ** 2));

/**
 * The Chrysler Building (Van Alen, 1930): a stepped masonry base, the slender
 * shaft with its dark window strips and banded corners, steel eagles at the
 * shoulder, then the crown: six pairs of crossed steel vaults, each smaller
 * and higher than the last, with triangular windows fanned round every arch,
 * drawn out into the needle.
 */
export function chryslerBuilding(): Prop {
  const { parts, add } = collect();
  const common = { fh: 1.3, band: 0.45, pier: 0.5, corner: 1.3, tone: CR, spandrel: SL, proud: 0.24 } as const;
  const tiers: Grid[] = [
    { ...common, y: 0.5, w: 13.4, d: 12.4, floors: 4, nx: 8, nz: 7 },
    { ...common, y: 6.2, w: 10.8, d: 10.2, floors: 3, nx: 7, nz: 6, cap: 0.4 },
    { ...common, y: 10.5, w: 7.6, d: 7.6, floors: 10, nx: 5, nz: 5, corner: 1.7, cap: 0.6 },
  ];
  add(box(0, 0, 0, 14.4, 0.5, 13.4, GR));
  for (const t of tiers) add(grid(t));
  // Dark brick courses round the shaft's corners.
  for (let i = 0; i < 6; i++) for (const sx of SIDES) for (const sz of SIDES) add(box(sx * 3.3, 11.6 + i * 1.95, sz * 3.3, 1.66, 0.3, 1.66, SL));
  // Radiator-cap urns on the second setback, eagles at the shoulder.
  const shoulder = gridTop(tiers[2]!);
  for (const sx of SIDES)
    for (const sz of SIDES) {
      const [ux, uz] = [sx * Math.SQRT1_2, sz * Math.SQRT1_2];
      add(cylinder(sx * 4.9, 10.5, sz * 4.6, 0.7, 0.7, GR), sphere(sx * 4.9, 11.05, sz * 4.6, 0.85, GR));
      const turn = Math.atan2(-uz, ux);
      add(box(sx * 4.3, shoulder - 0.75, sz * 4.3, 2.0, 0.6, 0.8, GR, turn), sphere(sx * 4.3 + ux, shoulder - 0.9, sz * 4.3 + uz, 0.95, GR));
      add({ shape: 'cone', at: [sx * 4.3 + ux * 1.25, shoulder - 0.5, sz * 4.3 + uz * 1.25], size: [0.45, 0.75, 0.45], rot: [PI / 2, 0, -Math.atan2(ux, uz)], tone: GR });
    }

  // The portals, on three streets as in life: a tall dark coffin-shaped opening framed in granite, zigzag glazing over the doors.
  const portal: Part[] = [
    ...SIDES.flatMap((s) => [box(s * 1.6, 0.5, -0.05, 0.7, 4.0, 0.4, GR), barXY(-0.05, s * 1.55, 4.4, s * 0.7, 5.3, 0.6, 0.4, GR), box(s * 0.62, 0.5, -0.05, 1.0, 1.7, 0.2, BZ), box(s * 0.62, 0.85, -0.08, 0.62, 1.1, 0.2, GL), barXY(-0.05, s * 1.2, 2.5, s * 0.1, 3.6, 0.14, 0.2, BZ), barXY(-0.05, s * 1.2, 3.3, s * 0.1, 4.4, 0.14, 0.2, BZ)]),
    box(0, 5.0, -0.05, 1.9, 0.6, 0.38, GR), box(0, 0.5, 0.05, 2.6, 4.4, 0.3, GL), box(0, 0.5, -0.05, 0.14, 4.3, 0.36, BZ), box(0, 2.3, -0.05, 2.5, 0.18, 0.34, BZ),
  ];
  const pz = 6.44, px = 6.94;
  add(place(portal, 0, -pz, 0), place(portal, px, 0, -PI / 2), place(portal, -px, 0, PI / 2), box(0, 0.5, -pz - 0.22, 2.6, 0.12, 0.4, GR));
  // The back: the freight entrance between two shops.
  const B: Face = { axis: 'z', plane: pz, sign: 1 };
  add(freightDoor(B, 0, 2.6, 2.8, GR), wallLamp(B, -1.8, 2.5), wallLamp(B, 1.8, 2.5));
  // Black granite to the sills, the shops' bronze band, dark brick courses round the base's corners too.
  add(course(0, 0.5, 0, 13.4, 0.5, 12.4, 0.2, SL), course(0, 1.62, 0, 13.4, 0.2, 12.4, 0.27, BZ));
  for (const [t, hw, hd, y0] of [[tiers[0]!, 6.7, 6.2, 2.6], [tiers[1]!, 5.4, 5.1, 7.1]] as const) for (let i = 0; i < 2; i++) for (const sx of SIDES) for (const sz of SIDES) add(box(sx * (hw + 0.3 - 0.67), y0 + i * t.fh, sz * (hd + 0.3 - 0.67), 1.42, 0.32, 1.42, SL));
  // The frieze of wheels under the second setback: a dark band, hubcaps in steel.
  const fr = gridTop(tiers[1]!) - 1.0;
  add(course(0, fr, 0, 10.8, 0.6, 10.2, 0.32, SL));
  const caps = [-3.6, -1.2, 1.2, 3.6].map((x) => roll(x, fr + 0.3, -0.46, 0.56, 0.3, LS));
  add(place(caps, 0, -5.1 - 0.1, 0), place(caps, 0, 5.1 + 0.1, PI), place(caps, 5.4 + 0.1, 0, -PI / 2), place(caps, -5.4 - 0.1, 0, PI / 2));

  // The crown. A tier is one vault along z and one along x; its ends are the arched faces.
  const windows: Part[] = [];
  for (const [k, c] of CROWN.entries()) {
    const ys = shoulder + c.y;
    const vault: Part = { shape: 'cylinder', at: [0, ys, -c.w / 2], size: [c.w, c.w, 2 * c.h], rot: [PI / 2, 0, 0], tone: GR };
    add(vault, ...place([vault], 0, 0, PI / 2));
    // Triangles just inside the rim, their points outward.
    const n = [7, 5, 5, 3, 3, 1][k]!, spread = [1.2, 0.85, 0.8, 0.55, 0.5, 0][k]!;
    const size = 1.2 - k * 0.09;
    for (let i = 0; i < n; i++) {
      const a = n === 1 ? 0 : -spread + (2 * spread * i) / (n - 1); // from the vertical
      const rim = 1 / Math.hypot(Math.sin(a) / (c.w / 2), Math.cos(a) / c.h);
      const foot = rim - size - 0.22;
      windows.push({ shape: 'pyramid', at: [foot * Math.sin(a), ys + foot * Math.cos(a), -c.w / 2], size: [size * 0.62, size, 0.16], rot: [0, 0, -a], tone: GL });
    }
  }
  // The lowest arch frames a band of ordinary windows.
  for (const x of [-1.15, 0, 1.15]) windows.push(box(x, shoulder + 0.3, -CROWN[0].w / 2, 0.75, 1.5, 0.16, GL));
  for (const a of [0, PI / 2, PI, -PI / 2]) add(place(windows, 0, 0, a));

  // The needle.
  const tip = shoulder + CROWN[5].y + CROWN[5].h;
  add(cone(0, tip - 1.7, 0, 1.5, 4.2, GR), cone(0, tip - 0.2, 0, 0.55, 5.4, GR));
  return finish('chrysler-building', parts);
}

/** Exposed for the test that no crown tier overhangs the one beneath it. */
export const crownSprings = () => CROWN.slice(1).map((c, i) => ({ half: c.w / 2, below: crownHalf(CROWN[i]!, c.y) }));

/* ── 4. A Brooklyn Bridge tower ──────────────────────────────────── */

/** The bridge's deck: height of the roadway, half the length of the span shown. */
export const BRIDGE = { deck: 9, half: 16, top: 25.4 } as const;

/** Height of the main cable at z metres from the tower. */
const cableY = (z: number) => {
  const t = Math.min(1, Math.abs(z) / BRIDGE.half);
  return BRIDGE.deck + 0.5 + (BRIDGE.top - 0.15 - BRIDGE.deck) * (1 - t) ** 1.22;
};

/**
 * One granite tower of the Brooklyn Bridge (Roebling, 1883), the roadway
 * running through it along z: buttressed piers, twin pointed arches you can
 * see through, a heavy cornice; the deck with its raised promenade; the main
 * cables, suspenders and the diagonal stays that weave the bridge's net. A
 * masonry bent carries each end of the deck, so the span needs no neighbour.
 */
export function brooklynTower(): Prop {
  const { parts, add } = collect();
  const { deck, half, top } = BRIDGE;
  const D = 4.4;
  // Foot to deck: solid masonry, battered in two steps.
  add(box(0, 0, 0, 16.4, 1.4, 6.6, GR), box(0, 1.4, 0, 15.4, deck - 1.9, 5.6, GR), box(0, deck - 0.5, 0, 14.9, 0.5, 5.2, GR));
  for (let i = 0; i < 3; i++) add(course(0, 2.7 + i * 1.7, 0, 15.4, 0.3, 5.6, 0.18, GR));
  for (const x of [-5.7, 0, 5.7]) add(box(x, 1.4, 0, 2.9, deck - 2.1, 6.2, GR)); // the piers' own footings, front and back
  add(box(0, 1.4, 0, 16.0, deck - 2.1, 2.9, GR)); // and at the ends
  // Three piers with stepped buttresses, front and back.
  const px = [-5.7, 0, 5.7], pw = 2.6, open = (5.7 - pw) / 2;
  const spring = deck + 7.6, crown = spring + 3.3;
  for (const x of px) {
    add(box(x, deck, 0, pw, spring - deck, D, GR));
    add(box(x, deck, 0, 1.5, 7.2, D + 1.1, GR), box(x, deck + 7.2, 0, 1.3, top - 1.7 - deck - 7.2, D + 0.7, GR));
    for (const s of SIDES) add(wedge(x, deck + 7.2, s * (D / 2 + 0.45), 1.5, 0.5, 0.2, GR, s < 0 ? 0 : PI));
    add(box(x, spring - 0.35, 0, pw + 0.24, 0.35, D + 0.24, GR));
    add(box(x, spring, 0, pw, top - spring, D, GR));
  }
  // The ends: a stepped buttress up the middle, belts of dressed stone tying it to the pier.
  for (const s of SIDES) {
    add(box(s * 7.1, deck, 0, 0.5, 12.6, 2.2, GR), box(s * 7.1, deck, 0, 0.9, 6.4, 1.4, GR), box(s * 7.12, deck + 12.6, 0, 0.34, 0.3, 2.5, LS));
    for (const y of [2.2, 5.0, 10.4, 13.2]) add(box(s * 5.7, deck + y, 0, pw + 0.36, 0.34, D + 0.36, y === 10.4 ? LS : GR));
  }
  // The pointed heads: three chords a side, so the arch swells before it closes.
  const curve: [number, number][] = [[open, spring], [open * 0.86, spring + 1.2], [open * 0.52, spring + 2.4], [0, crown]];
  for (const cx of [-2.85, 2.85]) {
    add(archFill(cx, curve, top, 0, D, GR));
    for (const s of SIDES) add(archRing(cx, curve, s * (D / 2), 0.36, 0.44, LS));
  }
  // Cornice, blocking course, the saddles' housings.
  add(course(0, top - 1.3, 0, 14, 0.3, D, 0.52, GR), course(0, top, 0, 14, 0.55, D, 0.6, GR), course(0, top + 0.55, 0, 14, 0.45, D, 0.95, LS), course(0, top + 1.0, 0, 13.4, 0.5, D - 0.4, 0, GR));
  add(cylinder(0, top + 1.5, 0, 0.12, 3.4, IR), sphere(0, top + 4.85, 0, 0.26, BZ));

  // Deck: stiffening girders, two roadways, the boardwalk down the middle.
  const L = 2 * half;
  add(box(0, deck - 0.15, 0, 12.2, 0.5, L, IR), box(0, deck + 0.35, 0, 11.6, 0.1, L - 0.1, 'asphalt'), box(0, deck + 0.4, 0, 2.4, 0.8, L - 0.2, 'bark'));
  for (const x of [-5.95, -1.1, 1.1, 5.95]) add(box(x, deck + 1.55, 0, 0.12, 0.12, L - 0.3, IR));
  for (const x of [-5.95, 5.95]) for (let i = 0; i < 8; i++) add(barYZ(x, deck + (i % 2 ? 1.6 : 0.3), -half + 0.3 + (i * (L - 0.6)) / 8, deck + (i % 2 ? 0.3 : 1.6), -half + 0.3 + ((i + 1) * (L - 0.6)) / 8, 0.13, IR));
  // The end bents.
  for (const s of SIDES) {
    for (const x of [-5, 0, 5]) add(box(x, 0, s * (half - 1), 1.7, deck - 0.95, 1.6, GR));
    for (const x of [-5, 0, 5]) add(box(x, deck - 1.6, s * (half - 1), 2.1, 0.4, 1.9, GR));
    add(box(0, deck - 0.95, s * (half - 1), 12.6, 0.8, 2.0, GR), box(0, 0, s * (half - 1), 13, 0.5, 2.4, GR));
  }

  // Cables: main catenaries in five chords, suspenders, and stays fanned from the tower's top.
  const zs = [0, 2.6, 5.4, 8.6, 12, half - 0.3];
  for (const x of px)
    for (const s of SIDES) {
      for (let i = 0; i + 1 < zs.length; i++) add({ ...barYZ(x, cableY(zs[i]!), s * zs[i]!, cableY(zs[i + 1]!), s * zs[i + 1]!, 0.24, IR), cable: true });
      for (const z of [4, 6.4, 8.8, 11.2, 13.6]) add(box(x, deck + 0.3, s * z, 0.09, cableY(z) - deck - 0.35, 0.09, IR));
      if (x) for (const z of [5.2, 8.8, 12.4]) add(barYZ(x, deck + 0.4, s * z, cableY(2.6) - 0.5, s * (D / 2 + 0.3), 0.09, IR));
    }
  return finish('brooklyn-tower', parts);
}

/* ── 5. The Washington Square arch ───────────────────────────────── */

/** The arch's opening: width, height of the springing, its top. */
export const ARCH = { half: 3.4, spring: 7, crown: 10.4 } as const;

/** Washington on his pedestal against a pier: boots, greatcoat, sash of arms, head and tricorne, a relief behind him. */
const figure = (x: number, y: number, z: number): Part[] => [
  box(x, y, z, 1.4, 1.5, 1.1, LS), box(x, y + 1.5, z, 1.6, 0.18, 1.25, LS), box(x, y + 0.35, z - 0.57, 0.9, 0.8, 0.08, CR),
  box(x, y + 1.68, z, 0.62, 0.8, 0.46, CR), cone(x, y + 2.1, z, 1.15, 1.9, CR), box(x, y + 2.75, z, 0.78, 0.75, 0.5, CR),
  ...SIDES.map((s): Part => ({ shape: 'box', at: [x + s * 0.5, y + 2.5, z - 0.08], size: [0.22, 0.95, 0.26], rot: [0, 0, s * 0.18], tone: CR })),
  sphere(x, y + 3.46, z - 0.02, 0.44, CR, 1.1), cylinder(x, y + 3.84, z - 0.02, 0.62, 0.09, CR), box(x, y + 3.88, z, 0.36, 0.16, 0.34, CR),
  box(x, y + 1.6, z + 0.3, 1.7, 3.0, 0.35, LS), box(x, y + 4.6, z + 0.24, 2.0, 0.22, 0.5, LS),
];

/**
 * The Washington Square arch (Stanford White, 1892), in marble: two panelled
 * piers with Washington twice on the north face, a coffered round arch with
 * its keystone eagle, winged Victories in the spandrels, a frieze of stars and
 * wreaths, a bracketed cornice and the inscribed attic.
 */
export function washingtonArch(): Prop {
  const { parts, add } = collect();
  const { half, spring, crown } = ARCH;
  const D = 4.6, W = 14.2, pw = W / 2 - half, xp = half + pw / 2;
  const body = 11.7;
  for (const s of SIDES) {
    add(box(s * xp, 0, 0, pw + 0.7, 0.5, D + 0.8, GR), box(s * xp, 0.5, 0, pw + 0.44, 1.0, D + 0.5, LS), box(s * xp, 1.5, 0, pw + 0.22, 0.22, D + 0.26, LS));
    add(box(s * xp, 1.72, 0, pw, body - 1.72, D, LS));
    add(box(s * xp, spring - 0.45, 0, pw + 0.3, 0.45, D + 0.3, LS)); // impost
  }
  // The round head: six chords a side, a ring on each face, ribs coffering the vault.
  const n = 6;
  const arc: [number, number][] = Array.from({ length: n + 1 }, (_, i) => [half * Math.cos((PI * i) / (2 * n)) || 0, spring + (crown - spring) * Math.sin((PI * i) / (2 * n))]);
  arc[n]![0] = 0;
  add(archFill(0, arc, body, 0, D, LS));
  for (const s of SIDES) add(archRing(0, arc, s * (D / 2), 0.6, 0.36, CR));
  for (const z of [-0.8, 0.8]) add(archRing(0, arc, z, 0.24, 0.3, CR));

  // What both faces share: pier panels, medallions, Victories, the keystone, the frieze, the attic.
  const face: Part[] = [];
  const zf = -D / 2;
  for (const s of SIDES) {
    for (const e of SIDES) face.push(box(s * xp + e * 1.45, 1.72, zf - 0.06, 0.45, spring - 2.17, 0.24, LS));
    // A trophy in a ring over the impost, a Victory reaching along the arch.
    face.push({ ...torus(s * (xp + 0.35), spring + 1.35, zf - 0.08, 2.1, 0.2, CR), rot: [PI / 2, 0, 0] });
    face.push(roll(s * (xp + 0.35), spring + 1.35, zf - 0.14, 0.95, 0.3, LS));
    face.push({ shape: 'sphere', at: [s * 2.95, crown - 0.75, zf - 0.02], size: [0.7, 1.9, 0.5], rot: [0, 0, s * 0.8], tone: CR }, sphere(s * 1.55, crown + 0.42, zf - 0.1, 0.42, CR));
    for (const [k, t] of [[1.0, 1.0], [1.35, 1.5]] as const) face.push({ shape: 'box', at: [s * 2.1, crown + 0.2, zf - 0.02], size: [0.36, t, 0.2], rot: [0, 0, -s * k], tone: CR });
  }
  face.push(box(0, crown - 0.35, zf - 0.22, 0.8, 1.45, 0.6, LS), sphere(0, crown + 0.35, zf - 0.6, 0.62, CR, 1.2));
  for (const s of SIDES) face.push({ shape: 'box', at: [s * 0.25, crown + 0.6, zf - 0.55], size: [0.3, 0.85, 0.16], rot: [0, 0, -s * 1.0], tone: CR });
  face.push(...rowX(13, -6.4, 6.4, (x, i) => [i % 2 ? roll(x, 12.55, zf - 0.22, 0.42, 0.3, CR) : box(x, 12.28, zf - 0.13, 0.26, 0.54, 0.2, CR)]));
  face.push(...rowX(20, -7.1, 7.1, (x) => [box(x, 13.12, zf - 0.42, 0.28, 0.3, 0.55, LS)]));
  for (const x of [-6.55, -3.3, 3.3, 6.55]) face.push(box(x, 14.2, zf - 0.06, 0.7, 2.0, 0.4, LS));
  face.push(...inscription('LET US RAISE A', 0, 15.35, zf - 0.02, 0.38, 0.34, GR), ...inscription('STANDARD', 0, 14.7, zf - 0.02, 0.38, 0.34, GR));
  add(face, place(face, 0, 0, PI));

  // The ends, and the piers' faces inside the vault: a sunk panel in a raised frame; the ends carry the wreaths, dentils and attic strips round.
  const frame = (w: number, y: number, h: number): Part[] => [...SIDES.map((e) => box(e * (w / 2 - 0.16), y, -0.06, 0.32, h, 0.22, LS)), box(0, y, -0.05, w - 0.6, 0.32, 0.2, LS), box(0, y + h - 0.32, -0.05, w - 0.6, 0.32, 0.2, LS)];
  const end: Part[] = [
    ...frame(3.2, 2.1, 4.1), box(0, 3.3, -0.04, 1.3, 1.7, 0.16, CR), ...frame(3.2, 7.4, 3.7),
    { ...torus(0, 9.25, -0.1, 2.0, 0.22, CR), rot: [PI / 2, 0, 0] }, roll(0, 9.25, -0.16, 0.8, 0.26, LS),
    ...rowX(5, -1.9, 1.9, (x, i) => [i % 2 ? roll(x, 12.55, -0.22, 0.42, 0.3, CR) : box(x, 12.28, -0.13, 0.26, 0.54, 0.2, CR)]),
    ...rowX(7, -2.3, 2.3, (x) => [box(x, 13.12, -0.42, 0.28, 0.3, 0.55, LS)]),
    ...SIDES.map((e) => box(e * 1.95, 14.2, -0.06, 0.6, 2.0, 0.4, LS)), box(0, 14.55, -0.03, 2.4, 1.3, 0.14, LS),
  ];
  add(place(end, W / 2, 0, -PI / 2), place(end, -W / 2, 0, PI / 2));
  const reveal = [...frame(3.0, 2.0, 4.2), roll(0, 4.1, -0.14, 0.9, 0.26, CR)];
  add(place(reveal, half, 0, PI / 2), place(reveal, -half, 0, -PI / 2));

  // Entablature, cornice, attic, coping: one box each, all four sides.
  add(course(0, body, 0, W, 0.38, D, 0.26, LS), course(0, body + 0.38, 0, W, 0.92, D, 0.06, LS), course(0, 13.0, 0, W, 0.14, D, 0.3, LS));
  add(course(0, 13.4, 0, W, 0.36, D, 0.9, LS), course(0, 13.76, 0, W, 0.18, D, 1.05, CR));
  add(course(0, 13.94, 0, W, 0.28, D, 0.24, LS), course(0, 14.2, 0, W, 2.1, D, 0, LS), course(0, 16.3, 0, W, 0.4, D, 0.4, LS), course(0, 16.7, 0, W, 0.4, D, 0.1, LS));
  // Washington as commander and as president.
  for (const s of SIDES) add(figure(s * xp, 1.5, zf - 0.55));
  return finish('washington-arch', parts);
}

/* ── 6. Office towers ────────────────────────────────────────────── */

/** The four kinds of office tower, in seed order: seeds 0–3 give one of each, and so does any run of four. */
export const OFFICE_KINDS = ['curtain', 'ribbon', 'setback', 'stacked'] as const;
export type OfficeKind = (typeof OFFICE_KINDS)[number];
export const officeKind = (seed: number): OfficeKind => OFFICE_KINDS[(seed >>> 0) % OFFICE_KINDS.length]!;

/**
 * The way in, against a wall whose glass is at z = zf: a lit lobby behind
 * bronze posts, a revolving door, a canopy with its name board, two planters.
 */
function lobby(x: number, y: number, zf: number, w: number, h: number, metal: Tone): Part[] {
  const out = [box(x, y + h, zf - 0.9, w + 1.2, 0.22, 2.0, metal), box(x, y + h + 0.22, zf - 1.72, w * 0.6, 0.42, 0.12, CR)];
  out.push(cylinder(x, y, zf - 0.25, 1.7, 2.35, GL), cylinder(x, y + 2.35, zf - 0.25, 1.9, 0.2, metal), box(x, y, zf - 0.75, 0.1, 2.35, 0.85, metal));
  for (const s of SIDES) {
    out.push(box(x + s * (w / 2), y, zf - 0.12, 0.18, h, 0.4, metal), box(x + s * 1.25, y, zf - 0.1, 0.12, h, 0.32, metal));
    out.push(box(x + s * (w / 2 + 0.4), y, zf - 1.5, 1.3, 0.5, 0.8, GR), sphere(x + s * (w / 2 + 0.4), y + 0.3, zf - 1.5, 1.05, 'leafDeep', 0.8));
  }
  return out;
}

/** A louvred plant room with two condensers in front, set back on a roof at y. */
function plant(x: number, y: number, z: number, w: number, d: number, h: number, tone: Tone): Part[] {
  const out = [box(x, y, z, w, h, d, tone), course(x, y + h, z, w, 0.2, d, 0.12, GR)];
  for (let i = 1; i < 4; i++) out.push(course(x, y + (h * i) / 4, z, w - 0.6, 0.12, d - 0.6, 0.36, IR));
  return out;
}

/** A back lane's worth of service on a tower's rear wall: the loading bay, the staff door, an intake, a lamp. */
function serviceBack(B: Face, u: number, metal: Tone, trim: Tone): Part[] {
  const s = u < 0 ? -1 : 1;
  return [...freightDoor(B, u, 2.6, 2.7, trim, metal), ...serviceDoor(B, u - s * 3.1, 1.0, 2.3, IR, trim), ...wallLamp(B, u - s * 1.95, 2.5), ...louvre(B, u - s * 5.1, 1.2, 1.7, 1.5, trim)];
}

/** An international-style slab: a glass box on columns over a recessed lobby, thin mullions full height. */
function curtainTower(r: Rng, q: Rng): Part[] {
  const { parts, add } = collect();
  const w = 10.8 + r() * 1.6, d = 9.6 + r() * 1.4, floors = 7 + Math.floor(r() * 3);
  const [metal, spandrel] = pick(r, [[BZ, BZ], [GR, SL], [SL, 'copper'], [CR, SL]] as const) as [Tone, Tone];
  const nx = 6 + Math.floor(q() * 4), nz = nx - 1;
  const g: Grid = { y: 4.6, w, d, floors, fh: 2.65, nx, nz, pier: 0.18, corner: 0.42, band: 0.8, tone: metal, spandrel, proud: 0.26, cap: 0.9, rail: 0.68 };
  const lw = w - 2.6, ld = d - 2.8;
  add(box(0, 0, 0, w + 2.4, 0.3, d + 3.4, 'paving'), box(0, 0.3, 0.4, lw, 3.9, ld, GL), box(0, 4.2, 0, w + 0.7, 0.4, d + 0.7, metal));
  // The lobby's glass: a stone kerb, a transom line, posts on every side.
  add(box(0, 0.3, 0.4, lw + 0.16, 0.35, ld + 0.16, GR), box(0, 3.0, 0.4, lw + 0.12, 0.14, ld + 0.12, metal));
  add(rowX(5, -lw / 2 + 0.6, lw / 2 - 0.6, (x) => [box(x, 0.3, 0.4, 0.12, 3.9, ld + 0.2, metal)]), rowX(4, -ld / 2 + 0.7, ld / 2 - 0.7, (z) => [box(0, 0.3, 0.4 + z, lw + 0.2, 3.9, 0.12, metal)]));
  add(rowX(4, -w / 2 + 0.2, w / 2 - 0.2, (x) => SIDES.map((s) => box(x, 0.3, s * (d / 2 - 0.2), 0.46, 3.9, 0.46, metal))));
  for (const sx of SIDES) for (const sz of SIDES) add(box(sx * (w / 2 - 1.3), 0.3, 0.4 + sz * (d / 2 - 1.4), 0.24, 3.9, 0.24, metal));
  // The stone service core comes to the back wall of the lobby, with the staff door and the intake in it.
  const B: Face = { axis: 'z', plane: 0.4 + ld / 2 + 0.24, sign: 1 };
  add(box(w * 0.14, 0.3, 0.4 + ld / 2 - 1, 4.6, 3.9, 2.48, LS), serviceDoor(B, w * 0.14 - 1.2, 1.1, 2.4, IR, GR, 0.3), louvre(B, w * 0.14 + 1.1, 1.3, 1.6, 1.5), wallLamp(B, w * 0.14 - 0.1, 2.6));
  // Benches and planting on the plaza, down one flank.
  const s = q() < 0.5 ? -1 : 1;
  for (const z of [-0.26, 0.2]) add(box(s * (w / 2 + 0.65), 0.3, z * d, 0.7, 0.45, 2.2, GR), box(s * (w / 2 + 0.65), 0.75, z * d, 0.56, 0.5, 2.0, 'leafDeep'));
  add(lobby(0, 0.3, -d / 2 + 1.8, 3.6, 2.9, metal), grid(g));
  // Some carry a louvred plant floor under the roof.
  if (q() < 0.5) for (const k of [0.3, 0.52, 0.74]) add(course(0, g.y + (floors - 1 + k) * g.fh, 0, w, 0.16, d, 0.16, spandrel));
  const top = gridTop(g);
  add(plant(0, top, 0.6, w * 0.58, d * 0.52, 1.9, spandrel), condenser(-w * 0.28, top, -d * 0.32), condenser(w * 0.02, top, -d * 0.32));
  add(cylinder(w * 0.2, top + 2.1, 0.8, 0.12, 3.2, IR));
  return parts;
}

/** Midcentury ribbon windows: pale courses and dark glass in stripes, a masonry stair core rising past the roof. */
function ribbonTower(r: Rng, q: Rng): Part[] {
  const { parts, add } = collect();
  const w = 11 + r() * 1.6, d = 9.8 + r() * 1.2, floors = 6 + Math.floor(r() * 3);
  const tone = pick(r, [CR, LS, CR] as const), core = pick(r, ['brick', GR, SL] as const);
  const s = r() < 0.5 ? -1 : 1;
  const g: Grid = { y: 4.2, w, d, floors, fh: 2.75, nx: 0, nz: 0, pier: 0, corner: 0, band: 1.3, tone, proud: 0.36, cap: 1.1 };
  add(box(0, 0, 0, w + 1.6, 0.3, d + 1.8, 'paving'), box(0, 0.3, 0, w - 0.8, 3.5, d - 0.8, GL), box(0, 3.75, 0, w + 0.9, 0.45, d + 0.9, tone));
  add(rowX(6, -w / 2 + 0.6, w / 2 - 0.6, (x) => [box(x, 0.3, 0, 0.3, 3.5, d - 0.3, tone)]), rowX(5, -d / 2 + 0.6, d / 2 - 0.6, (z) => [box(0, 0.3, z, w - 0.34, 3.5, 0.3, tone)]));
  add(box(0, 0.3, 0, w - 0.62, 0.6, d - 0.62, core), box(0, 2.95, 0, w - 0.66, 0.14, d - 0.66, IR)); // stall riser, transom
  add(grid(g));
  // Slim sash posts in the ribbons all round, set behind the courses' face; a shadow line along each course.
  for (let i = 1; i < 9; i++) add(box(-w / 2 + (w * i) / 9, g.y, 0, 0.1, floors * g.fh, d + 0.16, IR));
  for (let i = 1; i < 8; i++) add(box(0, g.y, -d / 2 + (d * i) / 8, w + 0.16, floors * g.fh, 0.1, IR));
  const fins = q() < 0.5;
  if (fins) for (let i = 1; i < 6; i++) add(box(-w / 2 + (w * i) / 6, g.y, 0, 0.22, floors * g.fh, d + 0.62, core));
  const top = gridTop(g);
  // The core: joints at every floor, a stair window a storey, an intake up top, a door at its foot.
  const cx = s * (w / 2 - 0.9), C: Face = { axis: 'x', plane: s * (w / 2 + 0.6), sign: s };
  add(box(cx, 0.3, 0.8, 3.0, top + 2.4, 4.2, core), box(cx, top + 2.7, 0.8, 3.3, 0.25, 4.5, tone));
  for (let i = 0; i < floors; i++) {
    const y = g.y + i * g.fh;
    add(box(cx, y, 0.8, 3.12, 0.16, 4.32, tone), onFace(C, 0.8 + (i % 2 ? 0.7 : -0.7), y + 0.75, 1.1, 1.25, 0.05, tone), onFace(C, 0.8 + (i % 2 ? 0.7 : -0.7), y + 0.87, 0.86, 1.01, 0.08, GL));
  }
  add(louvre(C, 0.8, top + 0.4, 2.2, 1.5, tone), serviceDoor(C, 1.7, 1.0, 2.3, IR, tone, 0.3).slice(0, 3), onFace(C, 1.7, 2.85, 1.7, 0.14, 0.18, IR), wallLamp({ ...C, plane: C.plane - s * 0.16 }, 0.4, 2.6));
  add(serviceBack({ axis: 'z', plane: d / 2 - 0.12, sign: 1 }, -s * 2.4, GR, tone).map((p) => ({ ...p, at: [p.at[0], p.at[1] + 0.3, p.at[2]] as Part['at'] })));
  add(lobby(-s * w * 0.16, 0.3, -d / 2 + 0.4, 4.0, 2.7, IR));
  add(condenser(-s * w * 0.28, top, 1.6), condenser(-s * w * 0.28, top, -1.4), bulkhead(-s * 0.4, top, 2.2, 2.2, 2.1, 2.4, core, tone));
  return parts;
}

/** A 1920s setback tower in brick and stone: three stepped blocks of piers, shops on all sides, a banded crown, a tank on the roof. */
function setbackTower(r: Rng, q: Rng): Part[] {
  const { parts, add } = collect();
  const w = 11.6 + r() * 1.2, d = 10.6 + r() * 1.2;
  const [tone, trim, spandrel] = pick(r, [['brick', LS, 'brownstone'], [LS, CR, SL], ['brownstone', LS, 'brick'], [GR, LS, SL]] as const) as [Tone, Tone, Tone];
  const nx = 5 + Math.floor(q() * 3);
  const base = { fh: 2.3, band: 0.85, pier: 0.62, corner: 1.3, tone, spandrel, proud: 0.26, cap: 0.4, rail: 0.68 } as const;
  const a: Grid = { ...base, y: 4.4, w, d, floors: 3 + Math.floor(r() * 2), nx, nz: 5 };
  const b: Grid = { ...base, y: gridTop(a), w: w - 2.6, d: d - 2.4, floors: 3, nx: nx - 1, nz: 4 };
  const c: Grid = { ...base, y: gridTop(b), w: w - 5.2, d: d - 4.8, floors: 2 + Math.floor(r() * 2), nx: 3, nz: 3 };
  add(box(0, 0, 0, w + 0.9, 0.5, d + 0.9, GR), box(0, 0.5, 0, w - 0.3, 3.2, d - 0.3, GL), box(0, 3.5, 0, w + 0.7, 0.9, d + 0.7, trim));
  // The base turns every corner: stall risers, transoms and shop posts run right through, piers over them.
  add(box(0, 0.5, 0, w - 0.06, 0.55, d - 0.06, spandrel), box(0, 2.75, 0, w - 0.1, 0.12, d - 0.1, IR));
  for (const x of [-0.24, 0.24]) add(box(x * w, 0.5, 0, 0.12, 3.1, d - 0.12, IR));
  for (const z of [-0.29, 0, 0.29]) add(box(0, 0.5, z * d, w - 0.12, 3.1, 0.12, IR));
  for (const x of [-0.31, -0.17, 0.17, 0.31]) add(box(x * w, 0.5, 0, 0.8, 3.1, d + 0.4, trim));
  for (const z of [-0.18, 0.18]) add(box(0, 0.5, z * d, w + 0.4, 3.1, 0.9, trim));
  for (const sx of SIDES) for (const sz of SIDES) add(box(sx * (w / 2 - 0.5), 0.5, sz * (d / 2 - 0.5), 1.5, 3.1, 1.5, trim), box(sx * (w / 2 - 0.5), 1.9, sz * (d / 2 - 0.5), 1.62, 0.22, 1.62, trim));
  add(course(0, 4.18, 0, w, 0.24, d, 0.48, trim)); // the base's cornice
  for (const g of [a, b, c]) add(grid(g), course(0, gridTop(g) - 0.62, 0, g.w, 0.22, g.d, 0.5, trim));
  // Stone spandrels over the first storey, stone caps on the corner piers of each step.
  add(course(0, a.y + a.fh - 0.02, 0, w, 0.24, d, 0.34, trim));
  for (const g of [a, b]) for (const sx of SIDES) for (const sz of SIDES) add(box(sx * (g.w / 2 - 0.3), gridTop(g), sz * (g.d / 2 - 0.3), 0.9, 0.7, 0.9, trim));
  add(lobby(0, 0.5, -d / 2 - 0.2, 2.4, 2.9, BZ));
  // Shop doors on both side streets under small awnings; the service bay behind.
  const cloth = pick(q, ['copper', 'columbia', SL, 'bark'] as const);
  for (const s of SIDES) {
    const F: Face = { axis: 'x', plane: s * (w / 2 - 0.02), sign: s };
    add(onFace(F, 0, 0.5, 1.4, 2.6, 0.1, IR), onFace(F, 0, 0.7, 1.05, 2.1, 0.14, GL), onFace(F, 0, 3.0, d * 0.26, 0.34, 0.42, cloth), wallLamp({ ...F, plane: s * (w / 2 + 0.13) }, d * 0.18, 2.6), wallLamp({ ...F, plane: s * (w / 2 + 0.13) }, -d * 0.18, 2.6));
  }
  const B: Face = { axis: 'z', plane: d / 2 + 0.2, sign: 1 };
  add(freightDoor({ ...B, plane: d / 2 - 0.1 }, 0, 2.7, 3, trim), serviceDoor(B, -w * 0.31, 0.95, 2.3, IR, GR, 0.5), wallLamp(B, w * 0.17, 2.6), downpipe({ ...B, plane: d / 2 + 0.32 }, w / 2 - 0.55, 4.5, gridTop(a) - 0.9, GR));
  const top = gridTop(c), crown = r();
  if (crown < 0.5) add(waterTank(0.4, top, 0.4, 2.5));
  else add(box(0, top, 0, c.w * 0.62, 1.5, c.d * 0.62, tone), course(0, top + 0.5, 0, c.w * 0.4, 0.7, c.d * 0.4, c.w * 0.11 + 0.06, GL), pyramid(0, top + 1.5, 0, c.w * 0.72, 2.6, c.d * 0.72, 'copper'), cone(0, top + 3.8, 0, 0.3, 1.9, IR));
  add(bulkhead(-c.w * 0.3 - 0.5, gridTop(b), -c.d / 2 - 0.62, 1.3, 1.2, 0.7, tone, trim));
  return parts;
}

/** A tower of this century: glass volumes slid off one another, planted terraces where they step. */
function stackedTower(r: Rng, q: Rng): Part[] {
  const { parts, add } = collect();
  const w = 10.2 + r() * 1.0, d = 9.4 + r() * 1.0;
  const flip = r() < 0.5 ? -1 : 1;
  const [tone, spandrel] = pick(r, [[CR, SL], [GR, IR], [CR, GR]] as const) as [Tone, Tone];
  const base = { fh: 2.7, band: 0.38, spandrel, tone, proud: 0.34, cap: 0.55 } as const;
  const offs = [[0, 0, w, d], [flip * 0.95, 0.55, w - 1.0, d - 1.1], [-flip * 0.75, -0.35, w - 1.6, d - 1.3]] as const;
  let y = 4.4;
  add(box(0, 0, 0, w + 1.6, 0.3, d + 2.2, 'paving'), box(0, 0.3, 0.2, w - 1.4, 3.7, d - 1.4, GL), box(0, 4.0, 0, w + 0.8, 0.4, d + 0.8, tone));
  add(rowX(5, -w / 2 + 1.6, w / 2 - 1.6, (x) => [box(x, 0.3, 0.2, 0.16, 3.7, d - 1.1, spandrel)]), rowX(4, -d / 2 + 1.8, d / 2 - 1.4, (z) => [box(0, 0.3, z, w - 1.1, 3.7, 0.16, spandrel)]));
  add(box(0, 0.3, 0.2, w - 1.24, 0.4, d - 1.24, GR), box(0, 2.9, 0.2, w - 1.2, 0.14, d - 1.2, spandrel)); // kerb and transom
  for (const sx of SIDES) for (const sz of SIDES) add(box(sx * (w / 2 - 0.1), 0.3, sz * (d / 2 - 0.1), 0.5, 3.7, 0.5, tone));
  // The flanks: a side entrance under a thin canopy on one, a planted bench along the other. Behind, the loading bay.
  const E: Face = { axis: 'x', plane: flip * (w / 2 - 0.55), sign: flip as 1 | -1 };
  add(onFace(E, 0.6, 0.3, 2.0, 2.7, 0.1, tone), onFace(E, 0.6, 0.42, 1.6, 2.4, 0.14, GL), onFace(E, 0.6, 0.42, 0.12, 2.36, 0.18, spandrel), onFace(E, 0.6, 3.05, 3.0, 0.18, 1.0, tone));
  add(box(-flip * (w / 2 + 0.25), 0.3, 0.2, 0.8, 0.45, d * 0.6, 'bark'), ...[-0.2, 0, 0.2].map((t) => box(-flip * (w / 2 + 0.25), 0.75, 0.2 + t * d, 0.62, 0.5 + (t ? 0.15 : 0), d * 0.17, t ? 'leafDeep' : 'leaf')));
  const B: Face = { axis: 'z', plane: d / 2 - 0.35, sign: 1 };
  add(box(flip * 1.4, 0.3, d / 2 - 1.18, 5.2, 3.72, 1.76, spandrel === IR ? GR : spandrel), freightDoor(B, flip * 2.4, 2.4, 2.9, tone), serviceDoor(B, -flip * 0.2, 1.0, 2.4, IR, tone, 0.3), wallLamp(B, flip * 0.72, 2.7));
  const braced = q() < 0.4;
  for (const [i, [x, z, gw, gd]] of offs.entries()) {
    const g: Grid = { ...base, x, z, y, w: gw, d: gd, floors: i === 0 ? 3 : 2 + Math.floor(r() * 2), nx: [5, 7, 4][i]!, nz: [4, 6, 4][i]!, pier: [0.3, 0.14, 0.26][i]!, corner: 0.5, rail: i === 1 ? undefined : 0.72 };
    add(grid(g));
    const top = gridTop(g);
    // Some brace the middle volume with one big X on each face.
    if (braced && i === 1) for (const s of SIDES) for (const e of SIDES) {
      add(barXY(z + s * (gd / 2 + 0.4), x - e * (gw / 2 - 0.3), y + 0.2, x + e * (gw / 2 - 0.3), top - 0.7, 0.3, 0.1 + (e > 0 ? 0.04 : 0), tone));
      add({ ...barYZ(x + s * (gw / 2 + 0.4), y + 0.2, z - e * (gd / 2 - 0.3), top - 0.7, z + e * (gd / 2 - 0.3), 0.3, tone), size: [0.1 + (e > 0 ? 0.04 : 0), Math.hypot(top - 0.9 - y, gd - 0.6), 0.3] });
    }
    const next = offs[i + 1];
    if (next) {
      // A recessed storey between volumes, and planting on the terrace the next one leaves clear.
      add(box((x + next[0]) / 2, top, (z + next[1]) / 2, next[2] - 1.6, 1.1, next[3] - 1.6, GL));
      const side = next[0] > x ? -1 : 1;
      const hx = x + side * (gw / 2 - 0.35);
      add(box(hx, top, z, 0.55, 0.4, gd * 0.8, tone));
      for (const t of [-0.3, -0.05, 0.22]) add(sphere(hx, top + 0.22, z + t * gd, 1.0 + (t + 0.3) * 0.5, t < 0 ? 'leaf' : 'leafDeep', 0.95));
      y = top + 1.1;
    } else {
      add(plant(x, top, z + 0.4, gw * 0.5, gd * 0.5, 1.4, spandrel), condenser(x - gw * 0.3, top, z - gd * 0.33));
      for (const s of SIDES) add(box(x, top + 0.85, z + s * (gd / 2 + 0.2), gw + 0.4, 0.08, 0.08, IR));
      for (const s of SIDES) add(box(x + s * (gw / 2 + 0.2), top + 0.85, z, 0.08, 0.08, gd + 0.4, IR));
      for (const sx of SIDES) for (const sz of SIDES) add(box(x + sx * (gw / 2 + 0.2), top, z + sz * (gd / 2 + 0.2), 0.1, 0.95, 0.1, IR));
    }
  }
  add(lobby(-flip * 1.2, 0.3, -d / 2 + 0.9, 3.4, 2.7, spandrel));
  return parts;
}

/** A 24–35 m office building; its kind follows the seed (OFFICE_KINDS), its size and colours are drawn from it. */
export function officeTower(opts: { seed: number }): Prop {
  const r = mulberry32(opts.seed), q = mulberry32(opts.seed * 7919 + 29); // q: what varies without moving the walls
  const make = { curtain: curtainTower, ribbon: ribbonTower, setback: setbackTower, stacked: stackedTower }[officeKind(opts.seed)];
  return finish('office-tower', make(r, q));
}

/* ── 7. SoHo lofts ───────────────────────────────────────────────── */

/**
 * A SoHo loft building: a painted cast-iron front (columns or pilasters on
 * every floor, tall sash windows, a cornice per storey and a deep bracketed one on
 * top) bolted to a plain brick box, with a fire escape zig-zagging down it,
 * a shopfront that turns the corner and a water tank on the roof. The party
 * walls have the windows the light wells left them; the back has its loading
 * dock and, on half of them, a second fire escape.
 */
export function loftBuilding(opts: { seed: number }): Prop {
  const r = mulberry32(opts.seed);
  const q = mulberry32(opts.seed * 7919 + 13); // what varies without moving the walls
  const { parts, add } = collect();
  const bays = 4 + Math.floor(r() * 2), pitch = 2.5, W = bays * pitch + 0.9, D = 12.5;
  const floors = 4 + Math.floor(r() * 2), g0 = 4.3, fh = 3.05;
  const top = g0 + floors * fh;
  const wall = pick(r, ['brick', 'brownstone', 'brick'] as const);
  const iron = pick(r, [CR, LS, GR, 'copper', SL, CR] as const);
  const trim: Tone = q() < 0.7 ? LS : GR, sashTone: Tone = iron === CR || iron === LS ? pick(q, [CR, IR, SL] as const) : CR;
  const order = pick(q, ['columns', 'pilasters', 'columns', 'paired'] as const);
  const zf = -D / 2;
  const colX = (i: number) => -(bays * pitch) / 2 + i * pitch;
  const bayX = (i: number) => colX(i + 0.5);
  /** Straight through the building, `out` proud of both party walls. */
  const thru = (y: number, z: number, h: number, dz: number, out: number, tone: Tone) => box(0, y, z, W + 2 * out, h, dz, tone);

  // The brick box, a corbelled head and a coping.
  add(box(0, 0, 0, W, top, D, wall), box(0, top, 0.2, W + 0.16, 0.5, D - 0.1, wall), box(0, top + 0.5, 0.2, W + 0.34, 0.14, D + 0.08, LS));

  // The party walls: framed windows over the neighbours' roofs, a stone water table, a belt at the first floor.
  const sideCols = pick(q, [[[-2.5, 1.2], [0.6, 1.2], [3.7, 1.2]], [[-1.9, 1.7], [2.9, 1.7]], [[-2.8, 0.9], [0.3, 1.7], [3.9, 1.2]]] as const);
  for (let f = 0; f < floors; f++) {
    const y = g0 + f * fh + 0.85;
    for (const [z, w] of sideCols) add(thru(y, z, 1.75, w, 0.06, sashTone), thru(y + 0.1, z, 1.55, w - 0.2, 0.09, GL), thru(y + 0.84, z, 0.1, w - 0.06, 0.12, sashTone), thru(y - 0.17, z, 0.17, w + 0.3, 0.2, trim), thru(y + 1.75, z, 0.26, w + 0.34, 0.15, trim));
  }
  add(thru(0, 1.37, 0.75, D - 2.8, 0.1, GR), thru(g0 - 0.28, 1.4, 0.24, D - 2.82, 0.14, trim));
  // The shop turns the corner: an iron-framed bay of glass on each side, under the front's own cornice.
  const zr = zf + 1.5;
  add(thru(0, zr, 0.95, 2.6, 0.13, iron), thru(0.95, zr, 2.6, 2.3, 0.07, GL), thru(2.95, zr, 0.12, 2.4, 0.12, iron), thru(0.95, zr, 2.6, 0.1, 0.11, iron));
  add(thru(0, zr + 1.42, g0 - 0.7, 0.4, 0.2, iron), thru(g0 - 0.75, zr + 0.06, 0.4, 3.0, 0.16, iron), thru(g0 - 0.35, zr + 0.08, 0.35, 3.14, 0.3, iron));
  // Behind it, on one side the tenants' door and its lamp, on the other barred windows and the intake.
  const s0 = q() < 0.5 ? -1 : 1;
  const L: Face = { axis: 'x', plane: s0 * (W / 2), sign: s0 }, P: Face = { axis: 'x', plane: -s0 * (W / 2), sign: -s0 as 1 | -1 };
  add(serviceDoor(L, 1.2, 1.15, 2.4, pick(q, ['bark', IR, 'copper'] as const), trim), wallLamp(L, 2.35, 2.5), wallWindow(L, 4.2, 1.5, 1.5, 1.5, { trim, frame: sashTone, extra: 'bars' }));
  add(wallWindow(P, 0.3, 1.5, 1.5, 1.5, { trim, frame: sashTone, extra: 'bars' }), louvre(P, 3.6, 1.7, 1.8, 1.2, trim));
  add(downpipe(P, 5.6, 0.1, top - 0.6, 'granite'));

  // The back: a sash in every bay, the loading dock, sometimes a fire escape of its own.
  const B: Face = { axis: 'z', plane: D / 2, sign: 1 };
  for (let f = 0; f < floors; f++) {
    const y = g0 + f * fh + 0.8;
    for (let i = 0; i < bays; i++) add(wallWindow(B, bayX(i), y, 1.35, 1.8, { trim, frame: sashTone, sill: false, head: 'none', extra: q() < 0.12 ? 'ac' : undefined }));
    add(onFace(B, 0, y - 0.18, bays * pitch - 0.5, 0.18, 0.24, trim), onFace(B, 0, y + 1.8, bays * pitch - 0.6, 0.24, 0.15, trim));
  }
  const dock = q() < 0.5 ? 0 : bays - 2;
  add(freightDoor(B, colX(dock + 1), 2.7, 3, trim), box(colX(dock + 1), 0, D / 2 + 0.55, 3.4, 0.55, 1.1, GR), box(colX(dock + 1), 3.5, D / 2 + 0.6, 3.6, 0.16, 1.2, IR));
  add(serviceDoor(B, bayX(dock ? 0 : bays - 1), 1.1, 2.4, IR, trim), wallLamp(B, bayX(dock ? 0 : bays - 1) + (dock ? 1.1 : -1.1), 2.5), wallWindow(B, bayX(dock ? 1 : bays - 2) + (dock ? 0.35 : -0.35), 1.5, 1.1, 1.5, { trim, frame: sashTone, extra: 'bars' }));
  add(downpipe(B, (dock ? 1 : -1) * (W / 2 - 0.35), 0.1, top - 0.4));
  if (q() < 0.55) add(fireEscape(B, colX(dock ? 1 : bays - 1), Array.from({ length: floors }, (_, f) => g0 + f * fh + 0.42), 4.2));

  // The front: one sheet of glass, sash bars through every floor, the iron laid over it.
  add(box(0, 0.5, zf, bays * pitch + 0.2, top - 0.6, 0.2, GL));
  for (let i = 0; i < bays; i++) for (const dx of order === 'paired' ? [-0.42, 0.42] : [0]) add(box(bayX(i) + dx, g0, zf - 0.08, 0.09, top - g0, 0.14, iron));
  for (const s of SIDES) add(box(s * (W / 2 - 0.2), 0, zf - 0.16, 0.5, top, 0.5, iron));
  for (let f = 0; f <= floors; f++) {
    const y = f ? g0 + (f - 1) * fh : 0, h = f ? fh : g0;
    if (f) {
      add(box(0, y, zf - 0.13, W - 0.2, 0.62, 0.34, iron)); // spandrel
      add(box(0, y + 0.62 + (h - 1.1) * (order === 'paired' ? 0.72 : 0.55), zf - 0.09, bays * pitch, 0.1, 0.16, iron)); // meeting rails
    }
    add(box(0, y + h - 0.5, zf - 0.2, W, 0.34, 0.5, iron), box(0, y + h - 0.16, zf - 0.3, W + 0.2, 0.2, 0.8, iron));
    const foot = f ? 0.62 : 0.35;
    for (let i = 0; i <= bays; i++) {
      const inner = i > 0 && i < bays; // the ends are square piers, with the same capital
      if (inner && order === 'columns') add(cylinder(colX(i), y + foot, zf - 0.2, 0.36, h - 0.5 - foot, iron));
      else if (inner) add(box(colX(i), y + foot, zf - 0.17, order === 'paired' ? 0.34 : 0.46, h - 0.5 - foot, 0.36, iron));
      add(box(inner ? colX(i) : Math.sign(colX(i)) * (W / 2 - 0.2), y + h - 0.78, zf - 0.24, 0.62, 0.28, 0.52, iron));
    }
  }

  // The crowning cornice on brackets; over it a pediment, a stepped name block or nothing.
  add(box(0, top + 0.04, zf - 0.12, W, 0.95, 0.5, iron));
  for (let i = 0; i <= 2 * bays; i++) add(box(colX(i / 2), top + 0.14, zf - 0.55, 0.26, 0.85, 0.8, iron));
  add(box(0, top + 0.99, zf - 0.42, W + 0.5, 0.24, 1.5, iron), box(0, top + 1.23, zf - 0.47, W + 0.7, 0.16, 1.7, iron));
  const crown = r();
  if (crown < 0.4) add(pediment(0, top + 1.39, zf - 0.5, 3.8, 1.1, 0.9, iron));
  else if (crown < 0.65) add(box(0, top + 1.39, zf - 0.4, 4.6, 0.6, 0.7, iron), box(0, top + 1.99, zf - 0.4, 2.8, 0.45, 0.6, iron), box(0, top + 2.44, zf - 0.42, 3.1, 0.14, 0.8, iron));

  // Street level: iron-edged step, bulkheads under the shop glass, the doors.
  add(box(0, 0, zf - 0.55, W + 0.3, 0.35, 1.3, GR));
  const door = r() < 0.5 ? 0 : bays - 1, shopDoor = door === 0 ? bays - 1 - Math.floor(q() * 2) : Math.floor(q() * 2);
  const leaf = pick(q, ['bark', IR, 'bark', 'copper'] as const);
  for (let i = 0; i < bays; i++) {
    if (i === door) add(box(bayX(i), 0.35, zf - 0.1, 1.5, 2.5, 0.2, leaf), box(bayX(i), 0.35, zf - 0.16, 0.08, 2.5, 0.2, IR), box(bayX(i), 2.85, zf - 0.14, 1.9, 0.14, 0.26, iron), ...SIDES.map((s) => box(bayX(i) + s * 0.38, 1.5, zf - 0.17, 0.42, 1.0, 0.12, GL)));
    else if (i === shopDoor) add(box(bayX(i), 0.35, zf - 0.09, 1.25, 2.75, 0.18, iron), box(bayX(i), 0.6, zf - 0.13, 0.95, 2.35, 0.16, GL), box(bayX(i), 1.35, zf - 0.17, 0.7, 0.08, 0.16, BZ));
    else add(box(bayX(i), 0.35, zf - 0.08, pitch - 0.3, 0.6, 0.2, iron), box(bayX(i), 0.95, zf - 0.07, 0.08, 2.9, 0.12, iron));
  }
  const shopL = colX(door === 0 ? 1 : 0), shopR = colX(door === 0 ? bays : bays - 1), shopW = shopR - shopL;
  // Over the shop: one long awning, one to a bay, or an iron loading canopy hung on rods.
  const cloth = pick(r, ['columbia', SL, 'bark', 'copper'] as const), cover = q();
  if (cover < 0.4) add(soft(wedge((shopL + shopR) / 2, 2.75, zf - 1.0, shopW - 0.3, 0.75, 1.4, cloth)));
  else if (cover < 0.7) for (let i = 0; i < bays; i++) { if (i !== door) add(soft(wedge(bayX(i), 2.8, zf - 0.95, pitch - 0.55, 0.8, 1.3, cloth)), box(bayX(i), 2.55, zf - 1.57, pitch - 0.55, 0.26, 0.06, i % 2 ? CR : cloth)); }
  else {
    add(box((shopL + shopR) / 2, 3.05, zf - 0.95, shopW - 0.1, 0.22, 1.45, IR), box((shopL + shopR) / 2, 3.27, zf - 0.93, shopW - 0.4, 0.08, 1.2, GL));
    for (let i = 0; i <= bays; i += 1) if (colX(i) > shopL - 0.1 && colX(i) < shopR + 0.1) add(barYZ(colX(i), 3.2, zf - 1.55, 4.0, zf - 0.4, 0.08, IR));
  }

  // The fire escape: a balcony on every floor, one broad flight between each pair, a drop ladder.
  const eW = 2 * pitch - 0.5, ex = (door === 0 ? 1 : -1) * (colX(bays) - pitch), z0 = zf - 0.5, out = 1.05, zo = z0 - out;
  for (let f = 0; f < floors; f++) {
    const y = g0 + f * fh + 0.36;
    add(box(ex, y, z0 - out / 2 + 0.1, eW, 0.12, out + 0.2, IR), box(ex, y + 0.95, zo, eW, 0.08, 0.07, IR), box(ex, y + 0.5, zo, eW, 0.06, 0.05, IR));
    for (const s of SIDES) add(box(ex + s * (eW / 2 - 0.04), y + 0.95, z0 - out / 2, 0.06, 0.08, out, IR));
    for (const t of [-0.5, 0, 0.5]) add(box(ex + t * (eW - 0.08), y, zo, 0.08, 0.96, 0.07, IR));
    if (f + 1 < floors) {
      const s = f % 2 ? -1 : 1;
      add(barXY(zo + 0.47, ex - s * 1.5, y + 0.1, ex + s * 1.2, y + fh, 0.13, 0.55, IR));
    }
  }
  for (const dx of [-0.2, 0.2]) add(box(ex - 1.5 + dx, 2.4, zo - 0.1, 0.07, g0 - 1.2, 0.06, IR));
  for (let k = 0; k < 4; k++) add(box(ex - 1.5, 2.6 + k * 0.5, zo - 0.1, 0.4, 0.06, 0.05, IR));

  // The roof: the tank, the stair, a skylight, a chimney, vents.
  const roof = top + 0.64, side = r() < 0.5 ? -1 : 1;
  add(waterTank(side * W * 0.2, roof, 0.4 + r() * 1.5, 2.6 + r() * 0.4, 2.9), bulkhead(-side * W * 0.24, roof, 3, 2.2, 2.1, 2.6, wall, LS));
  if (q() < 0.5) add(gable(-side * W * 0.24, roof, -1.6, 2.4, 1.8, 0.7, GL));
  else for (const z of [-2.8, -1.5, -0.2]) add(wedge(-side * W * 0.24, roof, z, 3.2, 0.9, 1.2, GL)); // north-light sawtooth
  add(box(side * (W / 2 - 0.5), roof, 4.6, 0.7, 1.4, 1.1, wall), box(side * (W / 2 - 0.5), roof + 1.4, 4.6, 0.86, 0.14, 1.26, LS), cylinder(side * (W / 2 - 0.5), roof + 1.54, 4.6, 0.3, 0.45, 'brownstone'));
  return finish('loft-building', parts);
}
