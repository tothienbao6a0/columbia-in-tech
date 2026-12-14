/**
 * Six Morningside Heights landmarks for "Morning on Morningside", modelled
 * like presentation models and authored at real size (the engine scales them
 * down to ~0.5–0.7): the west front of St. John the Divine, Riverside
 * Church's tower and nave, Grant's Tomb, Tom's Restaurant on its corner,
 * Columbia's St. Paul's Chapel, and the Morningside Park stairs.
 *
 * Silhouettes come first, because these are often seen against the sky:
 * St. John's squat towers and central gable, Riverside's tall pinnacled
 * tower over a long nave, Grant's stepped cone, St. Paul's dome and lantern,
 * Tom's water tank, the stairs' zig-zag up the cliff.
 *
 * Gothic openings are real recesses. pointedBay() builds the wall around a
 * pointed arch (jambs, spandrel wedges, the wall over the apex) and then the
 * concentric orders stepping back to the door or glass, so a portal reads as
 * deep and the ink outline finds every order.
 *
 * Plain data in metres, fronts facing −z (see ../kit.ts); rotations follow
 * three.js's Euler XYZ. Each prop is re-centred on its bounding box, and its
 * footprint is that box's half-extents. Deterministic: no randomness except
 * seeded mulberry32.
 */

import { box, cone, cylinder, dome, gable, mulberry32, pyramid, rowX, sphere, torus, wedge, type Part, type Prop, type Shape, type Tone } from '../kit';
import { lampPost } from './street';
import { cornice, flight, frontWindow, inscription, ionicColumn, lantern, octagon, pediment, place, slab } from './low-library';

const PI = Math.PI;
const LS: Tone = 'limestone';
const GR: Tone = 'granite';
const BR: Tone = 'brick';
const BZ: Tone = 'bronze';
const GL: Tone = 'glass';
const IR: Tone = 'iron';
const SL: Tone = 'slate';
const CU: Tone = 'copper';
const PV: Tone = 'paving';
const CR: Tone = 'cream';

type Bits = (Part | Part[])[];
const collect = () => {
  const parts: Part[] = [];
  const add = (...xs: Bits) => {
    for (const x of xs) Array.isArray(x) ? parts.push(...x) : parts.push(x);
  };
  return { parts, add };
};

/* ── Finishing ───────────────────────────────────────────────────── */

const LOCAL_Y: Record<Shape, [number, number]> = { box: [0, 1], cylinder: [0, 1], cone: [0, 1], sphere: [0, 1], dome: [0, 0.5], pyramid: [0, 1], wedge: [0, 1], torus: [-0.1, 0.1] };

/** World-space x and z extent of a part (its unit box, scaled, turned Euler XYZ about the base point). */
function extentXZ(p: Part): [number, number, number, number] {
  const [sx, sy, sz] = p.size;
  const [rx, ry, rz] = p.rot ?? [0, 0, 0];
  const [y0, y1] = LOCAL_Y[p.shape];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const cx of [-0.5, 0.5])
    for (const cy of [y0, y1])
      for (const cz of [-0.5, 0.5]) {
        let x = cx * sx, y = cy * sy, z = cz * sz;
        [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
        [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
        [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
        x0 = Math.min(x0, x + p.at[0]);
        x1 = Math.max(x1, x + p.at[0]);
        z0 = Math.min(z0, z + p.at[2]);
        z1 = Math.max(z1, z + p.at[2]);
      }
  return [x0, x1, z0, z1];
}

/** Re-centre a prop on its bounding box in x and z; the footprint is that box's half-extents. */
function finish(name: string, parts: Part[]): Prop {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of parts) {
    const [a, b, c, d] = extentXZ(p);
    x0 = Math.min(x0, a);
    x1 = Math.max(x1, b);
    z0 = Math.min(z0, c);
    z1 = Math.max(z1, d);
  }
  const r = (v: number) => Math.round(v * 20) / 20 || 0;
  const cx = r((x0 + x1) / 2), cz = r((z0 + z1) / 2);
  const moved = parts.map((p) => ({ ...p, at: [p.at[0] - cx, p.at[1], p.at[2] - cz] as [number, number, number] }));
  const up = (v: number) => Math.ceil(v * 10 + 0.5) / 10;
  return { name, parts: moved, footprint: [up((x1 - x0) / 2), up((z1 - z0) / 2)] };
}

/** Move parts without turning them. */
const shift = (parts: Part[], dx: number, dy: number, dz: number): Part[] => parts.map((p) => ({ ...p, at: [p.at[0] + dx, p.at[1] + dy, p.at[2] + dz] as [number, number, number] }));

/* ── Generic pieces ──────────────────────────────────────────────── */

/** A bar in the x–y plane from (ax, ay) to (bx, by), `t` thick, `d` deep, centred on z. */
function rod(ax: number, ay: number, bx: number, by: number, z: number, t: number, d: number, tone: Tone): Part {
  const dx = bx - ax, dy = by - ay;
  return { shape: 'box', at: [ax, ay, z], size: [t, Math.hypot(dx, dy), d], rot: [0, 0, Math.atan2(-dx, dy)], tone };
}

/** A disc facing −z: front face at zFront, `thick` deep into +z, centred on (x, y). */
function disc(x: number, y: number, zFront: number, dia: number, thick: number, tone: Tone): Part {
  return { shape: 'cylinder', at: [x, y, zFront], size: [dia, thick, dia], rot: [PI / 2, 0, 0], tone };
}

/** A ring standing in the x–y plane (its band is 20% of its diameter), `thick` deep, centred on (x, y, z). */
function ringXY(x: number, y: number, z: number, dia: number, thick: number, tone: Tone): Part {
  return { ...torus(x, y, z, dia, thick, tone), rot: [PI / 2, 0, 0] };
}

/** A thin polygonal ring of n chords in the x–y plane: tracery rims, mouldings. */
function chordRing(x: number, y: number, z: number, r: number, n: number, t: number, d: number, tone: Tone): Part[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (2 * PI * i) / n - 0.02, b = (2 * PI * (i + 1)) / n + 0.02;
    return rod(x + r * Math.cos(a), y + r * Math.sin(a), x + r * Math.cos(b), y + r * Math.sin(b), z, t, d, tone);
  });
}

/** A triangular face in the x–y plane (ridge along z): a gable, a tympanum, a lancet head. */
function gableXY(x: number, y: number, z: number, w: number, d: number, rise: number, tone: Tone): Part[] {
  return [wedge(x - w / 4, y, z, d, rise, w / 2, tone, PI / 2), wedge(x + w / 4, y, z, d, rise, w / 2, tone, -PI / 2)];
}

/**
 * A right-triangle prism in the x–y plane hanging from yTop: its right angle
 * at the top-left (corner −1) or top-right (+1), `w` wide and `h` tall, `d`
 * deep about z. The wall either side of a pointed arch's head.
 */
function spandrel(xc: number, yTop: number, w: number, h: number, z: number, d: number, corner: -1 | 1, tone: Tone): Part {
  return { shape: 'wedge', at: [xc, yTop, z], size: [d, h, w], rot: [0, corner < 0 ? -PI / 2 : PI / 2, PI], tone };
}

/**
 * The two bars of a pointed band over a springing line at ys: the band's
 * centreline crosses ys at cx ± am, it is `t` wide measured level, and its
 * sides run parallel to an arch of slope `tan`. Each bar is lengthened at the
 * foot (into the jamb) and past the crown (into the band beyond) so the band
 * closes with no notch.
 */
function archBars(cx: number, ys: number, am: number, t: number, tan: number, z: number, d: number, tone: Tone): Part[] {
  const a = Math.atan(tan), sin = Math.sin(a), cos = Math.cos(a);
  const foot = (t * cos) / 2, crown = (t / 2) * tan * sin;
  const L = foot + am / cos + crown;
  return [-1, 1].map((s) => {
    const ux = -s * cos, uy = sin;
    const ax = cx + s * am - foot * ux, ay = ys - foot * uy;
    return rod(ax, ay, ax + L * ux, ay + L * uy, z, t * sin, d, tone);
  });
}

type Bay = {
  /** The wall panel: x0..x1, y0..top, front face at zFace, `depth` thick. */
  x0: number;
  x1: number;
  y0: number;
  top: number;
  zFace: number;
  depth: number;
  /** Opening centre (default mid-panel) and sill (default y0). */
  cx?: number;
  yb?: number;
  /** Outer opening: width, jamb height above the sill, rise of the pointed head. */
  W: number;
  spring: number;
  rise: number;
  /** Concentric orders: how many, each `t` wide (level) and set back `step`. */
  orders: number;
  t: number;
  step: number;
  /** What closes the opening (bronze door, glass, louvred iron) and its head (tympanum). */
  fill: Tone;
  head?: Tone;
  tone: Tone;
  /** Colonnettes with capitals in the corner of each order. */
  shafts?: boolean;
};

/** A wall panel pierced by a deep pointed opening: wall, spandrels, stepped orders, the fill at the back. */
function pointedBay(b: Bay): Part[] {
  const out: Part[] = [];
  const cx = b.cx ?? (b.x0 + b.x1) / 2;
  const yb = b.yb ?? b.y0;
  const ys = yb + b.spring;
  const half = b.W / 2;
  const tan = b.rise / half;
  const apex = ys + b.rise;
  const z0 = b.zFace, z1 = b.zFace + b.depth, zm = (z0 + z1) / 2;
  if (cx - half - b.x0 > 0.01) out.push(...slab(b.x0, cx - half, b.y0, b.top - b.y0, z0, z1, b.tone));
  if (b.x1 - cx - half > 0.01) out.push(...slab(cx + half, b.x1, b.y0, b.top - b.y0, z0, z1, b.tone));
  if (b.top - apex > 0.01) out.push(...slab(cx - half, cx + half, apex, b.top - apex, z0, z1, b.tone));
  if (yb - b.y0 > 0.01) out.push(...slab(cx - half, cx + half, b.y0, yb - b.y0, z0, z1, b.tone));
  out.push(spandrel(cx - half / 2, apex, half, b.rise, zm, b.depth, -1, b.tone), spandrel(cx + half / 2, apex, half, b.rise, zm, b.depth, 1, b.tone));

  const zBack = z0 + 0.15 + b.orders * b.step;
  for (let k = 0; k < b.orders; k++) {
    const am = half - (k + 0.5) * b.t, ai = half - (k + 1) * b.t;
    const zk = z0 + 0.15 + k * b.step;
    const d = zBack - zk + 0.05, zc = zk + d / 2;
    for (const s of [-1, 1]) {
      out.push(box(cx + s * am, yb, zc, b.t, b.spring, d, b.tone));
      if (b.shafts) {
        const ds = Math.min(0.42, b.t * 0.75);
        out.push(cylinder(cx + s * ai, yb, zk, ds, b.spring - 0.3, b.tone), box(cx + s * ai, ys - 0.3, zk, ds + 0.16, 0.3, ds + 0.16, b.tone));
      }
    }
    out.push(...archBars(cx, ys, am, b.t, tan, zc, d, b.tone));
  }
  const an = half - b.orders * b.t;
  out.push(box(cx, yb, zBack, 2 * an + 0.1, b.spring, 0.12, b.fill));
  out.push(...gableXY(cx, ys, zBack, 2 * an + 0.1, 0.12, an * tan + 0.05, b.head ?? b.fill));
  return out;
}

/** The z of the fill at the back of a pointedBay, for detailing the door or louvres. */
const bayBack = (b: Pick<Bay, 'zFace' | 'orders' | 'step'>) => b.zFace + 0.15 + b.orders * b.step;

/** A hood moulding standing proud over a pointed opening (outer width W, springing ys, rise). */
function hood(cx: number, ys: number, W: number, rise: number, zFace: number, tone: Tone = LS): Part[] {
  return archBars(cx, ys, W / 2 + 0.25, 0.5, rise / (W / 2), zFace - 0.2, 0.4, tone);
}

/** A lancet window laid on a wall face at zFace: glass with a pointed head, stone jambs, sill and hood. */
function lancet(x: number, y: number, zFace: number, w: number, h: number, tone: Tone = LS, fill: Tone = GL, mullion = false): Part[] {
  const rise = w * 0.95;
  const out = [
    box(x, y, zFace - 0.04, w, h, 0.12, fill),
    ...gableXY(x, y + h, zFace - 0.04, w, 0.12, rise, fill),
    box(x - w / 2 - 0.15, y - 0.05, zFace - 0.12, 0.3, h + 0.05, 0.28, tone),
    box(x + w / 2 + 0.15, y - 0.05, zFace - 0.12, 0.3, h + 0.05, 0.28, tone),
    box(x, y - 0.25, zFace - 0.18, w + 0.8, 0.25, 0.4, tone),
    ...archBars(x, y + h, w / 2 + 0.15, 0.3, rise / (w / 2), zFace - 0.15, 0.3, tone),
  ];
  if (mullion) out.push(box(x, y, zFace - 0.12, 0.16, h + rise * 0.4, 0.2, tone));
  return out;
}

/**
 * A stepped buttress against a wall face at zFace, centred on x: tiers of
 * [top, projection], each stepping back with a sloped set-off. The last tier
 * slopes back to the wall unless a pinnacle will crown it.
 */
function buttress(x: number, y0: number, zFace: number, w: number, tiers: [number, number][], tone: Tone = LS, capLast = true): Part[] {
  const out: Part[] = [];
  let y = y0;
  tiers.forEach(([top, proj], i) => {
    const next = tiers[i + 1]?.[1] ?? (capLast ? 0 : proj);
    out.push(box(x, y, zFace - proj / 2 + 0.2, w, top - y, proj + 0.4, tone));
    if (proj > next + 0.01) out.push(wedge(x, top, zFace - (proj + next) / 2, w, Math.min(1.4, (proj - next) * 1.2 + 0.2), proj - next, tone));
    y = top;
  });
  return out;
}

/** A Gothic pinnacle: square shaft, moulded band, tall spire with four crockets, finial. */
function pinnacle(x: number, y: number, z: number, w: number, h: number, tone: Tone = LS): Part[] {
  const sh = h * 0.38, sp = h * 0.56;
  const out = [box(x, y, z, w, sh, w, tone), box(x, y + sh, z, w * 1.18, h * 0.06, w * 1.18, tone), pyramid(x, y + sh + h * 0.06, z, w, sp, w, tone)];
  const yc = y + sh + h * 0.06 + sp * 0.35, rc = w * 0.36;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push(sphere(x + sx * rc, yc, z + sz * rc, w * 0.22, tone));
  out.push(sphere(x, y + h - w * 0.12, z, w * 0.3, tone));
  return out;
}

/** A standing figure: plinth, robe, shoulders, head. */
function statue(x: number, y: number, z: number, h: number, tone: Tone = LS): Part[] {
  return [box(x, y, z, 0.42 * h, 0.08 * h, 0.42 * h, tone), cylinder(x, y + 0.08 * h, z, 0.3 * h, 0.6 * h, tone), sphere(x, y + 0.6 * h, z, 0.32 * h, tone, 0.55), sphere(x, y + 0.8 * h, z, 0.17 * h, tone)];
}

/** A rose window on a wall face at zFace: stepped stone discs, glass, spokes, two rings of petals, a rim. */
function rose(cx: number, cy: number, zFace: number, D: number, n = 12): Part[] {
  const R = D / 2;
  const zt = zFace - 0.7;
  const out = [disc(cx, cy, zFace - 0.25, D + 2.4, 0.3, LS), disc(cx, cy, zFace - 0.5, D + 1.2, 0.3, LS), disc(cx, cy, zFace - 0.6, D, 0.15, GL)];
  out.push(ringXY(cx, cy, zt, 0.6 * R, 0.18, LS), disc(cx, cy, zFace - 0.95, 0.3 * R, 0.3, LS));
  for (let i = 0; i < n; i++) {
    const a = (2 * PI * i) / n, b = a + PI / n;
    out.push(rod(cx + 0.3 * R * Math.cos(a), cy + 0.3 * R * Math.sin(a), cx + R * Math.cos(a), cy + R * Math.sin(a), zt, 0.06 * R, 0.2, LS));
    out.push(ringXY(cx + 0.7 * R * Math.cos(b), cy + 0.7 * R * Math.sin(b), zt, ((2 * PI * 0.7 * R) / n) * 0.92, 0.16, LS));
    out.push(ringXY(cx + 0.45 * R * Math.cos(a), cy + 0.45 * R * Math.sin(a), zt, ((2 * PI * 0.45 * R) / n) * 0.85, 0.16, LS));
  }
  out.push(...chordRing(cx, cy, zFace - 0.75, R - 0.15, 20, 0.07 * R, 0.3, LS));
  return out;
}

/** A round-headed window on a wall at zFace: glass, a stone archivolt ring, jambs, sill, keystone. */
function archWindow(x: number, y: number, zFace: number, w: number, h: number, tone: Tone = LS): Part[] {
  return [
    box(x, y, zFace - 0.05, w, h, 0.12, GL),
    disc(x, y + h, zFace - 0.08, w, 0.1, GL),
    disc(x, y + h, zFace - 0.03, w + 0.7, 0.1, tone),
    box(x - w / 2 - 0.17, y, zFace - 0.12, 0.34, h, 0.26, tone),
    box(x + w / 2 + 0.17, y, zFace - 0.12, 0.34, h, 0.26, tone),
    box(x, y - 0.2, zFace - 0.18, w + 0.8, 0.2, 0.36, tone),
    box(x, y + h + w / 2 + 0.02, zFace - 0.13, 0.42, 0.5, 0.26, tone),
  ];
}

/** Stone quoins up a corner at (x, z) whose faces look out along sx (x) and sz (z), alternating long and short. */
function quoins(x: number, z: number, sx: number, sz: number, y0: number, y1: number, tone: Tone = LS): Part[] {
  const n = Math.max(1, Math.round((y1 - y0) / 0.9));
  const qh = (y1 - y0) / n;
  return Array.from({ length: n }, (_, i) => {
    const [a, b] = i % 2 ? [0.5, 1.0] : [1.0, 0.5];
    return box(x - sx * (a / 2 - 0.06), y0 + i * qh, z - sz * (b / 2 - 0.06), a, qh - 0.06, b, tone);
  });
}

/* ── 1. St. John the Divine ──────────────────────────────────────── */

/**
 * The Cathedral of St. John the Divine, west front on Amsterdam Avenue: a
 * granite terrace and broad steps, three deep pointed portals with bronze
 * doors (the central one with a trumeau figure and a figure in the
 * tympanum), a gallery of statues in canopied niches, the great rose window,
 * the crocketed central gable with its cross, and two squat unfinished
 * towers with paired lancets and louvred belfry openings, stepped buttresses
 * and pinnacles. Behind: the nave with a steep slate roof, lean-to aisles
 * and flying buttresses.
 */
export function stJohnTheDivine(): Prop {
  const { parts, add } = collect();
  const B = 1.5; // terrace: the façade's floor
  const FD = 4.5; // façade thickness
  const CX = 11.7; // central panel half-width (to the buttress faces)

  // Terrace, plinth, the broad steps, cheek walls with lamp standards.
  add(slab(-27, 27, 0, B - 0.2, -5, 0, GR), slab(-27, 27, B - 0.2, 0.2, -5, 0, PV));
  add(slab(-27, 27, 0, B, 0, 34.5, GR));
  add(flight(-22, 22, 0, -9, 8, B / 8, 0.5, GR));
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-27, -22] : [22, 27];
    add(slab(a, b, 0, B + 0.9, -9.4, -5, GR), slab(a - 0.1, b + 0.1, B + 0.9, 0.2, -9.5, -5, LS));
    add(lantern(s * 24.5, B + 1.1, -8.6, 2.4));
  }

  // Central portal: four orders with colonnettes, bronze doors split by a trumeau.
  const cp = { x0: -CX, x1: CX, y0: B, top: 16.5, zFace: 0, depth: FD, W: 9.6, spring: 7.0, rise: 6.0, orders: 4, t: 0.6, step: 0.8, fill: BZ, head: LS, tone: LS, shafts: true };
  add(pointedBay(cp), hood(0, B + cp.spring, cp.W, cp.rise, 0));
  const zb = bayBack(cp);
  add(box(0, B, zb - 0.35, 0.8, cp.spring, 0.6, LS), statue(0, B + 3.0, zb - 0.75, 2.5));
  for (const s of [-1, 1]) for (const y of [B + 0.8, B + 3.0, B + 5.2]) add(box(s * 1.25, y, zb - 0.08, 1.5, 1.6, 0.06, BZ));
  add(statue(0, B + cp.spring + 0.1, zb - 0.25, 2.3)); // in the tympanum

  // Gallery of statues in canopied niches over the portals.
  add(slab(-CX, CX, 16.5, 4.7, 0, FD, LS));
  add(slab(-CX - 0.1, CX + 0.1, 16.5, 0.45, -0.5, 0.2, LS));
  add(rowX(9, -9.6, 9.6, (x) => [box(x, 16.95, -0.35, 1.1, 0.3, 0.7, LS), ...statue(x, 17.25, -0.35, 2.2), ...gableXY(x, 19.75, -0.3, 1.6, 0.6, 0.9, LS)]));
  add(rowX(10, -10.8, 10.8, (x) => [cylinder(x, 16.95, -0.3, 0.28, 2.55, LS)]));
  add(slab(-CX, CX, 19.5, 0.25, -0.62, 0, LS));
  add(slab(-CX - 0.1, CX + 0.1, 20.8, 0.4, -0.45, 0.2, LS));

  // The great rose, flanked by blind lancets.
  add(slab(-CX, CX, 21.2, 13.3, 0, FD, LS));
  add(rose(0, 27.8, 0, 11));
  for (const s of [-1, 1]) for (const x of [8.0, 10.2]) add(lancet(s * x, 23, 0, 1.1, 6.5));

  // Central gable: coping, crockets, an oculus, the cross.
  const yG = 35, rG = 8, hw = CX + 0.2;
  add(slab(-CX - 0.2, CX + 0.2, 34.5, 0.5, -0.6, 0.3, LS));
  add(gableXY(0, yG, 1.5, 2 * hw, 3, rG, LS));
  add(archBars(0, yG, hw, 0.6, rG / hw, -0.2, 0.5, LS));
  const len = Math.hypot(hw, rG), nx = rG / len, ny = hw / len;
  for (const s of [-1, 1])
    for (let i = 1; i <= 6; i++) {
      const f = i / 7;
      add(sphere(s * (hw * (1 - f) + nx * 0.45), yG + rG * f + ny * 0.45 - 0.22, -0.25, 0.45, LS));
    }
  add(disc(0, 38.6, -0.05, 2.4, 0.15, GL), ringXY(0, 38.6, -0.2, 3.0, 0.3, LS), rod(-1.2, 38.6, 1.2, 38.6, -0.15, 0.16, 0.2, LS), rod(0, 37.4, 0, 39.8, -0.15, 0.16, 0.2, LS));
  add(box(0, yG + rG - 0.2, -0.2, 0.36, 2.4, 0.36, LS), box(0, yG + rG + 1.25, -0.2, 1.3, 0.32, 0.36, LS));

  // The towers.
  const TT = 40; // tower wall head
  for (const s of [-1, 1]) {
    const [x0, x1] = s < 0 ? [-23.8, -14.3] : [14.3, 23.8];
    const tc = s * 19.05;
    const tp = { x0, x1, y0: B, top: 16.5, zFace: 0, depth: FD, W: 6, spring: 5.6, rise: 4.6, orders: 3, t: 0.55, step: 0.7, fill: BZ, head: LS, tone: LS, shafts: true };
    add(pointedBay(tp), hood(tc, B + tp.spring, tp.W, tp.rise, 0));
    const tb = bayBack(tp);
    for (const ds of [-1, 1]) add(box(tc + ds * 0.68, B + 0.6, tb - 0.08, 1.0, 1.4, 0.06, BZ), box(tc + ds * 0.68, B + 2.6, tb - 0.08, 1.0, 1.4, 0.06, BZ));
    add(box(tc, B, tb - 0.1, 0.08, tp.spring, 0.06, IR));
    // Mid stage: a pair of tall lancets.
    for (const [a, b] of [[x0, tc], [tc, x1]] as const) add(pointedBay({ x0: a, x1: b, y0: 16.5, top: 30, zFace: 0, depth: FD, yb: 18.2, W: 2.6, spring: 7.4, rise: 3.0, orders: 2, t: 0.4, step: 0.5, fill: GL, tone: LS }));
    // Belfry: a pair of louvred openings.
    for (const [a, b] of [[x0, tc], [tc, x1]] as const) {
      const bp = { x0: a, x1: b, y0: 30, top: TT, zFace: 0, depth: FD, yb: 31, W: 2.8, spring: 5.6, rise: 2.8, orders: 2, t: 0.45, step: 0.6, fill: IR, tone: LS };
      add(pointedBay(bp));
      const bx = (a + b) / 2, lz = bayBack(bp) - 0.12;
      for (let i = 0; i < 5; i++) add(box(bx, 31.6 + i * 1.05, lz, 1.95, 0.12, 0.14, SL));
    }
    // Courses, core, the flat top with its parapet and blind arcade.
    const xa = s < 0 ? -26 : 11.6, xb = s < 0 ? -11.6 : 26;
    for (const y of [16.5, 30]) add(slab(s < 0 ? xa - 0.35 : xa, s > 0 ? xb + 0.35 : xb, y, 0.45, -0.35, 13.3, LS));
    add(slab(xa, xb, B, TT - B, 4.4, 13, LS));
    // Fill behind the two front buttresses, so the façade is solid back to the core.
    for (const [a, b] of [[11.7, 14.3], [23.8, 26]] as const) add(slab(s < 0 ? -b : a, s < 0 ? -a : b, B, TT - B, 0.3, 4.5, LS));
    add(slab(xa - 0.25, xb + 0.25, TT, 0.4, -0.25, 13.25, LS), slab(xa + 0.1, xb - 0.1, TT + 0.4, 1.7, -0.1, 13.1, LS), slab(xa - 0.1, xb + 0.1, TT + 2.1, 0.3, -0.3, 13.3, LS));
    add(rowX(7, x0 + 1.0, x1 - 1.0, (x) => [box(x, TT + 0.75, -0.13, 0.55, 1.05, 0.06, IR)]));
    // Buttresses: between tower and centre, and at the outer corner (front and side), with pinnacles.
    const tiers: [number, number][] = [[16.5, 2.4], [30, 1.8], [TT, 1.2]];
    add(buttress(s * 13, B, 0, 2.6, tiers, LS, false), pinnacle(s * 13, TT, -0.4, 1.7, 5.0));
    add(buttress(s * 25, B, 0, 2.4, tiers, LS, false), pinnacle(s * 25, TT, -0.4, 1.6, 4.6));
    const side = s < 0 ? PI / 2 : -PI / 2;
    add(place(buttress(0, B, 0, 2.0, [[16.5, 1.8], [30, 1.3], [TT, 0.8]]), s * 26, 11.8, side));
    for (const bxz of [12.2, 25.4]) add(pinnacle(s * bxz, TT + 2.4, 12.5, 1.1, 2.8));
    // Outer side: lancets in the mid stage and belfry.
    const sideWin: Part[] = [];
    for (const u of [-1.9, 1.9]) sideWin.push(...lancet(u, 18.2, 0, 1.6, 7.4), ...lancet(u, 31, 0, 1.8, 5.4, LS, IR));
    add(place(sideWin, s * 26, 7.6, side));
  }

  // Nave, aisles, flying buttresses, clerestory.
  add(slab(-CX, CX, B, 34 - B, 4.4, 34, LS));
  add(gableXY(0, 34, 19.2, 2 * CX + 0.8, 29.6, 8, SL));
  for (const s of [-1, 1]) {
    const side = s < 0 ? PI / 2 : -PI / 2;
    add(slab(s < 0 ? -22 : CX, s < 0 ? -CX : 22, B, 20 - B, 13, 34, LS));
    add(wedge(s * 16.85, 20, 23.5, 21, 6, 10.6, SL, s < 0 ? PI / 2 : -PI / 2));
    for (const z of [16.5, 23.5, 30.5]) add(box(s * 22.6, B, z, 1.8, 24 - B, 2.0, LS), pinnacle(s * 22.6, 24, z, 1.4, 3.5), rod(s * 22, 22.6, s * 11.9, 29.6, z, 0.8, 1.0, LS));
    for (const z of [20, 27]) add(place(lancet(0, 27, 0, 1.6, 4.4), s * CX, z, side), place(lancet(0, 5, 0, 1.8, 7.0), s * 22, z, side));
  }

  return finish('st-john-the-divine', parts);
}

/* ── 2. Riverside Church ─────────────────────────────────────────── */

/** One face of Riverside's tower, built facing −z at z = −7: stage one, the lancet stage, the carillon belfry, the parapet. */
function riversideFace(kind: 'portal' | 'side' | 'hidden'): Part[] {
  const zF = -7, D = 1.5, X = 5.6;
  const out: Part[] = [];
  out.push(...slab(-X, X, 0, 1.2, zF - 0.3, zF + 0.5, GR));
  if (kind === 'portal') {
    const pp = { x0: -X, x1: X, y0: 1.2, top: 13, zFace: zF, depth: D, W: 5.4, spring: 6.0, rise: 4.6, orders: 3, t: 0.45, step: 0.35, fill: BZ, head: LS, tone: LS, shafts: true };
    out.push(...pointedBay(pp), ...hood(0, 1.2 + pp.spring, pp.W, pp.rise, zF));
    const zb = bayBack(pp);
    out.push(box(0, 1.2, zb - 0.1, 0.08, pp.spring, 0.06, IR));
    for (const s of [-1, 1]) for (const y of [1.8, 4.0]) out.push(box(s * 0.68, y, zb - 0.08, 0.95, 1.6, 0.06, BZ));
    out.push(...statue(0, 1.2 + pp.spring + 0.1, zb - 0.25, 1.8));
  } else if (kind === 'side') {
    out.push(...pointedBay({ x0: -X, x1: X, y0: 1.2, top: 13, zFace: zF, depth: D, yb: 4.5, W: 2.2, spring: 5.5, rise: 2.4, orders: 2, t: 0.35, step: 0.3, fill: GL, tone: LS }));
  } else out.push(...slab(-X, X, 1.2, 11.8, zF, zF + D, LS));
  out.push(...slab(-X - 0.1, X + 0.1, 13, 0.45, zF - 0.4, zF + 0.3, LS));
  for (const [a, b] of [[-X, 0], [0, X]] as const) {
    if (kind === 'hidden') out.push(...slab(a, b, 13, 12, zF, zF + D, LS));
    else out.push(...pointedBay({ x0: a, x1: b, y0: 13, top: 25, zFace: zF, depth: D, yb: 14.4, W: 2.0, spring: 7.8, rise: 2.4, orders: 2, t: 0.35, step: 0.3, fill: GL, tone: LS }));
  }
  out.push(...slab(-X - 0.1, X + 0.1, 25, 0.45, zF - 0.4, zF + 0.3, LS));
  for (const [a, b] of [[-X, 0], [0, X]] as const) {
    const bp = { x0: a, x1: b, y0: 25, top: 36, zFace: zF, depth: D, yb: 26, W: 2.2, spring: 7.2, rise: 2.4, orders: 2, t: 0.3, step: 0.3, fill: IR, tone: LS };
    out.push(...pointedBay(bp));
    const lz = bayBack(bp) - 0.1;
    for (let i = 0; i < 6; i++) out.push(box((a + b) / 2, 26.6 + i * 1.15, lz, 1.55, 0.1, 0.12, SL));
  }
  out.push(...slab(-X - 0.2, X + 0.2, 36, 0.5, zF - 0.6, zF + 0.4, LS));
  out.push(...slab(-X, X, 36.5, 1.8, zF - 0.2, zF + 0.4, LS), ...slab(-X - 0.1, X + 0.1, 38.3, 0.25, zF - 0.3, zF + 0.5, LS));
  out.push(...rowX(7, -4.5, 4.5, (x) => [box(x, 36.9, zF - 0.23, 0.45, 1.0, 0.06, IR)]));
  out.push(...pinnacle(0, 38.55, zF + 0.1, 0.9, 3.4));
  for (const s of [-1, 1]) out.push(...buttress(s * 6.3, 0, zF, 1.4, [[13, 1.6], [25, 1.1], [31, 0.6]]));
  return out;
}

/**
 * Riverside Church (1930): the Chartres-inspired limestone tower — 120 m in
 * life, compressed here to 45 m — with a deep pointed portal on Riverside
 * Drive, a stage of paired lancets, the carillon belfry with tall louvred
 * openings, a parapet with blind arcading, angle buttresses and four
 * octagonal corner turrets with spires; beside it the long buttressed nave
 * under a steep slate roof, its east gable holding a rose over three lancets.
 */
export function riversideChurch(): Prop {
  const { parts, add } = collect();

  // The tower, built about its own centre, then moved west of the nave.
  const t: Part[] = [];
  t.push(...riversideFace('portal'), ...place(riversideFace('side'), 0, 0, PI / 2), ...place(riversideFace('side'), 0, 0, PI), ...place(riversideFace('hidden'), 0, 0, -PI / 2));
  t.push(...slab(-5.7, 5.7, 0, 36.5, -5.7, 5.7, LS), ...slab(-6, 6, 36.5, 1.2, -6, 6, SL));
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = sx * 6.3, z = sz * 6.3;
      t.push(box(x, 0, z, 1.4, 31, 1.4, LS));
      t.push(...octagon(x, 31, z, 1.3, 7.5, LS), ...octagon(x, 38.5, z, 1.5, 0.35, LS));
      t.push(cone(x, 38.85, z, 2.5, 5.5, LS), sphere(x, 44.1, z, 0.42, LS));
      for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) t.push(sphere(x + cx * 0.55, 40.4, z + cz * 0.55, 0.36, LS));
    }
  // Steps up to the portal, with lamp standards.
  t.push(...flight(-4.2, 4.2, 0, -9.7, 6, 0.2, 0.4, GR));
  for (const s of [-1, 1]) t.push(...lantern(s * 5.0, 0, -9.2, 2.6));
  add(shift(t, -13, 0, 0));

  // The nave, centred on x = 9: walls, base course, cornice, steep roof.
  const NC = 9, NZ = 8;
  add(slab(-6, 24, 0, 20, -NZ, NZ, LS), box(NC, 0, 0, 30.4, 1.0, 16.4, GR), box(NC, 19.6, 0, 30.6, 0.5, 16.6, LS));
  add(gable(NC, 20.1, 0, 30, 16.4, 8.5, SL));
  // Both long sides: tall lancets between stepped buttresses with pinnacles.
  const bays: Part[] = [];
  for (const x of [-12, -6, 0, 6, 12]) bays.push(...lancet(x, 4.5, -NZ, 2.0, 9.5, LS, GL, true));
  for (const x of [-9, -3, 3, 9]) bays.push(...buttress(x, 0, -NZ, 1.3, [[8, 1.6], [15, 1.1], [20.3, 0.7]], LS, false), ...pinnacle(x, 20.3, -NZ - 0.15, 0.9, 3.6));
  add(place(bays, NC, 0, 0), place(bays, NC, 0, PI));
  // East end: rose over three lancets, a stone gable with a cross, corner buttresses.
  const end: Part[] = [...rose(0, 13.5, 0, 6.0, 10), ...lancet(-2.2, 2.6, 0, 1.2, 4.4), ...lancet(0, 2.6, 0, 1.4, 5.0), ...lancet(2.2, 2.6, 0, 1.2, 4.4)];
  end.push(...pediment(0, 20.1, 0, 16.6, 8.5, 0.8, LS), box(0, 28.4, 0, 0.3, 1.8, 0.3, LS), box(0, 29.5, 0, 1.1, 0.25, 0.3, LS));
  for (const s of [-1, 1]) end.push(...buttress(s * 7.3, 0, 0, 1.4, [[8, 1.5], [15, 1.0], [20.3, 0.6]]));
  add(place(end, 24, 0, -PI / 2));

  return finish('riverside-church', parts);
}

/* ── 3. Grant's Tomb ─────────────────────────────────────────────── */

/** A Doric column: tapering shaft in two drums, annulet, echinus bowl, square abacus. No base. */
function doricColumn(x: number, y: number, z: number, H: number, D: number, tone: Tone = GR): Part[] {
  const capH = 0.1 * H, ys = y + H - capH, mid = y + (ys - y) / 2;
  const eh = capH * 0.55;
  return [
    cylinder(x, y, z, D, mid - y + 0.02, tone),
    cylinder(x, mid, z, D * 0.9, ys - mid, tone),
    cylinder(x, ys - 0.25, z, D * 0.96, 0.12, tone),
    { ...dome(x, ys + eh, z, D * 1.32, tone, (2 * eh) / (D * 1.32)), rot: [PI, 0, 0] },
    box(x, ys + eh, z, D * 1.38, capH - eh, D * 1.38, tone),
  ];
}

/** A granite eagle on a rock, wings half raised, facing −z. */
function eagle(x: number, y: number, z: number, s: number, tone: Tone = GR): Part[] {
  const out: Part[] = [
    box(x, y, z, 1.4 * s, 0.3 * s, 1.2 * s, tone),
    cylinder(x - 0.18 * s, y + 0.3 * s, z, 0.14 * s, 0.25 * s, tone),
    cylinder(x + 0.18 * s, y + 0.3 * s, z, 0.14 * s, 0.25 * s, tone),
    sphere(x, y + 0.45 * s, z + 0.08 * s, 0.85 * s, tone, 1.3),
    sphere(x, y + 0.8 * s, z - 0.18 * s, 0.62 * s, tone),
    sphere(x, y + 1.3 * s, z - 0.25 * s, 0.42 * s, tone),
    { shape: 'cone', at: [x, y + 1.5 * s, z - 0.42 * s], size: [0.17 * s, 0.32 * s, 0.17 * s], rot: [-PI / 2 - 0.45, 0, 0], tone },
    wedge(x, y + 0.35 * s, z + 0.6 * s, 0.5 * s, 0.3 * s, 0.6 * s, tone, PI),
  ];
  // Wings half raised: broad panels either side of the body, tips leaning out.
  for (const k of [-1, 1]) out.push({ shape: 'box', at: [x + k * 0.5 * s, y + 0.5 * s, z + 0.2 * s], size: [0.7 * s, 1.25 * s, 0.24 * s], rot: [0, 0, -k * 0.35], tone });
  return out;
}

/** A reclining allegorical figure on a block: draped legs along x, the torso propped up at the `side` end, the head. */
function recliner(x: number, y: number, z: number, side: -1 | 1, tone: Tone = GR): Part[] {
  return [
    box(x, y, z, 3.4, 0.6, 1.3, tone),
    { shape: 'sphere', at: [x - side * 0.35, y + 0.45, z], size: [2.8, 0.8, 1.05], tone },
    sphere(x + side * 1.0, y + 0.55, z, 1.0, tone, 1.3),
    sphere(x + side * 1.05, y + 1.75, z - 0.05, 0.46, tone),
  ];
}

/**
 * The General Grant National Memorial (1897) in Riverside Park: a granite
 * platform with broad steps between cheek walls, two granite eagles on
 * pedestals, the square rusticated block with a portico of twelve Doric
 * columns in two rows between massive piers, a triglyph frieze, the tablet
 * "LET US HAVE PEACE" between two reclining figures, a cornice and attic,
 * then the round drum ringed by sixteen Ionic columns, and the conical
 * stepped roof.
 */
export function grantsTomb(): Prop {
  const { parts, add } = collect();
  const P0 = 3.2;

  // Platform, steps, cheek walls, eagles.
  add(slab(-16, 16, 0, P0 - 0.2, -15, 17, GR), slab(-16, 16, P0 - 0.2, 0.2, -15, 17, PV));
  add(flight(-12, 12, 0, -23, 16, P0 / 16, 0.5, GR));
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-16, -12] : [12, 16];
    add(slab(a, b, 0, P0 + 0.8, -23.3, -15, GR), slab(a - 0.1, b + 0.1, P0 + 0.8, 0.2, -23.4, -15, GR));
    add(box(s * 14, P0 + 1.0, -21.6, 2.4, 0.3, 2.4, GR), box(s * 14, P0 + 1.3, -21.6, 2.0, 1.6, 2.0, GR), box(s * 14, P0 + 2.9, -21.6, 2.3, 0.25, 2.3, GR));
    add(eagle(s * 14, P0 + 3.15, -21.6, 1.5));
  }

  // The block: rusticated walls, side and back windows, cornice, attic.
  add(slab(-13.5, 13.5, P0, 19 - P0, -10, 14, GR));
  for (let i = 1; i <= 7; i++) add(box(0, P0 + i * 2.0 - 0.06, 2, 27.16, 0.1, 24.16, GR));
  for (const s of [-1, 1]) for (const z of [-3, 7]) add(place(frontWindow(0, P0 + 3.2, 0, 1.6, 3.4, 'cornice', GR), s * 13.5, z, s < 0 ? PI / 2 : -PI / 2));
  for (const x of [-6, 6]) add(place(frontWindow(0, P0 + 3.2, 0, 1.6, 3.4, 'cornice', GR), x, 14, PI));
  // The bronze entrance door in the block's front, behind the portico.
  add(box(0, P0, -10.08, 3.2, 6.6, 0.16, BZ), box(0, P0, -10.2, 0.06, 6.6, 0.06, IR), box(-1.95, P0, -10.2, 0.7, 7.0, 0.4, GR), box(1.95, P0, -10.2, 0.7, 7.0, 0.4, GR), box(0, P0 + 6.6, -10.25, 4.8, 0.8, 0.5, GR));
  add(box(0, 19, 2, 27.8, 0.5, 24.8, GR), box(0, 19.5, 2, 28.2, 0.35, 25.2, GR));
  add(slab(-12.5, 12.5, 19.85, 2.0, -9, 13, GR), box(0, 21.85, 2, 25.4, 0.25, 22.4, GR));

  // Portico: piers, two rows of Doric columns, architrave, triglyph frieze, cornice.
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-13.5, -9.4] : [9.4, 13.5];
    add(slab(a, b, P0, 13.7 - P0, -15, -10, GR), box(s * 11.45, P0 + 2.0, -15.05, 2.6, 7.6, 0.1, GR));
  }
  const xs = [-8, -4.8, -1.6, 1.6, 4.8, 8];
  for (const x of xs) add(doricColumn(x, P0, -14.0, 10.5, 1.3), doricColumn(x, P0, -11.6, 10.5, 1.3));
  add(slab(-13.5, 13.5, 13.7, 1.0, -15.1, -10, GR), slab(-13.5, 13.5, 14.7, 1.2, -15.0, -10, GR));
  add(rowX(17, -12.8, 12.8, (x) => [box(x, 14.75, -15.06, 0.7, 1.1, 0.12, GR)]));
  add(slab(-13.9, 13.9, 15.9, 0.35, -15.6, -10, GR), slab(-14.05, 14.05, 16.25, 0.3, -15.75, -10, GR));
  // The tablet and its two figures.
  add(box(0, 16.85, -10.15, 9.6, 1.9, 0.3, GR), inscription('LET US HAVE PEACE', 0, 17.45, -10.3, 0.5, 0.7, SL));
  add(recliner(-7.2, 16.55, -12.0, 1), recliner(7.2, 16.55, -12.0, -1));

  // Drum ringed by Ionic columns, entablature, attic drum, the stepped cone.
  const zc = 2;
  add(cylinder(0, 22.1, zc, 23, 0.6, GR), cylinder(0, 22.7, zc, 17.4, 8.2, GR));
  for (let k = 0; k < 16; k++) {
    const phi = (k * 2 * PI) / 16;
    add(place(ionicColumn(0, 22.7, 0, 8.2, 0.85, GR), 10.1 * Math.sin(phi), zc + 10.1 * Math.cos(phi), phi + PI));
  }
  for (let k = 0; k < 8; k++) {
    const phi = ((k + 0.25) * 2 * PI) / 8;
    add(place([box(0, 24.6, -0.05, 1.0, 3.6, 0.2, GL), box(0, 24.4, -0.15, 1.6, 0.2, 0.3, GR), box(0, 28.2, -0.15, 1.6, 0.3, 0.3, GR)], 8.75 * Math.sin(phi), zc + 8.75 * Math.cos(phi), phi + PI));
  }
  add(cylinder(0, 30.9, zc, 21.6, 1.0, GR), cylinder(0, 31.9, zc, 22.6, 0.45, GR), cylinder(0, 32.35, zc, 18.8, 2.2, GR));
  for (let i = 0; i < 6; i++) add(cylinder(0, 34.55 + i * 0.9, zc, 17.2 - i * 2, 0.9, GR));
  add(cylinder(0, 39.95, zc, 5.4, 0.7, GR), dome(0, 40.65, zc, 5.0, GR, 0.55));

  return finish('grants-tomb', parts);
}

/* ── 4. Tom's Restaurant ─────────────────────────────────────────── */

/** Stroke glyphs on a 2 × 4 grid: [x0, y0, x1, y1] segments. */
const GLYPHS: Record<string, [number, number, number, number][]> = {
  R: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 2], [2, 2, 0, 2], [0.8, 2, 2, 0]],
  E: [[0, 0, 0, 4], [0, 4, 2, 4], [0, 2, 1.5, 2], [0, 0, 2, 0]],
  S: [[0, 4, 2, 4], [0, 4, 0, 2], [0, 2, 2, 2], [2, 2, 2, 0], [2, 0, 0, 0]],
  T: [[0, 4, 2, 4], [1, 4, 1, 0]],
  A: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 0], [0, 2, 2, 2]],
  U: [[0, 4, 0, 0], [0, 0, 2, 0], [2, 0, 2, 4]],
  N: [[0, 0, 0, 4], [0, 4, 2, 0], [2, 0, 2, 4]],
  O: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 0], [2, 0, 0, 0]],
  M: [[0, 0, 0, 4], [0, 4, 1, 2], [1, 2, 2, 4], [2, 4, 2, 0]],
  "'": [[1, 4, 1, 3]],
};

/**
 * Neon letters on a sign face at zFace, `h` tall, centred on cx. A viewer in
 * front of a prop has its +x on their left, so the text runs toward −x and
 * each glyph is mirrored: it reads correctly from the street.
 */
function neon(text: string, cx: number, y: number, zFace: number, h: number, pitch: number, tone: Tone = CR): Part[] {
  const u = h / 4, ux = u * 1.1, th = Math.max(0.05, h * 0.09);
  const n = text.length;
  const out: Part[] = [];
  [...text].forEach((ch, i) => {
    const lx = cx + ((n - 1) / 2 - i) * pitch;
    for (const [a, b, c, d] of GLYPHS[ch] ?? []) {
      const x0 = lx - (a - 1) * ux, y0 = y + b * u, x1 = lx - (c - 1) * ux, y1 = y + d * u;
      const L = Math.hypot(x1 - x0, y1 - y0), ex = ((x1 - x0) / L) * (th / 2), ey = ((y1 - y0) / L) * (th / 2);
      out.push(rod(x0 - ex, y0 - ey, x1 + ex, y1 + ey, zFace - 0.04, th, 0.08, tone));
    }
  });
  return out;
}

/** A diner storefront run along a face at zFace from x0 to x1: bulkhead, plate glass with iron mullions, transom. */
function storefront(x0: number, x1: number, zFace: number, mullions: number): Part[] {
  return [
    ...slab(x0, x1, 0, 0.75, zFace - 0.15, zFace + 0.05, 'brownstone'),
    ...slab(x0, x1, 0.72, 0.06, zFace - 0.22, zFace + 0.05, IR),
    ...slab(x0, x1, 0.78, 2.87, zFace - 0.08, zFace + 0.02, GL),
    ...slab(x0, x1, 3.65, 0.12, zFace - 0.14, zFace + 0.02, IR),
    ...slab(x0, x1, 3.77, 0.43, zFace - 0.06, zFace + 0.02, GL),
    ...rowX(mullions, x0 + 0.05, x1 - 0.05, (x) => [box(x, 0.75, zFace - 0.07, 0.1, 3.45, 0.14, IR)]),
  ];
}

/**
 * Tom's Restaurant at Broadway and 112th Street: a corner diner in the
 * ground floor of a pre-war brick building. Plate-glass windows with iron
 * mullions and a glass door near the corner; the red sign band wrapping the
 * corner with "RESTAURANT" in cream neon strokes on both streets; the
 * smaller red "TOM'S" sign on iron brackets above the corner; three brick
 * storeys with stone-trimmed windows, a fire escape with its drop ladder, a
 * bracketed cornice, and a wooden water tank on the roof.
 */
export function tomsRestaurant(): Prop {
  const { parts, add } = collect();
  const X0 = -8.8, X1 = 9, Z0 = -5.8, Z1 = 6;
  const G = 5.6; // top of the ground storey and sign band
  const UP = 3.2;
  const TOP = G + 3 * UP; // 15.2: cornice base

  // Ground storey body, set back behind the storefront glass; the corner pier.
  add(slab(-8.6, X1, 0, G, -5.6, Z1, BR));
  add(box(-8.6, 0, -5.6, 0.5, 4.2, 0.5, 'brownstone'), box(8.8, 0, -5.7, 0.4, 4.2, 0.3, 'brownstone'));
  // Broadway storefront: a narrow pane by the corner, the door, then the long run of plate glass.
  add(storefront(-8.3, -7.45, -5.6, 2), storefront(-6.15, 8.6, -5.6, 7));
  add(box(-6.8, 0.02, -5.62, 1.1, 2.55, 0.08, GL), box(-7.38, 0, -5.68, 0.12, 2.7, 0.16, IR), box(-6.22, 0, -5.68, 0.12, 2.7, 0.16, IR), box(-6.8, 2.58, -5.68, 1.28, 0.14, 0.16, IR));
  add(box(-6.8, 2.72, -5.62, 1.1, 1.48, 0.08, GL), box(-6.8, 1.1, -5.7, 0.5, 0.06, 0.06, 'cream'));
  // Side-street storefront, built facing −z and turned to face −x.
  add(place(storefront(-3.4, 3.4, 0, 4), -8.6, -1.8, PI / 2));

  // The red sign band wrapping the corner, cream neon "RESTAURANT" on both streets, a neon border.
  add(slab(-9.25, X1, 4.2, 1.4, -6.25, -5.6, 'red'), slab(-9.25, -8.6, 4.2, 1.4, -5.6, 2.0, 'red'));
  add(neon('RESTAURANT', -0.5, 4.45, -6.25, 0.9, 1.25));
  add(slab(-9.2, 8.95, 4.27, 0.05, -6.29, -6.24, CR), slab(-9.2, 8.95, 5.48, 0.05, -6.29, -6.24, CR));
  add(place([...neon('RESTAURANT', 0, 4.5, 0, 0.8, 0.72), ...slab(-3.75, 3.75, 4.27, 0.05, -0.04, 0.01, CR), ...slab(-3.75, 3.75, 5.48, 0.05, -0.04, 0.01, CR)], -9.25, -1.8, PI / 2));
  // "TOM'S" above the corner, on two iron brackets, facing the crossing.
  const sign: Part[] = [box(0, 5.85, 0, 3.4, 1.35, 0.3, 'red'), ...neon("TOM'S", 0, 6.1, -0.15, 0.85, 0.62), ...slab(-1.62, 1.62, 5.93, 0.05, -0.19, -0.14, CR), ...slab(-1.62, 1.62, 7.07, 0.05, -0.19, -0.14, CR)];
  add(place(sign, X0 - 0.95, Z0 - 0.95, PI / 4));
  for (const y of [6.1, 6.85]) add(box(X0 - 0.42, y, Z0 - 0.42, 0.07, 0.07, 1.25, IR, PI / 4));

  // Brick storeys: belt course, windows with stone surrounds and cream sash bars.
  add(slab(X0, X1, G, TOP - G, Z0, Z1, BR));
  add(box((X0 + X1) / 2, G, (Z0 + Z1) / 2, X1 - X0 + 0.3, 0.3, Z1 - Z0 + 0.3, LS));
  const frontXs = [-6.6, -3.2, 0.2, 3.6, 7.0];
  const sideXs = [-4.2, -1.4, 1.4, 4.2];
  const side: Part[] = [];
  for (let k = 0; k < 3; k++) {
    const y = G + 0.9 + k * UP;
    for (const x of frontXs) add(frontWindow(x, y, Z0, 1.3, 1.9, 'none', LS), box(x, y + 0.92, Z0 - 0.08, 1.3, 0.07, 0.06, CR));
    for (const x of sideXs) side.push(...frontWindow(x, y, 0, 1.3, 1.9, 'none', LS), box(x, y + 0.92, -0.08, 1.3, 0.07, 0.06, CR));
  }
  side.push(...cornice(-5.9, 6.72, TOP, 0, true, LS)); // runs on round the corner under the front cornice's return
  add(place(side, X0, (Z0 + Z1) / 2, PI / 2));
  add(cornice(X0, X1, TOP, Z0, true, LS));

  // Roof: parapet with coping, stair bulkhead, chimney, the water tank on its iron legs.
  add(slab(X0, X1, TOP, 1.0, Z0, Z1, BR));
  add(slab(X0, X1, TOP + 1.0, 0.8, Z0 + 0.1, Z0 + 0.5, BR), slab(X0, X0 + 0.4, TOP + 1.0, 0.8, Z0 + 0.5, Z1, BR), slab(X1 - 0.4, X1, TOP + 1.0, 0.8, Z0 + 0.5, Z1, BR), slab(X0 + 0.4, X1 - 0.4, TOP + 1.0, 0.8, Z1 - 0.4, Z1, BR));
  add(slab(X0 - 0.05, X1 + 0.05, TOP + 1.8, 0.12, Z0 + 0.05, Z0 + 0.55, LS));
  add(box(-5, TOP + 1.0, 3, 2.6, 2.8, 3.2, BR), box(-5, TOP + 3.8, 3, 2.9, 0.2, 3.5, LS), box(7.6, TOP + 1.0, 4.6, 0.9, 2.4, 0.9, BR));
  const wx = 3.6, wz = 2.6, wy = TOP + 1.0;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(cylinder(wx + sx * 1.1, wy, wz + sz * 1.1, 0.16, 2.4, IR));
  add(box(wx, wy + 1.0, wz, 2.4, 0.08, 0.08, IR), box(wx, wy + 1.0, wz, 0.08, 0.08, 2.4, IR));
  add(box(wx, wy + 2.4, wz, 3.4, 0.15, 3.4, 'bark'), cylinder(wx, wy + 2.55, wz, 3.2, 3.4, 'bark'));
  for (const h of [0.5, 1.5, 2.5]) add(cylinder(wx, wy + 2.55 + h, wz, 3.28, 0.1, IR));
  add(cone(wx, wy + 5.95, wz, 3.5, 1.4, SL), sphere(wx, wy + 7.25, wz, 0.28, IR));

  // Fire escape across the two right-hand bays: platforms, railings, stairs, drop ladder.
  const fx0 = 2.3, fx1 = 8.3, fd = 1.2;
  const ys = [0, 1, 2].map((k) => G + 0.72 + k * UP);
  for (const y of ys) {
    add(slab(fx0, fx1, y, 0.08, Z0 - fd, Z0, IR));
    add(slab(fx0, fx1, y + 0.95, 0.05, Z0 - fd - 0.02, Z0 - fd + 0.03, IR), slab(fx0, fx1, y + 0.45, 0.04, Z0 - fd - 0.02, Z0 - fd + 0.03, IR));
    for (const x of [fx0, fx1]) add(slab(x - 0.03, x + 0.03, y + 0.95, 0.05, Z0 - fd, Z0, IR));
    add(rowX(5, fx0, fx1, (x) => [box(x, y, Z0 - fd + 0.01, 0.05, 1.0, 0.05, IR)]));
    add(rowX(12, fx0 + 0.5, fx1 - 0.5, (x) => [box(x, y + 0.08, Z0 - fd + 0.01, 0.025, 0.87, 0.025, IR)]));
  }
  for (let k = 0; k < 2; k++) {
    add(rod(7.6, ys[k]! + 0.08, 3.4, ys[k + 1]!, Z0 - 0.6, 0.14, 0.6, IR), rod(7.8, ys[k]! + 1.0, 3.6, ys[k + 1]! + 0.9, Z0 - 0.92, 0.05, 0.05, IR));
  }
  const ly = ys[0]!;
  for (const dx of [-0.22, 0.22]) add(box(7.6 + dx, ly - 1.7, Z0 - fd + 0.12, 0.05, 1.7, 0.05, IR));
  for (let i = 0; i < 4; i++) add(box(7.6, ly - 1.55 + i * 0.4, Z0 - fd + 0.12, 0.44, 0.04, 0.04, IR));

  return finish('toms-restaurant', parts);
}

/* ── 5. St. Paul's Chapel ────────────────────────────────────────── */

/**
 * Columbia's St. Paul's Chapel (Howells & Stokes, 1907), Italian
 * Renaissance in brick and limestone: a Latin cross on a limestone base,
 * quoined corners, round-arched windows, a limestone cornice, slate roofs
 * with brick pediments; the entrance portico of four Ionic columns on broad
 * steps under an entablature and pediment, three doors behind; over the
 * crossing an octagonal base, a windowed drum with pilasters, the copper
 * dome and its colonnaded lantern.
 */
export function stPaulsChapel(): Prop {
  const { parts, add } = collect();
  const H = 13; // wall head
  const NX = 8, ZF = -10, ZB = 20; // nave half-width, front, back
  const TZ0 = 2, TZ1 = 14, TX = 16; // transept

  // Bodies: nave and the two transept arms, on a limestone base course.
  add(slab(-NX, NX, 0, H, ZF, ZB, BR));
  for (const s of [-1, 1]) add(slab(s < 0 ? -TX : NX, s < 0 ? -NX : TX, 0, H, TZ0, TZ1, BR));
  add(box(0, 0, (ZF + ZB) / 2, 2 * NX + 0.3, 1.2, ZB - ZF + 0.3, LS));
  for (const s of [-1, 1]) add(slab(s < 0 ? -TX - 0.15 : NX, s < 0 ? -NX : TX + 0.15, 0, 1.2, TZ0 - 0.15, TZ1 + 0.15, LS));
  // String course and cornice, as rings round each body.
  for (const [y, h, o] of [[6.4, 0.3, 0.12], [H - 0.7, 0.5, 0.1], [H - 0.2, 0.45, 0.45]] as const) {
    add(box(0, y, (ZF + ZB) / 2, 2 * NX + 2 * o, h, ZB - ZF + 2 * o, LS));
    for (const s of [-1, 1]) add(slab(s < 0 ? -TX - o : NX, s < 0 ? -NX : TX + o, y, h, TZ0 - o, TZ1 + o, LS));
  }
  // Quoins at the front corners and the transept ends.
  for (const s of [-1, 1]) {
    add(quoins(s * NX, ZF, s, -1, 1.2, H - 0.7), quoins(s * NX, ZB, s, 1, 1.2, H - 0.7));
    add(quoins(s * TX, TZ0, s, -1, 1.2, H - 0.7), quoins(s * TX, TZ1, s, 1, 1.2, H - 0.7));
  }

  // Roofs: nave ridge along z, transept ridges along x, brick pediments with limestone rakes.
  const RISE = 5, YR = H + 0.25;
  add(gableXY(0, YR, (ZF + ZB) / 2, 2 * NX + 0.8, ZB - ZF + 0.4, RISE, SL));
  for (const s of [-1, 1]) add(gable(s * (NX + TX) / 2, YR, (TZ0 + TZ1) / 2, TX - NX + 0.4, TZ1 - TZ0 + 0.8, RISE, SL));
  const pedFace = (w: number): Part[] => [...pediment(0, YR, -0.3, w, RISE, 0.6, BR), ...archBars(0, YR, w / 2, 0.5, RISE / (w / 2), -0.55, 0.3, LS), box(0, YR + RISE - 0.1, -0.5, 0.6, 0.7, 0.6, LS)];
  add(shift(pedFace(2 * NX + 0.6), 0, 0, ZF), place(pedFace(2 * NX + 0.6), 0, ZB, PI));
  for (const s of [-1, 1]) add(place(pedFace(TZ1 - TZ0 + 0.6), s * TX, (TZ0 + TZ1) / 2, s < 0 ? PI / 2 : -PI / 2));

  // Windows, one under and one over the string course in each bay: nave sides, transept faces and ends, the back.
  const pair = (w: number): Part[] => [...archWindow(0, 2.0, 0, w, 2.8), ...archWindow(0, 7.6, 0, w - 0.4, 2.0)];
  for (const s of [-1, 1]) {
    const side = s < 0 ? PI / 2 : -PI / 2;
    for (const z of [-6.5, -2.2, 17.2]) add(place(pair(1.8), s * NX, z, side));
    add(place([...archWindow(0, 2.0, 0, 1.6, 2.8), ...archWindow(-3.4, 2.0, 0, 1.4, 2.8), ...archWindow(3.4, 2.0, 0, 1.4, 2.8), ...archWindow(0, 7.0, 0, 3.0, 2.8)], s * TX, (TZ0 + TZ1) / 2, side));
    add(shift(pair(1.8), s * 12, 0, TZ0), place(pair(1.8), s * 12, TZ1, PI));
  }
  add(place(pair(2.4), 0, ZB, PI));

  // Front: three bronze doors behind the portico, a window over the centre.
  add(archWindow(0, 1.2, ZF, 2.4, 3.6), box(0, 1.2, ZF - 0.1, 2.4, 3.6, 0.1, BZ), box(0, 1.2, ZF - 0.17, 0.06, 3.6, 0.04, IR));
  for (const s of [-1, 1]) add(archWindow(s * 4.5, 1.2, ZF, 1.6, 3.0), box(s * 4.5, 1.2, ZF - 0.1, 1.6, 3.0, 0.1, BZ));
  add(archWindow(0, 7.0, ZF, 1.8, 1.8));

  // Portico: steps, floor, four Ionic columns with responds, entablature, pediment.
  const PZ = -15.2;
  add(flight(-9, 9, 0, PZ - 6 * 0.4, 6, 0.2, 0.4, GR));
  add(slab(-8.6, 8.6, 0, 1.2, PZ, ZF, LS));
  for (const x of [-6.75, -2.25, 2.25, 6.75]) add(ionicColumn(x, 1.2, -14.3, 8.8, 0.95, LS), box(x, 1.2, ZF - 0.2, 1.1, 8.8, 0.4, LS));
  add(slab(-8.2, 8.2, 10.0, 0.5, -14.95, ZF, LS), slab(-8.2, 8.2, 10.5, 0.8, -14.9, ZF, LS));
  add(cornice(-8.2, 8.2, 11.3, -14.9, true, LS));
  add(pediment(0, 12.3, -12.4, 16.8, 3.4, 5.0, LS), archBars(0, 12.3, 8.4, 0.5, 3.4 / 8.4, -15.0, 0.4, LS));
  add(disc(0, 13.5, -15.0, 1.4, 0.15, LS), box(0, 15.6, -14.9, 0.6, 0.7, 0.6, LS));

  // Crossing: octagonal base, drum with windows and pilasters, cornice, copper dome, lantern.
  const zc = (TZ0 + TZ1) / 2;
  add(octagon(0, YR, zc, 7.4, 18.4 - YR, BR), octagon(0, 18.4, zc, 7.75, 0.5, LS));
  add(cylinder(0, 18.9, zc, 12.4, 5.0, BR), cylinder(0, 18.9, zc, 12.9, 0.4, LS));
  for (let k = 0; k < 8; k++) {
    const phi = (k * 2 * PI) / 8, v = phi + PI / 8;
    add(place(archWindow(0, 19.8, 0, 1.3, 2.2), 6.2 * Math.sin(phi), zc + 6.2 * Math.cos(phi), phi + PI));
    add(place([box(0, 19.3, -0.15, 0.7, 4.6, 0.3, LS)], 6.2 * Math.sin(v), zc + 6.2 * Math.cos(v), v + PI));
  }
  add(cylinder(0, 23.9, zc, 13.6, 0.5, LS), cylinder(0, 24.4, zc, 12.9, 0.3, LS));
  add(dome(0, 24.7, zc, 12.4, CU, 0.95));
  const yL = 24.7 + 0.5 * 12.4 * 0.95 - 0.4;
  add(cylinder(0, yL, zc, 2.6, 0.5, LS), cylinder(0, yL + 0.5, zc, 1.6, 1.8, GL));
  for (let k = 0; k < 6; k++) add(cylinder(1.05 * Math.sin((k * PI) / 3), yL + 0.5, zc + 1.05 * Math.cos((k * PI) / 3), 0.22, 1.8, LS));
  add(cylinder(0, yL + 2.3, zc, 2.6, 0.3, LS), dome(0, yL + 2.6, zc, 2.3, CU, 0.75), sphere(0, yL + 3.4, zc, 0.3, CU), box(0, yL + 3.65, zc, 0.12, 0.9, 0.12, CU), box(0, yL + 4.15, zc, 0.5, 0.1, 0.12, CU));

  return finish('st-pauls-chapel', parts);
}

/* ── 6. Morningside Park stairs ──────────────────────────────────── */

/** A park tree for the cliff pockets: trunk, a fork, a clump of canopy balls. */
function parkTree(x: number, y: number, z: number, seed: number): Part[] {
  const rnd = mulberry32(seed * 7907 + 3);
  const h = 2.6 + rnd() * 1.2;
  const out: Part[] = [cylinder(x, y, z, 0.4, h, 'bark'), sphere(x, y + h - 0.3, z, 0.55, 'bark', 0.9)];
  const n = 5 + Math.floor(rnd() * 2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * PI + rnd(), r = 0.9 + rnd() * 0.7;
    out.push(sphere(x + r * Math.cos(a), y + h - 0.6 + rnd() * 1.2, z + r * Math.sin(a), 1.8 + rnd() * 1.1, i % 2 ? 'leafDeep' : 'leaf'));
  }
  out.push(sphere(x, y + h + 0.4, z, 2.4, 'leaf'));
  return out;
}

/**
 * The stone stairs in Morningside Park at 116th Street, climbing the schist
 * cliff to Morningside Drive: four switchback flights along stone retaining
 * walls, each on a ledge set back from the last, landings at every turn,
 * stone copings with iron railings, park lamps at the landings, rocky schist
 * outcrops, lawns and trees in the pockets either side, and a parapet along
 * the top. 20 m wide, rising 12 m toward +z.
 */
export function morningsideStairs(): Prop {
  const { parts, add } = collect();
  const rnd = mulberry32(116);
  const HW = 10; // half-width
  const BAND = 3, Z0 = -8, RISE = 3; // each ledge 3 m deep, each flight 3 m up
  const N = 20, r = RISE / N, run = 0.32; // treads
  const FX = (N * run) / 2; // flights span −FX..FX
  const LX = FX + 2.4; // landings reach to ±LX
  const zTop = Z0 + 4 * BAND; // 4: front of the plateau
  // The campus lamp post without its Columbia banner (the arms and banner hang off +x between 2.2 and 3.3 m).
  const lamp = (x: number, y: number, z: number) => shift(lampPost().parts.filter((q) => !(q.at[0] > 0.25 && q.at[1] > 2.1 && q.at[1] < 3.3)), x, y, z);

  // Apron at the foot, and the ledges (tiers) up the cliff; the plateau at the top.
  add(slab(-HW, HW, 0, 0.1, -12, Z0, PV));
  for (let k = 1; k <= 3; k++) add(slab(-HW, HW, 0, k * RISE, Z0 + k * BAND, Z0 + (k + 1) * BAND, GR));
  add(slab(-HW, HW, 0, 4 * RISE, zTop, 12, GR));

  for (let k = 0; k < 4; k++) {
    const y0 = k * RISE, zb = Z0 + k * BAND;
    const z0 = zb + 0.2, z1 = zb + 2.6;
    const dir = k % 2 ? -1 : 1;
    // The flight: each tread a slab running to the high end.
    for (let i = 0; i < N; i++) add(dir > 0 ? slab(-FX + i * run, FX, y0 + i * r, r, z0, z1, LS) : slab(-FX, FX - i * run, y0 + i * r, r, z0, z1, LS));
    // Landing at the high end, reaching back to the next ledge.
    add(dir > 0 ? slab(FX, LX, y0, RISE, z0, zb + BAND, PV) : slab(-LX, -FX, y0, RISE, z0, zb + BAND, PV));
    // Coping along the open edge, iron rail and balusters above it.
    const xl = -dir * FX, xh = dir * FX;
    const zc = z0 + 0.15;
    add(rod(xl - dir * 0.2, y0 + r - 0.05, xh, y0 + RISE + 0.05, zc, 0.32, 0.36, GR));
    add(rod(xl, y0 + r + 1.05, xh, y0 + RISE + 1.05, zc, 0.06, 0.06, IR));
    for (let i = 0; i <= 12; i++) {
      const f = i / 12, x = xl + (xh - xl) * f, yb = y0 + r + (RISE - r) * f + 0.12;
      add(box(x, yb, zc, i % 4 ? 0.03 : 0.07, y0 + r + (RISE - r) * f + 1.05 - yb, i % 4 ? 0.03 : 0.07, IR));
    }
    // Railing along the landing's open edge.
    const [la, lb] = dir > 0 ? [FX, LX] : [-LX, -FX];
    add(slab(la, lb, y0 + RISE + 1.0, 0.06, zc - 0.03, zc + 0.03, IR), slab(la, lb, y0 + RISE, 0.18, z0, z0 + 0.3, GR));
    for (const x of [la, (la + lb) / 2, lb]) add(box(x, y0 + RISE, zc, 0.07, 1.05, 0.07, IR));
    // A park lamp at the landing's outer front corner.
    add(lamp(dir * (LX - 0.5), y0 + RISE, z0 + 0.7));
    // Retaining wall behind the flight: dressed stone courses on the next ledge's face.
    const zw = zb + BAND;
    for (let c = 1; c <= 3; c++) add(slab(-LX, LX, y0 + c * 0.95, 0.07, zw - 0.06, zw + 0.01, GR));
    add(slab(-LX - 0.1, LX + 0.1, y0 + RISE, 0.22, zw - 0.15, zw + 0.3, LS));
  }

  // Rocky schist either side of the stair zone: outcrops on each ledge face, lumps, lawns, trees.
  let seed = 1;
  for (let k = 0; k <= 4; k++) {
    const yTop = k * RISE, zf = k === 0 ? Z0 : Z0 + k * BAND, zEnd = k === 4 ? 12 : Z0 + (k + 1) * BAND;
    for (const s of [-1, 1]) {
      const [a, b] = s < 0 ? [-HW, -LX - 0.3] : [LX + 0.3, HW];
      add(slab(a, b, yTop, 0.06, zf + 0.4, zEnd, 'grass'));
      if (k > 0) {
        let x = a;
        while (x < b - 0.4) {
          const w = Math.min(b - x, 1.2 + rnd() * 1.3);
          const top = yTop + (rnd() - 0.35) * 1.0, bot = Math.max(0, yTop - RISE - 0.1);
          add(box(x + w / 2, bot, zf + 0.15 - rnd() * 0.25, w * 1.05, top - bot, 0.9 + rnd() * 0.6, GR, (rnd() - 0.5) * 0.3));
          x += w;
        }
      }
      for (let i = 0; i < 2; i++) add(box(a + rnd() * (b - a), yTop, zf + 1 + rnd() * (zEnd - zf - 1.5), 0.6 + rnd() * 0.9, 0.3 + rnd() * 0.5, 0.6 + rnd() * 0.8, GR, rnd() * PI));
      add(dome(a + 0.6 + rnd() * (b - a - 1.2), yTop + 0.05, zf + 1.2, 1.2 + rnd() * 0.8, 'leafDeep', 0.8), dome(a + 0.6 + rnd() * (b - a - 1.2), yTop + 0.05, zEnd - 0.8, 1.0 + rnd() * 0.8, 'leafDeep', 0.8));
      if (k < 4 && (k + (s > 0 ? 1 : 0)) % 2 === 0) add(parkTree((a + b) / 2 + (rnd() - 0.5), yTop + 0.05, (zf + zEnd) / 2 + 0.3, seed++));
    }
  }

  // The top: promenade paving, the parapet along the edge (open where the last flight arrives), lamps, trees.
  add(slab(-HW, HW, 4 * RISE, 0.06, zTop, zTop + 3.5, PV));
  for (const [a, b] of [[-HW, -LX], [-FX, HW]] as const) add(slab(a, b, 4 * RISE, 0.9, zTop, zTop + 0.45, GR), slab(a - 0.05, b + 0.05, 4 * RISE + 0.9, 0.14, zTop - 0.05, zTop + 0.5, LS));
  add(lamp(2.6, 4 * RISE + 0.06, zTop + 1.2), lamp(-HW + 1.2, 4 * RISE + 0.06, zTop + 1.2), lamp(HW - 1.2, 4 * RISE + 0.06, zTop + 1.2));
  for (const [x, z] of [[-6.5, 9.5], [-1.5, 10.2], [3.8, 9.2], [8, 10.5]] as const) add(parkTree(x, 4 * RISE + 0.05, z, seed++));

  return finish('morningside-stairs', parts);
}
