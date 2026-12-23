/**
 * Broadway, the brownstone blocks and the water's edge for the two
 * cities. Pure data in the kit contract (metres, fronts face −z).
 * Every prop is deterministic for its seed.
 */
import { box, cone, cylinder, mulberry32, sphere, steps, torus, wedge, type Part, type Prop, type Tone, soft } from '../kit';
import { PROUD, flyerCell, shopCell, type SignSpot, type SignedProp } from '../signs-atlas';
import { barXY, barYZ, downpipe, facePoint, fbox, freightDoor, louvre, meters, onFace, partyGhost, serviceDoor, wallLamp, wallWindow, type Face } from './walls';

type Rng = () => number;
const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length] as T;

/* ── Geometry helpers ─────────────────────────────────────────────── */

/**
 * A box whose front face lies on the segment p0 → p1 (in x–z), standing
 * `out` metres in front of it, `d` deep. Outward is to the right of p0 → p1
 * seen from above, so a segment running +x faces −z.
 */
function slab(p0: [number, number], p1: [number, number], y: number, h: number, out: number, d: number, tone: Tone): Part {
  const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
  const L = Math.hypot(dx, dz);
  const nx = dz / L, nz = -dx / L;
  const c = out - d / 2;
  return { shape: 'box', at: [(p0[0] + p1[0]) / 2 + nx * c, y, (p0[1] + p1[1]) / 2 + nz * c], size: [L, h, d], rot: [0, Math.atan2(-dz, dx), 0], tone };
}

const lerp2 = (a: [number, number], b: [number, number], t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

type WindowOpts = {
  trim: Tone; // sills and lintels
  wall?: Tone; // jamb reveals that make the glass read as recessed
  lintel?: 'flat' | 'keystone' | 'none';
  sash?: boolean; // double-hung meeting rail
  surround?: boolean; // full stone frame (jambs in trim)
  ac?: boolean; // a window air conditioner
  flowers?: boolean; // a window box
  mullion?: boolean; // a vertical glazing bar: two-over-two
  shade?: number; // a half-drawn cream shade covering this fraction of the glass from the top (0 = none)
  glassOut?: number; // how proud of the wall the glass stands (default 0.03), for walls with their own relief
};

/** A window on a facade: recessed glass, sill, lintel and whatever lives on it. */
function windowOn(parts: Part[], f: Face, u: number, y: number, w: number, h: number, o: WindowOpts) {
  const g = o.glassOut ?? 0.03;
  parts.push(onFace(f, u, y, w, h, g, 'glass'));
  if (o.shade) parts.push(onFace(f, u, y + h * (1 - o.shade), w - 0.04, h * o.shade, g + 0.02, 'cream'));
  if (o.wall) for (const s of [-1, 1]) parts.push(onFace(f, u + s * (w / 2 + 0.06), y, 0.12, h, 0.12, o.wall));
  if (o.surround) for (const s of [-1, 1]) parts.push(onFace(f, u + s * (w / 2 + 0.1), y, 0.2, h, g + 0.11, o.trim));
  parts.push(onFace(f, u, y - 0.13, w + 0.32, 0.13, 0.17, o.trim));
  if (o.lintel !== 'none') parts.push(onFace(f, u, y + h, w + 0.4, 0.32, 0.18, o.trim));
  if (o.lintel === 'keystone') parts.push(onFace(f, u, y + h - 0.08, 0.26, 0.48, 0.25, o.trim));
  if (o.sash) parts.push(onFace(f, u, y + h * 0.52, w, 0.07, g + 0.04, 'cream'));
  if (o.mullion) parts.push(onFace(f, u, y, 0.06, h, g + 0.04, 'cream'));
  if (o.ac) {
    parts.push(onFace(f, u + w * 0.12, y, 0.66, 0.44, 0.58, 'cream'));
    parts.push(onFace(f, u + w * 0.12, y + 0.08, 0.5, 0.26, 0.6, 'granite'));
  } else if (o.flowers) {
    windowBox(parts, f, u, y, w);
  }
}

/**
 * A window box of red geraniums on the sill at (u, y): a wooden trough, two
 * leafy mounds, red flower heads above them. `out` is how far proud of the
 * wall plane the window's reveal is (the box stands on the sill in front of it).
 */
function windowBox(parts: Part[], f: Face, u: number, y: number, w: number, out = 0) {
  parts.push(fbox(f, u, y, out + 0.15, w + 0.1, 0.24, 0.38, 'bark'));
  for (const s of [-0.25, 0.25]) {
    const [x, z] = facePoint(f, u + s * w, out + 0.2);
    parts.push(sphere(x, y + 0.14, z, 0.46, 'leafDeep', 0.75));
  }
  for (const s of [-0.34, 0, 0.3]) {
    const [x, z] = facePoint(f, u + s * w, out + 0.24);
    parts.push(sphere(x, y + 0.36, z, 0.17, 'red', 0.85));
  }
}

/* ── Water tower ──────────────────────────────────────────────────── */

/**
 * The Manhattan rooftop water tank: a cedar barrel bound with iron hoops
 * (one in four a painted steel tank), a conical cap, on four iron legs with
 * braces, a deck, a ladder and the downpipe. About 7.5 m tall.
 */
function waterTower(parts: Part[], cx: number, y0: number, cz: number, r: Rng) {
  const D = 3.1 + r() * 0.5;
  const legH = 2.3 + r() * 0.2;
  const tankH = 3.3 + r() * 0.5;
  const steel = r() < 0.25;
  const tank: Tone = steel ? 'iron' : 'bark';
  const s = D * 0.34;
  for (const [lx, lz] of [[-s, -s], [s, -s], [-s, s], [s, s]] as const) {
    parts.push(box(cx + lx, y0, cz + lz, 0.2, legH, 0.2, 'iron'));
  }
  for (const zz of [-s, s]) {
    parts.push(barXY(cz + zz, cx - s, y0 + 0.25, cx + s, y0 + legH - 0.15, 0.11, 0.11, 'iron'));
  }
  for (const xx of [-s, s]) {
    parts.push(barYZ(cx + xx, y0 + 0.25, cz - s, y0 + legH - 0.15, cz + s, 0.11, 0.11, 'iron'));
  }
  parts.push(box(cx, y0 + legH - 0.25, cz, 2 * s + 0.3, 0.25, 2 * s + 0.3, 'iron')); // ring beam
  parts.push(box(cx, y0 + legH, cz, D + 0.5, 0.18, D + 0.5, 'bark')); // deck
  parts.push(cylinder(cx, y0, cz, 0.28, legH, 'iron')); // downpipe
  const yt = y0 + legH + 0.18;
  parts.push(cylinder(cx, yt, cz, D, tankH, tank));
  // Hoops: rounded iron bands, closer together low down where the pressure is.
  const hoops = steel ? 3 : 4;
  for (let i = 0; i < hoops; i++) {
    const t = i / (hoops - 1);
    parts.push(torus(cx, yt + 0.2 + (tankH - 0.45) * (t * (0.55 + 0.45 * t)), cz, D + 0.12, 0.09, steel ? 'granite' : 'iron'));
  }
  parts.push(cylinder(cx, yt + tankH, cz, D + 0.3, 0.12, tank)); // eave
  parts.push(cone(cx, yt + tankH + 0.12, cz, D + 0.3, 1.15, tank));
  parts.push(sphere(cx, yt + tankH + 1.15, cz, 0.24, 'iron'));
  // Roof hatch, seated on the cap's slope at its downhill edge.
  const hatchR = Math.hypot(0.18, 0.22) * D + 0.3, capR = (D + 0.3) / 2;
  parts.push(box(cx + D * 0.18, yt + tankH + 0.12 + 1.15 * (1 - hatchR / capR) - 0.03, cz - D * 0.22, 0.5, 0.45, 0.45, tank));
  // Ladder up the front, clear of the deck.
  const lz = cz - D / 2 - 0.4;
  const top = legH + tankH + 0.3;
  for (const sx of [-0.22, 0.22]) parts.push(box(cx + sx, y0, lz, 0.05, top, 0.05, 'iron'));
  for (let y = 0.6; y < top - 0.1; y += 1.1) parts.push(box(cx, y0 + y, lz, 0.44, 0.06, 0.05, 'iron'));
  parts.push(box(cx, y0 + legH + 0.18, cz - D / 2 - 0.2, 0.5, 0.05, 0.45, 'iron')); // ladder landing
}

/* ── Rooftop clutter ──────────────────────────────────────────────── */

/** A rooftop condenser on its rails: a louvred box facing −z with the fan shroud on top. */
function hvac(parts: Part[], x: number, y: number, z: number, r: Rng) {
  const w = 1.3 + r() * 0.6, d = 0.9 + r() * 0.3, h = 0.8 + r() * 0.4;
  const body: Tone = pick(r, ['granite', 'cream', 'granite', 'limestone'] as const);
  for (const s of [-1, 1]) parts.push(box(x, y, z + s * (d / 2 - 0.1), w + 0.2, 0.14, 0.12, 'iron')); // rails
  parts.push(box(x, y + 0.14, z, w, h, d, body));
  parts.push(box(x, y + 0.26, z - d / 2, w - 0.24, h - 0.3, 0.06, 'iron')); // louvres
  parts.push(cylinder(x, y + 0.14 + h, z, Math.min(w, d) * 0.78, 0.16, 'iron')); // fan shroud
}

/** A stair bulkhead: a brick hut over the roof stair with its iron door facing −z and a coping. */
function bulkhead(parts: Part[], x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone, cap: Tone) {
  parts.push(box(x, y, z, w, h, d, tone));
  parts.push(box(x, y + h, z, w + 0.24, 0.16, d + 0.24, cap));
  parts.push(box(x - w * 0.18, y, z - d / 2 - 0.02, 0.9, 2.0, 0.08, 'iron')); // door
  parts.push(box(x - w * 0.18, y + 2.0, z - d / 2 - 0.08, 1.1, 0.12, 0.2, cap)); // drip hood
}

/** A TV aerial: a thin mast with stacked cross bars, the last of a rooftop age. */
function antenna(parts: Part[], x: number, y: number, z: number, h: number) {
  parts.push(box(x, y, z, 0.3, 0.1, 0.3, 'iron'));
  parts.push(cylinder(x, y, z, 0.07, h, 'iron'));
  for (let i = 0; i < 3; i++) parts.push(box(x, y + h * (0.62 + i * 0.15), z, 1.3 - i * 0.35, 0.04, 0.04, 'iron'));
}

/** A satellite dish on a post, tilted up and toward the street (−z), with its feed arm. */
function dish(parts: Part[], x: number, y: number, z: number, size: number) {
  const tilt = 1.95; // about x: the dish's face looks toward −z and ~22° up
  const hy = y + 0.8;
  parts.push(box(x, y, z + 0.15, 0.5, 0.06, 0.5, 'iron'));
  parts.push(cylinder(x, y, z + 0.15, 0.07, 0.8, 'iron'));
  parts.push({ shape: 'dome', at: [x, hy, z], size: [size, size, size], rot: [tilt, 0, 0], tone: 'cream' });
  // The face's normal is (0, −cos tilt, −sin tilt); the arm runs from the lower rim to the focus.
  const ny = -Math.cos(tilt), nz = -Math.sin(tilt);
  const fy = hy + ny * size * 0.55, fz = z + nz * size * 0.55;
  const ry0 = hy + nz * size * 0.45, rz0 = z - ny * size * 0.45;
  parts.push(barYZ(x, ry0, rz0, fy, fz, 0.04, 0.04, 'iron'));
  parts.push(box(x, fy - 0.06, fz, 0.1, 0.12, 0.12, 'iron'));
}

/** A party-wall chimney stack with a stone cap and one to three clay pots. */
function chimney(parts: Part[], x: number, y: number, z: number, h: number, r: Rng) {
  parts.push(box(x, y, z, 0.62, h, 1.0, 'brick'));
  parts.push(box(x, y + h, z, 0.8, 0.12, 1.2, 'limestone'));
  const pots = 1 + Math.floor(r() * 3);
  for (let k = 0; k < pots; k++) {
    const pz = z + (pots === 1 ? 0 : -0.3 + (0.6 * k) / (pots - 1));
    parts.push(cylinder(x, y + h + 0.12, pz, 0.2, 0.3 + r() * 0.25, 'brownstone'));
  }
}

/* ── Brownstone row ───────────────────────────────────────────────── */

/**
 * A row of attached Upper West Side townhouses facing −z: high stoops with
 * iron rails, bays, stone lintels, bracketed cornices, areaway railings and
 * water towers on one or two roofs. Each house is 6 m wide and ~16 m tall.
 */
export function brownstoneRow(opts: { seed: number; houses?: number }): Prop {
  const r = mulberry32(opts.seed);
  const n = Math.max(3, Math.min(5, Math.round(opts.houses ?? 3 + Math.floor(r() * 3))));
  const W = 6, D = 14, zf = -D / 2;
  const F: Face = { axis: 'z', plane: zf, sign: -1 };
  const parts: Part[] = [];
  const x0 = (-n * W) / 2;

  // Stoop geometry, shared by every house so the row reads as one build.
  const G = 3.0; // parlour floor
  const nSteps = 8, rise = G / (nSteps + 1), run = 0.34, landing = 1.4;
  const proj = nSteps * run + landing;
  const zs = zf - proj; // the street end of the stoop, and the areaway line

  const towers = new Set<number>([Math.floor(r() * n)]);
  if (r() < 0.6) towers.add(Math.floor(r() * n));
  const flip = r() < 0.5 ? 1 : -1;
  const q = mulberry32(opts.seed * 7919 + 41); // the sides and backs
  const ends: [number, number] = [0, 0];

  for (let i = 0; i < n; i++) {
    const cx = x0 + W * (i + 0.5);
    const tone: Tone = r() < 0.55 ? 'brownstone' : 'brick';
    const trim: Tone = tone === 'brick' ? pick(r, ['limestone', 'cream'] as const) : pick(r, ['limestone', 'limestone', 'cream'] as const);
    const corniceTone: Tone = pick(r, ['iron', 'cream', 'brownstone', 'iron'] as const);
    // Mirrored pairs, as the rows were built.
    const s = (Math.floor(i / 2) % 2 === 0 ? 1 : -1) * (i % 2 === 0 ? 1 : -1) * flip;
    const hTop = 15 + (r() - 0.5) * 0.8;
    if (i === 0) ends[0] = hTop;
    if (i === n - 1) ends[1] = hTop;
    const f3 = G + 4.0, f4 = f3 + 3.3;
    const bay = r() < 0.5;

    // Body, rusticated garden storey, water table.
    parts.push(box(cx, 0, 0, W, hTop, D, tone));
    parts.push(onFace(F, cx, 0, W, G, 0.12, 'brownstone'));
    for (const gy of [1.0, 2.0]) parts.push(onFace(F, cx, gy, W, 0.05, 0.14, 'granite'));
    parts.push(onFace(F, cx, G - 0.22, W + 0.02, 0.26, 0.2, trim));

    // Stoop: eight steps and a landing up to the parlour door.
    const xs = cx + s * (W / 2 - 1.15);
    parts.push(...steps(xs, 0, zs, 1.9, nSteps, rise, run, 'brownstone'));
    parts.push(box(xs, 0, zf - landing / 2, 1.9, G, landing, 'brownstone'));
    for (const side of [-1, 1]) {
      const xr = xs + side * 0.98;
      parts.push(box(xr, 0, zs + 0.15, 0.13, 1.1, 0.13, 'iron')); // newel
      parts.push(sphere(xr, 1.08, zs + 0.15, 0.2, 'iron'));
      parts.push(barYZ(xr, 1.05, zs + 0.15, nSteps * rise + 0.92, zs + nSteps * run, 0.06, 0.06, 'iron'));
      parts.push(box(xr, G + 0.9, zf - landing / 2, 0.06, 0.06, landing, 'iron'));
      for (let k = 2; k < nSteps; k += 3) parts.push(box(xr, (k + 1) * rise, zs + (k + 0.5) * run, 0.07, 0.95, 0.07, 'iron'));
      parts.push(box(xr, G, zf - landing / 2, 0.07, 0.9, 0.07, 'iron'));
    }

    // Parlour door: double wooden doors, glass lites, transom, carved hood on consoles.
    for (const ds of [-1, 1]) {
      parts.push(onFace(F, xs + ds * 0.85, G, 0.3, 2.95, 0.24, trim)); // pilaster
      parts.push(onFace(F, xs + ds * 0.92, G + 2.45, 0.2, 0.5, 0.4, trim)); // console
      parts.push(onFace(F, xs + ds * 0.33, G, 0.62, 2.25, 0.06, 'bark'));
      parts.push(onFace(F, xs + ds * 0.33, G + 1.25, 0.34, 0.7, 0.09, 'glass'));
    }
    parts.push(onFace(F, xs, G + 2.35, 1.35, 0.55, 0.04, 'glass')); // transom
    parts.push(onFace(F, xs, G + 2.27, 1.4, 0.08, 0.07, 'cream'));
    parts.push(onFace(F, xs, G + 2.95, 2.2, 0.42, 0.44, trim)); // hood
    parts.push(onFace(F, xs, G + 3.37, 2.4, 0.12, 0.52, trim));
    parts.push(onFace(F, xs - s * 0.72, G + 1.4, 0.14, 0.18, 0.3, 'bronze')); // house number

    // The free side of the facade: a bay, or flat windows with a barred garden storey.
    const uf = cx - s * 1.15;
    if (bay) {
      const hb = G + 3.9;
      const a: [number, number] = [uf - 1.7, zf], b: [number, number] = [uf - 1.0, zf - 1.1];
      const c: [number, number] = [uf + 1.0, zf - 1.1], d: [number, number] = [uf + 1.7, zf];
      parts.push(slab(a, b, 0, hb, 0, 0.8, tone), slab([b[0] + 0.02, b[1]], [c[0] - 0.02, c[1]], 0, hb, 0, 1.4, tone), slab(c, d, 0, hb, 0, 0.8, tone));
      parts.push(slab(a, b, 0, G, 0.08, 0.2, 'brownstone'), slab(b, c, 0, G, 0.08, 0.2, 'brownstone'), slab(c, d, 0, G, 0.08, 0.2, 'brownstone'));
      for (const [y, h] of [[0.7, 1.7], [G + 0.45, 2.6]] as const) {
        parts.push(slab(lerp2(b, c, 0.15), lerp2(b, c, 0.85), y, h, 0.12, 0.08, 'glass'));
        parts.push(slab(lerp2(b, c, 0.1), lerp2(b, c, 0.9), y - 0.13, 0.13, 0.22, 0.12, trim));
        parts.push(slab(lerp2(b, c, 0.1), lerp2(b, c, 0.9), y + h, 0.3, 0.22, 0.12, trim));
        for (const [p, q] of [[a, b], [c, d]] as const) {
          parts.push(slab(lerp2(p, q, 0.2), lerp2(p, q, 0.8), y, h, 0.12, 0.08, 'glass'));
          parts.push(slab(lerp2(p, q, 0.15), lerp2(p, q, 0.85), y - 0.13, 0.13, 0.22, 0.12, trim));
        }
      }
      // Cap and a little iron balcony for the third floor.
      parts.push(onFace(F, uf, hb, 3.7, 0.32, 1.3, trim));
      parts.push(fbox(F, uf, hb + 0.32 + 0.85, 1.15, 2.2, 0.05, 0.05, 'iron'));
      for (let k = 0; k < 3; k++) parts.push(fbox(F, uf - 1.0 + k, hb + 0.32, 1.15, 0.07, 0.88, 0.07, 'iron'));
    } else {
      for (const du of [-0.95, 0.95]) {
        windowOn(parts, F, uf + du, G + 0.5, 1.1, 2.6, { trim, lintel: 'keystone', sash: true, mullion: true, flowers: r() < 0.25, shade: r() < 0.2 ? 0.3 + r() * 0.3 : 0 });
        parts.push(onFace(F, uf + du, 0.8, 0.9, 1.4, 0.15, 'glass')); // garden window
        parts.push(onFace(F, uf + du, 0.67, 1.1, 0.13, 0.2, trim));
        for (const bx of [-0.25, 0, 0.25]) parts.push(onFace(F, uf + du + bx, 0.8, 0.06, 1.4, 0.22, 'iron'));
      }
    }

    // Third and fourth floors: three windows each.
    for (const [y, h] of [[f3 + 0.5, 2.1], [f4 + 0.5, 1.8]] as const) {
      for (const du of [-1.9, 0, 1.9]) {
        const u = cx + du;
        const ac = r() < 0.16;
        windowOn(parts, F, u, y, 1.05, h, { trim, lintel: y < f4 ? 'keystone' : 'flat', sash: true, mullion: y < f4, ac, flowers: !ac && r() < 0.12, shade: r() < 0.22 ? 0.25 + r() * 0.35 : 0 });
      }
    }

    // Frieze with attic windows, bracketed cornice under the corona.
    const attic = r() < 0.6;
    if (attic) for (const du of [-1.9, 0, 1.9]) parts.push(onFace(F, cx + du, hTop - 1.05, 0.75, 0.42, 0.06, 'glass'));
    parts.push(onFace(F, cx, hTop - 1.3, W, 0.15, 0.16, corniceTone));
    for (let k = 0; k < 7; k++) parts.push(onFace(F, cx - 2.7 + k * 0.9, hTop - 0.85, 0.2, 0.75, 0.58, corniceTone));
    parts.push(onFace(F, cx, hTop - 0.3, W, 0.08, 0.3, corniceTone)); // bed moulding
    parts.push(onFace(F, cx, hTop - 0.12, W, 0.36, 0.72, corniceTone)); // corona
    parts.push(onFace(F, cx, hTop + 0.24, W, 0.14, 0.82, corniceTone)); // cap

    // The garden side, plain brick work: sashes on stone sills, a downpipe, and as the owners built them
    // a two-storey tea porch, a kitchen extension or an iron stair down from the parlour floor.
    const K: Face = { axis: 'z', plane: D / 2, sign: 1 };
    parts.push(onFace(K, cx, 0, W - 0.1, 0.6, 0.1, 'granite'), onFace(K, cx, hTop - 0.36, W, 0.36, 0.24, tone), onFace(K, cx, hTop, W, 0.14, 0.34, 'granite'));
    for (const y of [f3 + 0.5, f4 + 0.5]) {
      // Three sashes between brick piers, on one sill and under one head.
      parts.push(onFace(K, cx, y, 4.9, 1.8, 0.03, 'glass'), onFace(K, cx, y + 0.86, 4.9, 0.1, 0.09, i % 2 ? 'cream' : 'iron'), onFace(K, cx, y - 0.16, 5.3, 0.16, 0.26, trim), onFace(K, cx, y + 1.8, 5.2, 0.24, 0.2, trim));
      for (const du of [-0.95, 0.95]) parts.push(onFace(K, cx + du, y, 0.85, 1.8, 0.15, tone));
      if (q() < 0.3) parts.push(onFace(K, cx + 1.9, y + 0.02, 0.66, 0.46, 0.4, 'cream'), onFace(K, cx + 1.9, y + 0.12, 0.5, 0.24, 0.42, 'granite'));
    }
    if (i % 2 === 0) parts.push(...downpipe(K, cx + W / 2 - 0.35, 0.1, hTop - 0.5));
    const rear = Math.floor(q() * 3), kz = D / 2;
    if (rear === 0) {
      // Tea porch: two glazed wooden storeys on posts across two bays.
      const px = cx - s * 0.9, porch: Tone = pick(q, ['cream', 'copper', 'bark'] as const);
      parts.push(box(px, 0, kz + 1, 3.6, G - 0.4, 1.9, 'brownstone'), box(px, G - 0.4, kz + 1, 3.9, 0.3, 2.2, porch), box(px, G - 0.1, kz + 1, 3.6, 0.95, 2.0, porch), box(px, G + 0.85, kz + 1, 3.5, 1.9, 1.9, 'glass'), box(px, G + 2.75, kz + 1, 4.0, 0.3, 2.3, porch));
      for (const e of [-1.7, -0.6, 0.6, 1.7]) parts.push(box(px + e, G + 0.85, kz + 1.88, 0.18, 1.9, 0.18, porch));
      for (const e of [-1.7, 1.7]) parts.push(box(px + e, G + 0.85, kz + 0.9, 0.2, 1.9, 0.18, porch));
      parts.push(...serviceDoor({ ...K, plane: kz + 1.95 }, px, 1.0, 2.1, 'bark', 'granite'), ...wallWindow(K, cx + s * 2.0, G + 0.6, 1.05, 2.0, { trim }));
    } else if (rear === 1) {
      // Kitchen extension: one brick storey and a half with a deck on it.
      const px = cx + s * 1.0;
      parts.push(box(px, 0, kz + 1.4, 3.6, G + 0.2, 2.8, 'brick'), box(px, G + 0.2, kz + 1.4, 3.84, 0.2, 3.04, 'granite'), box(px, G + 1.3, kz + 2.8, 3.6, 0.09, 0.09, 'iron'));
      for (const e of [-1.76, 1.76]) parts.push(box(px + e, G + 0.4, kz + 2.8, 0.1, 0.95, 0.1, 'iron'));
      parts.push(...wallWindow({ ...K, plane: kz + 2.8 }, px - 0.8, 0.95, 1.2, 1.5, { trim }), ...serviceDoor({ ...K, plane: kz + 2.8 }, px + 0.9, 0.95, 2.1, 'copper', 'granite'));
      for (const du of [-1.2, 1.2]) parts.push(...wallWindow(K, cx + du, G + 0.75, 1.15, 2.2, { trim }));
    } else {
      // Tall parlour windows over the garden ones, an iron stair to the yard.
      for (const du of [-1.9, 0]) parts.push(...wallWindow(K, cx + s * du, G + 0.5, 1.1, 2.4, { trim }), ...wallWindow(K, cx + s * du, 0.95, 1.1, 1.4, { trim }));
      const pd = cx + s * 1.9;
      parts.push(...serviceDoor(K, pd, 1.0, 2.5, 'bark', trim, G - 0.1), fbox(K, pd, G - 0.24, 0.7, 1.7, 0.14, 1.4, 'iron'), fbox(K, pd, G + 0.75, 1.36, 1.7, 0.09, 0.09, 'iron'), barYZ(pd, G - 0.12, kz + 1.4, 0.05, kz + 3.9, 0.9, 0.16, 'iron'));
      for (const e of [-0.8, 0.8]) parts.push(fbox(K, pd + e, 0, 1.32, 0.1, G + 0.8, 0.1, 'iron'));
    }
    parts.push(box(cx + W / 2 - 0.03, 0, kz + 2.1, 0.14, 1.7, 4.1, 'bark')); // the garden fence

    // Roof clutter: chimneys on the party walls, stair bulkhead, vent, and whatever the owners added.
    const chSide = r() < 0.5 ? -1 : 1;
    chimney(parts, cx + chSide * (W / 2 - 0.4), hTop, 1 + r() * 4, 1.3 + r() * 0.7, r);
    if (r() < 0.45) chimney(parts, cx - chSide * (W / 2 - 0.4), hTop, -1.8 + r() * 1.4, 1.1 + r() * 0.6, r); // forward of any tank deck
    if (!towers.has(i)) bulkhead(parts, cx - s * 0.8, hTop, 3.5, 2.0, 2.3, 2.4, 'brick', 'iron');
    parts.push(cylinder(cx + s * 1.5, hTop, -2.5, 0.16, 0.9, 'iron'));
    parts.push(cone(cx + s * 1.5, hTop + 0.9, -2.5, 0.3, 0.16, 'iron')); // vent cap
    if (towers.has(i)) waterTower(parts, cx + (r() - 0.5) * 1.2, hTop, 2.5 + r() * 1.5, r);
    if (r() < 0.4) hvac(parts, cx - s * 1.2, hTop, -4.4, r);
    if (r() < 0.45) {
      // A skylight hatch: a curb with a glazed lean-to lid.
      parts.push(box(cx + s * 0.4, hTop, -0.6, 1.3, 0.35, 1.1, 'iron'));
      parts.push(wedge(cx + s * 0.4, hTop + 0.35, -0.6, 1.2, 0.35, 1.0, 'glass'));
    }
    if (r() < 0.3) antenna(parts, cx + s * 2.1, hTop, -5.2, 2.4 + r() * 1.2);
    if (r() < 0.25) dish(parts, cx - s * 2.2, hTop, -2.9, 0.75);

    // Areaway: iron railing at the sidewalk, a gate, bins, a pot.
    const ua = cx - s * W / 2, ub = xs - s * 1.08;
    const lo = Math.min(ua, ub), hi = Math.max(ua, ub), L = hi - lo;
    parts.push(box((lo + hi) / 2, 0, (zs + zf) / 2, L, 0.04, zf - zs, 'paving'));
    parts.push(box((lo + hi) / 2, 0.95, zs, L, 0.06, 0.06, 'iron'));
    const pickets = Math.floor(L / 0.6);
    const gateU = (lo + hi) / 2 + s * 0.4;
    for (let k = 1; k < pickets; k++) {
      const u = lo + (k * L) / pickets;
      if (Math.abs(u - gateU) < 0.4) continue;
      parts.push(box(u, 0, zs, 0.06, 1.1, 0.06, 'iron'));
    }
    for (const gu of [gateU - 0.45, gateU + 0.45]) {
      parts.push(box(gu, 0, zs, 0.09, 1.25, 0.09, 'iron'));
      parts.push(sphere(gu, 1.22, zs, 0.15, 'iron'));
    }
    const binU = ua + s * 0.55;
    parts.push(cylinder(binU, 0, zf - 2.0, 0.58, 0.9, 'granite'), cylinder(binU, 0.9, zf - 2.0, 0.62, 0.06, 'iron'));
    parts.push(cylinder(binU + s * 0.7, 0, zf - 2.1, 0.58, 0.9, 'iron'));
    if (r() < 0.6) {
      parts.push(cylinder(binU + s * 1.6, 0, zf - 1.75, 0.5, 0.45, 'bark'));
      parts.push(sphere(binU + s * 1.6, 0.35, zf - 1.75, 0.8, 'leafDeep', 0.9));
    }
  }

  // The row's two end walls: a chimney breast, the stair's and the parlours' side windows, stone courses
  // carried round, and on one of them the roofline of the house that used to lean there.
  const ghostEnd = q() < 0.5 ? -1 : 1;
  for (const e of [-1, 1] as const) {
    const E: Face = { axis: 'x', plane: -e * x0, sign: e };
    const h = ends[e < 0 ? 0 : 1]!, trim: Tone = q() < 0.7 ? 'limestone' : 'cream';
    parts.push(onFace(E, 0, 0, D - 0.1, 0.9, 0.06, 'brownstone'), onFace(E, 0, G - 0.2, D - 0.12, 0.24, 0.16, trim), onFace(E, 0, G + 3.75, D - 0.14, 0.2, 0.16, trim), onFace(E, 0, h - 0.5, D - 0.1, 0.5, 0.18, 'granite'));
    if (e !== ghostEnd) parts.push(onFace(E, 0.4, 0, 1.7, h - 0.5, 0.15, 'brick'), onFace(E, 0.4, G + 4.2, 1.3, 0.5, 0.21, trim)); // the flues, banded
    for (const [u, w] of [[-4.6, 1.2], [-2.0, 1.2], [4.4, 1.5]] as const) {
      const low = e !== ghostEnd || Math.abs(u) > 4;
      if (low) parts.push(...wallWindow(E, u, G + 0.7, w, 2.1, { trim }));
      if (u < -4) parts.push(...wallWindow(E, u, 1.2, w, 1.1, { trim, extra: 'bars', rail: false }));
      parts.push(...wallWindow(E, u, G + 4.5, w, 1.8, { trim }), ...wallWindow(E, u, G + 7.8, w, 1.6, { trim }));
    }
    if (e === ghostEnd) parts.push(...partyGhost(E, 0.4, 6.4, G + 0.4, 2.7, 'brownstone'));
    else parts.push(...serviceDoor(E, 3.1, 0.95, 2.1, 'iron', trim), ...wallLamp(E, 4.1, 2.2));
  }

  // Return railings at the two ends of the row, back to the facade.
  for (const ex of [x0 + 0.05, -x0 - 0.05]) {
    parts.push(box(ex, 0.95, (zs + zf) / 2, 0.06, 0.06, zf - zs, 'iron'));
    for (let k = 1; k < 6; k++) parts.push(box(ex, 0, zs + (k * (zf - zs)) / 6, 0.06, 1.1, 0.06, 'iron'));
  }

  return { name: 'brownstone-row', parts, footprint: [(n * W) / 2 + 0.2, -zs + 0.3] };
}

/* ── Pre-war apartment ────────────────────────────────────────────── */

/** The painted panel on a pre-war apartment's party wall (u along the wall, y its foot, w × h metres). */
export const GHOST_PANEL = { u: 0, y: 18, w: 13, h: 6 } as const;

/**
 * A 12-storey pre-war apartment house on a Broadway corner: two rusticated
 * limestone storeys with shops and a canopied lobby, eight brick storeys over
 * string courses and quoins, a deep bracketed cornice, a set-back penthouse
 * with its terrace, fire escapes zig-zagging down the side street, and a
 * roof of bulkhead, condensers, a boiler flue and (usually) a water tower.
 * Front faces −z; the side street is the −x face.
 *
 * The brick storeys are built as a grid of piers and spandrels standing
 * `G` proud of the body over one sheet of glass and one set of sash bars,
 * so every window reads as a recessed opening with a two-over-two sash
 * for a fraction of the parts per-window reveals would cost.
 *
 * Its signs (signs.ts): a fake-script board over each shop, a faded ghost
 * sign on the blank party wall,. A few
 * windows on the lower brick storeys keep red geraniums in a window box.
 */
export function prewarApartment(opts: { seed: number }): SignedProp {
  const r = mulberry32(opts.seed);
  const parts: Part[] = [];
  const signs: SignSpot[] = [];
  const W = 30, D = 22, hx = W / 2, hz = D / 2;
  const yB = 8, sh = 3, nUp = 8, yM = yB + nUp * sh; // 32
  const G = 0.3; // depth of the window reveals in the brick storeys
  const body: Tone = pick(mulberry32(opts.seed * 7919 + 67), ['brick', 'brownstone', 'brick', 'granite'] as const);
  const BASE = 0.45; // the limestone base stands this proud of the brick body
  const F: Face = { axis: 'z', plane: -hz, sign: -1 };
  const S: Face = { axis: 'x', plane: -hx, sign: -1 };
  const FB: Face = { axis: 'z', plane: -hz - BASE, sign: -1 };
  const SB: Face = { axis: 'x', plane: -hx - BASE, sign: -1 };
  const P: Face = { axis: 'x', plane: hx, sign: 1 }; // party wall

  /** A band wrapping the street corner, on faces `off` proud of the body: front and side, mitred at the corner. */
  const course = (y: number, h: number, p: number, tone: Tone, off = 0) => {
    parts.push(onFace({ axis: 'z', plane: -hz - off, sign: -1 }, -(p + off) / 2, y, W + p + off, h, p, tone));
    parts.push(onFace({ axis: 'x', plane: -hx - off, sign: -1 }, -(p + off) / 2, y, D + p + off, h, p, tone));
  };

  // The stone base dresses the two streets and returns a little way round each far corner; the rest is brick.
  parts.push(box(0, 0, 0, W, yM, D, body));
  parts.push(box(-BASE / 2 + 0.05, 0, -hz + 0.6, W + BASE + 0.1, yB, 2.1, 'limestone'), box(-hx + 0.6, 0, -BASE / 2 + 0.05, 2.1, yB, D + BASE + 0.1, 'limestone'));
  course(0, 0.6, 0.12, 'granite', BASE);
  // Banded rustication on the second storey: stone courses with shadowed joints between.
  for (let k = 0; k < 5; k++) course(4.7 + k * 0.66, 0.58, 0.08, 'limestone', BASE);
  course(yB, 0.45, BASE + 0.18, 'limestone');
  course(yB + sh, 0.2, G + 0.14, 'limestone');
  course(yM - sh - 0.1, 0.3, G + 0.16, 'limestone');

  // Quoins: alternating long and short blocks up both front corners, proud of the piers.
  const qo = G + 0.12;
  for (let k = 0; k < 15; k++) {
    const y = yB + 0.6 + k * 1.5;
    if (y + 0.7 > yM - 1.2) break;
    const long = k % 2 === 0;
    const lx = long ? 0.95 : 0.55, lz = long ? 0.55 : 0.95;
    parts.push(box(-hx + (lx - qo) / 2, y, -hz + (lz - qo) / 2, lx + qo, 0.7, lz + qo, 'limestone'));
    parts.push(box(hx - lx / 2 + 0.04, y, -hz - (qo - 0.04) / 2, lx + 0.08, 0.7, qo + 0.04, 'limestone'));
  }

  // The back, on its yard: a sash to every room between brick piers, stone sills run through, and below them
  // the yard's own doors, barred windows and boiler intake.
  const B: Face = { axis: 'z', plane: hz, sign: 1 };
  const backCols = [-12.6, -9.8, -6.2, -3.4, 0, 3.4, 6.2, 9.8, 12.6];
  parts.push(onFace(B, 0, yB + 0.8, W - 3, (nUp - 1) * sh + 1.8, 0.03, 'glass'));
  for (let k = 0; k < nUp; k++) {
    const y = yB + k * sh + 0.85;
    parts.push(onFace(B, 0, y + 0.8, W - 3.2, 0.12, 0.09, 'cream'));
    parts.push(onFace(B, 0, y - 0.2, W - 2.4, 0.2, 0.36, 'limestone'));
    if (k < nUp - 1) parts.push(onFace(B, 0, y + 1.7, W - 2.6, sh - 1.9, 0.2, body));
  }
  const edges = [-15, ...backCols.flatMap((u) => [u - 0.6, u + 0.6]), 15];
  for (let i = 0; i < edges.length; i += 2) parts.push(onFace(B, (edges[i]! + edges[i + 1]!) / 2, yB, edges[i + 1]! - edges[i]!, yM - yB - 0.3, 0.26, body));
  parts.push(onFace(B, 0, yM - 0.5, W - 0.1, 0.5, 0.4, 'limestone'), onFace(B, 0.9, yB - 0.3, W - 2.2, 0.3, 0.3, 'limestone'), onFace(B, 0.9, 0, W - 2.2, 0.9, 0.05, 'granite'));
  for (const u of [-9.8, -6.2, -3.4, 0, 3.4, 6.2, 9.8]) parts.push(...wallWindow(B, u, 5.1, 1.3, 1.8, { trim: 'limestone' }));
  for (const u of [-9.8, 6.2, 9.8]) parts.push(...wallWindow(B, u, 1.6, 1.4, 1.5, { trim: 'limestone', extra: 'bars', rail: false }));
  parts.push(...freightDoor(B, -5.6, 2.8, 3, 'limestone'), ...serviceDoor(B, 0, 1.1, 2.4, 'iron', 'limestone'), ...wallLamp(B, 1.4, 2.6), ...louvre(B, 3.2, 1.5, 1.8, 1.6), ...downpipe(B, 13.6, 0.1, yM - 0.7));

  // The party wall: bathroom windows in two slots of darker brick either side of the painted sign, a few more
  // above and below it, the flues' breast, and at its foot a side door, barred windows and the old neighbour's roofline.
  const slot: Tone = body === 'brownstone' ? 'brick' : 'brownstone';
  for (const u of [-8.6, 8.6]) {
    parts.push(onFace(P, u, yB + 0.4, 1.9, yM - yB - 1.5, 0.06, slot));
    for (let k = 0; k < nUp; k++) parts.push(onFace(P, u, yB + k * sh + 0.95, 1.1, 1.5, 0.1, 'glass'), onFace(P, u, yB + k * sh + 0.77, 1.5, 0.18, 0.22, 'limestone'));
  }
  for (const u of [-8.6, 4.6, 8.6]) parts.push(...wallWindow(P, u, 5.2, 1.6, 1.7, { trim: 'limestone', rail: false, head: 'none' }));
  for (const k of [0, 1, 6, 7]) for (const u of [-3, 3]) parts.push(...wallWindow(P, u, yB + k * sh + 0.95, 1.1, 1.5, { trim: 'limestone', rail: false, head: 'none' }));
  parts.push(onFace(P, 0.9, yB - 0.3, D - 2.2, 0.3, 0.24, 'limestone'), onFace(P, 0.9, 0, D - 2.2, 0.9, 0.05, 'granite'), onFace(P, 0, yM - 0.5, D - 0.1, 0.5, 0.3, 'limestone'));
  parts.push(...serviceDoor(P, 7.2, 1.1, 2.4, 'iron', 'limestone'), ...wallLamp(P, 8.6, 2.6), ...downpipe(P, 10.3, 0.1, yM - 0.7));
  for (const u of [-6, 4.4]) parts.push(...wallWindow(P, u, 1.7, 1.4, 1.5, { trim: 'limestone', extra: 'bars', rail: false }));
  parts.push(...partyGhost(P, -0.8, 6.4, 3.9, 2.4, slot));

  // Ground storey: four shops either side of the lobby portal, under awnings of their own colours.
  const shopBays = [-11.5, -5.5, 5.5, 11.5];
  for (const u of [-14.55, -8.5, -2.5, 2.5, 8.5, 14.55]) {
    const pw = u === -14.55 || u === 14.55 ? 0.9 : 0.6;
    parts.push(onFace(FB, u + (u > 14 ? 0.04 : 0), 0, pw, 4.6, 0.25, 'limestone'));
    for (const by of [1.2, 2.5]) parts.push(onFace(FB, u, by, pw + 0.06, 0.08, 0.27, 'granite')); // rusticated joints
  }
  let redUsed = false;
  const boards: Tone[] = ['iron', 'columbia', 'leafDeep', 'bronze', 'brick'];
  for (const [i, xc] of shopBays.entries()) {
    const ds = i % 2 === 0 ? 1 : -1;
    const xd = xc + ds * 1.9, xw = xc - ds * 0.6, ww = 3.9;
    parts.push(onFace(FB, xw, 0, ww, 0.6, 0.1, 'granite'));
    parts.push(onFace(FB, xw, 0.6, ww, 2.4, 0.03, 'glass'));
    parts.push(onFace(FB, xw, 0.6, 0.07, 2.4, 0.07, 'cream'));
    parts.push(onFace(FB, xd, 0, 1.15, 2.95, 0.04, 'iron'));
    parts.push(onFace(FB, xd, 0.1, 0.9, 2.7, 0.07, 'glass'));
    parts.push(onFace(FB, xc, 3.06, 5.4, 0.36, 0.03, 'glass')); // transom
    parts.push(onFace(FB, xc, 3.42, 5.5, 0.32, 0.3, 'iron')); // shutter box
    parts.push(onFace(FB, xc, 3.78, 5.4, 0.72, 0.13, 'cream')); // sign band
    parts.push(onFace(FB, xc, 3.88, 4.6, 0.52, 0.17, pick(r, boards))); // the shop's board
    signs.push({ cell: shopCell(opts.seed * 3 + i), at: [xc, 4.14, FB.plane - 0.17 - PROUD], size: [4.3, 0.42], facing: '-z' });
    let at: Tone = pick(r, ['columbia', 'leafDeep', 'cream', 'iron', 'columbia', 'leafDeep'] as const);
    if (!redUsed && r() < 0.2) { at = 'red'; redUsed = true; }
    const zw = FB.plane;
    parts.push(barYZ(xc, 3.42, zw, 2.85, zw - 1.5, 5.3, 0.05, at));
    parts.push(box(xc, 2.55, zw - 1.52, 5.3, 0.32, 0.04, at));
    for (const s of [-1, 1]) parts.push(wedge(xc + s * 2.63, 2.85, zw - 0.75, 0.04, 0.57, 1.5, at)); // cheeks
  }
  // The corner shop wraps round into the side street.
  parts.push(onFace(SB, -8.2, 0, 4.4, 0.6, 0.1, 'granite'));
  parts.push(onFace(SB, -8.2, 0.6, 4.4, 2.4, 0.03, 'glass'));
  parts.push(onFace(SB, -8.2, 3.06, 4.6, 0.36, 0.03, 'glass'));
  parts.push(onFace(SB, -8.2, 3.78, 5.2, 0.72, 0.13, 'cream'));
  parts.push(onFace(SB, -8.2, 3.88, 4.4, 0.52, 0.17, pick(r, boards)));
  signs.push({ cell: shopCell(opts.seed * 3 + 4), at: [SB.plane - 0.17 - PROUD, 4.14, -8.2], size: [4.1, 0.42], facing: '-x' });
  parts.push(onFace(SB, -5.6, 0, 0.6, 4.6, 0.25, 'limestone'));
  // Side street: service door, barred windows, the standpipe.
  parts.push(onFace(SB, 0.5, 0, 1.3, 2.6, 0.08, 'iron'));
  parts.push(onFace(SB, 0.5, 2.6, 1.6, 0.25, 0.18, 'limestone'));
  for (const u of [4.5, 8.0]) {
    parts.push(onFace(SB, u, 1.6, 1.2, 1.4, 0.03, 'glass'));
    for (const bu of [-0.4, 0, 0.4]) parts.push(onFace(SB, u + bu, 1.6, 0.04, 1.4, 0.12, 'iron'));
  }
  for (const du of [-0.2, 0.2]) {
    const [x, z] = facePoint(SB, -2.0 + du, 0.12);
    parts.push(cylinder(x, 0.65, z, 0.16, 0.18, 'bronze'));
  }

  // Lobby: rusticated limestone portal, bronze doors, lanterns, and a canopy to the kerb.
  for (const pu of [-1.7, 1.7]) {
    parts.push(onFace(FB, pu, 0, 0.4, 4.9, 0.42, 'limestone'));
    for (const by of [0.7, 1.8, 2.9, 4.0]) parts.push(onFace(FB, pu, by, 0.52, 0.55, 0.5, 'limestone'));
  }
  parts.push(onFace(FB, 0, 4.9, 3.8, 0.7, 0.52, 'limestone'));
  parts.push(onFace(FB, 0, 5.6, 1.4, 0.55, 0.3, 'limestone')); // cartouche
  for (const du of [-0.55, 0.55]) {
    parts.push(onFace(FB, du, 0.2, 1.0, 2.9, 0.05, 'bronze'));
    parts.push(onFace(FB, du, 0.45, 0.7, 2.3, 0.08, 'glass'));
  }
  parts.push(onFace(FB, 0, 3.2, 2.3, 1.4, 0.04, 'glass'));
  parts.push(onFace(FB, 0, 3.12, 2.4, 0.1, 0.08, 'bronze'));
  for (const lu of [-1.7, 1.7]) {
    const [x, z] = facePoint(FB, lu, 0.75);
    parts.push(box(x, 2.6, z, 0.28, 0.5, 0.28, 'cream'), cone(x, 3.1, z, 0.42, 0.28, 'iron'));
  }
  parts.push(box(0, 0, FB.plane - 0.35, 3.6, 0.15, 0.7, 'granite'));
  const canopyZ = FB.plane - 1.85;
  parts.push(box(0, 3.15, canopyZ, 2.7, 0.35, 3.7, 'columbia'));
  parts.push(box(0, 3.5, canopyZ, 2.5, 0.06, 3.5, 'iron'));
  for (const px of [-1.25, 1.25]) parts.push(cylinder(px, 0, FB.plane - 3.55, 0.07, 3.15, 'bronze'));

  // Second storey windows, framed in stone, standing clear of the rustication.
  const frontCols = Array.from({ length: 11 }, (_, k) => -13.5 + k * 2.7);
  const sideCols = Array.from({ length: 7 }, (_, k) => -8.1 + k * 2.7);
  const base2: WindowOpts = { trim: 'limestone', lintel: 'flat', surround: true, glassOut: 0.1, sash: true };
  for (const u of frontCols) if (Math.abs(u) > 1) windowOn(parts, FB, u, 5.15, 1.2, 2.0, base2);
  for (const u of sideCols) windowOn(parts, SB, u, 5.15, 1.2, 2.0, base2);

  // Eight brick storeys: piers and spandrels over glass and sash bars.
  const ww = 1.15, wh = 1.75;
  const rows = Array.from({ length: nUp }, (_, k) => yB + k * sh + 0.85);
  const yG0 = yB + 0.45, yG1 = yM - 0.22;
  const yW0 = rows[0]!, yW1 = rows[nUp - 1]! + wh;
  const grid = (f: Face, cols: number[], a: number, b: number) => {
    const len = b - a, mid = (a + b) / 2;
    parts.push(onFace(f, mid, yW0, len, yW1 - yW0, 0.03, 'glass'));
    for (const u of cols) parts.push(onFace(f, u, yW0, 0.07, yW1 - yW0, 0.08, 'cream')); // mullions
    for (const y of rows) {
      parts.push(onFace(f, mid, y + wh * 0.5 - 0.04, len, 0.08, 0.08, 'cream')); // meeting rails
    }
    const xs = [a, ...cols.flatMap((u) => [u - ww / 2, u + ww / 2]), b];
    for (let i = 0; i < xs.length; i += 2) parts.push(onFace(f, (xs[i]! + xs[i + 1]!) / 2, yG0, xs[i + 1]! - xs[i]!, yG1 - yG0, G, body));
    const ys = [yG0, ...rows.flatMap((y) => [y - 0.01, y + wh]), yG1];
    for (let i = 0; i < ys.length; i += 2) parts.push(onFace(f, mid, ys[i]!, len, ys[i + 1]! - ys[i]!, G, body));
  };
  grid(F, frontCols, -hx - G, hx + 0.06);
  grid(S, sideCols, -hz - G, hz + 0.06);

  // What lives on the windows: projecting sills and lintels, a few air conditioners, drawn shades.
  let acLeft = 12, shadeLeft = 10; // capped so the part budget holds for every seed
  const bare: [number, number][] = []; // front windows low enough to see from the street, with nothing on them
  for (const [k, y] of rows.entries()) {
    // On the side street, behind the fire escapes, one sill and one lintel run the length of the storey.
    parts.push(onFace(S, 0, y - 0.12, D - 2.6, 0.12, G + 0.14, 'limestone'), onFace(S, 0, y + wh, D - 2.6, 0.28, G + 0.1, 'limestone'));
    for (const [f, cols] of [[F, frontCols], [S, sideCols]] as const) {
      for (const u of cols) {
        if (f === F) parts.push(onFace(f, u, y - 0.12, ww + 0.3, 0.12, G + 0.14, 'limestone'), onFace(f, u, y + wh, ww + 0.36, 0.28, G + 0.1, 'limestone'));
        if (k === 0) parts.push(onFace(f, u, y + wh - 0.08, 0.26, 0.48, G + 0.17, 'limestone'));
        if (r() < 0.12 && acLeft-- > 0) {
          parts.push(onFace(f, u + ww * 0.12, y + 0.02, 0.66, 0.44, G + 0.4, 'cream'));
          parts.push(onFace(f, u + ww * 0.12, y + 0.1, 0.5, 0.26, G + 0.42, 'granite'));
        } else if (r() < 0.14 && shadeLeft-- > 0) {
          const fr = 0.3 + r() * 0.4;
          parts.push(onFace(f, u, y + wh * (1 - fr), ww, wh * fr, 0.06, 'cream'));
        } else if (f === F && k < 4) bare.push([u, y]);
      }
    }
  }

  // Red geraniums in three of them (their own random stream, so the rest of the building is as it was).
  const rg = mulberry32(opts.seed * 31 + 7);
  for (let i = 0; i < 3 && bare.length; i++) {
    const [u, y] = bare.splice(Math.floor(rg() * bare.length), 1)[0]!;
    windowBox(parts, F, u, y, ww, G);
  }

  // Main cornice: architrave, frieze, modillions, dentil course, corona, cap, parapet.
  course(yM - 1.0, 0.2, G + 0.2, 'limestone');
  for (let x = -14.25; x <= 14.26; x += 1.5) parts.push(onFace(F, x, yM - 0.8, 0.24, 0.8, 1.0, 'limestone'));
  for (let z = -10.4; z <= 10.41; z += 1.6) parts.push(onFace(S, z, yM - 0.8, 0.24, 0.8, 1.0, 'limestone'));
  course(yM - 0.22, 0.2, 0.62, 'limestone');
  course(yM - 0.02, 0.45, 1.08, 'limestone');
  course(yM + 0.43, 0.18, 1.18, 'limestone');
  course(yM + 0.61, 0.75, 0.32, body);
  course(yM + 1.36, 0.1, 0.4, 'limestone');

  // Terrace railing on the parapet.
  const ry = yM + 1.46;
  parts.push(fbox(F, -0.15, ry + 0.9, 0.16, W - 0.3, 0.05, 0.05, 'iron'));
  parts.push(fbox(S, -0.15, ry + 0.9, 0.16, D - 0.3, 0.05, 0.05, 'iron'));
  for (let x = -14.8; x <= 14.81; x += 3.7) parts.push(fbox(F, x, ry, 0.16, 0.05, 0.92, 0.05, 'iron'));
  for (let z = -8.4; z <= 10.81; z += 3.2) parts.push(fbox(S, z, ry, 0.16, 0.05, 0.92, 0.05, 'iron'));

  // Penthouse, set back 3 m from both streets, with a parapet and coping of its own.
  const px0 = -hx + 3, pz0 = -hz + 3, yP = yM + 6;
  const PF: Face = { axis: 'z', plane: pz0, sign: -1 };
  const PS: Face = { axis: 'x', plane: px0, sign: -1 };
  parts.push(box((px0 + hx) / 2, yM, (pz0 + hz) / 2, hx - px0, 6, hz - pz0, body));
  // Tall steel-framed terrace doors, one per bay.
  for (let x = px0 + 1.5; x < hx - 0.8; x += 2.75) windowOn(parts, PF, x, yM + 0.15, 1.3, 3.6, { trim: 'cream', lintel: 'flat', sash: true });
  for (let z = pz0 + 1.6; z < hz - 0.8; z += 2.8) windowOn(parts, PS, z, yM + 0.15, 1.3, 3.6, { trim: 'cream', lintel: 'flat', sash: true });
  parts.push(onFace(PF, (px0 + hx) / 2 - 0.2, yP - 0.35, hx - px0 + 0.4, 0.35, 0.4, 'limestone'));
  parts.push(onFace(PS, (pz0 + hz) / 2 - 0.2, yP - 0.35, hz - pz0 + 0.4, 0.35, 0.4, 'limestone'));
  parts.push(fbox(PF, (px0 + hx) / 2, yP, -0.12, hx - px0, 0.8, 0.3, body));
  parts.push(fbox(PS, (pz0 + hz) / 2, yP, -0.12, hz - pz0, 0.8, 0.3, body));
  parts.push(fbox(PF, (px0 + hx) / 2 - 0.05, yP + 0.8, -0.1, hx - px0 + 0.1, 0.12, 0.44, 'limestone'));
  parts.push(fbox(PS, (pz0 + hz) / 2 - 0.05, yP + 0.8, -0.1, hz - pz0 + 0.1, 0.12, 0.44, 'limestone'));
  // Terrace life: planters, a table under a cream umbrella.
  for (const [tx, tz] of [[-13.6, -6], [-13.6, 4], [-6, -9.6], [6, -9.6]] as const) {
    parts.push(box(tx, yM + 0.6, tz, 0.9, 0.55, 0.9, 'bark'));
    parts.push(sphere(tx, yM + 1.0, tz, 1.1, r() < 0.5 ? 'leaf' : 'leafDeep', 0.9));
  }
  parts.push(cylinder(9.5, yM + 0.6, -9.7, 0.8, 0.72, 'iron'));
  parts.push(cylinder(9.5, yM + 0.6, -9.7, 0.06, 2.3, 'iron'));
  parts.push(cone(9.5, yM + 2.5, -9.7, 2.2, 0.55, 'cream'));

  // Its back and party wall: windows, and the parapet's coping carried round.
  for (const x of [-9.5, -5.5, 0, 5.5, 9.5]) parts.push(...wallWindow(B, x, yM + 1.4, 1.5, 2.2, { trim: 'limestone' }));
  for (const z of [-5, 0, 5]) parts.push(...wallWindow(P, z, yM + 1.4, 1.5, 2.2, { trim: 'limestone' }));
  parts.push(onFace(B, (px0 + hx) / 2, yP - 0.5, hx - px0, 0.5, 0.24, 'limestone'), onFace(P, (pz0 + hz) / 2, yP - 0.5, hz - pz0, 0.5, 0.24, 'limestone'));

  // Roof: elevator bulkhead, boiler flue, condensers, vents, and on most buildings the water tower.
  bulkhead(parts, -4, yP, 5, 4.2, 3.0, 4.0, body, 'limestone');
  parts.push(box(-4 + 1.2, yP + 1.6, 5 - 2.02, 1.0, 0.7, 0.06, 'iron')); // machine-room louvre
  parts.push(box(14.2, yP, 10.2, 1.3, 4.2, 1.3, body));
  parts.push(box(14.2, yP + 3.7, 10.2, 1.45, 0.14, 1.45, 'limestone'));
  parts.push(cylinder(14.2, yP + 4.2, 10.2, 0.7, 0.6, 'iron'));
  hvac(parts, 1.5, yP, -4.6, r);
  hvac(parts, 4.6, yP, -4.2, r);
  if (r() < 0.5) hvac(parts, -9, yP, 1.5, r);
  parts.push(cylinder(2, yP, -1, 0.3, 1.2, 'iron'), cylinder(3, yP, -1, 0.3, 0.9, 'iron'));
  parts.push(cone(2, yP + 1.2, -1, 0.5, 0.2, 'iron'), cone(3, yP + 0.9, -1, 0.5, 0.2, 'iron'));
  if (r() < 0.8) waterTower(parts, 9, yP, 5.5, r);
  else bulkhead(parts, 9, yP, 6, 3.2, 2.6, 3.0, body, 'limestone');
  if (r() < 0.5) antenna(parts, -5.2, yP + 3.16, 6, 3.0 + r() * 1.5);
  if (r() < 0.5) dish(parts, -9.5, yP, -6.6, 0.9);

  // Fire escapes zig-zagging down the side street: slatted landings, rails, stairs, ladders.
  for (const zc of [-4.05, 4.05]) {
    const xw0 = -hx - G; // the face of the piers
    const xo = xw0 - 1.15;
    for (let k = 0; k < nUp; k++) {
      const y = yB + k * sh;
      const dir = k % 2 === 0 ? 1 : -1;
      parts.push(box(xw0 - 0.6, y, zc, 1.1, 0.12, 4.8, 'iron'), box(xo, y + 0.95, zc, 0.08, 0.09, 4.8, 'iron'));
      for (const ze of [zc - 2.36, zc + 2.36]) parts.push(box(xw0 - 0.6, y + 0.95, ze, 1.1, 0.08, 0.08, 'iron'), box(xo, y + 0.12, ze, 0.08, 0.83, 0.08, 'iron'));
      if (k < nUp - 1) {
        parts.push(barYZ(xw0 - 0.85, y + 0.06, zc + dir * 1.7, y + sh, zc - dir * 0.7, 0.6, 0.13, 'iron'));
      }
    }
    // Counterweighted drop ladder below, gooseneck ladder to the roof above.
    for (const lz of [zc + 1.48, zc + 1.92]) parts.push(box(xw0 - 0.9, 4.6, lz, 0.05, 3.4, 0.05, 'iron'));
    for (let y = 5.0; y < 8; y += 0.6) parts.push(box(xw0 - 0.9, y, zc + 1.7, 0.04, 0.04, 0.44, 'iron'));
    for (const lz of [zc - 1.92, zc - 1.48]) parts.push(box(xw0 - 1.12, yM - sh, lz, 0.05, sh + 2.6, 0.05, 'iron'));
  }

  // The blank party wall carries a faded painted sign: the panel here, its lettering a ghost sign (signs.ts).
  parts.push(onFace(P, GHOST_PANEL.u, GHOST_PANEL.y, GHOST_PANEL.w, GHOST_PANEL.h, 0.02, 'cream'));
  signs.push({ cell: 'ghost:panel', at: [P.plane + 0.02 + PROUD, GHOST_PANEL.y + GHOST_PANEL.h / 2, GHOST_PANEL.u], size: [GHOST_PANEL.w - 0.1, GHOST_PANEL.h - 0.1], facing: '+x' });

  return { name: 'prewar-apartment', parts, footprint: [hx + 1.4, hz + 3.7], signs };
}

/* ── Broadway storefronts ─────────────────────────────────────────── */

/**
 * A row of one- and two-storey Broadway shops (6 m each) facing −z: shop
 * windows over stall risers, doors, roll-down shutter boxes (one still half
 * down this morning), blank signboards, awnings in muted colours with side
 * cheeks, blade signs, gooseneck lamps, a bodega's produce stand and flower
 * buckets on one, a planter or A-frame on the others, and a roofline of
 * stepped parapets, condensers, bulkheads, aerials and dishes.
 *
 * Its signs (signs.ts): fake-script lettering on every board, flyers on the
 * windows' posters, a ghost sign on each end wall of the row.
 */
export function storefronts(opts: { seed: number; shops?: number }): SignedProp {
  const r = mulberry32(opts.seed);
  const signs: SignSpot[] = [];
  const heights: number[] = [];
  const n = Math.max(2, Math.min(6, Math.round(opts.shops ?? 3 + Math.floor(r() * 3))));
  const W = 6, D = 12, zf = -D / 2;
  const F: Face = { axis: 'z', plane: zf, sign: -1 };
  const parts: Part[] = [];
  const x0 = (-n * W) / 2;
  let redUsed = false;
  const halfDown = Math.floor(r() * n);
  const q = mulberry32(opts.seed * 7919 + 53); // the sides and backs
  const bodega = n > 1 ? (halfDown + 1 + Math.floor(r() * (n - 1))) % n : -1; // open early, so never the shuttered one

  for (let i = 0; i < n; i++) {
    const cx = x0 + W * (i + 0.5);
    const two = r() < 0.45;
    const h = two ? 8.6 : 5.6 + r() * 0.4;
    const body: Tone = pick(r, ['brick', 'brownstone', 'limestone', 'cream', 'brick'] as const);
    const pil: Tone = body === 'limestone' ? 'granite' : pick(r, ['limestone', 'granite'] as const);
    const frame: Tone = pick(r, ['cream', 'iron', 'bronze'] as const);
    const ds = r() < 0.5 ? -1 : 1;
    const xd = cx + ds * 1.85;
    const wl = cx - ds * 2.55, wr = xd - ds * 0.62;
    const xw = (wl + wr) / 2, ww = Math.abs(wr - wl);

    parts.push(box(cx, 0, 0, W, h, D, body));
    heights.push(h);
    for (const s of [-1, 1]) {
      parts.push(onFace(F, cx + s * 2.8, 0, 0.4, 4.4, 0.2, pil));
      parts.push(onFace(F, cx + s * 2.785, 4.4, 0.42, 0.2, 0.28, pil));
    }
    // Shop window over a stall riser, mullions, transom.
    parts.push(onFace(F, xw, 0, ww, 0.55, 0.1, pick(r, ['granite', 'bark', 'iron'] as const)));
    parts.push(onFace(F, xw, 0.55, ww, 2.45, 0.03, 'glass'));
    parts.push(onFace(F, xw, 0.55, ww + 0.08, 0.07, 0.09, frame));
    for (const m of r() < 0.5 ? [0] : [-1 / 6, 1 / 6]) parts.push(onFace(F, xw + m * ww * 2, 0.55, 0.07, 2.45, 0.07, frame));
    if (r() < 0.7) {
      const px = xw + (r() - 0.5) * ww * 0.6;
      parts.push(onFace(F, px, 1.3, 0.45, 0.6, 0.05, 'cream')); // poster
      signs.push({ cell: flyerCell(opts.seed + i * 5), at: [px, 1.6, zf - 0.05 - PROUD], size: [0.43, 0.58], facing: '-z' });
    }
    parts.push(onFace(F, cx, 3.0, 5.2, 0.07, 0.08, frame));
    parts.push(onFace(F, cx, 3.07, 5.2, 0.38, 0.03, 'glass'));
    // Door, push bar, step.
    parts.push(onFace(F, xd, 0, 1.15, 2.95, 0.05, frame));
    parts.push(onFace(F, xd, 0.12, 0.85, 2.65, 0.07, 'glass'));
    parts.push(onFace(F, xd, 1.0, 0.62, 0.05, 0.11, 'bronze'));
    parts.push(box(xd, 0, zf - 0.2, 1.3, 0.12, 0.4, 'granite'));
    // Roll-down shutter: guide rails and housing; one shop is still opening up.
    for (const s of [-1, 1]) parts.push(onFace(F, cx + s * 2.52, 0, 0.08, 3.45, 0.1, 'iron'));
    parts.push(onFace(F, cx, 3.45, 5.3, 0.38, 0.32, 'iron'));
    if (i === halfDown) {
      parts.push(onFace(F, cx, 2.1, 4.96, 1.35, 0.08, 'granite'));
      for (const sy of [2.5, 2.95]) parts.push(onFace(F, cx, sy, 4.96, 0.04, 0.1, 'iron'));
    }
    // Sign band: a moulded frame round a blank painted board.
    const board: Tone = pick(r, ['iron', 'columbia', 'leafDeep', 'bronze', 'brick', 'cream'] as const);
    parts.push(onFace(F, cx, 3.85, 5.5, 0.8, 0.14, board === 'cream' ? 'iron' : 'cream'));
    parts.push(onFace(F, cx, 3.95, 5.1, 0.6, 0.18, board));
    signs.push({ cell: shopCell(opts.seed * 5 + i * 7), at: [cx, 4.25, zf - 0.18 - PROUD], size: [4.8, 0.48], facing: '-z' });
    parts.push(onFace(F, cx, 4.63, 5.6, 0.07, 0.22, board === 'cream' ? 'iron' : 'cream')); // top moulding
    for (const s of [-1, 1]) {
      // Gooseneck lamps over the sign.
      const [lx, lz] = facePoint(F, cx + s * 1.9, 0.35);
      parts.push(barYZ(lx, 4.75, zf, 4.85, lz, 0.04, 0.04, 'iron'));
      parts.push(cone(lx, 4.62, lz, 0.32, 0.22, 'iron'));
    }
    // Awning: tilted fabric, side cheeks, valance, stripes, iron arms. At most one red.
    let aw: Tone = pick(r, ['columbia', 'cream', 'leafDeep', 'columbia', 'cream', 'leafDeep'] as const);
    if (!redUsed && r() < 0.3) { aw = 'red'; redUsed = true; }
    const stripe: Tone = aw === 'cream' ? pick(r, ['columbia', 'leafDeep'] as const) : 'cream';
    parts.push(soft(barYZ(cx, 3.45, zf, 2.85, zf - 1.6, 5.4, 0.05, aw)));
    parts.push(box(cx, 2.53, zf - 1.62, 5.4, 0.32, 0.04, aw));
    for (const s of [-1, 1]) parts.push(wedge(cx + s * 2.68, 2.85, zf - 0.8, 0.04, 0.6, 1.6, aw));
    if (r() < 0.7) {
      for (let k = 0; k < 4; k++) {
        const sx = cx - 2.0 + k * 1.33;
        parts.push(barYZ(sx, 3.48, zf, 2.88, zf - 1.6, 0.36, 0.05, stripe));
        parts.push(box(sx, 2.53, zf - 1.65, 0.36, 0.32, 0.03, stripe));
      }
    }
    for (const s of [-1, 1]) parts.push(barYZ(cx + s * 2.5, 2.6, zf, 2.84, zf - 1.55, 0.04, 0.04, 'iron'));
    // Blade sign on some.
    if (r() < 0.4) {
      const bx = cx - ds * 2.8;
      parts.push(box(bx, 4.95, zf - 0.75, 0.05, 0.05, 1.3, 'iron'));
      parts.push(box(bx, 3.95, zf - 0.8, 0.08, 0.95, 0.95, 'cream'));
      parts.push(box(bx, 4.2, zf - 0.8, 0.12, 0.45, 0.6, 'iron'));
    }
    // Upper storey windows on the two-storey shops.
    if (two) {
      for (const du of [-1.8, 0, 1.8]) {
        const ac = r() < 0.25;
        windowOn(parts, F, cx + du, 5.4, 1.2, 1.8, { trim: pil === 'granite' ? 'limestone' : pil, wall: body, lintel: 'flat', sash: true, mullion: true, ac, flowers: !ac && r() < 0.2, shade: r() < 0.3 ? 0.3 + r() * 0.35 : 0 });
      }
    }
    // Roof: a condenser on every shop, then a vent, bulkhead, aerial or dish as the owners had it.
    hvac(parts, cx + (r() - 0.5) * 2, h, 2 + r() * 2, r);
    parts.push(cylinder(cx + 2.4, h, 5.0, 0.25, 1.1, 'iron'), cone(cx + 2.4, h + 1.1, 5.0, 0.42, 0.18, 'iron'));
    if (r() < 0.35) bulkhead(parts, cx - 1.4, h, -0.6, 1.8, 2.1, 2.0, pick(r, ['brick', 'granite'] as const), 'iron');
    if (r() < 0.3) antenna(parts, cx + 2.2, h, -2.2, 2.0 + r() * 1.0);
    if (r() < 0.3) dish(parts, cx + 0.8, h, -3.3, 0.7);
    // The back lane: coping, a delivery door or a barred window beside the staff door, the kitchen's duct, a downpipe.
    const K: Face = { axis: 'z', plane: D / 2, sign: 1 };
    parts.push(onFace(K, cx, h - 0.4, W, 0.4, 0.2, pil), onFace(K, cx, 0, W - 0.06, 0.45, 0.06, 'granite'));
    parts.push(...serviceDoor(K, cx - ds * 0.3, 1.0, 2.3, pick(q, ['iron', 'bark', 'copper'] as const), pil), ...wallLamp(K, cx + ds * 0.75, 2.45));
    if (q() < 0.5) parts.push(...freightDoor(K, cx + ds * 1.95, 1.7, 2.6, pil, frame === 'cream' ? 'granite' : 'cream'));
    else parts.push(...wallWindow(K, cx + ds * 1.95, 1.3, 1.3, 1.3, { trim: pil, extra: 'bars' }));
    parts.push(onFace(K, cx - ds * 2.1, 1.0, 1.0, 0.9, 0.5, 'granite'), onFace(K, cx - ds * 2.1, 1.9, 0.5, h - 1.6, 0.42, 'granite')); // the duct, up past the roof
    const up = two ? 5.4 : 3.6;
    for (const du of two ? [-0.6, 1.0] : [0.1, 1.9]) parts.push(...wallWindow(K, cx + ds * du, up, 1.2, two ? 1.7 : 1.0, { trim: pil, rail: two, extra: two && q() < 0.3 ? 'ac' : undefined }));

    // Cornice and coping; some fronts raise a stepped parapet panel over the middle.
    const ct: Tone = pick(r, ['cream', 'iron', 'limestone'] as const);
    parts.push(onFace(F, cx, h - 0.75, W, 0.15, 0.2, ct));
    for (let k = 0; k < 4; k++) parts.push(onFace(F, cx - 2.4 + k * 1.6, h - 0.6, 0.18, 0.45, 0.42, ct));
    parts.push(onFace(F, cx, h - 0.15, W, 0.27, 0.48, ct));
    if (r() < 0.4) {
      const pw = 2.2 + r() * 1.2;
      parts.push(fbox(F, cx, h + 0.12, -0.1, pw, 0.6, 0.35, body));
      parts.push(fbox(F, cx, h + 0.72, -0.08, pw + 0.24, 0.12, 0.5, ct));
      for (const s of [-1, 1]) parts.push(fbox(F, cx + s * (pw / 2 + 0.55), h + 0.12, -0.1, 1.1, 0.28, 0.35, body)); // shoulders
    }
    // Sidewalk: the bodega's produce stand, or a planter, or an A-frame.
    const sx = cx - ds * 1.4, sz = zf - 1.6;
    if (i === bodega) {
      // A green-painted stepped stand under the awning: crates of fruit on two tiers, flower buckets in front.
      const sw = Math.min(ww - 0.2, 3.0);
      parts.push(box(xw, 0, zf - 0.95, sw, 0.62, 0.6, 'leafDeep'));
      parts.push(box(xw, 0, zf - 0.38, sw, 0.95, 0.55, 'leafDeep'));
      const fruit: Tone[] = ['leaf', 'brick', 'cream', 'leafDeep', 'bronze', 'brick', 'leaf', 'cream'];
      const off = Math.floor(r() * fruit.length);
      for (let t = 0; t < 2; t++) {
        for (let j = 0; j < 3; j++) {
          const fx = xw + (j - 1) * (sw / 3), fy = t ? 0.95 : 0.62, fz = t ? zf - 0.38 : zf - 0.95;
          parts.push(box(fx, fy, fz, sw / 3 - 0.08, 0.16, 0.46, 'bark'));
          parts.push(sphere(fx, fy + 0.02, fz, sw / 3 - 0.16, fruit[(off + t * 3 + j) % fruit.length] as Tone, 0.42));
        }
      }
      for (let j = 0; j < 3; j++) {
        const bx = xw + (j - 1) * 0.55;
        parts.push(cylinder(bx, 0, zf - 1.55, 0.36, 0.42, 'iron'));
        parts.push(sphere(bx, 0.32, zf - 1.55, 0.5, (['cream', 'columbia', 'leaf'] as const)[(off + j) % 3], 0.9));
      }
    } else if (r() < 0.5) {
      parts.push(box(sx, 0, sz, 1.3, 0.55, 0.55, pick(r, ['bark', 'granite'] as const)));
      for (const px of [-0.35, 0.05, 0.4]) parts.push(sphere(sx + px, 0.4, sz, 0.55 + r() * 0.15, r() < 0.5 ? 'leaf' : 'leafDeep', 0.85));
    } else {
      for (const s of [-1, 1]) {
        parts.push({ shape: 'box', at: [sx, 0, sz + s * 0.22], size: [0.62, 0.95, 0.04], rot: [-s * 0.24, 0, 0], tone: 'bark' });
      }
      parts.push({ shape: 'box', at: [sx, 0.18, sz - 0.22 + 0.18 * Math.sin(0.24) - 0.035], size: [0.5, 0.62, 0.03], rot: [0.24, 0, 0], tone: 'iron' });
    }
  }

  // Ghost signs on the row's two end walls, under their rooflines; the shop window turning the corner,
  // the side door, barred windows and the alley's clutter below them.
  for (const [i, s] of [[0, -1], [n - 1, 1]] as const) {
    const h = heights[i]!, gh = Math.min(2.6, h - 2.6);
    const E: Face = { axis: 'x', plane: (s * n * W) / 2, sign: s };
    const foot = h - 0.9 - gh; // of the ghost sign: nothing stands in front of it
    const pil: Tone = q() < 0.5 ? 'limestone' : 'granite', frame: Tone = pick(q, ['cream', 'iron', 'bronze'] as const);
    parts.push(onFace(E, 1.55, 0, D - 3.2, 0.5, 0.1, 'granite'), onFace(E, 0.1, h - 0.42, D - 0.3, 0.42, 0.14, pil));
    parts.push(onFace(E, -4.6, 0, 2.4, 0.55, 0.12, 'bark'), onFace(E, -4.6, 0.55, 2.4, 2.45, 0.05, 'glass'), onFace(E, -4.6, 0.55, 0.09, 2.9, 0.1, frame), onFace(E, -4.6, 3.0, 2.4, 0.12, 0.12, frame), onFace(E, -4.6, 3.12, 2.4, 0.4, 0.05, 'glass'));
    for (const u of [-5.85, -3.3]) parts.push(onFace(E, u, 0, 0.3, 3.95, 0.19, pil));
    parts.push(onFace(E, -4.6, 3.52, 2.74, 0.43, 0.17, frame), onFace(E, -4.58, 3.95, 2.9, 0.16, 0.2, pil));
    parts.push(...serviceDoor(E, 4.9, 1.0, 2.3, pick(q, ['iron', 'bark', 'copper'] as const), pil), ...meters(E, 2.9, 0.75, Math.max(0.2, Math.min(0.9, foot - 1.6))));
    if (foot > 3) for (const u of [-1.6, 0.9]) parts.push(...wallWindow(E, u, 1.5, 1.2, 1.4, { trim: pil, frame, extra: 'bars' }));
    else parts.push(...louvre(E, -1.6, 0.8, 1.6, 0.95, pil), ...louvre(E, 0.8, 0.8, 1.2, 0.95, pil));
    parts.push(...downpipe(E, 5.75, 0.1, h - 0.6, 'granite'), onFace(E, 5.0, h - 2.6, 0.9, 1.1, 0.07, frame), onFace(E, 5.0, h - 2.5, 0.72, 0.9, 0.1, 'glass'), onFace(E, 5.0, h - 2.74, 1.1, 0.14, 0.18, pil), onFace(E, -4.6, h - 2.05 - (h > 7 ? 0.6 : -0.75), 1.1, h > 7 ? 1.5 : 0.5, 0.07, frame), onFace(E, -4.6, h - 1.97 - (h > 7 ? 0.6 : -0.75), 0.92, h > 7 ? 1.34 : 0.34, 0.1, 'glass'));
    signs.push({ cell: 'ghost:wall', at: [s * ((n * W) / 2 + PROUD), h - 0.9 - gh / 2, 0.6], size: [7, gh], facing: s > 0 ? '+x' : '-x' });
  }

  return { name: 'broadway-storefronts', parts, footprint: [(n * W) / 2 + 0.2, -zf + 2.5], signs };
}

/* ── Riverside edge ───────────────────────────────────────────────── */

/**
 * The Riverside Park edge along the Hudson, running along z from 0 to
 * `length`: a planted strip behind a hoop fence, the paved promenade, a
 * granite river wall with a limestone coping and iron railing, benches every
 * ~10 m, lamps every ~15 m, the river toward +x with old pier pilings.
 * Long runs are cut into ≤ 5 m pieces so they follow the planet's curve.
 * Keep length ≤ 44 (the kit's 45 m reach); place several end to end for more.
 */
export function riversideEdge(length: number): Prop {
  const L = Math.max(10, length);
  const r = mulberry32(Math.round(L * 97));
  const parts: Part[] = [];
  const pieces = Math.ceil(L / 5);
  const seg = L / pieces;

  for (let k = 0; k < pieces; k++) {
    const z = (k + 0.5) * seg;
    parts.push(box(-8.3, 0, z, 3.6, 0.08, seg, 'grass'));
    parts.push(box(-7.7, 0, z, 0.9, 0.7, seg, 'leafDeep'));
    parts.push(box(-6.55, 0, z, 0.2, 0.15, seg, 'granite')); // kerb
    parts.push(box(-3.25, 0, z, 6.5, 0.05, seg, 'paving'));
    parts.push(box(-3.25, 0.05, z - seg / 2 + 0.03, 6.5, 0.01, 0.06, 'granite')); // paving joint
    parts.push(box(0.45, -1, z, 0.9, 1.6, seg, 'granite')); // river wall
    parts.push(box(0.45, 0.6, z, 1.1, 0.14, seg, 'limestone')); // coping
    parts.push(box(0.45, 0.85, z, 0.05, 0.05, seg, 'iron'));
    parts.push(box(0.45, 1.25, z, 0.05, 0.05, seg, 'iron'));
    parts.push(box(0.45, 1.68, z, 0.07, 0.06, seg, 'iron'));
    parts.push(box(7.5, -0.7, z, 13.2, 0.2, seg, 'water'));
  }
  // Hedge clumps and the low NYC parks hoop fence.
  for (let z = 1.2; z < L - 0.5; z += 2.4) parts.push(sphere(-7.7 + (r() - 0.5) * 0.3, 0.3, z, 1.1 + r() * 0.4, r() < 0.3 ? 'leaf' : 'leafDeep', 0.75));
  for (let z = 0.5; z < L; z += 1.0) parts.push({ ...torus(-6.85, 0, z, 0.7, 0.04, 'iron'), rot: [0, 0, Math.PI / 2] });
  // Railing posts on the coping; piers with caps and finials every 10 m.
  for (let z = 1; z < L; z += 2) parts.push(box(0.45, 0.74, z, 0.06, 1.0, 0.06, 'iron'));
  for (let z = 10; z < L - 0.5; z += 10) {
    parts.push(box(0.45, -1, z, 1.35, 1.85, 1.0, 'granite'));
    parts.push(box(0.45, 0.85, z, 1.5, 0.16, 1.15, 'limestone'));
    parts.push(box(0.45, 1.01, z, 0.14, 0.75, 0.14, 'iron'));
    parts.push(sphere(0.45, 1.72, z, 0.2, 'iron'));
  }
  // Benches facing the river, a bin by every other one.
  let b = 0;
  for (let zc = 5; zc < L - 1; zc += 10, b++) {
    for (const s of [0, 1, 2]) parts.push(box(-1.28 - s * 0.15, 0.42, zc, 0.12, 0.045, 1.9, 'bark'));
    for (const [y, dx] of [[0.55, 0], [0.74, -0.04]] as const) {
      parts.push({ shape: 'box', at: [-1.7 + dx, y, zc], size: [0.035, 0.12, 1.9], rot: [0, 0, 0.2], tone: 'bark' });
    }
    for (const ez of [zc - 0.85, zc + 0.85]) {
      parts.push(box(-1.22, 0, ez, 0.05, 0.42, 0.05, 'iron'));
      parts.push({ shape: 'box', at: [-1.66, 0, ez], size: [0.05, 0.95, 0.05], rot: [0, 0, 0.12], tone: 'iron' });
      parts.push(box(-1.44, 0.62, ez, 0.5, 0.05, 0.06, 'iron'));
      parts.push(box(-1.44, 0.4, ez, 0.48, 0.04, 0.05, 'iron'));
    }
    if (b % 2 === 0) {
      parts.push(cylinder(-1.4, 0, zc + 1.6, 0.55, 0.85, 'granite'));
      parts.push(cylinder(-1.4, 0.85, zc + 1.6, 0.6, 0.06, 'iron'));
    }
  }
  // Acorn lamps on the park side, standing in the hedge: the paving is for walking.
  for (let zl = 7.5; zl < L; zl += 15) {
    const x = -7.7;
    parts.push(cylinder(x, 0, zl, 0.42, 0.7, 'iron'));
    parts.push(cylinder(x, 0.7, zl, 0.3, 0.16, 'iron'));
    parts.push(cylinder(x, 0.86, zl, 0.13, 3.6, 'iron'));
    parts.push(cylinder(x, 4.46, zl, 0.24, 0.1, 'iron'));
    parts.push(cylinder(x, 4.56, zl, 0.42, 0.55, 'cream'));
    parts.push(cone(x, 5.11, zl, 0.6, 0.35, 'iron'));
    parts.push(sphere(x, 5.4, zl, 0.13, 'iron'));
  }
  // Old pier pilings standing in the river.
  const pz = 2 + r() * (L - 8);
  for (let k = 0; k < 7; k++) {
    parts.push(cylinder(9 + (k % 2) * 1.1 + r() * 0.3, -0.7, pz + k * 0.9, 0.32 + r() * 0.1, 0.8 + r() * 0.7, 'bark'));
  }

  return { name: 'riverside-edge', parts, footprint: [14.2, L] };
}
