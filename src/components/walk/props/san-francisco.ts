/**
 * San Francisco, the walk's other anchor city: the Golden Gate Bridge, the
 * Transamerica Pyramid, the Ferry Building, Salesforce Tower, two kinds of
 * Victorian row, a cable car and an Embarcadero palm.
 *
 * Landmarks are authored as 40–45 m models (the bridge, the pyramid and
 * Salesforce Tower are far taller in life); the houses, the cable car and the
 * palm are true size. Silhouettes come first, then facade rhythm. Plain data
 * in metres, fronts facing −z (see ../kit.ts), deterministic for a seed.
 */
import { box, cone, cylinder, dome, mulberry32, pyramid, rowX, sphere, steps, torus, type Part, type Prop, type Tone } from '../kit';
import { pediment, place, roll } from './classical';
import { barOn, downpipe, louvre, meters, onFace, serviceDoor, wallLamp, wallWindow, type Face } from './walls';

type P3 = [number, number, number];
type P2 = [number, number];

/* ── Geometry helpers ─────────────────────────────────────────────── */

/**
 * A straight member from p0 to p1: `w` across it, kept level, and `t` in the
 * upright plane it lies in. A vertical member has `w` along x and `t` along z.
 */
function strut(p0: P3, p1: P3, w: number, t: number, tone: Tone, shape: 'box' | 'cylinder' | 'cone' = 'box'): Part {
  const v = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]] as const;
  const L = Math.hypot(...v), flat = Math.hypot(v[0], v[2]);
  const [dx, dy, dz] = [v[0] / L, v[1] / L, v[2] / L];
  const [sx, sz] = flat < 1e-6 ? [1, 0] : [v[2] / flat, -v[0] / flat];
  // The part's axes are side, along, side × along; read three's XYZ Euler angles off that matrix.
  const zx = -sz * dy, zy = sz * dx - sx * dz, zz = sx * dy;
  const ry = Math.asin(Math.max(-1, Math.min(1, zx)));
  const rot: P3 = Math.abs(zx) < 0.999999 ? [Math.atan2(-zy, zz), ry, Math.atan2(-dx, sx)] : [Math.atan2(dz, dy), ry, 0];
  return { shape, at: p0, size: [w, L, t], rot, tone };
}

/** A box laid on a wall whose face is at zf (outward −z), `proud` metres out and tucked 5 cm in. */
const on = (x: number, y: number, zf: number, w: number, h: number, proud: number, tone: Tone): Part => box(x, y, zf - (proud - 0.05) / 2, w, h, proud + 0.05, tone);

/** A disc on the same wall, centred at (x, y). */
const disc = (x: number, y: number, zf: number, diameter: number, proud: number, tone: Tone): Part => roll(x, y, zf - proud, diameter, proud + 0.05, tone);

/** A box whose outer face stands `out` metres in front of the segment p0 → p1 (x–z; a segment running +x faces −z). */
function panel(p0: P2, p1: P2, y: number, h: number, out: number, d: number, tone: Tone, trim = 0): Part {
  const dx = p1[0] - p0[0], dz = p1[1] - p0[1], L = Math.hypot(dx, dz);
  const c = out - d / 2;
  return box((p0[0] + p1[0]) / 2 + (dz / L) * c, y, (p0[1] + p1[1]) / 2 - (dx / L) * c, L - 2 * trim, h, d, tone, Math.atan2(-dz, dx));
}

/** The same wall seen from all four sides of a square plan centred on (x, z). */
const allRound = (parts: Part[], x: number, z: number): Part[] => [0, Math.PI / 2, Math.PI, -Math.PI / 2].flatMap((a) => place(parts, x, z, a));

/** A square with rounded corners, `half` from centre to face, corner radius `r`. */
const rounded = (y: number, h: number, half: number, r: number, tone: Tone): Part[] => [
  box(0, y, 0, 2 * half, h, 2 * (half - r), tone),
  box(0, y, 0, 2 * (half - r), h, 2 * half, tone),
  ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => cylinder(sx * (half - r), y, sz * (half - r), 2 * r, h, tone))),
];

/* ── Golden Gate Bridge ───────────────────────────────────────────── */

/** The bridge's working lines, metres: tower top, roadway, cable planes at ±cableZ, spans out to ±span. */
export const GATE = { top: 44, deck: 13, cableZ: 4.6, span: 40, cableEnd: 14.4 } as const;

/** Height of the main cable at x: a parabola from the saddle, level by the far end. */
export const gateCableY = (x: number) => GATE.cableEnd + (GATE.top - 0.4 - GATE.cableEnd) * (1 - Math.min(1, Math.abs(x) / GATE.span)) ** 2;

/**
 * One tower of the bridge with half a span each way. The roadway runs along
 * x, so the front (−z) is the postcard elevation, and looking along x shows
 * the portal: two legs stepping in as they rise, tied by four deep struts.
 */
export function goldenGate(): Prop {
  const { top, deck, cableZ, span } = GATE;
  const p: Part[] = [];

  // Pier and fender.
  p.push(box(0, -1, 0, 7.4, 2.2, 14.6, 'granite'), box(0, 1.2, 0, 5.4, 1.4, 12.8, 'limestone'));

  // Legs: each stage a core with a narrower rib proud on every face, stepping in at each strut.
  const stages = [
    { y: 2.6, to: 15.6, w: 3.1, d: 2.3 },
    { y: 15.6, to: 24.6, w: 2.7, d: 2.0 },
    { y: 24.6, to: 32.4, w: 2.3, d: 1.75 },
    { y: 32.4, to: 38.8, w: 1.95, d: 1.5 },
    { y: 38.8, to: top - 0.8, w: 1.6, d: 1.25 },
  ];
  for (const s of [-1, 1]) {
    for (const g of stages) {
      p.push(box(0, g.y, s * cableZ, g.w, g.to - g.y, g.d, 'red'));
      p.push(box(0, g.y, s * cableZ, g.w * 0.56, g.to - g.y - 0.25, g.d + 0.36, 'red'), box(0, g.y, s * cableZ, g.w + 0.36, g.to - g.y - 0.25, g.d * 0.5, 'red'));
    }
    // Saddle housing and the aviation beacon.
    p.push(box(0, top - 0.8, s * cableZ, 2.1, 0.8, 1.55, 'red'), cylinder(0, top, s * cableZ, 0.28, 0.7, 'iron'), sphere(0, top + 0.6, s * cableZ, 0.6, 'cream'));
  }

  // Portal struts above the road: a deep fluted panel, a coping, haunches stepping into the legs.
  for (const [i, g] of stages.slice(1).entries()) {
    const h = 2.7 - i * 0.35, y = g.to - h - (i === 3 ? 0 : 0.2), inner = cableZ - g.d / 2, w = g.w * 0.62;
    p.push(box(0, y, 0, w, h, 2 * inner + 0.2, 'red'), box(0, y + h - 0.3, 0, w + 0.34, 0.3, 2 * inner + 0.1, 'red'));
    for (const z of [-0.6, -0.2, 0.2, 0.6]) p.push(box(0, y + 0.3, z * inner, w + 0.2, h - 0.75, 0.3, 'red'));
    for (const s of [-1, 1]) p.push(box(0, y - 0.55, s * (inner - 0.4), w - 0.12, 0.65, 0.9, 'red'), box(0, y - 1.1, s * (inner - 0.18), w - 0.22, 0.65, 0.46, 'red'));
  }
  // Below the road: a cross strut and two crossed braces, each pair set apart so they never share a face.
  const inner0 = cableZ - 1.15;
  p.push(box(0, 6.6, 0, 1.3, 0.7, 2 * inner0 + 0.2, 'red'));
  for (const [y0, y1] of [[2.8, 6.7], [7.2, 11.2]] as const)
    for (const s of [-1, 1]) p.push(strut([s * 0.36, y0, -s * inner0], [s * 0.36, y1, s * inner0], 0.6, 0.5, 'red'));

  // Roadway through the portal; sidewalks and stiffening trusses start clear of the legs.
  const pitch = 3.2, bays = 12, x0 = 1.6;
  p.push(box(0, deck - 0.7, 0, 2 * span, 0.7, 6.4, 'red'), box(0, deck, 0, 2 * span, 0.08, 5.7, 'asphalt'));
  for (const x of [-32, -24, -16, -8, 8, 16, 24, 32]) p.push(box(x, deck + 0.06, 0, 3.2, 0.05, 0.16, 'cream'));
  for (const sx of [-1, 1])
    for (const s of [-1, 1]) {
      const len = bays * pitch, cx = sx * (x0 + len / 2), z = s * cableZ;
      p.push(box(cx, deck - 0.45, s * (cableZ - 0.72), len, 0.6, 1.45, 'red')); // sidewalk
      p.push(box(cx, deck + 0.98, z, len, 0.12, 0.14, 'red')); // handrail
      p.push(box(cx, deck - 2.5, z, len, 0.32, 0.4, 'red')); // bottom chord
      for (let i = 0; i < bays; i++) {
        const a = sx * (x0 + i * pitch), b = sx * (x0 + (i + 1) * pitch), up = i % 2 === 0;
        p.push(strut([a, up ? deck - 2.3 : deck - 0.3, z], [b, up ? deck - 0.3 : deck - 2.3, z], 0.24, 0.24, 'red'));
      }
      // Main cable, and suspenders down to the sidewalk's edge.
      const seg = 11;
      for (let i = 0; i < seg; i++) {
        const a = sx * (span * i) / seg, b = sx * (span * (i + 1)) / seg;
        p.push({ ...strut([a, gateCableY(a), z], [b, gateCableY(b), z], 0.5, 0.5, 'red', 'cylinder'), cable: true });
      }
      for (let i = 1; i <= 10; i++) {
        const x = sx * (x0 + i * pitch);
        p.push(box(x, deck, z, 0.13, gateCableY(x) - deck, 0.13, 'red'));
      }
    }

  // Under the road: floor beams from truss to truss, so the deck reads as steel from the water.
  for (const sx of [-1, 1]) for (let i = 1; i <= bays; i += 2) p.push(box(sx * (x0 + i * pitch), deck - 1.3, 0, 0.36, 0.62, 2 * cableZ - 0.4, 'red'));
  // The pier's stepped fender and landing ladders; belts of riveted plate where each leg's stages meet.
  for (const s of [-1, 1]) {
    p.push(box(0, -1, s * 5.4, 8.2, 1.5, 3.0, 'granite'), box(s * 3.72, -0.6, 0, 0.16, 2.2, 0.9, 'iron'));
    for (const g of stages.slice(0, 4)) p.push(box(0, g.to - 0.34, s * cableZ, g.w + 0.5, 0.34, g.d + 0.5, 'red'));
    p.push(box(0, 2.6, s * cableZ, 3.66, 0.6, 2.86, 'red'));
  }

  // Concrete pylons take the cables at each end of the span.
  for (const sx of [-1, 1]) {
    for (const s of [-1, 1]) {
      const x = sx * 41, z = s * cableZ;
      p.push(box(x, -1, z, 3, 13.4, 2.6, 'limestone'), box(x, 12.4, z, 2.6, 3.4, 2.2, 'limestone'), box(x, 15.8, z, 1.9, 1.1, 1.6, 'limestone'), box(x, 1.5, z, 1.3, 13.2, 2.84, 'limestone'));
      p.push(box(x, 5.4, z, 3.2, 0.4, 2.98, 'limestone'), box(x, 9.4, z, 3.2, 0.4, 2.98, 'limestone')); // cast joints
    }
    p.push(box(sx * 41, 7.4, 0, 2, 4.8, 7, 'limestone'));
  }
  return { name: 'golden-gate', parts: p, footprint: [42.6, 7.3] };
}

/* ── Transamerica Pyramid ─────────────────────────────────────────── */

/** Tip height, base width, and where the ground-floor truss hands over to the pyramid. */
export const PYRAMID = { tip: 44, base: 10.4, spring: 3.3 } as const;
/** Half the pyramid's width at height y. */
export const pyramidHalf = (y: number) => (PYRAMID.base / 2) * (1 - y / PYRAMID.tip);

/** William Pereira's needle: splayed truss legs, ribbon floors, two upright wings, a louvred spire. */
export function transamerica(): Prop {
  const { tip, base, spring } = PYRAMID;
  const p: Part[] = [];
  const hs = pyramidHalf(spring), hb = base / 2;

  // Plinth, recessed lobby, and the zigzag of leaning legs carrying the walls.
  p.push(box(0, 0, 0, base + 1.6, 0.3, base + 1.6, 'granite'), box(0, 0.3, 0, base - 3, spring - 0.3, base - 3, 'glass'));
  const legs = 4;
  for (const k of [0, 1, 2, 3]) {
    const turn = ([x, y, z]: P3): P3 => (k === 0 ? [x, y, z] : k === 1 ? [-z, y, x] : k === 2 ? [-x, y, -z] : [z, y, -x]);
    for (let i = 0; i < legs; i++) {
      const mid = -hb + (base * (i + 0.5)) / legs;
      // Pairs lean together to a head under each quarter of the wall.
      for (const s of [-1, 1]) p.push(strut(turn([mid + s * (base / legs / 2 - 0.28), 0.25, -hb + 0.25]), turn([mid * (hs / hb), spring + 0.1, -hs + 0.3]), 0.38, 0.38, 'cream'));
    }
  }
  // The lobby on each side: mullions and a transom through the glass, bronze doors under a thin canopy; redwoods in tubs at two corners.
  const lb = base - 3;
  for (const u of [-2.7, -1.35, 1.35, 2.7]) p.push(box(u, 0.3, 0, 0.13, spring - 0.3, lb + 0.12, 'bronze'), box(0, 0.3, u, lb + 0.12, spring - 0.3, 0.13, 'bronze'));
  p.push(box(0, 0.3, 0, lb + 0.2, 0.3, lb + 0.2, 'granite'), box(0, 2.35, 0, lb + 0.16, 0.14, lb + 0.16, 'bronze'));
  p.push(...allRound([on(0, 0.3, -lb / 2, 1.7, 1.95, 0.12, 'bronze'), ...[-0.4, 0.4].map((x) => on(x, 0.5, -lb / 2, 0.58, 1.6, 0.16, 'glass')), on(0, 2.3, -lb / 2, 2.6, 0.2, 0.9, 'cream')], 0, 0));
  for (const s of [-1, 1]) p.push(box(s * 5.4, 0.3, s * 5.4, 0.9, 0.5, 0.9, 'granite'), cone(s * 5.4, 0.7, s * 5.4, 1.0, 2.6, 'leafDeep'));
  p.push(box(0, spring - 0.12, 0, 2 * hs + 0.34, 0.62, 2 * hs + 0.34, 'cream'));

  // The body, solid to the tip.
  p.push(pyramid(0, spring, 0, 2 * hs, tip - spring, 2 * hs, 'cream'));

  // Ribbon windows: one slab per floor through each pair of faces, short of the corners.
  const crown = 34;
  for (let y = spring + 1.05; y < crown - 1; y += 1.62) {
    const h = pyramidHalf(y) + 0.02, w = 2 * h * 0.84;
    p.push(box(0, y, 0, w, 0.82, 2 * h, 'glass'), box(0, y, 0, 2 * h, 0.82, w, 'glass'));
  }
  // Piers dividing the ribbons run up the slope until the corner cuts them off.
  for (const u of [-3.45, -2.3, -1.15, 0, 1.15, 2.3, 3.45]) {
    const y1 = Math.min(crown - 0.4, tip * (1 - (Math.abs(u) + 0.3) / hb));
    if (y1 < spring + 3) continue;
    for (const s of [-1, 1]) {
      p.push(strut([u, spring + 0.4, s * (pyramidHalf(spring + 0.4) + 0.02)], [u, y1, s * (pyramidHalf(y1) + 0.02)], 0.24, 0.24, 'cream'));
      p.push(strut([s * (pyramidHalf(spring + 0.4) + 0.02), spring + 0.4, u], [s * (pyramidHalf(y1) + 0.02), y1, u], 0.24, 0.24, 'cream'));
    }
  }

  // The wings: lift and stair shafts standing plumb while the walls lean away from them.
  const wy = 19.5, wTop = 32.6, out = pyramidHalf(wy) + 0.12;
  for (const s of [-1, 1]) {
    p.push(box((s * out) / 2, wy, 0, out, wTop - wy, 1.7, 'cream'));
    p.push({ shape: 'wedge', at: [(s * out) / 2, wTop, 0], size: [1.7, 1.5, out], rot: [0, (-s * Math.PI) / 2, 0], tone: 'cream' });
    for (const z of [-0.45, 0.45]) p.push(box(s * (out + 0.01), wy + 0.7, z, 0.08, wTop - wy - 1.4, 0.2, 'glass'));
  }

  // The louvred spire: shadow lines, then the beacon.
  p.push(box(0, crown - 0.2, 0, 2 * pyramidHalf(crown - 0.2) + 0.26, 0.3, 2 * pyramidHalf(crown - 0.2) + 0.26, 'granite'));
  for (let y = crown + 0.8; y < tip - 2.4; y += 0.85) p.push(box(0, y, 0, 2 * pyramidHalf(y) + 0.06, 0.16, 2 * pyramidHalf(y) + 0.06, 'granite'));
  p.push(cylinder(0, tip - 0.7, 0, 0.1, 1.5, 'iron'), sphere(0, tip + 0.7, 0, 0.3, 'cream'));
  return { name: 'transamerica', parts: p, footprint: [base / 2 + 0.8, base / 2 + 0.8] };
}

/* ── Ferry Building ───────────────────────────────────────────────── */

/** One arcade bay: a round-headed opening between piers, `w` wide, springing at `spring`. */
function archBay(x: number, y: number, zf: number, w: number, spring: number, pier: number, tone: Tone): Part[] {
  return [
    disc(x, y + spring, zf, w + 0.5, 0.16, tone),
    disc(x, y + spring, zf, w, 0.2, 'glass'),
    on(x, y, zf, w, spring, 0.21, 'glass'),
    on(x, y, zf, 0.12, spring + w / 2 - 0.05, 0.25, 'cream'),
    on(x, y + spring - 0.1, zf, w, 0.14, 0.27, 'cream'),
    ...[-1, 1].map((s) => on(x + (s * (w + pier)) / 2, y, zf, pier, spring + 0.12, 0.3, tone)),
  ];
}

/** The 1898 terminal: a long arcade on the Embarcadero, its clock tower after Seville's Giralda. */
export function ferryBuilding(): Prop {
  const p: Part[] = [];
  const L = 31, zf = -6, D = 12, H = 9.4, T: Tone = 'limestone';

  // The long hall: base, body, cornice, and a gabled roof with its glazed nave running the length.
  p.push(box(0, -1, 0, 2 * L + 1, 1.35, D + 1, 'granite'), box(0, 0.35, 0, 2 * L, H - 0.35, D, T));
  p.push(box(0, H - 0.75, 0, 2 * L + 0.5, 0.28, D + 0.5, T), box(0, H, 0, 2 * L + 1.1, 0.36, D + 1.1, T));
  for (const s of [-1, 1]) p.push({ shape: 'wedge', at: [0, H + 0.36, (s * D) / 4], size: [2 * L - 0.4, 2, D / 2], rot: s > 0 ? [0, Math.PI, 0] : undefined, tone: 'slate' });
  p.push(box(0, H + 0.36, 0, 2 * L - 3, 2.5, 3.4, T), box(0, H + 1.5, 0, 2 * L - 3.4, 1.0, 3.5, 'glass'));
  for (const s of [-1, 1]) p.push({ shape: 'wedge', at: [0, H + 2.86, s * 0.95], size: [2 * L - 2.6, 0.9, 1.9], rot: s > 0 ? [0, Math.PI, 0] : undefined, tone: 'slate' });
  p.push(...rowX(17, -L + 3, L - 3, (x) => [box(x, H + 1.4, 0, 0.2, 1.25, 3.62, T)]));

  // Eight bays each side of the pavilion: the arcade below, paired windows above.
  const pitch = 3.05, first = 6.55;
  for (const s of [-1, 1])
    for (let i = 0; i < 8; i++) {
      const x = s * (first + i * pitch);
      p.push(...archBay(x, 0.35, zf, 2.1, 3.1, 0.42, T));
      for (const u of [-0.5, 0.5]) p.push(on(x + u, 6.15, zf, 0.72, 1.9, 0.06, 'glass'));
      p.push(on(x, 5.9, zf, 2.1, 0.24, 0.24, T));
    }
  // The side toward the water: a plain window over a wide door in every bay.
  const wide = first + 7 * pitch;
  p.push(...rowX(19, -wide, wide, (x, i) => place([
    // Freight doors every third bay, glazed ones between; a framed pair of lights over each.
    on(0, 0.35, 0, 2.3, 3.75, 0.08, i % 3 ? 'cream' : T), on(0, 0.35, 0, 1.96, 3.55, 0.12, i % 3 ? 'glass' : 'copper'),
    ...(i % 3 ? [on(0, 0.35, 0, 0.14, 3.5, 0.16, 'cream'), on(0, 2.7, 0, 2.0, 0.14, 0.18, 'cream')] : [on(0, 1.5, 0, 1.88, 0.12, 0.16, 'iron'), on(0, 2.7, 0, 1.88, 0.12, 0.16, 'iron')]),
    on(0, 6, 0, 2.0, 2.0, 0.08, 'cream'), on(-0.48, 6.12, 0, 0.8, 1.76, 0.12, 'glass'), on(0.48, 6.12, 0, 0.8, 1.76, 0.12, 'glass'),
  ], x, -zf, Math.PI)));
  // Pilasters between the bays, one sill, a string course, and a long glazed canopy over the gangways.
  p.push(...rowX(10, -wide - pitch / 2, wide + pitch / 2, (x) => [box(x, 0.35, -zf + 0.1, 0.5, H - 1.1, 0.5, T)]));
  p.push(box(0, 5.68, -zf + 0.09, 2 * L + 0.1, 0.26, 0.46, T), box(0, 4.5, -zf + 0.4, 2 * L - 4, 0.2, 1.5, 'iron'), box(0, 4.7, -zf + 0.38, 2 * L - 4.4, 0.1, 1.3, 'glass'), box(0, 0.35, -zf + 0.03, 2 * L + 0.04, 0.5, 0.3, 'granite'));
  p.push(box(0, 5.15, zf - 0.09, 2 * L + 0.1, 0.3, 0.42, T)); // string course
  for (const s of [-1, 1]) p.push(...place([-3.4, 0, 3.4].flatMap((u) => archBay(u, 0.35, 0, 2.1, 3.1, 0.42, T)), s * L, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2));

  // The two ends: quoined corners, the string course, a pair of lights over every arch and an oculus in the gable.
  for (const s of [-1, 1] as const) {
    const E: Face = { axis: 'x', plane: s * L, sign: s };
    p.push(onFace(E, 0, 5.15, D + 0.2, 0.3, 0.3, T), onFace(E, 0, 0.35, D - 0.1, 0.5, 0.14, 'granite'));
    for (const u of [-3.4, 0, 3.4]) {
      p.push(onFace(E, u, 6.15, 1.9, 1.95, 0.07, 'cream'), onFace(E, u, 5.94, 2.2, 0.22, 0.24, T));
      for (const e of [-0.46, 0.46]) p.push(onFace(E, u + e, 6.27, 0.76, 1.7, 0.11, 'glass'));
    }
    for (const z of [-5.55, 5.55]) for (let k = 0; k < 5; k++) p.push(onFace(E, z, 0.95 + k * 1.6, k % 2 ? 0.7 : 1.0, 0.95, 0.2, T));
    p.push(...wallLamp(E, -1.7, 3.0), ...wallLamp(E, 1.7, 3.0));
  }

  // Entrance pavilion: three tall arches under a parapet.
  const zp = zf - 1.3, PW = 10, PH = 11.6;
  p.push(box(0, 0, zp + 2.8, PW, PH, 5.6, T), box(0, PH, zp + 2.8, PW + 0.8, 0.4, 6.4, T), box(0, PH + 0.4, zp + 2.8, PW - 0.4, 0.8, 5.2, T));
  p.push(...[-3, 0, 3].flatMap((x) => archBay(x, 0.35, zp, 2.2, 6, 0.6, T)));
  p.push(on(0, 8.55, zp, PW + 0.2, 0.3, 0.36, T), on(0, 9.2, zp, 7.6, 1.3, 0.12, 'cream'));
  for (const s of [-1, 1]) p.push(on(s * 4.65, 0, zp, 0.66, 8.6, 0.42, T));
  for (const s of [-1, 1]) p.push(on(s * 1.5, 0.35, zp, 0.5, 0.9, 0.36, 'granite'), box(s * (PW / 2 + 0.02), 8.55, zp + 0.65, 0.36, 0.3, 1.3, T));

  // Clock tower: shaft, clock, then arcaded stages shrinking to a dome and flagstaff.
  const tz = zp + 3.6, half = 2.9;
  p.push(box(0, PH, tz, 2 * half, 24 - PH, 2 * half, T));
  const shaft: Part[] = [
    ...[-1.5, 0, 1.5].map((x) => on(x, 13.2, -half, 0.62, 5, 0.06, 'glass')),
    ...[-1, 1].map((s) => on(s * (half - 0.35), 12.4, -half, 0.72, 11.2, 0.16, T)),
    on(0, 18.6, -half, 2 * half + 0.1, 0.28, 0.24, T),
    disc(0, 21.3, -half, 4.3, 0.2, 'bronze'),
    disc(0, 21.3, -half, 3.7, 0.28, 'cream'),
    // Ten past ten, read from the street (+x is the reader's left).
    { shape: 'box', at: [0, 21.3, -half - 0.3], size: [0.24, 1.05, 0.1], rot: [0, 0, -Math.PI / 3.4], tone: 'iron' },
    { shape: 'box', at: [0, 21.3, -half - 0.34], size: [0.17, 1.55, 0.1], rot: [0, 0, Math.PI / 3], tone: 'iron' },
  ];
  p.push(...allRound(shaft, 0, tz));
  p.push(box(0, 24, tz, 2 * half + 1, 0.4, 2 * half + 1, T), box(0, 24.4, tz, 2 * half + 0.3, 0.6, 2 * half + 0.3, T));
  const stage = (y: number, h: number, a: number, n: number) => {
    p.push(box(0, y, tz, 2 * a - 0.7, h, 2 * a - 0.7, 'glass'));
    const step = (2 * a - 0.5) / n;
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) {
      const u = -a + 0.25 + i * step;
      p.push(box(u, y, tz + s * (a - 0.25), 0.5, h, 0.5, T));
      if (i > 0 && i < n) p.push(box(s * (a - 0.25), y, tz + u, 0.5, h, 0.5, T));
    }
    p.push(box(0, y + h, tz, 2 * a + 0.7, 0.36, 2 * a + 0.7, T), box(0, y + h - 0.45, tz, 2 * a - 0.12, 0.5, 2 * a - 0.12, T));
  };
  stage(25, 3.6, 2.4, 3);
  stage(28.96, 2.8, 1.75, 2);
  p.push(cylinder(0, 32.12, tz, 2.0, 2.3, 'glass'));
  for (let i = 0; i < 8; i++) p.push(cylinder(1.12 * Math.cos((i * Math.PI) / 4), 32.12, tz + 1.12 * Math.sin((i * Math.PI) / 4), 0.32, 2.3, T));
  p.push(cylinder(0, 34.42, tz, 2.9, 0.34, T), dome(0, 34.76, tz, 2.5, 'slate', 1.15), cylinder(0, 36.1, tz, 0.62, 0.7, T), cone(0, 36.8, tz, 0.8, 0.6, 'slate'));
  p.push(cylinder(0, 37.3, tz, 0.13, 4, 'iron'), box(0.83, 40.1, tz, 1.6, 1, 0.06, 'columbia'));
  return { name: 'ferry-building', parts: p, footprint: [L + 0.6, 7.8] };
}

/* ── Salesforce Tower ─────────────────────────────────────────────── */

export const SALESFORCE = { top: 44, half: 4.2, topHalf: 2.8 } as const;
/** Half the tower's width at height y: plumb at first, then curving in like a thumb. */
export const salesforceHalf = (y: number) => SALESFORCE.half - (SALESFORCE.half - SALESFORCE.topHalf) * Math.max(0, Math.min(1, (y - 6) / (SALESFORCE.top - 6))) ** 1.8;

/** Pelli's rounded obelisk: glass floors between pale sunshades, an open crown with a slot in each face. */
export function salesforceTower(): Prop {
  const p: Part[] = [];
  const { top } = SALESFORCE;
  const crown = 37.4, floor = 2.2;
  p.push(box(0, 0, 0, 11, 0.3, 11, 'granite'), ...rounded(0.3, 2.9, SALESFORCE.half - 0.55, 1.4, 'glass'));
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    const u = -2.7 + i * 1.8;
    p.push(box(u, 0.3, s * 3.95, 0.34, 2.9, 0.34, 'cream'), box(s * 3.95, 0.3, u, 0.34, 2.9, 0.34, 'cream'));
  }
  // The lobby all round: a stone kerb, a transom, a pair of doors under a canopy on every side; planting at two corners.
  const lh = SALESFORCE.half - 0.55;
  p.push(...rounded(0.3, 0.3, lh + 0.08, 1.45, 'granite'), box(0, 2.3, 0, 2 * lh + 0.12, 0.13, 4.4, 'granite'), box(0, 2.3, 0, 4.4, 0.13, 2 * lh + 0.12, 'granite'));
  p.push(...allRound([on(0, 0.3, -lh, 1.7, 2.0, 0.16, 'slate'), ...[-0.4, 0.4].map((x) => on(x, 0.42, -lh, 0.62, 1.76, 0.2, 'glass')), on(0, 2.42, -lh, 2.7, 0.18, 1.5, 'cream')], 0, 0));
  for (const s of [-1, 1]) p.push(box(s * 4.7, 0.3, -s * 4.7, 1.2, 0.45, 1.2, 'granite'), sphere(s * 4.7, 0.55, -s * 4.7, 1.25, 'leafDeep', 0.9));
  const radius = (h: number) => h * 0.42;
  let y = 3.2;
  for (; y < crown - 0.1; y += floor) {
    const h = salesforceHalf(y + floor);
    p.push(...rounded(y, 0.34, salesforceHalf(y) + 0.1, radius(h), 'cream'), ...rounded(y + 0.34, floor - 0.34, h, radius(h), 'glass'));
  }
  // Upright fins on the flat of each face, a storey at a time so they follow the curve.
  for (let f = 3.2; f < crown - 0.1; f += floor * 2) {
    const h = salesforceHalf(f + floor * 2), w = h - radius(h);
    for (const u of [-0.8, 0, 0.8]) for (const s of [-1, 1]) p.push(box(u * w, f + 0.2, s * (h - 0.02), 0.14, floor * 2 - 0.2, 0.3, 'cream'), box(s * (h - 0.02), f + 0.2, u * w, 0.3, floor * 2 - 0.2, 0.14, 'cream'));
  }
  // The crown: pale screens drawing in faster and faster to a rounded top, slotted on every face.
  const lifts = 6, lift = (top - y) / lifts, from = salesforceHalf(y);
  for (let i = 0; i < lifts; i++) {
    const cy = y + i * lift, a = from * (1 - 0.5 * ((i + 0.6) / lifts) ** 2.6);
    p.push(...rounded(cy, lift, a, radius(a), 'cream'), box(0, cy, 0, 0.9, lift - 0.16, 2 * a + 0.08, 'glass'), box(0, cy, 0, 2 * a + 0.08, lift - 0.16, 0.9, 'glass'));
    for (const u of [-1, 1]) for (const s of [-1, 1]) p.push(box(u * a * 0.36, cy, s * (a - 0.02), 0.14, lift - 0.16, 0.12, 'granite'), box(s * (a - 0.02), cy, u * a * 0.36, 0.12, lift - 0.16, 0.14, 'granite'));
  }
  p.push(cylinder(0, top, 0, 1.6, 0.18, 'granite'), cylinder(0, top, 0, 0.1, 1.2, 'iron'));
  return { name: 'salesforce-tower', parts: p, footprint: [5.5, 5.5] };
}

/* ── Victorians ───────────────────────────────────────────────────── */

/** House paints: pastels a San Francisco street would wear. Never the masonry tones, which draw courses. */
export const HOUSE_PAINTS: readonly Tone[] = ['columbia', 'cream', 'copper', 'red', 'slate', 'granite'];

/** `n` paints from the seed, no two neighbours alike and none repeated. */
function paints(r: () => number, n: number): Tone[] {
  const bag = [...HOUSE_PAINTS];
  return Array.from({ length: n }, () => bag.splice(Math.floor(r() * bag.length), 1)[0]!);
}
const trimFor = (paint: Tone): Tone => (paint === 'cream' ? 'slate' : 'cream');

/** A sash window on the front wall: glass, casing head and sill, meeting rail. */
const sash = (x: number, y: number, zf: number, w: number, h: number, trim: Tone): Part[] => [
  on(x, y - 0.12, zf, w + 0.3, h + 0.24, 0.07, trim),
  on(x, y, zf, w, h, 0.1, 'glass'),
  on(x, y + h * 0.5, zf, w - 0.04, 0.08, 0.13, trim),
  on(x, y + h + 0.08, zf, w + 0.44, 0.2, 0.24, trim),
];

/** A bay window standing `proj` off the front wall, `half` wide at the wall, windows at each [y, h]; `cant` is how far the sides splay. */
function bay(cx: number, zf: number, half: number, cant: number, proj: number, y0: number, y1: number, rows: readonly P2[], paint: Tone, trim: Tone): Part[] {
  const a: P2 = [cx - half, zf], b: P2 = [cx - half + cant, zf - proj], c: P2 = [cx + half - cant, zf - proj], d: P2 = [cx + half, zf];
  const out: Part[] = [box(cx, y0, zf - proj / 2 + 0.1, 2 * (half - cant), y1 - y0, proj + 0.2, paint)];
  if (cant > 0.1) out.push(panel(a, b, y0, y1 - y0, 0, 0.5, paint), panel(c, d, y0, y1 - y0, 0, 0.5, paint));
  for (const [y, h] of rows) {
    const w = 2 * (half - cant);
    out.push(on(cx, y - 0.1, zf - proj, w - 0.16, h + 0.2, 0.06, trim));
    if (w > 2.1) for (const s of [-1, 1]) out.push(on(cx + s * w * 0.225, y, zf - proj, w * 0.45 - 0.2, h, 0.09, 'glass'));
    else out.push(on(cx, y, zf - proj, w - 0.5, h, 0.09, 'glass'));
    out.push(on(cx, y + h * 0.5, zf - proj, w - 0.58, 0.08, 0.12, trim));
    if (cant > 0.1) for (const [p, q] of [[a, b], [c, d]] as const) out.push(panel(p, q, y - 0.1, h + 0.2, 0.05, 0.1, trim, 0.2), panel(p, q, y, h, 0.08, 0.1, 'glass', 0.34));
    else for (const s of [-1, 1]) out.push(box(cx + s * (half + 0.01), y, zf - proj / 2, 0.08, h, proj - 0.4, 'glass'));
    // A moulded band over each row, following the bay.
    const band = y + h + 0.16;
    out.push(on(cx, band, zf - proj, w + 0.16, 0.24, 0.16, trim));
    if (cant > 0.1) out.push(panel(a, b, band, 0.24, 0.16, 0.3, trim), panel(c, d, band, 0.24, 0.16, 0.3, trim));
    else out.push(box(cx, band, zf - proj / 2, 2 * half + 0.3, 0.24, proj, trim));
  }
  return out;
}

/** Alamo Square's "Painted Ladies": steep front gables, two-storey bays, stoops up to pillared porches. */
export function paintedLadies(opts: { seed: number }): Prop {
  const r = mulberry32(opts.seed * 6151 + 17);
  const n = 3 + Math.floor(r() * 2);
  const W = 6.4, D = 12, zf = -D / 2 + 1.6, back = zf + D, G = 1.7, eave = 8.9, rise = 4.1;
  const q = mulberry32(opts.seed * 7919 + 71); // the backs and flanks
  const tones = paints(r, n), side = r() < 0.5 ? 1 : -1; // one builder: every porch on the same hand
  const p: Part[] = [];
  tones.forEach((paint, i) => {
    const cx = (i - (n - 1) / 2) * W, trim = trimFor(paint), w = W - 0.12, zc = (zf + back) / 2;
    p.push(box(cx, 0, zc, w, eave, D, paint), on(cx, 0, zf, w - 0.1, G - 0.25, 0.08, 'granite'));

    // Gable: the wall runs up into it, the roof oversails, white bargeboards edge it.
    p.push(...pediment(cx, eave, zc, w, rise, D - 0.02, paint));
    const pitchLen = Math.hypot(w / 2, rise), nx = (rise / pitchLen) * 0.12, ny = (w / 2 / pitchLen) * 0.12, over = 0.045;
    for (const s of [-1, 1]) {
      const foot: P2 = [cx + s * (w / 2) * (1 + over) + s * nx, eave - rise * over + ny], head: P2 = [cx + s * nx * 0.2, eave + rise + ny];
      p.push(strut([foot[0], foot[1], zc - 0.15], [head[0], head[1], zc - 0.15], D + 0.7, 0.2, 'slate'));
      p.push(strut([foot[0], foot[1] - 0.12, zf - 0.56], [head[0], head[1] - 0.12, zf - 0.56], 0.16, 0.42, trim));
    }
    p.push(cone(cx, eave + rise + 0.1, zf - 0.5, 0.26, 1.0, trim));
    // In the gable: an arched window, a collar tie and a sunburst boss under the peak.
    p.push(...sash(cx, eave + 0.62, zf, 1.15, 1.25, trim), on(cx, eave + 2.42, zf, w * 0.36, 0.16, 0.42, trim), disc(cx, eave + 2.95, zf, 0.62, 0.2, trim));
    for (const s of [-1, 1]) p.push(on(cx + s * 1.25, eave + 0.55, zf, 0.62, 0.85, 0.08, trim), on(cx + s * 1.25, eave + 0.65, zf, 0.42, 0.65, 0.12, 'glass'));

    // Cornice across the eaves on brackets.
    p.push(on(cx, eave - 0.1, zf, w + 0.05, 0.34, 0.5, trim), on(cx, eave - 0.62, zf, w + 0.05, 0.12, 0.16, trim));
    p.push(...rowX(9, cx - w / 2 + 0.25, cx + w / 2 - 0.25, (x) => [on(x, eave - 0.5, zf, 0.16, 0.42, 0.34, trim)]));

    // The bay, two storeys over the basement.
    const bx = cx - side * 1.25;
    p.push(...bay(bx, zf, 1.75, 0.72, 0.95, 0, eave - 0.62, [[G + 0.75, 2.2], [G + 4.25, 1.75]], paint, trim));
    p.push(on(bx, 0.45, zf - 0.95, 0.9, 0.7, 0.08, 'glass'));

    // Stoop, porch and door on the free side.
    const px = cx + side * 1.95, land = 1.25, k = 7, run = 0.3, zs = zf - land - k * run, sw = 1.7;
    p.push(...steps(px, 0, zs, sw, k, G / (k + 1), run, 'limestone'), box(px, 0, zf - land / 2, sw, G, land, 'limestone'));
    for (const s of [-1, 1]) {
      const x = px + s * (sw / 2 - 0.08);
      p.push(strut([x, 0.95, zs + 0.1], [x, G + 0.9, zf - land], 0.12, 0.12, trim), box(x, 0, zs + 0.08, 0.2, 1.1, 0.2, trim));
      p.push(cylinder(x, G, zf - land + 0.14, 0.2, 2.5, trim));
    }
    p.push(box(px, G + 2.5, zf - land / 2, sw + 0.24, 0.32, land + 0.24, trim), ...pediment(px, G + 2.82, zf - land / 2, sw + 0.3, 0.62, land + 0.3, trim));
    p.push(on(px, G, zf, 1.25, 2.4, 0.07, trim), on(px, G, zf, 0.9, 2.1, 0.11, r() < 0.5 ? 'bark' : 'iron'), on(px, G + 1.05, zf, 0.5, 0.75, 0.14, 'glass'));
    p.push(...sash(px, G + 4.25, zf, 0.95, 1.75, trim));

    // The back, on its garden: sashes in casings, a door with its little stair hood, a belt at each floor,
    // corner boards, a bargeboard and a gable light. The paint is the front's; the trim is plainer.
    const K: Face = { axis: 'z', plane: back, sign: 1 }, m = q() < 0.5 ? 1 : -1;
    p.push(onFace(K, cx, 0, w - 0.06, G - 0.5, 0.1, 'granite'), onFace(K, cx, G + 3.25, w - 0.04, 0.2, 0.14, trim), onFace(K, cx, eave - 0.3, w, 0.3, 0.18, trim));
    for (const e of [-1, 1]) p.push(onFace(K, cx + e * (w / 2 - 0.14), G - 0.5, 0.28, eave - G + 0.2, 0.12, trim), barOn(K, cx + e * w / 2, eave - 0.06, cx, eave + rise - 0.06, 0.08, 0.2, 0.3, trim));
    p.push(...wallWindow(K, cx - m * 1.5, G + 0.75, 1.5, 1.8, { trim, frame: trim }), ...serviceDoor(K, cx + m * 1.5, 1.0, 2.3, q() < 0.5 ? 'bark' : 'copper', trim, G - 0.5));
    for (const e of [-1.6, 1.6]) p.push(...wallWindow(K, cx + e, G + 4.1, 1.2, 1.7, { trim, frame: trim }));
    p.push(...wallWindow(K, cx, eave + 0.8, 1.0, 1.3, { trim, frame: trim }), ...downpipe(K, cx + m * (w / 2 - 0.5), 0.1, eave - 0.6, 'granite'));

    // An end house shows its whole flank: belts and corner boards carried round, tall sashes, a stair window,
    // the chimney's breast and the basement lights.
    for (const e of [-1, 1] as const) {
      if (i !== (e < 0 ? 0 : n - 1)) continue;
      const E: Face = { axis: 'x', plane: cx + e * (w / 2), sign: e };
      p.push(onFace(E, zc, 0, D - 0.1, G - 0.25, 0.1, 'granite'), onFace(E, zc, G - 0.25, D, 0.18, 0.18, trim), onFace(E, zc, G + 3.25, D - 0.06, 0.24, 0.16, trim), onFace(E, zc, eave - 0.62, D - 0.06, 0.4, 0.2, trim));
      for (const z of [zf + 0.18, back - 0.18]) p.push(onFace(E, z, G - 0.1, 0.36, eave - G - 0.4, 0.13, trim));
      const cols = q() < 0.5 ? [-3.9, -1.5, 3.9] : [-3.7, 1.4, 3.9], gap = cols[1]! < 0 ? 1.4 : -1.2;
      for (const u of cols) p.push(...wallWindow(E, zc + u, G + 0.75, 1.1, 2.0, { trim, frame: trim, head: 'jack' }), ...wallWindow(E, zc + u, G + 4.25, 1.1, 1.75, { trim, frame: trim }), onFace(E, zc + u, 0.45, 0.9, 0.7, 0.14, 'glass'));
      // Between them, by the seed: the chimney's breast stepping in as it rises, or a tall stair light.
      if (q() < 0.5) p.push(onFace(E, zc + gap, 0, 1.5, G + 3.2, 0.26, 'brick'), onFace(E, zc + gap, G + 3.2, 1.0, eave - G - 3.4, 0.22, 'brick'), onFace(E, zc + gap, G + 3.1, 1.66, 0.2, 0.3, 'limestone'));
      else p.push(onFace(E, zc + gap, G + 1.6, 1.3, 4.3, 0.07, trim), onFace(E, zc + gap, G + 1.75, 1.0, 4.0, 0.1, 'glass'), ...[0.27, 0.52, 0.77].map((k) => onFace(E, zc + gap, G + 1.6 + 4.3 * k, 1.24, 0.14, 0.19, trim)));
      p.push(...meters(E, back - 1.1, 0.5, 0.8));
    }
    const ch = zc + 1 + r() * 2;
    p.push(box(cx + side * 1.6, eave + 1, ch, 0.6, 3.1, 0.8, 'brick'), box(cx + side * 1.6, eave + 4.1, ch, 0.76, 0.16, 0.96, 'limestone'));
  });
  return { name: 'painted-ladies', parts: p, footprint: [(n * W) / 2, 7.9] };
}

/** A flat-fronted Italianate row: a garage and front door at the pavement, two floors of bays, tall bracketed cornices. */
export function victorianRow(opts: { seed: number }): Prop {
  const r = mulberry32(opts.seed * 4219 + 5);
  const n = 4, W = 6.2, D = 12, zf = -D / 2 + 0.6, back = zf + D;
  const q = mulberry32(opts.seed * 7919 + 73); // the backs and flanks
  const tones = paints(r, n), hand = r() < 0.5 ? 1 : -1;
  const p: Part[] = [];
  tones.forEach((paint, i) => {
    const cx = (i - (n - 1) / 2) * W, trim = trimFor(paint), s = hand;
    const w = W - 0.08, floor2 = 3.15, H = 10.1 + r() * 1.5, storey = (H - floor2 - 0.5) / 2, zc = (zf + back) / 2;
    p.push(box(cx, 0, zc, w, H, D, paint));

    // Street level: panelled garage door, front door up two steps, a lamp between them.
    const gx = cx - s * 1.2, dx = cx + s * 2.0, door = 2.2;
    p.push(on(gx, 0, zf, 3.1, door + 0.24, 0.1, trim), on(gx, 0, zf, 2.7, door, 0.13, trim === 'cream' ? 'granite' : 'cream'));
    for (const y of [0.55, 1.1, 1.65]) p.push(on(gx, y, zf, 2.66, 0.06, 0.16, 'iron'));
    p.push(...steps(dx, 0, zf - 0.7, 1.5, 2, 0.17, 0.35, 'granite'));
    p.push(on(dx, 0.3, zf, 1.35, 2.35, 0.09, trim), on(dx, 0.3, zf, 0.95, 2.05, 0.13, pickTone(r, ['bark', 'iron', 'columbia'])), on(dx, 1.35, zf, 0.5, 0.75, 0.16, 'glass'));
    p.push(on(dx, 2.66, zf, 1.7, 0.18, 0.55, trim), on(cx + s * 0.75, 1.9, zf, 0.18, 0.32, 0.22, 'cream'));
    p.push(on(cx, floor2 - 0.28, zf, w + 0.04, 0.2, 0.2, trim));

    // Two floors: a bay over the garage, square or splayed, and one tall window over the door.
    const cant = r() < 0.55 ? 0.62 : 0, h = storey - 1.35;
    const rows: P2[] = [0, 1].map((k) => [floor2 + 0.75 + k * storey, h] as P2);
    p.push(...bay(gx, zf, 1.72, cant, 0.85, floor2 - 0.08, H - 0.55, rows, paint, trim));
    for (const [y] of rows) p.push(...sash(dx, y, zf, 0.95, h, trim));

    // False front: frieze, brackets, a deep crown; about half carry a raised centre.
    p.push(on(cx, H - 0.62, zf, w + 0.04, 0.14, 0.98, trim), box(cx, H, zf + 0.12, w, 0.7, 0.3, paint));
    p.push(...rowX(7, cx - w / 2 + 0.3, cx + w / 2 - 0.3, (x) => [on(x, H - 0.5, zf, 0.2, 0.96, 1.08, trim)]));
    p.push(on(cx, H + 0.44, zf, w + 0.04, 0.3, 1.3, trim));
    if (r() < 0.5) p.push(on(cx, H + 0.74, zf, 2.2, 0.5, 0.3, paint), ...pediment(cx, H + 1.24, zf - 0.1, 2.5, 0.55, 0.5, trim));

    // Roof and back.
    p.push(box(cx, H, zc + 0.3, w - 0.4, 0.12, D - 0.8, 'asphalt'), box(cx - s, H, zc + 1.2, 1.2, 0.55, 1.6, 'glass'));
    p.push(box(cx + s * 2.3, H, zc + 2.4, 0.6, 1.5, 0.8, 'brick'), box(cx + s * 2.3, H + 1.5, zc + 2.4, 0.76, 0.14, 0.96, 'limestone'));
    // Garden side: a glazed sun porch hung off the upper floors, a sash beside it, a door and window under it.
    const K: Face = { axis: 'z', plane: back, sign: 1 }, m = q() < 0.5 ? 1 : -1;
    p.push(onFace(K, cx, 0, w - 0.06, 0.6, 0.09, 'granite'), onFace(K, cx, floor2 - 0.28, w - 0.04, 0.2, 0.14, trim), onFace(K, cx, H - 0.35, w, 0.35, 0.18, trim));
    for (const e of [-1, 1]) p.push(onFace(K, cx + e * (w / 2 - 0.13), 0.6, 0.26, H - 1, 0.11, trim));
    if (q() < 0.6) for (const [y] of rows) {
      // The porch: a panelled apron and a band of lights to each floor.
      p.push(onFace(K, cx - m * 1.2, y - 0.75, 2.8, h + 1.0, 0.22, trim));
      for (const e of [-0.86, 0, 0.86]) p.push(onFace(K, cx - m * 1.2 + e, y, 0.7, h, 0.26, 'glass'));
    } else for (const [y] of rows) for (const e of [-2.0, -0.5]) p.push(...wallWindow(K, cx + m * e, y, 1.1, h, { trim, frame: trim }));
    for (const [y] of rows) p.push(...wallWindow(K, cx + m * 1.75, y, 1.1, h, { trim, frame: trim }));
    p.push(...serviceDoor(K, cx + m * 1.7, 1.0, 2.15, q() < 0.5 ? 'bark' : 'iron', trim).filter((_, k) => k !== 3), ...wallWindow(K, cx - m * 1.2, 1.0, 1.7, 1.2, { trim, frame: trim }), ...(i % 2 ? downpipe(K, cx + m * 0.5, 0.1, H - 0.5, 'granite') : []));

    // An end house's flank: the cornice returned, belts and corner boards, and lights where the rooms want them.
    for (const e of [-1, 1] as const) {
      if (i !== (e < 0 ? 0 : n - 1)) continue;
      const E: Face = { axis: 'x', plane: cx + e * (w / 2), sign: e };
      p.push(onFace(E, zc, 0, D - 0.1, 0.8, 0.1, 'granite'), onFace(E, zc, floor2 - 0.28, D - 0.06, 0.22, 0.16, trim), onFace(E, zc, H - 0.42, D - 0.06, 0.42, 0.2, trim), onFace(E, zf + 0.9, H - 0.95, 1.8, 0.95, 0.24, trim));
      for (const z of [zf + 0.17, back - 0.17]) p.push(onFace(E, z, 0.8, 0.34, H - 1.3, 0.13, trim));
      for (const [k, [y]] of rows.entries()) for (const u of k ? [-3.8, -1.2, 1.4, 4.0] : [-3.8, 0.1, 4.0]) p.push(...wallWindow(E, zc + u, y, k ? 1.0 : 1.3, h, { trim, frame: trim, head: k ? 'flat' : 'jack' }));
      p.push(...serviceDoor(E, zc - 2.6, 1.0, 2.15, 'iron', trim), ...wallWindow(E, zc + 0.6, 1.25, 1.6, 1.1, { trim, frame: trim, rail: false }), ...louvre(E, zc - 0.95, 1.3, 1.0, 0.8, trim), ...meters(E, zc + 3.4, 1.0, 1.1));
    }
  });
  return { name: 'victorian-row', parts: p, footprint: [(n * W) / 2, 6.8] };
}
const pickTone = (r: () => number, xs: readonly Tone[]): Tone => xs[Math.floor(r() * xs.length)]!;

/* ── Cable car ────────────────────────────────────────────────────── */

/** A cable car's length, width and roof height, metres. */
export const CABLE_CAR = { L: 8.6, W: 2.3, floor: 0.72, roof: 2.86 } as const;

/** A California Street car, running along x like the parked cars: a closed cabin amid two open ends, clerestory roof, running boards. */
export function cableCar(): Prop {
  const { L, W, floor, roof } = CABLE_CAR;
  const p: Part[] = [];
  const cab = 1.35, end = L / 2 - 0.3; // cabin half-length; where the open ends stop

  // Trucks and wheels, the underframe, the grip reaching for the cable.
  for (const x of [-2.5, 2.5]) {
    p.push(box(x, 0.24, 0, 2.0, 0.3, 1.5, 'iron'));
    for (const dx of [-0.62, 0.62]) for (const s of [-1, 1]) p.push({ ...roll(x + dx, 0.29, s * 0.78 - 0.07, 0.58, 0.14, 'iron') }, roll(x + dx, 0.29, s * 0.79 - 0.08, 0.26, 0.16, 'granite'));
  }
  p.push(box(0, 0.12, 0, 0.3, 0.5, 0.12, 'iron'), box(0, 0.5, 0, L - 0.3, 0.22, 1.9, 'red'), box(0, floor - 0.02, 0, L, 0.1, W - 0.3, 'bark'));

  // Running boards full length, on hangers.
  for (const s of [-1, 1]) {
    p.push(box(0, 0.4, s * (W / 2 - 0.02), L - 0.9, 0.07, 0.44, 'bark'));
    for (const x of [-3, -1, 1, 3]) p.push(box(x, 0.45, s * (W / 2 - 0.2), 0.08, 0.1, 0.3, 'iron'));
  }

  // The closed cabin: maroon panels, a cream belt, windows between posts.
  const top = roof - 0.24;
  p.push(box(0, floor, 0, 2 * cab, 0.95, W - 0.26, 'red'), box(0, floor + 0.95, 0, 2 * cab + 0.06, 0.1, W - 0.2, 'cream'), box(0, floor + 1.05, 0, 2 * cab - 0.08, top - floor - 1.05, W - 0.38, 'glass'));
  for (const x of [-1, -0.33, 0.33, 1]) p.push(box(x * (cab - 0.05), floor + 1.05, 0, 0.12, top - floor - 1.05, W - 0.3, 'red'));
  for (const s of [-1, 1]) p.push(box(0, floor + 0.3, s * (W / 2 - 0.14), 2 * cab - 0.5, 0.34, 0.05, 'cream'));

  // Open ends: outward benches back to back, brass-capped posts along the edge, a dash at each nose.
  for (const e of [-1, 1]) {
    const bx = e * (cab + 1.12);
    p.push(box(bx, floor + 0.06, 0, 1.9, 0.38, 1.2, 'red'), box(bx, floor + 0.44, 0, 1.94, 0.08, 1.4, 'bark'), box(bx, floor + 0.5, 0, 1.9, 0.6, 0.16, 'bark'));
    for (const s of [-1, 1]) for (const x of [cab + 0.6, cab + 1.4, cab + 2.15]) p.push(box(e * x, floor, s * (W / 2 - 0.2), 0.09, top - floor, 0.09, 'cream'));
    for (const s of [-1, 1]) p.push(box(e * end, floor, s * (W / 2 - 0.26), 0.12, top - floor, 0.12, 'red'));
    p.push(box(e * end, floor, 0, 0.14, 0.92, W - 0.4, 'red'), box(e * end, floor + 0.92, 0, 0.2, 0.08, W - 0.34, 'cream'));
    p.push({ shape: 'cylinder', at: [e * (end + 0.04), floor + 0.52, 0], size: [0.42, 0.18, 0.42], rot: [0, 0, (-e * Math.PI) / 2], tone: 'cream' });
    p.push(box(e * (L / 2 - 0.05), 0.42, 0, 0.3, 0.2, 1.5, 'iron'));
    // Grip and brake levers.
    p.push(strut([e * 3.72, floor, 0.16], [e * 3.5, floor + 1.25, 0.16], 0.07, 0.07, 'iron'), strut([e * 3.72, floor, -0.16], [e * 3.62, floor + 1.1, -0.16], 0.07, 0.07, 'iron'));
  }

  // Roof: a letterboard, the lower deck with rounded ends, the clerestory and its cap, a bell.
  p.push(box(0, top, 0, L - 0.4, 0.2, W - 0.24, 'red'), box(0, roof - 0.06, 0, L - 0.9, 0.12, W + 0.06, 'cream'));
  for (const e of [-1, 1]) p.push({ shape: 'cylinder', at: [e * (L / 2 - 0.45), roof - 0.05, 0], size: [1.0, 0.1, W + 0.02], tone: 'cream' });
  p.push(box(0, roof + 0.05, 0, L - 2.2, 0.3, 1.16, 'red'), box(0, roof + 0.12, 0, L - 2.4, 0.17, 1.22, 'glass'));
  p.push(...rowX(9, -(L - 2.6) / 2, (L - 2.6) / 2, (x) => [box(x, roof + 0.05, 0, 0.12, 0.28, 1.27, 'cream')]));
  p.push(box(0, roof + 0.33, 0, L - 1.9, 0.09, 1.5, 'cream'));
  for (const s of [-1, 1]) p.push(box(0, top + 0.03, s * (W / 2 - 0.11), 3.4, 0.16, 0.05, 'cream'));
  p.push(cylinder(2.6, roof + 0.4, 0, 0.08, 0.16, 'iron'), dome(2.6, roof + 0.5, 0, 0.4, 'bronze', 1.2));
  return { name: 'cable-car', parts: p, footprint: [L / 2 + 0.15, W / 2 + 0.25] };
}

/* ── Palm ─────────────────────────────────────────────────────────── */

/** A Canary Island date palm, as along the Embarcadero: a stout ringed trunk, a pineapple boss, arching fronds. */
export function palmTree(opts: { seed: number }): Prop {
  const r = mulberry32(opts.seed * 3571 + 9);
  const p: Part[] = [];
  const H = 7 + r() * 2, lean = r() * Math.PI * 2, drift = 0.15 + r() * 0.35;
  const trunk = (t: number): P3 => [Math.cos(lean) * drift * t * t, H * t, Math.sin(lean) * drift * t * t];

  // Trunk: overlapping drums, with leaf-scar rings where they meet.
  p.push(cone(0, 0, 0, 1.35, 1.1, 'bark'));
  const drums = 6;
  for (let i = 0; i < drums; i++) {
    const [x, y, z] = trunk(i / drums), next = trunk((i + 1) / drums), d = 0.74 - 0.03 * i;
    p.push(strut([x, y, z], [next[0], next[1] + 0.05, next[2]], d, d, 'bark', 'cylinder'));
    if (i) p.push(torus(x, y, z, d + 0.14, 0.12, 'bark'));
  }
  const [hx, hy, hz] = trunk(1);
  p.push(sphere(hx, hy - 0.75, hz, 1.25, 'bark', 1.25), sphere(hx, hy + 0.1, hz, 1.15, 'leafDeep', 0.9));

  // Fronds: an upright heart, a full arching ring, a drooping skirt. Two straight runs and a pointed tip.
  const tiers = [
    { n: 6, rise: 1.15, reach: 2.9, deep: false },
    { n: 11, rise: 0.62, reach: 3.9, deep: false },
    { n: 9, rise: 0.05, reach: 3.3, deep: true },
  ];
  tiers.forEach((t, k) => {
    const turn = r() * Math.PI * 2;
    for (let i = 0; i < t.n; i++) {
      const a = turn + ((i + (r() - 0.5) * 0.35) * Math.PI * 2) / t.n, len = (t.reach * (0.92 + r() * 0.16)) / 3;
      let at: P3 = [hx + Math.cos(a) * 0.25, hy + 0.55 - k * 0.22, hz + Math.sin(a) * 0.25], pitch = t.rise;
      const tone: Tone = t.deep || i % 3 === 0 ? 'leafDeep' : 'leaf';
      for (const [j, w] of [0.34, 0.56, 0.54].entries()) {
        const to: P3 = [at[0] + Math.cos(a) * Math.cos(pitch) * len, at[1] + Math.sin(pitch) * len, at[2] + Math.sin(a) * Math.cos(pitch) * len];
        p.push(strut(at, to, w, j === 1 ? 0.1 : 0.08, tone, j === 2 ? 'cone' : 'box'));
        at = to;
        pitch -= 0.62;
      }
    }
  });
  // Date clusters under the crown.
  for (let i = 0; i < 4; i++) p.push(sphere(hx + Math.cos(i * 1.6 + lean) * 0.62, hy - 0.45, hz + Math.sin(i * 1.6 + lean) * 0.62, 0.42, 'bronze', 1.4));
  return { name: 'palm-tree', parts: p, footprint: [0.7, 0.7] };
}
