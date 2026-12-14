/**
 * The College Walk gate at Broadway and 116th for "Morning on Morningside":
 * two tall piers of banded brick and limestone on granite plinths, each
 * carrying a stone cap and an iron lantern; wrought-iron leaves swung open
 * flat into the campus; an iron overthrow springing between the piers — a
 * frieze of rings, a segmental arch of bars and scrolls, and a bronze
 * medallion under Columbia's crown; and low brick walls with iron railings
 * running out to small end piers. ~18 m wide, front facing −z.
 *
 * Rotations follow three.js's Euler XYZ (right-handed), the engine's own.
 */

import { type Part, type Prop, type Tone, box, cone, cylinder, dome, mulberry32, pyramid, sphere, torus } from '../kit';

const PI = Math.PI;

/** A square rod from (ax, ay) to (bx, by) in the x–y plane at depth z. */
function rodXY(ax: number, ay: number, bx: number, by: number, z: number, t: number, tone: Tone): Part {
  const dx = bx - ax;
  const dy = by - ay;
  return { shape: 'box', at: [ax, ay, z], size: [t, Math.hypot(dx, dy), t], rot: [0, 0, Math.atan2(-dx, dy)], tone };
}

/** A ring standing in the x–y plane (facing the viewer). */
const ringXY = (x: number, y: number, z: number, dia: number, tube: number, tone: Tone): Part => ({ ...torus(x, y, z, dia, tube, tone), rot: [PI / 2, 0, 0] });
/** A ring standing in the y–z plane (in an open gate leaf). */
const ringYZ = (x: number, y: number, z: number, dia: number, tube: number, tone: Tone): Part => ({ ...torus(x, y, z, dia, tube, tone), rot: [0, 0, PI / 2] });

const A = 4.1; // half the opening: inner faces of the piers
const PIER = 1.8;
const PX = A + PIER / 2; // pier centre

/** One of the great piers, centred at (x, 0, 0). */
function pier(x: number, side: number): Part[] {
  const s = PIER;
  const p: Part[] = [
    box(x, 0, 0, s + 0.34, 0.5, s + 0.34, 'granite'),
    box(x, 0.5, 0, s + 0.16, 0.12, s + 0.16, 'limestone'),
    box(x, 0.62, 0, s + 0.1, 0.8, s + 0.1, 'limestone'),
    box(x, 1.42, 0, s, 5.18, s, 'brick'),
  ];
  // Banded rustication: limestone courses through the brick.
  for (const y of [2.5, 3.55, 4.6, 5.65]) p.push(box(x, y, 0, s + 0.08, 0.34, s + 0.08, 'limestone'));
  // Capital: necking, frieze with a panel, cornice, cap block, low stone roof.
  p.push(box(x, 6.6, 0, s + 0.1, 0.16, s + 0.1, 'limestone'));
  p.push(box(x, 6.76, 0, s + 0.04, 0.55, s + 0.04, 'limestone'));
  p.push(box(x, 6.88, -(s / 2 + 0.03), s - 0.5, 0.3, 0.06, 'limestone'));
  p.push(box(x, 7.31, 0, s + 0.3, 0.12, s + 0.3, 'limestone'));
  p.push(box(x, 7.43, 0, s + 0.5, 0.22, s + 0.5, 'limestone'));
  p.push(box(x, 7.65, 0, s + 0.2, 0.2, s + 0.2, 'limestone'));
  p.push(pyramid(x, 7.85, 0, s + 0.2, 0.35, s + 0.2, 'limestone'));
  // Lantern pedestal and the iron lantern.
  p.push(cylinder(x, 8.0, 0, 0.62, 0.22, 'limestone'), torus(x, 8.24, 0, 0.5, 0.06, 'iron'));
  p.push(...ironLantern(x, 8.22, 0));
  // Bronze plaque in a limestone frame on the front face, at eye level.
  p.push(box(x, 1.7, -(s / 2 + 0.03), 0.9, 0.7, 0.06, 'limestone'), box(x, 1.78, -(s / 2 + 0.06), 0.72, 0.54, 0.06, 'bronze'));
  // Hinge pintles on the inner face, a granite wheel guard at its front corner.
  const ix = x - side * (s / 2 + 0.04);
  for (const y of [0.55, 3.3]) p.push(box(ix, y, 0.55, 0.08, 0.12, 0.1, 'iron'));
  p.push(dome(x - side * (s / 2 + 0.12), 0, -(s / 2 + 0.1), 0.5, 'granite', 1.3));
  return p;
}

/** A tall square iron lantern, ~1.8 m, standing on (x, y, z). */
function ironLantern(x: number, y: number, z: number): Part[] {
  const g = 0.46;
  const p: Part[] = [
    cylinder(x, y, z, 0.34, 0.16, 'iron'),
    cylinder(x, y + 0.16, z, 0.14, 0.12, 'iron'),
    box(x, y + 0.28, z, g + 0.12, 0.06, g + 0.12, 'iron'),
    box(x, y + 0.34, z, g, 0.72, g, 'glass'),
    box(x, y + 1.06, z, g + 0.16, 0.06, g + 0.16, 'iron'),
    pyramid(x, y + 1.12, z, g + 0.14, 0.38, g + 0.14, 'iron'),
    sphere(x, y + 1.46, z, 0.13, 'iron'),
    cone(x, y + 1.56, z, 0.07, 0.3, 'iron'),
  ];
  for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.push(box(x + (cx * g) / 2, y + 0.34, z + (cz * g) / 2, 0.05, 0.72, 0.05, 'iron'));
  // A scroll on each face under the cage.
  for (const [cx, cz] of [[0, -1], [0, 1]]) p.push(ringXY(x + cx, y + 0.22, z + (cz * g) / 2, 0.16, 0.03, 'iron'));
  return p;
}

/**
 * One gate leaf, swung fully open into the campus so it lies along z beside
 * the pier: hinge at z = z0, free end at z0 + L, in the plane x = x0.
 */
function leaf(x0: number, z0: number, L: number): Part[] {
  const p: Part[] = [];
  const at = (u: number) => z0 + u;
  const topAt = (u: number) => 3.6 + 0.45 * (1 - u / L) ** 1.6; // swept up toward the hinge
  p.push(box(x0, 0.08, at(0.05), 0.09, topAt(0) + 0.15, 0.1, 'iron'));
  p.push(box(x0, 0.08, at(L - 0.04), 0.08, topAt(L) - 0.05, 0.08, 'iron'));
  for (const y of [0.14, 0.5, 2.55, 2.95, 3.45]) p.push(box(x0, y, at(L / 2), 0.06, 0.06, L, 'iron'));
  const n = 28;
  for (let i = 1; i < n; i++) {
    const u = (L * i) / n;
    const t = topAt(u);
    p.push(box(x0, 0.14, at(u), 0.032, t - 0.14, 0.032, 'iron'));
    p.push(cone(x0, t, at(u), 0.075, 0.2, 'iron'));
  }
  // A frieze of rings between the rails at 2.55 and 2.95.
  for (let u = 0.25; u < L - 0.1; u += 0.36) p.push(ringYZ(x0, 2.78, at(u), 0.34, 0.035, 'iron'));
  // Collars on the lower rail, the lock box and drop bolt at the free end.
  p.push(box(x0, 1.3, at(L - 0.15), 0.1, 0.32, 0.22, 'iron'), box(x0, 0.0, at(L - 0.12), 0.03, 1.3, 0.03, 'iron'));
  return p;
}

/** A low brick wall with limestone coping and an iron railing, from x0 to x1 (x0 < x1). */
function wing(x0: number, x1: number): Part[] {
  const xm = (x0 + x1) / 2;
  const len = x1 - x0;
  const p: Part[] = [
    box(xm, 0, 0, len, 0.3, 0.8, 'granite'),
    box(xm, 0.3, 0, len, 0.95, 0.62, 'brick'),
    box(xm, 1.25, 0, len + 0.04, 0.16, 0.78, 'limestone'),
    box(xm, 1.5, 0, len, 0.05, 0.05, 'iron'),
    box(xm, 2.35, 0, len, 0.05, 0.06, 'iron'),
  ];
  const n = Math.round(len / 0.16);
  for (let i = 0; i <= n; i++) {
    const x = x0 + 0.08 + ((len - 0.16) * i) / n;
    p.push(box(x, 1.41, 0, 0.028, 1.1, 0.028, 'iron'), cone(x, 2.51, 0, 0.06, 0.16, 'iron'));
  }
  return p;
}

/** A small end pier: brick on granite, limestone band and cap, a stone ball. */
function endPier(x: number): Part[] {
  return [
    box(x, 0, 0, 1.05, 0.35, 1.05, 'granite'),
    box(x, 0.35, 0, 0.9, 1.9, 0.9, 'brick'),
    box(x, 1.4, 0, 0.96, 0.22, 0.96, 'limestone'),
    box(x, 2.25, 0, 1.1, 0.18, 1.1, 'limestone'),
    box(x, 2.43, 0, 0.6, 0.18, 0.6, 'limestone'),
    sphere(x, 2.61, 0, 0.6, 'limestone'),
  ];
}

/** The overthrow: frieze of rings, segmental arch, bars, scrolls, medallion and crown. */
function overthrow(): Part[] {
  const p: Part[] = [];
  const z = 0;
  const yT = 4.3; // transom
  const yF = 4.68; // frieze top bar = arch spring line
  p.push(box(0, yT, z, 2 * A, 0.12, 0.12, 'iron'), box(0, yF, z, 2 * A, 0.1, 0.1, 'iron'));
  for (let x = -A + 0.2; x < A - 0.1; x += 0.37) p.push(ringXY(x, (yT + 0.12 + yF) / 2, z, 0.3, 0.035, 'iron'));
  // Outer arch: spring (±A, yF) to apex (0, 6.85).
  const apex = 6.85;
  const rise = apex - yF;
  const Ro = (A * A + rise * rise) / (2 * rise);
  const cy = apex - Ro;
  const arc = (r: number, y0: number, n: number, t: number) => {
    const x0 = Math.sqrt(Math.max(0, r * r - (y0 - cy) ** 2));
    const a0 = Math.atan2(y0 - cy, x0);
    for (let i = 0; i < n; i++) {
      const a = a0 + ((PI - 2 * a0) * i) / n;
      const b = a0 + ((PI - 2 * a0) * (i + 1)) / n;
      p.push(rodXY(r * Math.cos(a), cy + r * Math.sin(a), r * Math.cos(b), cy + r * Math.sin(b), z, t, 'iron'));
    }
  };
  arc(Ro, yF, 16, 0.12);
  arc(Ro - 0.42, yF, 14, 0.08);
  // Bars from the frieze to the outer arch, leaving the middle for the medallion.
  const arcY = (x: number) => cy + Math.sqrt(Ro * Ro - x * x);
  for (let x = -A + 0.42; x < A - 0.2; x += 0.41) {
    if (Math.abs(x) < 0.8) continue;
    p.push(box(x, yF + 0.1, z, 0.04, arcY(x) - yF - 0.12, 0.04, 'iron'));
  }
  // C-scrolls in the band between the arches.
  const rm = Ro - 0.21;
  const s0 = Math.atan2(yF + 0.25 - cy, Math.sqrt(rm * rm - (yF + 0.25 - cy) ** 2));
  for (let i = 0; i < 10; i++) {
    const a = s0 + ((PI - 2 * s0) * (i + 0.5)) / 10;
    if (Math.abs(Math.cos(a) * rm) < 0.7) continue;
    p.push(ringXY(rm * Math.cos(a), cy + rm * Math.sin(a), z, 0.3, 0.04, 'iron'));
  }
  // Big volutes where the arch springs from the piers.
  for (const s of [-1, 1]) p.push(ringXY(s * (A - 0.55), yF + 0.55, z, 0.75, 0.06, 'iron'), ringXY(s * (A - 0.55), yF + 0.55, z, 0.3, 0.05, 'iron'));
  // Medallion: iron rings round a bronze disc, the crown above the apex.
  const my = 5.72;
  p.push(ringXY(0, my, z, 1.45, 0.1, 'iron'), ringXY(0, my, z, 1.0, 0.06, 'iron'));
  p.push({ shape: 'cylinder', at: [0, my, z - 0.03], size: [0.95, 0.06, 0.95], rot: [PI / 2, 0, 0], tone: 'bronze' });
  p.push({ shape: 'cylinder', at: [0, my, z - 0.06], size: [0.5, 0.04, 0.5], rot: [PI / 2, 0, 0], tone: 'columbia' });
  p.push(box(0, apex + 0.06, z, 0.8, 0.16, 0.14, 'bronze'), box(0, apex + 0.22, z, 0.66, 0.1, 0.12, 'bronze'));
  for (let i = -2; i <= 2; i++) {
    const h = i === 0 ? 0.42 : Math.abs(i) === 1 ? 0.3 : 0.24;
    p.push(cone(i * 0.15, apex + 0.32, z, 0.13, h, 'bronze'), sphere(i * 0.15, apex + 0.32 + h - 0.03, z, 0.1, 'bronze'));
  }
  p.push(sphere(0, apex + 0.82, z, 0.16, 'bronze'));
  // Finials where the overthrow meets each pier.
  for (const s of [-1, 1]) p.push(sphere(s * (A - 0.12), yF + 0.1, z, 0.18, 'iron'));
  return p;
}

/** The College Walk gate at Broadway, ~18 m wide, ~10 m to the lantern tips, facing −z. */
export function collegeGate(): Prop {
  const rnd = mulberry32(116);
  const parts: Part[] = [];
  // Threshold: a granite slab across the opening with kerb stones.
  parts.push(box(0, 0, 0, 2 * A, 0.06, PIER, 'granite'));
  for (const s of [-1, 1]) parts.push(...pier(s * PX, s));
  parts.push(...overthrow());
  // Leaves stand open, swung flat back into the campus (a small random lean off the wall).
  for (const s of [-1, 1]) parts.push(...leaf(s * (A - 0.12 - rnd() * 0.04), PIER / 2 - 0.25, 4.0));
  for (const s of [-1, 1]) {
    const x0 = PX + PIER / 2;
    const xe = 8.75;
    const [a, b] = s < 0 ? [-xe + 0.45, -x0] : [x0, xe - 0.45];
    parts.push(...wing(a, b), ...endPier(s * xe));
  }
  return { name: 'college-gate', parts, footprint: [9.4, 4.8] };
}
