/*
 * The end of About: a ship being built over the planet. Its bow and its
 * bridge are done; amidships it is still ribs round a spine; the engines are on.
 * Metres; x from stern to bow, y up, 0 in the middle of the spine.
 * Whoever works on it, and what flies about it, are apart (CREW, TUGS): they move.
 */
import { box, sphere, torus, type Part, type Tone } from '../walk/kit';

const P: Part[] = [];
const add = (...p: Part[]) => void P.push(...p);
/** A drum lying along x, from x0 to x1. */
const drum = (x0: number, x1: number, d: number, tone: Tone, y = 0, z = 0): Part => ({ shape: 'cylinder', at: [x0, y, z], size: [d, x1 - x0, d], rot: [0, 0, -Math.PI / 2], tone });
/** A hoop round the spine at x. */
const hoop = (x: number, d: number, tube: number, tone: Tone): Part => ({ ...torus(x, 0, 0, d, tube, tone), rot: [0, 0, Math.PI / 2] });
/** A cone or a half ball along x, its point toward the bow (`way` 1) or the stern (−1). */
const nose = (shape: 'cone' | 'dome', x: number, d: number, long: number, tone: Tone, way: 1 | -1 = 1, y = 0, z = 0): Part => ({ shape, at: [x, y, z], size: [d, shape === 'dome' ? long * 2 : long, d], rot: [0, 0, (-way * Math.PI) / 2], tone });
/** A strut between two points. */
function strut(a: readonly [number, number, number], b: readonly [number, number, number], d: number, tone: Tone): Part {
  const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, long = Math.hypot(...v);
  // Euler XYZ that carries +y to v: about z, then about x.
  const z = -Math.asin(Math.max(-1, Math.min(1, v[0] / long))), x = Math.atan2(v[2], v[1]);
  return { shape: 'cylinder', at: [...a], size: [d, long, d], rot: [x, 0, z], tone };
}
/** A plate of the hull: `a` round it, on a circle of diameter d, from x0 to x1. */
const plate = (x0: number, x1: number, d: number, a: number, wide: number, tone: Tone): Part => ({ shape: 'box', at: [(x0 + x1) / 2, Math.cos(a) * (d / 2 - 0.12), Math.sin(a) * (d / 2 - 0.12)], size: [x1 - x0 - 0.06, 0.24, wide], rot: [a, 0, 0], tone });

/* The spine: four rails and their braces. */
const RAIL = 0.9;
for (const y of [-RAIL, RAIL]) for (const z of [-RAIL, RAIL]) add(drum(-17, 15, 0.26, 'iron', y, z));
for (let i = 0; i < 16; i++) {
  const x = -16 + i * 2;
  for (const s of [-1, 1]) add(strut([x, -RAIL, s * RAIL], [x + 2, RAIL, s * RAIL], 0.14, 'slate'), strut([x, s * RAIL, -RAIL], [x + 2, s * RAIL, RAIL], 0.14, 'slate'));
}
/* The bow, finished: the bridge under a ring of windows, a band of blue, the nose. */
const HULL = 7.4;
add(drum(11, 18, HULL, 'cream'), drum(13.2, 14.2, HULL + 0.12, 'columbia'), drum(17.8, 18.3, HULL + 0.3, 'granite'));
add(nose('dome', 18.3, HULL - 0.1, 6.4, 'cream'), drum(20.3, 21.5, 5.9, 'glass'), hoop(20.25, 6.7, 0.24, 'granite'), hoop(21.6, 5.9, 0.24, 'granite'), nose('cone', 24.4, 0.5, 2.6, 'iron'));
for (let i = 0; i < 16; i++) add(plate(15.4, 16.6, HULL + 0.34, (i / 16) * Math.PI * 2, 0.75, 'glass'));
/* Amidships: the ribs, and as much of the skin as is on. */
for (let i = 0; i <= 9; i++) add(hoop(-7 + i * 2, HULL - 0.2, 0.3, i % 3 ? 'red' : 'iron'));
for (let i = 0; i < 9; i++)
  for (let k = 0; k < 14; k++) {
    // On from the bow back and from the keel up; the last ones on are still their primer.
    const up = Math.cos((k / 14) * Math.PI * 2), on = up < -0.75 + i * 0.21 + 0.18 * Math.sin(i * 2.3 + k * 1.7);
    if (on) add(plate(-7 + i * 2, -5 + i * 2, HULL, (k / 14) * Math.PI * 2, 1.62, (i * 5 + k * 3) % 11 === 0 ? 'copper' : (i + k) % 7 === 0 ? 'granite' : 'cream'));
  }
for (let i = 0; i < 8; i++) add(drum(-7, 11, 0.16, 'iron', Math.cos(i * 0.785) * 3.55, Math.sin(i * 0.785) * 3.55));
/* The tanks, and the engines. */
for (let i = 0; i < 4; i++) for (const x of [-9.6, -13]) add(sphere(x, Math.cos(0.785 + i * 1.571) * 2.15 - 1.6, Math.sin(0.785 + i * 1.571) * 2.15, 3.2, i % 2 ? 'bronze' : 'limestone'));
add(drum(-17.4, -15.4, 6, 'granite'), drum(-17.7, -17.3, 6.4, 'iron'));
for (let i = 0; i < 4; i++) {
  const y = Math.cos(i * 1.571) * 1.75, z = Math.sin(i * 1.571) * 1.75;
  add(drum(-18.6, -17.6, 1.3, 'iron', y, z), { shape: 'cone', at: [-21.4, y, z], size: [2.7, 3.4, 2.7], rot: [0, 0, -Math.PI / 2], tone: 'slate' });
}
/* The ring people will live in: twelve rooms, nine of them there. */
const RING = 10.4;
for (let i = 0; i < 36; i++) {
  const a = (i / 36) * Math.PI * 2, done = i < 27;
  if (done) {
    add({ shape: 'box', at: [4, Math.cos(a) * (RING - 1.1), Math.sin(a) * (RING - 1.1)], size: [3, 2.2, 1.96], rot: [a, 0, 0], tone: i % 9 === 4 ? 'columbia' : 'cream' });
    add({ shape: 'box', at: [4, Math.cos(a) * (RING + 1.08), Math.sin(a) * (RING + 1.08)], size: [1.9, 0.12, 1.2], rot: [a, 0, 0], tone: 'glass' });
    for (const s of [-1, 1]) add({ shape: 'box', at: [4 + s * 1.5, Math.cos(a) * (RING - 0.4), Math.sin(a) * (RING - 0.4)], size: [0.1, 0.8, 1.1], rot: [a, 0, 0], tone: 'glass' });
  } else for (const x of [2.7, 5.3]) for (const r of [RING - 1, RING + 1]) {
    const b = a + Math.PI / 18;
    add(strut([x, Math.cos(a - Math.PI / 18) * r, Math.sin(a - Math.PI / 18) * r], [x, Math.cos(b) * r, Math.sin(b) * r], 0.18, 'red'));
  }
}
for (let i = 0; i < 6; i++) {
  const a = (i / 6) * Math.PI * 2;
  add(strut([4, Math.cos(a) * 3.4, Math.sin(a) * 3.4], [4, Math.cos(a) * (RING - 1), Math.sin(a) * (RING - 1)], 0.62, 'granite'));
}
/* Two wings to catch the sun, one of them half unfolded. */
for (const [s, n] of [[1, 6], [-1, 3]] as const) {
  add(strut([-11.4, 0, s * 1], [-11.4, 0, s * (4.6 + n * 3.1)], 0.3, 'iron'));
  for (let i = 0; i < n; i++) {
    const z = s * (6 + i * 3.1);
    add(box(-11.4, 0.05, z, 7.6, 0.12, 2.8, 'cream'));
    for (const x of [-13.2, -9.6]) for (const k of [-0.68, 0.68]) add(box(x, 0.12, z + k, 3.3, 0.12, 1.2, 'slate'));
  }
}
/* The yard: a gantry over the back of it, and a crane with the next plate. */
for (const z of [-8, 8]) {
  for (const y of [-7.2, -5.6]) add(drum(-12, 9, 0.24, 'copper', y, z * 0.55));
  for (let i = 0; i < 10; i++) add(strut([-12 + i * 2.1, -7.2, z * 0.55], [-9.9 + i * 2.1, -5.6, z * 0.55], 0.14, 'copper'));
}
for (let i = 0; i < 6; i++) add(box(-10.5 + i * 3.6, -7.3, 0, 1.2, 0.14, 8.8, 'granite'), strut([-10.5 + i * 3.6, -7, 0], [-10.5 + i * 3.6, -3.4, 0], 0.18, 'copper'));
add(strut([-3, -5.6, -4.4], [-5, 5.6, -7.4], 0.4, 'copper'), sphere(-5, 5.2, -7.4, 0.9, 'iron'), strut([-5, 5.6, -7.4], [-1.6, 8.2, -2.2], 0.32, 'copper'), strut([-1.6, 8.2, -2.2], [-1.6, 6.4, -2], 0.1, 'iron'), { shape: 'box', at: [-1.6, 6.1, -2], size: [1.94, 0.24, 1.62], rot: [0.3, 0.2, 0.1], tone: 'cream' });

export const ship: readonly Part[] = P;

/** Someone in a suit, floating: 1.8 m, facing −z, their middle at 0. */
export const suit: readonly Part[] = [
  sphere(0, 0.42, 0, 0.62, 'cream'), { shape: 'sphere', at: [0, 0.5, -0.12], size: [0.48, 0.4, 0.46], tone: 'bronze' }, box(0, -0.3, 0, 0.62, 0.78, 0.42, 'cream'), box(0, -0.22, 0.34, 0.6, 0.82, 0.3, 'granite'), box(0, 0.05, -0.23, 0.3, 0.2, 0.06, 'columbia'),
  strut([0.3, 0.3, 0], [0.52, -0.05, -0.3], 0.22, 'cream'), strut([0.52, -0.05, -0.3], [0.34, 0, -0.72], 0.2, 'cream'), strut([-0.3, 0.3, 0], [-0.52, 0, -0.26], 0.22, 'cream'), strut([-0.52, 0, -0.26], [-0.3, 0.1, -0.7], 0.2, 'cream'),
  strut([0.17, -0.3, 0], [0.22, -0.72, -0.22], 0.27, 'cream'), strut([0.22, -0.72, -0.22], [0.2, -1.2, 0.02], 0.24, 'cream'), strut([-0.17, -0.3, 0], [-0.2, -0.8, -0.08], 0.27, 'cream'), strut([-0.2, -0.8, -0.08], [-0.22, -1.22, 0.16], 0.24, 'cream'),
];
/** Where the crew are at work, and which way they face (radians about y, then tipped about x). */
export const CREW: readonly { at: readonly [number, number, number]; turn: number; tip: number; sparks?: boolean }[] = [
  { at: [-3.2, 5, -1.2], turn: 0.4, tip: -0.9 },
  { at: [-6.3, 3.4, -4.4], turn: Math.PI, tip: 0.2, sparks: true },
  { at: [0.6, 1.2, -5.2], turn: Math.PI - 0.3, tip: 0.1, sparks: true },
  { at: [4, 6.4, -9.8], turn: Math.PI + 0.6, tip: -0.2 },
  { at: [-9.6, -5.9, -3.4], turn: 0.9, tip: 0 },
];
/** A tug: a cab, two tanks, two arms. */
export const tug: readonly Part[] = [
  drum(-1, 0.9, 1.5, 'red'), nose('dome', 0.9, 1.4, 0.7, 'glass'), drum(-0.4, 0, 1.56, 'cream'), drum(-1.5, 0.3, 0.6, 'cream', 0, 1), drum(-1.5, 0.3, 0.6, 'cream', 0, -1), nose('cone', -1.7, 0.8, 0.7, 'iron'),
  strut([0.9, -0.4, 0.4], [1.9, -0.7, 0.5], 0.13, 'iron'), strut([0.9, -0.4, -0.4], [1.9, -0.7, -0.5], 0.13, 'iron'),
];
/** The ways the tugs go round, as circles: middle, radii along x and z, height it swings by, seconds a turn. */
export const TUGS = [
  { at: [2, 7.6, -5], rx: 19, rz: 11, bob: 2.6, every: 52, from: 0.2 },
  { at: [-6, -9, -4], rx: 15, rz: 10, bob: 1.4, every: 67, from: 3.4 },
] as const;
