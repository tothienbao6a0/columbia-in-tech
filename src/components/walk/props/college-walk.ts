/**
 * A straight segment of College Walk for "Morning on Morningside", running
 * along z from 0 to `length`. Across it (x, ~14 m): pale paving ruled by
 * granite fillets and crossed by brick bands, brick border courses, a granite
 * kerb, and a strip of lawn edged with a low iron hoop fence. Along it:
 * Columbia lamp posts on both sides every ~12 m (fluted iron base, slender
 * shaft, scrolled ladder arm, square lantern, a Columbia-blue banner on its
 * bracket), and slatted benches with iron ends between some of them.
 *
 * The engine bends this strip onto the planet part by part, so every long
 * run is laid as short pieces (≤ 3 m) that each follow the curve.
 * Rotations follow three.js's Euler XYZ (right-handed), the engine's own.
 */

import { type Part, type Tone, box, cone, cylinder, mulberry32, pyramid, sphere, torus } from '../kit';
import { PROUD, type SignSpot, type SignedProp } from '../signs-atlas';

const PI = Math.PI;
const PIECE = 3;

/** A ring standing in the x–y plane (faces along z). */
const ringXY = (x: number, y: number, z: number, dia: number, tube: number, tone: Tone): Part => ({ ...torus(x, y, z, dia, tube, tone), rot: [PI / 2, 0, 0] });
/** A ring standing in the y–z plane (faces along x). */
const ringYZ = (x: number, y: number, z: number, dia: number, tube: number, tone: Tone): Part => ({ ...torus(x, y, z, dia, tube, tone), rot: [0, 0, PI / 2] });

/** A long strip along z from 0 to `len`, laid as pieces short enough to follow the planet. */
function strip(x: number, y: number, w: number, h: number, len: number, tone: Tone): Part[] {
  const n = Math.max(1, Math.ceil(len / PIECE));
  return Array.from({ length: n }, (_, i) => box(x, y, (len / n) * (i + 0.5), w, h, len / n, tone));
}

/**
 * A Columbia lamp post at (x, z), ~4.9 m: fluted iron base on a foot, collar
 * and taper, slender shaft, banner bracket with a scroll and the banner
 * toward `dir` (±1 in x), ladder arm with scrolled ends, square lantern.
 * The banner hangs across the walk, so you see its faces as you walk it:
 * both carry the painted Columbia banner (signs.ts), returned as `signs`.
 */
export const BANNER = { out: 0.44, y: 1.96, w: 0.62, h: 1.32, t: 0.03 } as const;

function lampPost(x: number, z: number, dir: number): { parts: Part[]; signs: SignSpot[] } {
  const p: Part[] = [
    cylinder(x, 0.05, z, 0.58, 0.12, 'iron'),
    cylinder(x, 0.17, z, 0.44, 0.8, 'iron'),
    torus(x, 0.97, z, 0.5, 0.08, 'iron'),
    cone(x, 0.97, z, 0.38, 0.5, 'iron'),
    cylinder(x, 1.2, z, 0.12, 2.6, 'iron'),
    torus(x, 2.25, z, 0.2, 0.05, 'iron'),
    torus(x, 3.8, z, 0.22, 0.06, 'iron'),
  ];
  // Fluting: eight ribs round the base.
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4;
    p.push(box(x + 0.22 * Math.cos(a), 0.24, z + 0.22 * Math.sin(a), 0.05, 0.66, 0.05, 'iron'));
  }
  // Banner bracket: two arms, a scroll under the top one, ball ends, the banner and its crown badge.
  const bx = x + dir * BANNER.out;
  p.push(box(x + dir * 0.42, 3.3, z, 0.84, 0.05, 0.05, 'iron'), box(x + dir * 0.42, 1.9, z, 0.84, 0.04, 0.04, 'iron'));
  p.push(sphere(x + dir * 0.86, 3.28, z, 0.09, 'iron'), sphere(x + dir * 0.86, 1.88, z, 0.07, 'iron'));
  p.push(ringXY(x + dir * 0.17, 3.16, z, 0.26, 0.025, 'iron'));
  // The banner board; its crown, hem and trim are painted on its faces (a 3D badge and hem under the
  // picture read as blank slabs: a teal-grey board with a tan square, the largest thing in the frame
  // where the dive lands).
  p.push(box(bx, BANNER.y, z, BANNER.w, BANNER.h, BANNER.t, 'columbia'));
  const face = BANNER.t / 2 + PROUD;
  const signs = ([1, -1] as const).map((s): SignSpot => ({ cell: 'banner', at: [bx, BANNER.y + BANNER.h / 2, z + s * face], size: [BANNER.w - 0.01, BANNER.h - 0.01], facing: s > 0 ? '+z' : '-z' }));
  // Ladder arm with scrolled ends just under the lantern.
  p.push(box(x, 3.62, z, 0.72, 0.05, 0.05, 'iron'));
  for (const s of [-1, 1]) p.push(ringXY(x + s * 0.3, 3.52, z, 0.2, 0.025, 'iron'));
  // Lantern: cup, plates, glass cage with corner posts, pyramid roof, ball and spike.
  const g = 0.32;
  p.push(cylinder(x, 3.8, z, 0.2, 0.14, 'iron'), box(x, 3.94, z, g + 0.08, 0.05, g + 0.08, 'iron'));
  p.push(box(x, 3.99, z, g, 0.48, g, 'glass'), box(x, 4.47, z, g + 0.14, 0.05, g + 0.14, 'iron'));
  p.push(pyramid(x, 4.52, z, g + 0.16, 0.26, g + 0.16, 'iron'), sphere(x, 4.76, z, 0.09, 'iron'), cone(x, 4.84, z, 0.04, 0.16, 'iron'));
  for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.push(box(x + (cx * g) / 2, 3.99, z + (cz * g) / 2, 0.035, 0.48, 0.035, 'iron'));
  return { parts: p, signs };
}

/**
 * A park bench centred at (x, z), 1.8 m long along z, its seat facing `face`
 * (±1 in x): iron end frames with scrolled arms, a centre support, four
 * seat slats and three back slats in wood, on a small paved pad.
 */
function bench(x: number, z: number, face: number): Part[] {
  const f = face;
  const p: Part[] = [box(x, 0.04, z, 1.0, 0.04, 2.3, 'paving')];
  for (const dz of [-0.84, 0.84]) {
    const ze = z + dz;
    p.push(box(x + f * 0.24, 0.08, ze, 0.06, 0.62, 0.06, 'iron'));
    p.push(box(x - f * 0.27, 0.08, ze, 0.06, 0.9, 0.06, 'iron'));
    p.push(box(x, 0.43, ze, 0.6, 0.05, 0.05, 'iron'));
    p.push(box(x - f * 0.02, 0.68, ze, 0.58, 0.05, 0.08, 'iron'));
    p.push({ ...torus(x + f * 0.2, 0.62, ze, 0.14, 0.025, 'iron'), rot: [PI / 2, 0, 0] });
  }
  p.push(box(x + f * 0.2, 0.08, z, 0.05, 0.37, 0.05, 'iron'), box(x, 0.43, z, 0.58, 0.04, 0.04, 'iron'));
  for (let i = 0; i < 4; i++) p.push(box(x + f * (0.21 - i * 0.135), 0.48, z, 0.11, 0.035, 1.82, 'bark'));
  for (let i = 0; i < 3; i++) p.push(box(x - f * (0.29 + i * 0.012), 0.62 + i * 0.12, z, 0.035, 0.09, 1.82, 'bark'));
  return p;
}

/**
 * A segment of College Walk from z = 0 to z = `length` (clamped to 4–44 m,
 * the reach the prop contract allows), ~14 m wide. The seed decides which
 * gaps between lamps get a bench.
 */
export function collegeWalk(opts: { length: number; seed: number }): SignedProp {
  const L = Math.min(44, Math.max(4, opts.length));
  const rnd = mulberry32(opts.seed * 2654435761 + 7);
  const parts: Part[] = [];

  // Ground courses, centre out: paving, granite fillets, brick borders, kerbs, lawn.
  for (const x of [-3, 0, 3]) parts.push(...strip(x, 0, 3, 0.05, L, 'paving'));
  for (const s of [-1, 1]) {
    parts.push(...strip(s * 1.55, 0, 0.14, 0.06, L, 'granite'));
    parts.push(...strip(s * 4.95, 0, 0.9, 0.055, L, 'brick'));
    parts.push(...strip(s * 4.53, 0, 0.06, 0.06, L, 'granite'));
    parts.push(...strip(s * 5.53, 0, 0.26, 0.16, L, 'granite'));
    parts.push(...strip(s * 6.4, 0, 1.5, 0.06, L, 'grass'));
  }
  // Brick bands across the paving, every ~6 m.
  const nb = Math.max(1, Math.round(L / 6));
  const phase = 0.35 + rnd() * 0.3;
  for (let i = 0; i < nb; i++) parts.push(box(0, 0, (L * (i + phase)) / nb, 9.0, 0.06, 0.45, 'brick'));

  // Lamps on both brick borders, banners leaning in over the walk.
  const n = Math.max(1, Math.round(L / 12));
  const lampZ = Array.from({ length: n }, (_, i) => (L * (i + 0.5)) / n);
  const signs: SignSpot[] = [];
  for (const z of lampZ)
    for (const s of [-1, 1]) {
      const lamp = lampPost(s * 4.95, z, -s);
      parts.push(...lamp.parts);
      signs.push(...lamp.signs);
    }

  // Benches on the lawn edge between lamps, facing the walk.
  for (let i = 1; i < n; i++) for (const s of [-1, 1]) if (rnd() < 0.75) parts.push(...bench(s * 6.15, (L * i) / n, -s));
  if (n === 1 && L >= 8) {
    const s = rnd() < 0.5 ? -1 : 1;
    parts.push(...bench(s * 6.15, Math.min(L - 1.3, lampZ[0] + L / 4), -s));
  }

  // Low iron hoop fence along the far edge of each lawn; the lower half of each hoop is in the ground.
  const hn = Math.max(2, Math.round(L / 0.5));
  for (const s of [-1, 1]) for (let i = 0; i < hn; i++) parts.push(ringYZ(s * 6.95, 0.02, (L * (i + 0.5)) / hn, 0.8, 0.028, 'iron'));

  return { name: 'college-walk', parts, footprint: [7.2, Math.ceil(L * 10) / 10], signs };
}
