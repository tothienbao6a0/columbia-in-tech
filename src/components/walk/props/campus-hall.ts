/**
 * A McKim, Mead & White campus hall for "Morning on Morningside" — the family
 * of Hamilton, Philosophy, Kent and Avery: a raised granite plinth, a
 * rusticated limestone ground storey with arched windows, red-brown brick
 * upper storeys with limestone quoins, string courses, jack-arch lintels and
 * keystones, a projecting central pavilion over an Ionic entrance portico
 * with a balustraded balcony, a modillioned limestone cornice, and a hipped
 * slate or copper roof with copper dormers and chimneys. Front faces −z.
 *
 * Window openings are real recesses: the brick body is set back SET metres
 * and the façade is built from brick piers and spandrel bands standing proud
 * of it, so the glass sits in a reveal the ink outline can find.
 *
 * Rotations follow three.js's Euler XYZ (right-handed), the engine's own.
 * Authored in kit.ts's flat frame: the engine places a hall rigidly.
 */

import { type Part, type Prop, type Tone, box, cylinder, gable, mulberry32, pyramid, sphere, steps, torus, wedge } from '../kit';

const PI = Math.PI;
const BUDGET = 1200;

/* ── Façade helpers ──────────────────────────────────────────────── */

/**
 * One face of a rectangular block. `pt(u, n)` is the point `u` metres along
 * the face and `n` metres out from its plane; `swap` says the face runs
 * along z; `disc` turns a cylinder's axis into the face, pointing inward.
 */
type Face = { pt: (u: number, n: number) => [number, number]; swap: boolean; disc: [number, number, number] };

function faceSet(fx: number, fz: number) {
  const front: Face = { pt: (u, n) => [u, -(fz + n)], swap: false, disc: [PI / 2, 0, 0] };
  const back: Face = { pt: (u, n) => [-u, fz + n], swap: false, disc: [-PI / 2, 0, 0] };
  const right: Face = { pt: (u, n) => [fx + n, u], swap: true, disc: [0, 0, PI / 2] };
  const left: Face = { pt: (u, n) => [-(fx + n), -u], swap: true, disc: [0, 0, -PI / 2] };
  return { front, back, right, left };
}

/** A box on a face: its outer surface stands `out` proud of the face plane and it runs `d` back. */
function fbox(f: Face, u: number, y: number, out: number, w: number, h: number, d: number, tone: Tone): Part {
  const [x, z] = f.pt(u, out - d / 2);
  return f.swap ? box(x, y, z, d, h, w, tone) : box(x, y, z, w, h, d, tone);
}

/** A disc on a face, centred at (u, y), its outer surface `out` proud of the plane. */
function fdisc(f: Face, u: number, y: number, out: number, dia: number, d: number, tone: Tone): Part {
  const [x, z] = f.pt(u, out);
  return { shape: 'cylinder', at: [x, y, z], size: [dia, d, dia], rot: f.disc, tone };
}

/** A ring standing in a face's plane, centred at (u, y). */
function fring(f: Face, u: number, y: number, out: number, dia: number, tube: number, tone: Tone): Part {
  const [x, z] = f.pt(u, out);
  return { ...torus(x, y, z, dia, tube, tone), rot: f.swap ? [0, 0, PI / 2] : [PI / 2, 0, 0] };
}

/** A gable whose ridge runs along z (its triangular ends face ±z): a pediment, a dormer cap. */
function gableZ(x: number, y: number, z: number, w: number, d: number, rise: number, tone: Tone): Part[] {
  return [wedge(x - w / 4, y, z, d, rise, w / 2, tone, PI / 2), wedge(x + w / 4, y, z, d, rise, w / 2, tone, -PI / 2)];
}

/** A square rod from (ax, ay) to (bx, by) in the x–y plane at depth z. */
function rodXY(ax: number, ay: number, bx: number, by: number, z: number, t: number, d: number, tone: Tone): Part {
  const dx = bx - ax;
  const dy = by - ay;
  return { shape: 'box', at: [ax, ay, z], size: [t, Math.hypot(dx, dy), d], rot: [0, 0, Math.atan2(-dx, dy)], tone };
}

/** Solid runs [centre, width] along a face of half-length `half`, between openings of width `w`. */
function strips(half: number, centres: number[], w: number): [number, number][] {
  const out: [number, number][] = [];
  let at = -half;
  for (const c of [...centres].sort((a, b) => a - b)) {
    const a = c - w / 2;
    if (a > at + 1e-6) out.push([(at + a) / 2, a - at]);
    at = c + w / 2;
  }
  if (half > at + 1e-6) out.push([(at + half) / 2, half - at]);
  return out;
}

/** Limestone quoins wrapping a corner at (sx·cx, sz·cz), alternating long and short, `out` proud of both faces. */
function quoins(sx: number, sz: number, cx: number, cz: number, y0: number, y1: number, long: number, short: number, out: number): Part[] {
  const n = Math.max(1, Math.round((y1 - y0) / 0.85));
  const qh = (y1 - y0) / n;
  return Array.from({ length: n }, (_, i) => {
    const [a, b] = i % 2 ? [short, long] : [long, short];
    return box(sx * (cx + out - (a + out) / 2), y0 + i * qh, sz * (cz + out - (b + out) / 2), a + out, qh - 0.05, b + out, 'limestone');
  });
}

/** An iron lantern on a short post, ~1.6 m: cup, glass cage with corner posts, pyramid cap, ball and spike. */
function lantern(x: number, y: number, z: number, s = 1): Part[] {
  const g = 0.34 * s;
  const parts: Part[] = [
    cylinder(x, y, z, 0.3 * s, 0.14 * s, 'iron'),
    cylinder(x, y + 0.14 * s, z, 0.1 * s, 0.7 * s, 'iron'),
    box(x, y + 0.84 * s, z, g + 0.08 * s, 0.05 * s, g + 0.08 * s, 'iron'),
    box(x, y + 0.89 * s, z, g, 0.48 * s, g, 'glass'),
    box(x, y + 1.37 * s, z, g + 0.12 * s, 0.05 * s, g + 0.12 * s, 'iron'),
    pyramid(x, y + 1.42 * s, z, g + 0.1 * s, 0.28 * s, g + 0.1 * s, 'iron'),
    sphere(x, y + 1.68 * s, z, 0.1 * s, 'iron'),
  ];
  for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push(box(x + (cx * g) / 2, y + 0.89 * s, z + (cz * g) / 2, 0.035 * s, 0.48 * s, 0.035 * s, 'iron'));
  return parts;
}

/* ── The hall ────────────────────────────────────────────────────── */

const PITCH = 3.4; // front bay
const CORNER = 1.6; // corner pier, wide enough for quoins
const DEPTH = 16;
const SIDE_BAYS = 4;
const SET = 0.3; // window reveal
const PLINTH = 0.7;
const G = 5.0; // top of the ground storey (the belt course)
const UP = 3.6; // upper storey
const PJ = 0.55; // central pavilion projection

type Opts = { seed: number; bays?: number; storeys?: number };

/**
 * A McKim campus hall, ~40 m wide (11 bays) and 5 storeys under a hipped
 * roof by default, entrance on −z. `bays` is rounded to an odd number in
 * 7–13 (the entrance takes the middle bay); `storeys` is clamped to 3–6.
 * The seed picks roof metal, dormer rhythm, pediment or attic, chimneys.
 */
export function campusHall(opts: Opts): Prop {
  let bays = Math.min(13, Math.max(7, Math.round(opts.bays ?? 11)));
  if (bays % 2 === 0) bays += 1;
  const storeys = Math.min(6, Math.max(3, Math.round(opts.storeys ?? 5)));
  let parts: Part[] = [];
  let footprint: [number, number] = [1, 1];
  for (let lod = 0; lod <= 3; lod++) {
    const built = build(opts.seed, bays, storeys, lod);
    parts = built.parts;
    footprint = built.footprint;
    if (parts.length <= BUDGET) break;
  }
  return { name: 'campus-hall', parts, footprint };
}

function build(seed: number, bays: number, storeys: number, lod: number) {
  const rnd = mulberry32(seed * 7919 + 101);
  const roofTone: Tone = rnd() < 0.55 ? 'slate' : 'copper';
  const everyDormer = rnd() < 0.4;
  const pediment = rnd() < 0.6;
  const chimneyIn = 0.6 + rnd() * 1.6;

  const W = bays * PITCH + 2 * CORNER;
  const D = DEPTH;
  const Fx = W / 2;
  const Fz = D / 2;
  const F = faceSet(Fx, Fz);
  const topBrick = G + (storeys - 1) * UP;
  const parts: Part[] = [];
  const add = (...ps: (Part | Part[])[]) => {
    for (const p of ps) Array.isArray(p) ? parts.push(...p) : parts.push(p);
  };

  const mid = (bays - 1) / 2;
  const xs = Array.from({ length: bays }, (_, i) => (i - mid) * PITCH);
  const sidePitch = (D - 2 * CORNER) / SIDE_BAYS;
  const zs = Array.from({ length: SIDE_BAYS }, (_, j) => (j - (SIDE_BAYS - 1) / 2) * sidePitch);
  const pw = 1.5 * PITCH + 0.45; // pavilion half-width
  const inPavilion = (i: number) => Math.abs(i - mid) <= 1;

  // Upper storeys: k = 1 is the piano nobile (tall windows, hooded), the top floor is an attic.
  const floors = Array.from({ length: storeys - 1 }, (_, j) => {
    const k = j + 1;
    const y = G + j * UP;
    const h = k === 1 ? 2.6 : k === storeys - 1 && storeys >= 4 ? 1.75 : 2.3;
    const wb = y + (k === 1 ? 0.6 : 0.75);
    return { k, y, wb, wt: wb + h };
  });

  /* Plinth and rusticated limestone ground storey. */
  add(box(0, 0, 0, W + 0.3, PLINTH, D + 0.3, 'granite'));
  add(box(0, PLINTH, 0, W + 0.18, 0.16, D + 0.18, 'limestone'));
  add(box(0, PLINTH, 0, W, G - 0.15 - PLINTH, D, 'limestone'));
  const rustN = lod >= 2 ? 3 : 4;
  for (let i = 1; i <= rustN; i++) add(box(0, PLINTH + 0.16 + ((G - 0.6 - PLINTH) * i) / (rustN + 0.4), 0, W + 0.1, 0.08, D + 0.1, 'limestone'));

  /* Brick body, set back for the reveals; piers and spandrel bands make the façade. */
  add(box(0, G, 0, W - 2 * SET, topBrick - G, D - 2 * SET, 'brick'));
  const bands: [number, number][] = [[G, floors[0].wb]];
  for (let j = 0; j < floors.length - 1; j++) bands.push([floors[j].wt, floors[j + 1].wb]);
  bands.push([floors[floors.length - 1].wt, topBrick]);
  for (const [a, b] of bands) add(box(0, a, 0, W, b - a, D, 'brick'));
  const pierRun = (f: Face, half: number, centres: number[], w: number, skip?: (c: number) => boolean) => {
    for (const [c, sw] of strips(half, centres, w)) if (!skip?.(c)) add(fbox(f, c, G, 0, sw, topBrick - G, SET + 0.1, 'brick'));
  };
  pierRun(F.front, Fx, xs, 1.5, (c) => Math.abs(c) < pw - 0.5);
  pierRun(F.back, Fx, xs, 1.5);
  pierRun(F.right, Fz, zs, 1.4);
  pierRun(F.left, Fz, zs, 1.4);

  /* Belt course over the ground storey, string courses at each floor. */
  add(box(0, G - 0.15, 0, W + 0.32, 0.35, D + 0.32, 'limestone'), box(0, G + 0.2, 0, W + 0.14, 0.1, D + 0.14, 'limestone'));
  for (const fl of floors.slice(1)) add(box(0, fl.y - 0.1, 0, W + 0.16, 0.2, D + 0.16, 'limestone'));

  /* Quoins at the four corners of the brick storeys. */
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(quoins(sx, sz, Fx, Fz, G + 0.3, topBrick, 1.0, 0.5, 0.07));

  /* Windows. */
  const archWindow = (f: Face, u: number, w: number, full: boolean) => {
    const y0 = 1.95;
    const y1 = 3.7;
    const apex = y1 + w / 2;
    add(fbox(f, u, y0, 0.15, w + 0.1, y1 - y0, 0.2, 'glass'), fdisc(f, u, y1, 0.15, w, 0.08, 'glass'));
    if (!full) return;
    add(fdisc(f, u, y1, 0.12, w + 0.56, 0.1, 'limestone'));
    for (const s of [-1, 1]) add(fbox(f, u + s * (w / 2 + 0.15), y0 - 0.05, 0.24, 0.32, y1 - y0 + 0.05, 0.3, 'limestone'));
    add(fbox(f, u, y0 - 0.22, 0.3, w + 0.6, 0.22, 0.45, 'limestone'), fbox(f, u, apex - 0.12, 0.26, 0.36, 0.55, 0.3, 'limestone'));
    if (lod === 0) add(fbox(f, u, y1 - 0.04, 0.19, w, 0.08, 0.06, 'cream'), fbox(f, u, y0, 0.19, 0.07, y1 - y0, 0.06, 'cream'));
  };
  const sash = (f: Face, u: number, w: number, wb: number, wt: number, kind: 'front' | 'side' | 'back', hood: boolean) => {
    add(fbox(f, u, wb - 0.1, -SET + 0.05, w + 0.3, wt - wb + 0.2, 0.15, 'glass'));
    if (kind === 'back' && lod >= 1) return;
    add(fbox(f, u, wb - 0.15, 0.12, w + 0.34, 0.15, SET + 0.12, 'limestone'));
    if (kind === 'back') return;
    add(fbox(f, u, wt, 0.05, w + 0.55, 0.45, 0.12, 'limestone'));
    if (kind === 'side' && lod >= 1) return;
    add(fbox(f, u, (wb + wt) / 2 - 0.04, -SET + 0.1, w, 0.08, 0.06, 'cream'));
    if (kind === 'side') return;
    if (lod <= 1) add(fbox(f, u, wb, -SET + 0.1, 0.06, wt - wb, 0.06, 'cream'));
    add(fbox(f, u, wt - 0.08, 0.1, 0.36, 0.62, 0.15, 'limestone'));
    if (hood && lod <= 2) {
      add(fbox(f, u, wt + 0.45, 0.24, w + 0.9, 0.16, 0.35, 'limestone'));
      for (const s of [-1, 1]) add(fbox(f, u + s * (w / 2 + 0.32), wt + 0.05, 0.2, 0.16, 0.4, 0.22, 'limestone'));
    }
  };
  xs.forEach((x, i) => {
    if (i !== mid) archWindow(F.front, x, 1.4, true);
    archWindow(F.back, x, 1.4, false);
    for (const fl of floors) {
      if (!inPavilion(i)) sash(F.front, x, 1.5, fl.wb, fl.wt, 'front', fl.k === 1);
      sash(F.back, x, 1.5, fl.wb, fl.wt, 'back', false);
    }
  });
  for (const f of [F.right, F.left])
    for (const z of zs) {
      archWindow(f, z, 1.3, lod <= 1);
      for (const fl of floors) sash(f, z, 1.4, fl.wb, fl.wt, 'side', false);
    }

  /* Central pavilion: brick, quoined, with limestone aedicule windows. */
  const P = PJ;
  add(fbox(F.front, 0, G, P, 2 * pw, topBrick - G, P + 0.15, 'brick'));
  add(fbox(F.front, 0, G - 0.15, P + 0.16, 2 * pw + 0.32, 0.35, P + 0.3, 'limestone'));
  for (const fl of floors.slice(1)) add(fbox(F.front, 0, fl.y - 0.1, P + 0.08, 2 * pw + 0.16, 0.2, P + 0.2, 'limestone'));
  for (const sx of [-1, 1]) add(quoins(sx, -1, pw, Fz + P, G + 0.3, topBrick, 0.95, 0.45, 0.07));
  for (const fl of floors)
    for (const u of [-PITCH, 0, PITCH]) {
      const door = fl.k === 1 && u === 0;
      const w = 1.5;
      const wb = door ? fl.y + 0.12 : fl.wb;
      const wt = door ? fl.y + 3.0 : fl.wt;
      add(fbox(F.front, u, wb, P + 0.04, w, wt - wb, 0.1, 'glass'));
      add(fbox(F.front, u, (wb + wt) / 2 - 0.04, P + 0.08, w, 0.08, 0.06, 'cream'), fbox(F.front, u, wb, P + 0.08, 0.06, wt - wb, 0.06, 'cream'));
      for (const s of [-1, 1]) add(fbox(F.front, u + s * (w / 2 + 0.13), wb - 0.05, P + 0.2, 0.26, wt - wb + 0.1, 0.25, 'limestone'));
      if (!door) add(fbox(F.front, u, wb - 0.18, P + 0.24, w + 0.7, 0.18, 0.3, 'limestone'));
      add(fbox(F.front, u, wt + 0.05, P + 0.26, w + 0.8, 0.32, 0.35, 'limestone'));
      if (fl.k === 1 && lod <= 2) add(gableZ(u, wt + 0.37, -(Fz + P + 0.26) + 0.25, w + 0.95, 0.5, door ? 0.65 : 0.5, 'limestone'));
    }

  /* Cornice: architrave, frieze, bed mould, modillions, corona, copper cymatium. */
  const T = topBrick;
  add(box(0, T, 0, W + 0.12, 0.3, D + 0.12, 'limestone'), box(0, T + 0.3, 0, W + 0.04, 0.55, D + 0.04, 'limestone'));
  add(box(0, T + 0.85, 0, W + 0.4, 0.15, D + 0.4, 'limestone'));
  add(box(0, T + 1.0, 0, W + 1.6, 0.32, D + 1.6, 'limestone'), box(0, T + 1.32, 0, W + 1.75, 0.16, D + 1.75, 'copper'));
  add(fbox(F.front, 0, T, P + 0.06, 2 * pw + 0.12, 0.85, P + 0.2, 'limestone'));
  add(fbox(F.front, 0, T + 0.85, P + 0.2, 2 * pw + 0.4, 0.15, P + 0.3, 'limestone'));
  add(fbox(F.front, 0, T + 1.0, P + 0.8, 2 * pw + 1.6, 0.32, P + 1.0, 'limestone'), fbox(F.front, 0, T + 1.32, P + 0.88, 2 * pw + 1.75, 0.16, P + 1.1, 'copper'));
  const modStep = lod >= 2 ? 1.4 : 1.0;
  const modillions = (f: Face, half: number, proud: (u: number) => number) => {
    const n = Math.floor((2 * half) / modStep);
    for (let i = 0; i <= n; i++) {
      const u = -half + 0.2 + ((2 * half - 0.4) * i) / n;
      add(fbox(f, u, T + 0.72, proud(u) + 0.72, 0.2, 0.28, 0.6, 'limestone'));
    }
  };
  modillions(F.front, Fx + 0.2, (u) => (Math.abs(u) < pw ? P : 0));
  if (lod <= 1) {
    modillions(F.right, Fz + 0.2, () => 0);
    modillions(F.left, Fz + 0.2, () => 0);
  }
  const Y = T + 1.48; // top of the cornice: the eaves

  /* Hipped roof: a ridged middle and two hip ends, seated down inside the cornice. */
  const Wr = W + 1.2;
  const Dr = D + 1.2;
  const RZ = 6.2;
  const Y0 = Y - 0.55;
  const ridgeHalf = (Wr - Dr) / 2;
  add(gable(0, Y0, 0, 2 * ridgeHalf, Dr, RZ + 0.55, roofTone));
  for (const s of [-1, 1]) add(pyramid(s * ridgeHalf, Y0, 0, Dr, RZ + 0.55, Dr, roofTone));
  add(box(0, Y + RZ - 0.18, 0, 2 * ridgeHalf + 0.3, 0.28, 0.7, 'copper'));
  for (const s of [-1, 1]) add(sphere(s * ridgeHalf, Y + RZ - 0.1, 0, 0.45, 'copper'), cylinder(s * ridgeHalf, Y + RZ + 0.25, 0, 0.08, 0.5, 'copper'));

  /* Dormers: copper cheeks, cream frames, copper caps. */
  const RF = faceSet(Wr / 2, Dr / 2);
  const roofAt = (inset: number) => Y + RZ * (inset / (Dr / 2));
  const dormer = (f: Face, u: number) => {
    const inset = 1.5;
    const yr = roofAt(inset);
    const top = yr + 2.0;
    add(fbox(f, u, Y - 0.2, -inset, 1.8, top - Y + 0.2, 2.8, 'copper'));
    add(fbox(f, u, yr + 0.15, -inset + 0.04, 0.95, 1.3, 0.1, 'glass'));
    for (const s of [-1, 1]) add(fbox(f, u + s * 0.58, yr + 0.05, -inset + 0.1, 0.2, 1.55, 0.15, 'cream'));
    add(fbox(f, u, yr + 0.02, -inset + 0.12, 1.35, 0.12, 0.2, 'cream'));
    if (lod <= 1) add(fbox(f, u, yr + 0.7, -inset + 0.07, 0.95, 0.06, 0.05, 'cream'));
    const [cx, cz] = f.pt(u, -inset + 0.15 - 1.5);
    add(f.swap ? gable(cx, top, cz, 3.0, 2.15, 0.95, 'copper') : gableZ(cx, top, cz, 2.15, 3.0, 0.95, 'copper'));
  };
  xs.forEach((x, i) => {
    if (Math.abs(x) > ridgeHalf + 0.6) return;
    if (!everyDormer && (i - mid) % 2 !== 0) return;
    if (lod >= 3 && (i - mid) % 2 !== 0) return;
    if (!(pediment && inPavilion(i))) dormer(RF.front, x);
    if (lod <= 2) dormer(RF.back, -x);
  });
  dormer(RF.right, 0);
  dormer(RF.left, 0);

  /* Chimneys rising through the roof near the ridge ends. */
  for (const s of [-1, 1]) {
    const x = s * (ridgeHalf - chimneyIn);
    const top = Y + RZ + 1.7;
    add(box(x, Y + 1.5, 1.4, 1.4, top - Y - 1.5, 2.3, 'brick'));
    add(box(x, top - 0.8, 1.4, 1.55, 0.2, 2.45, 'limestone'), box(x, top, 1.4, 1.65, 0.22, 2.55, 'limestone'));
    for (const dz of [-0.5, 0.5]) add(cylinder(x, top + 0.22, 1.4 + dz, 0.34, 0.55, 'brownstone'));
  }

  /* Pediment over the pavilion, or an attic with a cartouche and urns. */
  const fz = (out: number) => -(Fz + out);
  if (pediment) {
    const s = pw + 0.1;
    const rise = 2.4;
    add(gableZ(0, Y - 0.05, fz(P + 0.25) + 1.6, 2 * s, 3.2, rise, 'limestone'));
    for (const side of [-1, 1]) add(rodXY(side * (s + 0.55), Y - 0.07, 0, Y + rise + 0.17, fz(P + 0.75) + 0.3, 0.42, 0.6, 'limestone'));
    add(fdisc(F.front, 0, Y + 0.95, P + 0.42, 0.95, 0.2, 'bronze'), fring(F.front, 0, Y + 0.95, P + 0.36, 1.25, 0.12, 'limestone'));
    add(box(0, Y + rise + 0.35, fz(P + 0.6) + 0.25, 0.5, 0.45, 0.5, 'limestone'), sphere(0, Y + rise + 0.8, fz(P + 0.6) + 0.25, 0.45, 'copper'));
  } else {
    add(fbox(F.front, 0, Y - 0.1, P + 0.3, 2 * pw, 1.6, 1.4, 'limestone'), fbox(F.front, 0, Y + 1.5, P + 0.42, 2 * pw + 0.3, 0.2, 1.6, 'limestone'));
    add(fdisc(F.front, 0, Y + 0.7, P + 0.42, 0.9, 0.15, 'bronze'), fring(F.front, 0, Y + 0.7, P + 0.38, 1.2, 0.12, 'limestone'));
    for (const sx of [-1, 1]) {
      add(fbox(F.front, sx * (pw - 0.45), Y - 0.1, P + 0.38, 0.8, 1.6, 0.6, 'limestone'));
      const [ux, uz] = F.front.pt(sx * (pw - 0.45), P + 0.1);
      add(box(ux, Y + 1.7, uz, 0.5, 0.3, 0.5, 'limestone'), sphere(ux, Y + 2.0, uz, 0.55, 'limestone', 1.2));
    }
  }

  /* Entrance: granite steps, cheek blocks with lanterns, Ionic portico, balustraded balcony, bronze doors. */
  const pzF = Fz + 2.5; // front of the portico platform
  const run = 0.34;
  const nSteps = 6;
  add(box(0, 0, -(Fz + 1.2), 8.6, 1.0, 2.6, 'limestone'));
  add(steps(0, 0, -(pzF + nSteps * run), 6.4, nSteps, 1.0 / nSteps, run, 'granite'));
  for (const s of [-1, 1]) {
    const zc = -(pzF + (nSteps * run) / 2) + 0.05;
    add(box(s * 3.65, 0, zc, 0.9, 1.25, nSteps * run + 0.1, 'limestone'), box(s * 3.65, 1.25, zc, 1.05, 0.14, nSteps * run + 0.25, 'limestone'));
    add(lantern(s * 3.65, 1.39, -(pzF + nSteps * run) + 0.45, 1));
  }
  const colZ = -(Fz + 1.95);
  for (const x of [-3.45, -1.55, 1.55, 3.45]) {
    add(box(x, 1.0, colZ, 0.8, 0.22, 0.8, 'limestone'), torus(x, 1.3, colZ, 0.74, 0.12, 'limestone'));
    add(cylinder(x, 1.3, colZ, 0.56, 2.45, 'limestone'), torus(x, 3.75, colZ, 0.66, 0.08, 'limestone'));
    add(cylinder(x, 3.78, colZ, 0.66, 0.16, 'limestone'), box(x, 4.02, colZ, 0.84, 0.12, 0.84, 'limestone'));
    if (lod <= 1) for (const s of [-1, 1]) add({ shape: 'cylinder', at: [x + s * 0.33, 3.9, colZ - 0.32], size: [0.24, 0.64, 0.24], rot: [PI / 2, 0, 0], tone: 'limestone' });
    if (Math.abs(x) < 3) add(fbox(F.front, x, 1.0, 0.18, 0.62, 3.14, 0.3, 'limestone')); // responds; the outer pair stand before windows
  }
  add(box(0, 4.14, -(Fz + 1.2), 8.4, 0.32, 2.5, 'limestone'), box(0, 4.46, -(Fz + 1.2), 8.3, 0.36, 2.4, 'limestone'));
  add(box(0, 4.82, -(Fz + 1.25), 8.9, 0.22, 2.75, 'limestone'));
  // Balcony balustrade on the portico roof, returning to the pavilion.
  const by = 5.04;
  const bz = -(Fz + 2.3);
  add(box(0, by, bz, 8.4, 0.16, 0.36, 'limestone'), box(0, by + 0.8, bz, 8.6, 0.14, 0.42, 'limestone'));
  for (const x of [-4.05, 0, 4.05]) add(box(x, by, bz, 0.42, 0.94, 0.42, 'limestone'));
  const balStep = lod >= 2 ? 0.42 : 0.31;
  for (const s of [-1, 1]) {
    for (let x = 0.4; x < 3.75; x += balStep) add(sphere(s * x, by + 0.16, bz, 0.19, 'limestone', 3.4));
    const zr = (bz + -(Fz + P)) / 2;
    const len = -(Fz + P) - bz;
    add(box(s * 4.05, by, zr, 0.36, 0.16, len, 'limestone'), box(s * 4.05, by + 0.8, zr, 0.42, 0.14, len, 'limestone'));
    for (let z = bz + 0.45; z < -(Fz + P) - 0.1; z += balStep) add(sphere(s * 4.05, by + 0.16, z, 0.19, 'limestone', 3.4));
  }
  // The door: arched opening with limestone archivolt and keystone, bronze leaves, fanlight.
  const dw = 1.8;
  const dSpring = 3.05;
  add(fdisc(F.front, 0, dSpring, 0.12, dw + 0.6, 0.1, 'limestone'));
  for (const s of [-1, 1]) add(fbox(F.front, s * (dw / 2 + 0.16), 1.0, 0.24, 0.34, dSpring - 1.0, 0.3, 'limestone'));
  add(fdisc(F.front, 0, dSpring, 0.15, dw, 0.08, 'glass'), fbox(F.front, 0, dSpring - 0.06, 0.18, dw, 0.12, 0.1, 'bronze'));
  add(fbox(F.front, 0, 3.85, 0.26, 0.38, 0.29, 0.3, 'limestone'));
  for (const s of [-1, 1]) {
    const lx = s * (dw / 4 + 0.01);
    add(fbox(F.front, lx, 1.0, 0.1, dw / 2 - 0.03, dSpring - 1.06, 0.12, 'bronze'));
    add(fbox(F.front, lx, 1.25, 0.14, dw / 2 - 0.26, 0.75, 0.06, 'bronze'), fbox(F.front, lx, 2.2, 0.14, dw / 2 - 0.26, 0.7, 0.06, 'bronze'));
  }

  /* Iron area railing along the front lawn edge, either side of the steps. */
  if (lod === 0) {
    const rz = -(Fz + 1.1);
    for (const s of [-1, 1]) {
      const x0 = 4.7;
      const x1 = Fx - 0.3;
      const xm = s * ((x0 + x1) / 2);
      add(box(xm, 0.12, rz, x1 - x0, 0.05, 0.05, 'iron'), box(xm, 1.0, rz, x1 - x0, 0.05, 0.06, 'iron'));
      const nPost = Math.max(2, Math.round((x1 - x0) / PITCH) + 1);
      for (let i = 0; i < nPost; i++) {
        const x = s * (x0 + ((x1 - x0) * i) / (nPost - 1));
        add(box(x, 0, rz, 0.1, 1.1, 0.1, 'iron'), sphere(x, 1.1, rz, 0.13, 'iron'));
      }
      for (let x = x0 + 0.25; x < x1 - 0.1; x += 0.38) add(box(s * x, 0.12, rz, 0.025, 0.95, 0.025, 'iron'));
    }
  }

  return { parts, footprint: [Math.ceil((Fx + 0.3) * 10) / 10, Math.ceil((pzF + nSteps * run + 0.2) * 10) / 10] as [number, number] };
}
