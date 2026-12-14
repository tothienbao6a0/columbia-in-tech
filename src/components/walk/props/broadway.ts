/**
 * Broadway, the brownstone blocks and the Riverside edge for "Morning on
 * Morningside". Pure data in the kit contract (metres, fronts face −z).
 * Every prop is deterministic for its seed.
 */
import { box, cone, cylinder, mulberry32, sphere, steps, torus, type Part, type Prop, type Tone } from '../kit';

type Rng = () => number;
const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length] as T;

/* ── Geometry helpers ─────────────────────────────────────────────── */

/**
 * A thin bar between two points in a plane x = const (it slopes along z).
 * `w` is its size across (x), `t` its thickness.
 */
function barYZ(x: number, y0: number, z0: number, y1: number, z1: number, w: number, t: number, tone: Tone): Part {
  if (z1 < z0) [y0, z0, y1, z1] = [y1, z1, y0, z0];
  const dy = y1 - y0, dz = z1 - z0;
  return { shape: 'box', at: [x, (y0 + y1) / 2 - t / 2, (z0 + z1) / 2], size: [w, t, Math.hypot(dy, dz)], rot: [-Math.atan2(dy, dz), 0, 0], tone };
}

/** A thin bar between two points in a plane z = const (it slopes along x). */
function barXY(z: number, x0: number, y0: number, x1: number, y1: number, d: number, t: number, tone: Tone): Part {
  if (x1 < x0) [x0, y0, x1, y1] = [x1, y1, x0, y0];
  const dx = x1 - x0, dy = y1 - y0;
  return { shape: 'box', at: [(x0 + x1) / 2, (y0 + y1) / 2 - t / 2, z], size: [Math.hypot(dx, dy), t, d], rot: [0, 0, Math.atan2(dy, dx)], tone };
}

/**
 * A facade: a vertical wall plane. `axis` is the axis its normal runs along,
 * `plane` the wall's coordinate on that axis, `sign` which way is outward.
 * `u` runs along the wall (x for a z-facade, z for an x-facade).
 */
type Face = { axis: 'x' | 'z'; plane: number; sign: 1 | -1 };

/** A box centred `out` metres in front of the wall, `d` deep along the normal. */
function fbox(f: Face, u: number, y: number, out: number, w: number, h: number, d: number, tone: Tone): Part {
  const n = f.plane + f.sign * out;
  return f.axis === 'z' ? box(u, y, n, w, h, d, tone) : box(n, y, u, d, h, w, tone);
}

/** A box laid on the wall, standing `protrude` metres proud of it (and tucked 4 cm in). */
function onFace(f: Face, u: number, y: number, w: number, h: number, protrude: number, tone: Tone): Part {
  return fbox(f, u, y, (protrude - 0.04) / 2, w, h, protrude + 0.04, tone);
}

/** A point `out` metres in front of the wall at `u`, as [x, z]. */
function facePoint(f: Face, u: number, out: number): [number, number] {
  const n = f.plane + f.sign * out;
  return f.axis === 'z' ? [u, n] : [n, u];
}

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
};

/** A window on a facade: recessed glass, sill, lintel and whatever lives on it. */
function windowOn(parts: Part[], f: Face, u: number, y: number, w: number, h: number, o: WindowOpts) {
  parts.push(onFace(f, u, y, w, h, 0.03, 'glass'));
  if (o.wall) for (const s of [-1, 1]) parts.push(onFace(f, u + s * (w / 2 + 0.06), y, 0.12, h, 0.12, o.wall));
  if (o.surround) for (const s of [-1, 1]) parts.push(onFace(f, u + s * (w / 2 + 0.1), y, 0.2, h, 0.14, o.trim));
  parts.push(onFace(f, u, y - 0.13, w + 0.32, 0.13, 0.17, o.trim));
  if (o.lintel !== 'none') parts.push(onFace(f, u, y + h, w + 0.4, 0.32, 0.18, o.trim));
  if (o.lintel === 'keystone') parts.push(onFace(f, u, y + h - 0.08, 0.26, 0.48, 0.25, o.trim));
  if (o.sash) parts.push(onFace(f, u, y + h * 0.52, w, 0.07, 0.07, 'cream'));
  if (o.ac) {
    parts.push(onFace(f, u + w * 0.12, y, 0.66, 0.44, 0.58, 'cream'));
    parts.push(onFace(f, u + w * 0.12, y + 0.08, 0.5, 0.26, 0.6, 'granite'));
  } else if (o.flowers) {
    parts.push(onFace(f, u, y, w + 0.1, 0.24, 0.34, 'bark'));
    for (const s of [-0.3, 0, 0.3]) {
      const [x, z] = facePoint(f, u + s * w, 0.2);
      parts.push(sphere(x, y + 0.14, z, 0.4, s === 0 ? 'leaf' : 'leafDeep', 0.8));
    }
  }
}

/* ── Water tower ──────────────────────────────────────────────────── */

/**
 * The Manhattan rooftop water tank: a wooden barrel bound with iron hoops,
 * a conical cap, on four iron legs with X bracing, a deck, a ladder and the
 * downpipe. About 7.5 m tall.
 */
function waterTower(parts: Part[], cx: number, y0: number, cz: number, r: Rng) {
  const D = 3.1 + r() * 0.5;
  const legH = 2.3 + r() * 0.2;
  const tankH = 3.3 + r() * 0.5;
  const s = D * 0.34;
  for (const [lx, lz] of [[-s, -s], [s, -s], [-s, s], [s, s]] as const) {
    parts.push(box(cx + lx, y0, cz + lz, 0.4, 0.15, 0.4, 'granite')); // footing
    parts.push(box(cx + lx, y0, cz + lz, 0.2, legH, 0.2, 'iron'));
  }
  for (const zz of [-s, s]) {
    parts.push(barXY(cz + zz, cx - s, y0 + 0.25, cx + s, y0 + legH - 0.15, 0.07, 0.07, 'iron'));
    parts.push(barXY(cz + zz, cx + s, y0 + 0.25, cx - s, y0 + legH - 0.15, 0.07, 0.07, 'iron'));
  }
  for (const xx of [-s, s]) {
    parts.push(barYZ(cx + xx, y0 + 0.25, cz - s, y0 + legH - 0.15, cz + s, 0.07, 0.07, 'iron'));
    parts.push(barYZ(cx + xx, y0 + 0.25, cz + s, y0 + legH - 0.15, cz - s, 0.07, 0.07, 'iron'));
  }
  parts.push(box(cx, y0 + legH - 0.25, cz, 2 * s + 0.3, 0.25, 2 * s + 0.3, 'iron')); // ring beam
  parts.push(box(cx, y0 + legH, cz, D + 0.5, 0.18, D + 0.5, 'bark')); // deck
  parts.push(cylinder(cx, y0, cz, 0.28, legH, 'iron')); // downpipe
  const yt = y0 + legH + 0.18;
  parts.push(cylinder(cx, yt, cz, D, tankH, 'bark'));
  const hoops = 5;
  for (let i = 0; i < hoops; i++) parts.push(cylinder(cx, yt + 0.25 + (i * (tankH - 0.55)) / (hoops - 1), cz, D + 0.08, 0.1, 'iron'));
  parts.push(cylinder(cx, yt + tankH, cz, D + 0.3, 0.12, 'bark')); // eave
  parts.push(cone(cx, yt + tankH + 0.12, cz, D + 0.3, 1.15, 'bark'));
  parts.push(sphere(cx, yt + tankH + 1.15, cz, 0.24, 'iron'));
  // Ladder up the front, clear of the deck.
  const lz = cz - D / 2 - 0.4;
  const top = legH + tankH + 0.3;
  for (const sx of [-0.22, 0.22]) parts.push(box(cx + sx, y0, lz, 0.05, top, 0.05, 'iron'));
  for (let y = 0.4; y < top - 0.1; y += 0.6) parts.push(box(cx, y0 + y, lz, 0.44, 0.04, 0.04, 'iron'));
  parts.push(box(cx, y0 + legH + 0.18, cz - D / 2 - 0.2, 0.5, 0.05, 0.45, 'iron')); // ladder landing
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

  for (let i = 0; i < n; i++) {
    const cx = x0 + W * (i + 0.5);
    const tone: Tone = r() < 0.55 ? 'brownstone' : 'brick';
    const trim: Tone = tone === 'brick' ? pick(r, ['limestone', 'cream'] as const) : pick(r, ['limestone', 'limestone', 'cream'] as const);
    const corniceTone: Tone = pick(r, ['iron', 'cream', 'brownstone', 'iron'] as const);
    // Mirrored pairs, as the rows were built.
    const s = (Math.floor(i / 2) % 2 === 0 ? 1 : -1) * (i % 2 === 0 ? 1 : -1) * flip;
    const hTop = 15 + (r() - 0.5) * 0.8;
    const f3 = G + 4.0, f4 = f3 + 3.3;
    const bay = r() < 0.5;

    // Body, rusticated garden storey, water table.
    parts.push(box(cx, 0, 0, W, hTop, D, tone));
    parts.push(onFace(F, cx, 0, W, G, 0.12, 'brownstone'));
    for (const gy of [1.0, 2.0]) parts.push(onFace(F, cx, gy, W, 0.05, 0.14, 'granite'));
    parts.push(onFace(F, cx, G - 0.22, W, 0.26, 0.2, trim));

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
      for (let k = 1; k < nSteps; k += 2) parts.push(box(xr, (k + 1) * rise, zs + (k + 0.5) * run, 0.04, 0.95, 0.04, 'iron'));
      parts.push(box(xr, G, zf - landing / 2, 0.04, 0.9, 0.04, 'iron'));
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
      parts.push(slab(a, b, 0, hb, 0, 0.8, tone), slab(b, c, 0, hb, 0, 1.4, tone), slab(c, d, 0, hb, 0, 0.8, tone));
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
      for (let k = 0; k < 5; k++) parts.push(fbox(F, uf - 1.0 + k * 0.5, hb + 0.32, 1.15, 0.04, 0.88, 0.04, 'iron'));
    } else {
      for (const du of [-0.95, 0.95]) {
        windowOn(parts, F, uf + du, G + 0.5, 1.1, 2.6, { trim, wall: tone, lintel: 'keystone', sash: true, flowers: r() < 0.25 });
        parts.push(onFace(F, uf + du, 0.8, 0.9, 1.4, 0.15, 'glass')); // garden window
        parts.push(onFace(F, uf + du, 0.67, 1.1, 0.13, 0.2, trim));
        for (const bx of [-0.3, 0, 0.3]) parts.push(onFace(F, uf + du + bx, 0.8, 0.035, 1.4, 0.22, 'iron'));
        parts.push(onFace(F, uf + du, 1.45, 0.92, 0.035, 0.22, 'iron'));
      }
    }

    // Third and fourth floors: three windows each.
    for (const [y, h] of [[f3 + 0.5, 2.1], [f4 + 0.5, 1.8]] as const) {
      for (const du of [-1.9, 0, 1.9]) {
        const u = cx + du;
        windowOn(parts, F, u, y, 1.05, h, { trim, wall: tone, lintel: y < f4 ? 'keystone' : 'flat', sash: true, ac: r() < 0.16, flowers: r() < 0.12 });
      }
    }

    // Frieze with attic windows, bracketed cornice.
    const attic = r() < 0.6;
    if (attic) for (const du of [-1.9, 0, 1.9]) parts.push(onFace(F, cx + du, hTop - 1.05, 0.75, 0.42, 0.06, 'glass'));
    parts.push(onFace(F, cx, hTop - 1.3, W, 0.15, 0.16, corniceTone));
    for (let k = 0; k < 7; k++) parts.push(onFace(F, cx - 2.7 + k * 0.9, hTop - 0.85, 0.2, 0.75, 0.58, corniceTone));
    parts.push(onFace(F, cx, hTop - 0.28, W, 0.16, 0.36, corniceTone)); // dentil band
    parts.push(onFace(F, cx, hTop - 0.12, W, 0.36, 0.72, corniceTone)); // corona
    parts.push(onFace(F, cx, hTop + 0.24, W, 0.14, 0.82, corniceTone)); // cap

    // Roof clutter: chimney on the party wall, stair bulkhead, vent.
    const chx = cx + (r() < 0.5 ? -1 : 1) * (W / 2 - 0.4);
    const chz = 1 + r() * 4;
    parts.push(box(chx, hTop, chz, 0.6, 1.5, 1.0, 'brick'));
    parts.push(box(chx, hTop + 1.5, chz, 0.78, 0.12, 1.18, 'limestone'));
    parts.push(cylinder(chx, hTop + 1.62, chz - 0.22, 0.2, 0.35, 'brownstone'));
    parts.push(cylinder(chx, hTop + 1.62, chz + 0.22, 0.2, 0.45, 'brownstone'));
    if (!towers.has(i)) {
      parts.push(box(cx - s * 0.8, hTop, 3.5, 2.0, 2.3, 2.4, 'brick'));
      parts.push(box(cx - s * 0.8, hTop + 2.3, 3.5, 2.2, 0.12, 2.6, 'iron'));
    }
    parts.push(cylinder(cx + s * 1.5, hTop, -2.5, 0.16, 0.9, 'iron'));
    if (towers.has(i)) waterTower(parts, cx + (r() - 0.5) * 1.2, hTop, 2.5 + r() * 1.5, r);

    // Areaway: iron railing at the sidewalk, a gate, bins, a pot.
    const ua = cx - s * W / 2, ub = xs - s * 1.08;
    const lo = Math.min(ua, ub), hi = Math.max(ua, ub), L = hi - lo;
    parts.push(box((lo + hi) / 2, 0, (zs + zf) / 2, L, 0.04, zf - zs, 'paving'));
    parts.push(box((lo + hi) / 2, 0.95, zs, L, 0.06, 0.06, 'iron'));
    parts.push(box((lo + hi) / 2, 0.12, zs, L, 0.05, 0.05, 'iron'));
    const pickets = Math.floor(L / 0.3);
    const gateU = (lo + hi) / 2 + s * 0.4;
    for (let k = 1; k < pickets; k++) {
      const u = lo + (k * L) / pickets;
      if (Math.abs(u - gateU) < 0.12) continue;
      parts.push(box(u, 0, zs, 0.035, 1.1, 0.035, 'iron'));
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

  // Return railings at the two ends of the row, back to the facade.
  for (const ex of [x0 + 0.05, -x0 - 0.05]) {
    parts.push(box(ex, 0.95, (zs + zf) / 2, 0.06, 0.06, zf - zs, 'iron'));
    for (let k = 1; k < 8; k++) parts.push(box(ex, 0, zs + (k * (zf - zs)) / 8, 0.035, 1.1, 0.035, 'iron'));
  }

  return { name: 'brownstone-row', parts, footprint: [(n * W) / 2 + 0.2, -zs + 0.3] };
}

/* ── Pre-war apartment ────────────────────────────────────────────── */

/**
 * A 12-storey pre-war apartment house on a Broadway corner: two limestone
 * storeys with shops and a canopied lobby, eight brick storeys over string
 * courses and quoins, a deep bracketed cornice, a set-back penthouse with
 * its terrace, fire escapes zig-zagging down the side street, a water tower.
 * Front faces −z; the side street is the −x face.
 */
export function prewarApartment(opts: { seed: number }): Prop {
  const r = mulberry32(opts.seed);
  const parts: Part[] = [];
  const W = 30, D = 22, hx = W / 2, hz = D / 2;
  const yB = 8, sh = 3, nUp = 8, yM = yB + nUp * sh; // 32
  const F: Face = { axis: 'z', plane: -hz, sign: -1 };
  const S: Face = { axis: 'x', plane: -hx, sign: -1 };
  const FB: Face = { axis: 'z', plane: -hz - 0.15, sign: -1 };
  const SB: Face = { axis: 'x', plane: -hx - 0.15, sign: -1 };
  const P: Face = { axis: 'x', plane: hx, sign: 1 }; // party wall

  /** A band wrapping the street corner: front and side, mitred at the corner. */
  const course = (y: number, h: number, p: number, tone: Tone, fF = F, fS = S) => {
    parts.push(onFace(fF, -p / 2, y, W + p, h, p, tone));
    parts.push(onFace(fS, -p / 2, y, D + p, h, p, tone));
  };

  parts.push(box(0, 0, 0, W, yM, D, 'brick'));
  parts.push(box(-0.075, 0, -0.075, W + 0.15, yB, D + 0.15, 'limestone'));
  course(0, 0.6, 0.12, 'granite', FB, SB);
  for (const gy of [5.4, 6.4]) course(gy, 0.06, 0.06, 'granite', FB, SB);
  course(yB, 0.45, 0.35, 'limestone');
  course(yB + sh, 0.2, 0.14, 'limestone');
  course(yM - sh - 0.1, 0.3, 0.16, 'limestone');

  // Quoins: alternating long and short blocks up both front corners.
  for (let k = 0; k < 19; k++) {
    const y = yB + 0.6 + k * 1.2;
    if (y + 0.7 > yM - 1.2) break;
    const long = k % 2 === 0;
    const lx = long ? 0.95 : 0.55, lz = long ? 0.55 : 0.95;
    parts.push(box(-hx + lx / 2 - 0.08, y, -hz + lz / 2 - 0.08, lx + 0.16, 0.7, lz + 0.16, 'limestone'));
    parts.push(box(hx - lx / 2, y, -hz - 0.04, lx, 0.7, 0.16, 'limestone'));
  }

  // Ground storey: four shops either side of the lobby portal.
  const shopBays = [-11.5, -5.5, 5.5, 11.5];
  for (const u of [-14.55, -8.5, -2.5, 2.5, 8.5, 14.55]) {
    parts.push(onFace(FB, u, 0, u === -14.55 || u === 14.55 ? 0.9 : 0.6, 4.6, 0.25, 'limestone'));
  }
  const awningTones: Tone[] = ['columbia', 'cream', 'iron', 'columbia'];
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
    const word = 1.6 + r() * 2.2;
    parts.push(onFace(FB, xc + (r() - 0.5) * (5 - word) * 0.6, 3.98, word, 0.32, 0.16, 'iron'));
    const at = awningTones[i] as Tone;
    const zw = FB.plane;
    parts.push(barYZ(xc, 3.42, zw, 2.85, zw - 1.5, 5.3, 0.05, at));
    parts.push(box(xc, 2.55, zw - 1.52, 5.3, 0.32, 0.04, at));
    for (const ax of [-2.4, 2.4]) parts.push(barYZ(xc + ax, 2.6, zw, 2.84, zw - 1.45, 0.04, 0.04, 'iron'));
  }
  // The corner shop wraps round into the side street.
  parts.push(onFace(SB, -8.2, 0, 4.4, 0.6, 0.1, 'granite'));
  parts.push(onFace(SB, -8.2, 0.6, 4.4, 2.4, 0.03, 'glass'));
  parts.push(onFace(SB, -8.2, 3.06, 4.6, 0.36, 0.03, 'glass'));
  parts.push(onFace(SB, -8.2, 3.78, 5.2, 0.72, 0.13, 'cream'));
  parts.push(onFace(SB, -8.4, 3.98, 2.6, 0.32, 0.16, 'iron'));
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

  // Lobby: limestone portal, bronze doors, lanterns, and a canopy to the kerb.
  for (const pu of [-1.7, 1.7]) parts.push(onFace(FB, pu, 0, 0.4, 4.9, 0.42, 'limestone'));
  parts.push(onFace(FB, 0, 4.9, 3.8, 0.7, 0.52, 'limestone'));
  parts.push(onFace(FB, 0, 5.6, 1.4, 0.55, 0.3, 'limestone')); // cartouche
  for (const du of [-0.55, 0.55]) {
    parts.push(onFace(FB, du, 0.2, 1.0, 2.9, 0.05, 'bronze'));
    parts.push(onFace(FB, du, 0.45, 0.7, 2.3, 0.08, 'glass'));
  }
  parts.push(onFace(FB, 0, 3.2, 2.3, 1.4, 0.04, 'glass'));
  parts.push(onFace(FB, 0, 3.12, 2.4, 0.1, 0.08, 'bronze'));
  for (const lu of [-1.7, 1.7]) {
    const [x, z] = facePoint(FB, lu, 0.65);
    parts.push(box(x, 2.6, z, 0.28, 0.5, 0.28, 'cream'), cone(x, 3.1, z, 0.42, 0.28, 'iron'));
  }
  parts.push(box(0, 0, FB.plane - 0.35, 3.6, 0.15, 0.7, 'granite'));
  const canopyZ = FB.plane - 1.85;
  parts.push(box(0, 3.15, canopyZ, 2.7, 0.35, 3.7, 'columbia'));
  parts.push(box(0, 3.5, canopyZ, 2.5, 0.06, 3.5, 'iron'));
  for (const px of [-1.25, 1.25]) parts.push(cylinder(px, 0, FB.plane - 3.55, 0.07, 3.15, 'bronze'));

  // Second storey windows on the limestone base.
  const frontCols = Array.from({ length: 11 }, (_, k) => -13.5 + k * 2.7);
  const sideCols = Array.from({ length: 7 }, (_, k) => -8.1 + k * 2.7);
  for (const u of frontCols) if (Math.abs(u) > 1) windowOn(parts, FB, u, 5.15, 1.2, 2.0, { trim: 'limestone', lintel: 'flat', sash: true });
  for (const u of sideCols) windowOn(parts, SB, u, 5.15, 1.2, 2.0, { trim: 'limestone', lintel: 'flat', sash: true });

  // Eight brick storeys of regular windows; the top one dressed in stone.
  let acLeft = 18;
  for (let k = 0; k < nUp; k++) {
    const y = yB + k * sh + 0.85;
    const top = k === nUp - 1;
    // Air conditioners: about one window in eight, capped so the part budget holds for every seed.
    const o = (): WindowOpts => ({ trim: 'limestone', lintel: k === 0 ? 'keystone' : 'flat', surround: top, sash: top, ac: r() < 0.12 && acLeft-- > 0 });
    for (const u of frontCols) windowOn(parts, F, u, y, 1.15, 1.75, o());
    for (const u of sideCols) windowOn(parts, S, u, y, 1.15, 1.75, o());
  }

  // Main cornice: architrave, frieze, modillions, dentils, corona, cap, parapet.
  course(yM - 1.0, 0.2, 0.22, 'limestone');
  for (let x = -14.4; x <= 14.41; x += 1.2) parts.push(onFace(F, x, yM - 0.8, 0.24, 0.8, 1.0, 'limestone'));
  for (let z = -10.4; z <= 10.41; z += 1.3) parts.push(onFace(S, z, yM - 0.8, 0.24, 0.8, 1.0, 'limestone'));
  course(yM - 0.22, 0.2, 0.55, 'limestone');
  course(yM - 0.02, 0.45, 1.08, 'limestone');
  course(yM + 0.43, 0.18, 1.18, 'limestone');
  course(yM + 0.61, 0.75, 0.32, 'brick');
  course(yM + 1.36, 0.1, 0.4, 'limestone');

  // Terrace railing on the parapet.
  const ry = yM + 1.46;
  parts.push(fbox(F, -0.15, ry + 0.9, 0.16, W - 0.3, 0.05, 0.05, 'iron'));
  parts.push(fbox(S, -0.15, ry + 0.9, 0.16, D - 0.3, 0.05, 0.05, 'iron'));
  for (let x = -14.8; x <= 14.81; x += 2.4) parts.push(fbox(F, x, ry, 0.16, 0.05, 0.92, 0.05, 'iron'));
  for (let z = -8.4; z <= 10.81; z += 2.4) parts.push(fbox(S, z, ry, 0.16, 0.05, 0.92, 0.05, 'iron'));

  // Penthouse, set back 3 m from both streets.
  const px0 = -hx + 3, pz0 = -hz + 3, yP = yM + 6;
  const PF: Face = { axis: 'z', plane: pz0, sign: -1 };
  const PS: Face = { axis: 'x', plane: px0, sign: -1 };
  parts.push(box((px0 + hx) / 2, yM, (pz0 + hz) / 2, hx - px0, 6, hz - pz0, 'brick'));
  for (let x = px0 + 1.5; x < hx - 0.8; x += 2.75) {
    windowOn(parts, PF, x, yM + 0.15, 1.3, 2.3, { trim: 'cream', lintel: 'flat' });
    windowOn(parts, PF, x, yM + 3.85, 1.15, 1.6, { trim: 'cream', lintel: 'none' });
  }
  for (let z = pz0 + 1.6; z < hz - 0.8; z += 2.8) {
    windowOn(parts, PS, z, yM + 0.15, 1.3, 2.3, { trim: 'cream', lintel: 'flat' });
    windowOn(parts, PS, z, yM + 3.85, 1.15, 1.6, { trim: 'cream', lintel: 'none' });
  }
  parts.push(onFace(PF, (px0 + hx) / 2 - 0.2, yP - 0.35, hx - px0 + 0.4, 0.35, 0.4, 'limestone'));
  parts.push(onFace(PS, (pz0 + hz) / 2 - 0.2, yP - 0.35, hz - pz0 + 0.4, 0.35, 0.4, 'limestone'));
  // Terrace life: planters, a table under a cream umbrella.
  for (const [tx, tz] of [[-13.6, -6], [-13.6, 4], [-6, -9.6], [6, -9.6]] as const) {
    parts.push(box(tx, yM + 0.6, tz, 0.9, 0.55, 0.9, 'bark'));
    parts.push(sphere(tx, yM + 1.0, tz, 1.1, r() < 0.5 ? 'leaf' : 'leafDeep', 0.9));
  }
  parts.push(cylinder(9.5, yM + 0.6, -9.7, 0.8, 0.72, 'iron'));
  parts.push(cylinder(9.5, yM + 0.6, -9.7, 0.06, 2.3, 'iron'));
  parts.push(cone(9.5, yM + 2.5, -9.7, 2.2, 0.55, 'cream'));
  // Roof: elevator bulkhead, vents, the water tower.
  parts.push(box(-4, yP, 5, 4.2, 3.0, 4.0, 'brick'));
  parts.push(box(-4, yP + 3.0, 5, 4.5, 0.2, 4.3, 'limestone'));
  parts.push(cylinder(2, yP, -2, 0.3, 1.2, 'iron'), cylinder(3, yP, -2, 0.3, 0.9, 'iron'));
  waterTower(parts, 9, yP, 5.5, r);

  // Fire escapes zig-zagging down the side street.
  for (const zc of [-4.05, 4.05]) {
    const xo = -hx - 1.15;
    for (let k = 0; k < nUp; k++) {
      const y = yB + k * sh;
      const dir = k % 2 === 0 ? 1 : -1;
      parts.push(box(-hx - 0.6, y, zc, 1.2, 0.06, 4.8, 'iron'));
      parts.push(box(xo, y + 0.95, zc, 0.05, 0.05, 4.8, 'iron'));
      for (const ze of [zc - 2.4, zc + 2.4]) parts.push(box(-hx - 0.6, y + 0.95, ze, 1.15, 0.05, 0.05, 'iron'));
      for (let j = 0; j < 3; j++) parts.push(box(xo, y, zc - 2.4 + j * 2.4, 0.05, 0.98, 0.05, 'iron'));
      for (const zb of [zc - 1.9, zc + 1.9]) parts.push(barXY(zb, -hx, y - 0.9, -hx - 1.1, y, 0.06, 0.06, 'iron'));
      if (k < nUp - 1) parts.push(barYZ(-hx - 0.85, y + 0.06, zc + dir * 1.7, y + sh, zc - dir * 0.7, 0.55, 0.08, 'iron'));
    }
    // Counterweighted drop ladder below, gooseneck ladder to the roof above.
    for (const lz of [zc + 1.48, zc + 1.92]) parts.push(box(-hx - 0.9, 4.6, lz, 0.05, 3.4, 0.05, 'iron'));
    for (let y = 5.0; y < 8; y += 0.6) parts.push(box(-hx - 0.9, y, zc + 1.7, 0.04, 0.04, 0.44, 'iron'));
    for (const lz of [zc - 1.92, zc - 1.48]) parts.push(box(-hx - 1.12, yM - sh, lz, 0.05, sh + 2.6, 0.05, 'iron'));
  }

  // The blank party wall carries a faded painted sign.
  parts.push(onFace(P, 0, 18, 13, 6, 0.02, 'cream'));
  parts.push(onFace(P, -1.2, 21.6, 9.5, 1.1, 0.04, 'brick'));
  parts.push(onFace(P, -2.4, 19.6, 6.5, 0.7, 0.04, 'brick'));
  parts.push(onFace(P, 0, 18.6, 11, 0.25, 0.04, 'brick'));

  return { name: 'prewar-apartment', parts, footprint: [hx + 1.4, hz + 3.7] };
}

/* ── Broadway storefronts ─────────────────────────────────────────── */

/**
 * A row of one- and two-storey Broadway shops (6 m each) facing −z: shop
 * windows over stall risers, doors, roll-down shutter boxes (one still half
 * down this morning), sign bands, striped awnings, blade signs, gooseneck
 * lamps, and a planter or A-frame on the sidewalk.
 */
export function storefronts(opts: { seed: number; shops?: number }): Prop {
  const r = mulberry32(opts.seed);
  const n = Math.max(2, Math.min(6, Math.round(opts.shops ?? 3 + Math.floor(r() * 3))));
  const W = 6, D = 12, zf = -D / 2;
  const F: Face = { axis: 'z', plane: zf, sign: -1 };
  const parts: Part[] = [];
  const x0 = (-n * W) / 2;
  let redUsed = false;
  const halfDown = Math.floor(r() * n);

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
    for (const s of [-1, 1]) {
      parts.push(onFace(F, cx + s * 2.8, 0, 0.4, 4.4, 0.2, pil));
      parts.push(onFace(F, cx + s * 2.8, 4.4, 0.55, 0.2, 0.28, pil));
    }
    // Shop window over a stall riser, mullions, transom.
    parts.push(onFace(F, xw, 0, ww, 0.55, 0.1, pick(r, ['granite', 'bark', 'iron'] as const)));
    parts.push(onFace(F, xw, 0.55, ww, 2.45, 0.03, 'glass'));
    parts.push(onFace(F, xw, 0.55, ww + 0.08, 0.07, 0.09, frame));
    for (const m of r() < 0.5 ? [0] : [-1 / 6, 1 / 6]) parts.push(onFace(F, xw + m * ww * 2, 0.55, 0.07, 2.45, 0.07, frame));
    if (r() < 0.7) parts.push(onFace(F, xw + (r() - 0.5) * ww * 0.6, 1.3, 0.45, 0.6, 0.05, 'cream')); // poster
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
    // Sign band with lettering.
    parts.push(onFace(F, cx, 3.85, 5.5, 0.8, 0.14, 'cream'));
    const words = 1 + Math.floor(r() * 3);
    const total = 3.6;
    let wx = cx - total / 2;
    for (let k = 0; k < words; k++) {
      const len = total / words - 0.25;
      parts.push(onFace(F, wx + len / 2, 4.08, len * (0.7 + r() * 0.3), 0.34, 0.17, 'iron'));
      wx += total / words;
    }
    for (const s of [-1, 1]) {
      // Gooseneck lamps over the sign.
      const [lx, lz] = facePoint(F, cx + s * 1.9, 0.35);
      parts.push(barYZ(lx, 4.75, zf, 4.85, lz, 0.04, 0.04, 'iron'));
      parts.push(cone(lx, 4.62, lz, 0.32, 0.22, 'iron'));
    }
    // Awning: tilted fabric, valance, stripes, iron arms. At most one red.
    let aw: Tone = pick(r, ['columbia', 'cream', 'columbia', 'cream'] as const);
    if (!redUsed && r() < 0.3) { aw = 'red'; redUsed = true; }
    const stripe: Tone = aw === 'cream' ? 'columbia' : 'cream';
    parts.push(barYZ(cx, 3.45, zf, 2.85, zf - 1.6, 5.4, 0.05, aw));
    parts.push(box(cx, 2.53, zf - 1.62, 5.4, 0.32, 0.04, aw));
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
    // Upper storey, or roof clutter on a one-storey shop.
    if (two) {
      for (const du of [-1.8, 0, 1.8]) windowOn(parts, F, cx + du, 5.4, 1.2, 1.8, { trim: pil === 'granite' ? 'limestone' : pil, wall: body, lintel: 'flat', sash: true, ac: r() < 0.25 });
    } else {
      parts.push(box(cx + (r() - 0.5) * 2, h, 2, 1.2, 0.9, 0.9, 'granite'));
      parts.push(cylinder(cx + 1.6, h, 3.5, 0.25, 1.1, 'iron'));
    }
    // Cornice and coping.
    const ct: Tone = pick(r, ['cream', 'iron', 'limestone'] as const);
    parts.push(onFace(F, cx, h - 0.75, W, 0.15, 0.2, ct));
    for (let k = 0; k < 4; k++) parts.push(onFace(F, cx - 2.4 + k * 1.6, h - 0.6, 0.18, 0.45, 0.42, ct));
    parts.push(onFace(F, cx, h - 0.15, W, 0.27, 0.48, ct));
    // Sidewalk: a planter or an A-frame.
    const sx = cx - ds * 1.4, sz = zf - 1.6;
    if (r() < 0.5) {
      parts.push(box(sx, 0, sz, 1.3, 0.55, 0.55, pick(r, ['bark', 'granite'] as const)));
      for (const px of [-0.35, 0.05, 0.4]) parts.push(sphere(sx + px, 0.4, sz, 0.55 + r() * 0.15, r() < 0.5 ? 'leaf' : 'leafDeep', 0.85));
    } else {
      for (const s of [-1, 1]) {
        parts.push({ shape: 'box', at: [sx, 0, sz + s * 0.22], size: [0.62, 0.95, 0.04], rot: [-s * 0.24, 0, 0], tone: 'bark' });
      }
      parts.push({ shape: 'box', at: [sx, 0.18, sz - 0.22 + 0.18 * Math.sin(0.24) - 0.035], size: [0.5, 0.62, 0.03], rot: [0.24, 0, 0], tone: 'iron' });
    }
  }

  return { name: 'broadway-storefronts', parts, footprint: [(n * W) / 2 + 0.2, -zf + 2.5] };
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
  // Acorn lamps on the park side of the promenade.
  for (let zl = 7.5; zl < L; zl += 15) {
    const x = -5.9;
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
