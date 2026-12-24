/*
 * The home hero's party: what is on the roof, and who stands where, as plain data. X to the viewer's right, Z away from
 * the viewer, metres, from the middle of the deck. No three.js here.
 */
import { box, cylinder, mulberry32, sphere, type Part, type Tone } from '../walk/kit';
import type { CanopyPart } from '../walk/render';
import { type Vec, type View, seen } from './view';

/** The deck's half width and half depth, and how high it stands over the street. */
export const DECK = { x: 13.6, z: 8.6, up: 27 } as const;
export type Guest = { x: number; z: number; /** Which way they face: 0 away from the viewer, π toward. */ face: number; sit?: number; talk?: boolean; glass?: boolean; lean?: number };

const P: CanopyPart[] = [];
const add = (...p: Part[]) => void P.push(...p);
// The kit's x runs to the viewer's left.
const b = (x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone, ry = 0) => add(box(-x, y, z, w, h, d, tone, -ry));
const c = (x: number, y: number, z: number, dia: number, h: number, tone: Tone) => add(cylinder(-x, y, z, dia, h, tone));
const r = mulberry32(11);

/** A tree or a shrub: clumps that shade as one crown. */
function crown(x: number, y: number, z: number, radius: number, n: number, tones: Tone[] = ['leaf', 'leafDeep']) {
  const canopy = { centre: [-x, y, z] as [number, number, number], radius: radius * 1.25 };
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, e = Math.acos(2 * r() - 1), k = radius * 0.62, d = radius * (0.75 + r() * 0.4);
    P.push({ ...sphere(-(x + k * Math.sin(e) * Math.cos(a)), y + k * Math.cos(e) * 0.8 - d / 2, z + k * Math.sin(e) * Math.sin(a), d, tones[i % tones.length]!), canopy });
  }
}
function potted(x: number, z: number, size = 1) {
  c(x, 0, z, 1.25 * size, 0.62 * size, 'limestone');
  c(x, 0.6 * size, z, 1.1 * size, 0.04, 'bark');
  c(x, 0.6 * size, z, 0.14 * size, 1.5 * size, 'bark');
  crown(x, 2.7 * size, z, 1.15 * size, 16);
}
function planter(x: number, z: number, w: number, d: number) {
  b(x, 0, z, w, 0.62, d, 'brownstone');
  const long = Math.max(w, d), n = Math.round(long / 0.62);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5;
    crown(x + (w > d ? t * w : 0), 0.95 + r() * 0.12, z + (w > d ? 0 : t * d), 0.42 + r() * 0.1, 5);
  }
}

/* The building: brick to the street, a stone cornice, a parapet, the deck in boards. */
const { x: X, z: Z, up: U } = DECK;
b(0, -U, 0, 2 * X + 1.2, U - 0.6, 2 * Z + 1.2, 'brick');
b(0, -0.75, 0, 2 * X + 2, 0.35, 2 * Z + 2, 'limestone');
b(0, -0.4, 0, 2 * X + 1.4, 0.38, 2 * Z + 1.4, 'limestone');
b(0, -0.03, 0, 2 * X, 0.04, 2 * Z, 'asphalt');
for (let i = 0; i < 17; i++) for (let k = 0; k < 11; k++) b(-X + (i + 0.5) * 1.6, -0.02, -Z + (k + 0.5) * 1.564, 1.57, 0.04, 1.534, r() < 0.16 ? 'granite' : 'paving');
for (const s of [-1, 1]) {
  b(0, 0, s * (Z + 0.3), 2 * X + 1.4, 0.95, 0.45, 'brick');
  b(0, 0.95, s * (Z + 0.3), 2 * X + 1.6, 0.12, 0.62, 'limestone');
  b(s * (X + 0.3), 0, 0, 0.45, 0.95, 2 * Z + 0.6, 'brick');
  b(s * (X + 0.3), 0.95, 0, 0.62, 0.12, 2 * Z + 1, 'limestone');
}
// Windows down the front, for the edge that shows.
for (let f = 0; f < 6; f++) for (let i = 0; i < 9; i++) b(-X + 1.4 + i * 3.05, -4 - f * 3.6, Z + 0.62, 1.3, 2, 0.06, 'glass');

/* The water tower: this is New York. */
const T: [number, number] = [-11.2, 6.3];
for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) b(T[0] + i, 0, T[1] + k, 0.16, 2.6, 0.16, 'iron');
b(T[0], 1.3, T[1] - 1, 2.1, 0.1, 0.1, 'iron');
c(T[0], 2.6, T[1], 3.3, 0.16, 'iron');
c(T[0], 2.75, T[1], 3, 2.7, 'bark');
for (const h of [3.2, 4, 4.8]) c(T[0], h, T[1], 3.08, 0.07, 'iron');
P.push({ shape: 'cone', at: [-T[0], 5.45, T[1]], size: [3.5, 1.15, 3.5], tone: 'slate' });

/* The bar, with an awning in Columbia blue. */
export const BAR = { x: 8.4, z: 4.9 };
b(BAR.x, 0, BAR.z, 6.4, 1.05, 0.7, 'bark');
b(BAR.x, 1.05, BAR.z - 0.05, 6.7, 0.09, 0.95, 'cream');
for (let i = 0; i < 12; i++) b(BAR.x - 2.95 + i * 0.536, 0.1, BAR.z - 0.37, 0.06, 0.85, 0.05, 'brownstone');
b(BAR.x, 0, BAR.z + 2.4, 6.4, 2.2, 0.4, 'brownstone');
for (const h of [1.1, 1.65]) {
  b(BAR.x, h, BAR.z + 2.12, 6, 0.06, 0.3, 'cream');
  for (let i = 0; i < 20; i++) c(BAR.x - 2.8 + i * 0.295, h + 0.06, BAR.z + 2.1, 0.1, 0.22 + r() * 0.12, (['copper', 'red', 'columbia', 'bronze', 'cream'] as Tone[])[Math.floor(r() * 5)]!);
}
for (let i = 0; i < 10; i++) P.push({ shape: 'box', at: [-(BAR.x - 3.03 + i * 0.673), 2.62, BAR.z + 1.7], size: [0.673, 0.07, 1.9], rot: [-0.16, 0, 0], tone: i % 2 ? 'cream' : 'columbia' });
for (const s of [-1, 1]) b(BAR.x + s * 3.3, 0, BAR.z + 0.9, 0.1, 2.6, 0.1, 'iron');
for (let i = 0; i < 9; i++) c(BAR.x - 2.6 + i * 0.63 + r() * 0.2, 1.14, BAR.z - 0.15, 0.09, 0.14, i % 2 ? 'red' : 'bronze');

/* Two sofas and a chair round a low table, on a rug. */
export const DEN = { x: -8.1, z: 0.2 };
b(DEN.x, 0.02, DEN.z, 7, 0.03, 5.4, 'cream');
b(DEN.x, 0.04, DEN.z, 6.5, 0.03, 4.9, 'columbia');
b(DEN.x, 0.06, DEN.z, 5.4, 0.025, 3.8, 'cream');
b(DEN.x, 0.075, DEN.z, 5.1, 0.025, 3.5, 'columbia');
function sofa(x: number, z: number, w: number, ry: number, tone: Tone) {
  const C = Math.cos(ry), N = Math.sin(ry), at = (u: number, y: number, v: number, W: number, h: number, d: number, t: Tone) => b(x + u * C + v * N, y, z - u * N + v * C, W, h, d, t, ry);
  at(0, 0.1, 0, w, 0.24, 0.95, tone);
  const n = Math.round(w / 0.85);
  for (let i = 0; i < n; i++) at(((i + 0.5) / n - 0.5) * (w - 0.36), 0.34, -0.06, (w - 0.36) / n - 0.03, 0.14, 0.78, tone);
  at(0, 0.1, 0.42, w, 0.78, 0.22, tone);
  for (const s of [-1, 1]) at(s * (w / 2 - 0.09), 0.1, 0, 0.2, 0.55, 0.95, tone);
  at(-w / 2 + 0.42, 0.5, 0.2, 0.42, 0.36, 0.14, 'cream');
}
sofa(DEN.x, DEN.z + 2, 3.5, 0, 'copper');
sofa(DEN.x - 2.7, DEN.z - 0.1, 2.5, -Math.PI / 2, 'red');
sofa(DEN.x + 2.8, DEN.z + 0.1, 1.25, Math.PI / 2, 'slate');
c(DEN.x, 0.08, DEN.z, 0.5, 0.3, 'iron');
c(DEN.x, 0.38, DEN.z, 1.5, 0.08, 'bark');
c(DEN.x + 0.3, 0.46, DEN.z + 0.2, 0.09, 0.15, 'red');
c(DEN.x - 0.4, 0.46, DEN.z - 0.1, 0.09, 0.15, 'bronze');
c(DEN.x - 0.05, 0.46, DEN.z + 0.35, 0.36, 0.05, 'cream');

/* Tables: one long with food, some to stand at. */
const TALL: [number, number][] = [[-1.6, 3.9], [2.7, 0.2], [10.9, -0.6], [-3.3, -4.1]];
for (const [x, z] of TALL) {
  c(x, 0, z, 0.55, 0.05, 'iron');
  c(x, 0.05, z, 0.09, 1, 'iron');
  c(x, 1.05, z, 0.86, 0.06, 'cream');
  c(x + 0.17, 1.11, z + 0.12, 0.08, 0.14, 'red');
  c(x - 0.2, 1.11, z - 0.05, 0.08, 0.14, 'bronze');
}
export const FOOD = { x: 7.2, z: -4.6 };
b(FOOD.x, 0.72, FOOD.z, 4.4, 0.07, 1.15, 'bark');
for (const i of [-1, 1]) for (const k of [-1, 1]) b(FOOD.x + i * 2, 0, FOOD.z + k * 0.45, 0.09, 0.72, 0.09, 'iron');
for (let i = 0; i < 6; i++) {
  const x = FOOD.x - 1.75 + i * 0.7, z = FOOD.z + (i % 2 ? 0.2 : -0.18);
  c(x, 0.79, z, 0.55, 0.04, 'cream');
  if (i % 3 === 0) for (let k = 0; k < 6; k++) add(sphere(-(x + 0.14 * Math.cos(k * 1.05)), 0.83, z + 0.14 * Math.sin(k * 1.05), 0.13, k % 2 ? 'red' : 'leaf'));
  else c(x, 0.83, z, 0.46, 0.035, i % 3 === 1 ? 'bronze' : 'red'); // a pie
}

/* Green round the edge, and in pots. */
planter(-4.4, Z - 0.5, 8.6, 0.8);
planter(2.4, Z - 0.5, 3.6, 0.8);
planter(-X + 0.6, -3.6, 0.8, 6.4);
planter(X - 0.6, -1.6, 0.8, 9);
potted(3.4, 6.1, 1.05);
potted(-4.6, 6.2, 1.1);
potted(12.2, -6.9, 1);
potted(-12.3, -7.4, 0.9);

export const parts: readonly CanopyPart[] = P;

/* Who stands with whom. */
const G: Guest[] = [];
function ring(x: number, z: number, n: number, rad: number, from = 0) {
  for (let i = 0; i < n; i++) {
    const a = from + (i / n) * 6.283 + (r() - 0.5) * 0.35, d = rad * (0.92 + r() * 0.2);
    G.push({ x: x + d * Math.sin(a), z: z + d * Math.cos(a), face: a + Math.PI + (r() - 0.5) * 0.4, talk: i % 2 === 0, glass: r() < 0.62 });
  }
}
ring(...TALL[0]!, 4, 0.86, 0.5);
ring(...TALL[1]!, 3, 0.86, 1);
ring(...TALL[2]!, 3, 0.86, 2.1);
ring(...TALL[3]!, 4, 0.86, 0.9);
ring(-2, 0.1, 4, 0.78, 0.4);
ring(5.3, 1.7, 4, 0.8, 1.1);
ring(-0.4, -6.5, 3, 0.7, 0);
ring(-8.2, -5.2, 4, 0.8, 0.3);
ring(11.2, -3.6, 3, 0.68, 0.8);
ring(-6.9, 4.9, 3, 0.7, 2);
ring(0.6, 5.9, 2, 0.55, 1.4);
ring(-11.4, -4.1, 2, 0.55, 0.6);
ring(3.6, -7.2, 2, 0.55, 1.9);
ring(-5.4, -6.9, 2, 0.55, 2.4);
// Somebody on their way over.
G.push({ x: 0.4, z: 2.4, face: 0.9, glass: true }, { x: 8.2, z: 1, face: -2.2, glass: true });
// At the bar, and behind it.
for (const [i, x] of [6, 6.9, 8.9, 10.7].entries()) G.push({ x, z: BAR.z - 0.95, face: [0.2, -0.5, 0.1, 0.35][i]!, talk: i === 1, glass: i > 1, lean: 0.08 });
G.push({ x: 7.6, z: BAR.z + 0.9, face: Math.PI, talk: true }, { x: 9.8, z: BAR.z + 0.9, face: Math.PI + 0.3 });
// On the sofas.
G.push({ x: DEN.x - 0.95, z: DEN.z + 1.82, face: Math.PI - 0.2, sit: 0.48, talk: true }, { x: DEN.x + 0.1, z: DEN.z + 1.82, face: Math.PI + 0.35, sit: 0.48, glass: true });
G.push({ x: DEN.x - 2.52, z: DEN.z + 0.5, face: Math.PI / 2, sit: 0.48, glass: true }, { x: DEN.x - 2.52, z: DEN.z - 0.6, face: Math.PI / 2 - 0.2, sit: 0.48, talk: true });
G.push({ x: DEN.x + 2.62, z: DEN.z + 0.1, face: -Math.PI / 2, sit: 0.48, talk: true });
// By the food.
G.push({ x: FOOD.x - 1.1, z: FOOD.z + 1.05, face: Math.PI, glass: true }, { x: FOOD.x + 0.7, z: FOOD.z + 1.05, face: Math.PI - 0.5, talk: true }, { x: FOOD.x + 1.4, z: FOOD.z - 1.05, face: -0.3 });
/** The lion, and those who have come over to it. */
export const LION = { x: 1.3, z: -2.6, face: 2.0 };
G.push({ x: 3.15, z: -2.7, face: -1.7, talk: true }, { x: 2.9, z: -4, face: -0.75, glass: true }, { x: 1, z: -4.3, face: 0.25 });
export const guests: readonly Guest[] = G;

/** Eye level and the floor under someone, for pointing at them. */
export const headOf = (g: Guest): Vec => [g.x, g.sit ? 1.36 : 1.62, g.z];
export const footOf = (g: Guest): Vec => [g.x, 0.1, g.z];

/**
 * Who on the list has which place, for one of the views: the places that are well
 * inside the picture, with no other head near theirs and nobody standing in front, faces to us first.
 * The rest are other guests. The same every time.
 */
export function seat(slugs: readonly string[], view: View): { slug: string; at: number }[] {
  const spots = G.map((g) => ({ head: seen(headOf(g), view), foot: seen(footOf(g), view) }));
  const far = (a: readonly number[], b: readonly number[]) => Math.hypot((a[0]! - b[0]!) * view.width, (a[1]! - b[1]!) * view.height) / view.height;
  const score = G.map((g, i) => {
    const [x, y] = spots[i]!.head, foot = spots[i]!.foot, side = view.width < view.height ? 0.07 : 0.035;
    if (x < side || x > 1 - side || y < 0.15 || foot[1] > 0.97) return -1;
    if (g.z > BAR.z) return -1; // behind the bar is staff
    const near = Math.min(...spots.map((o, k) => (k === i ? 1 : Math.min(far(o.head, spots[i]!.head), far(o.head, [(x * 2 + foot[0]) / 3, (y * 2 + foot[1]) / 3])))));
    return 1 + Math.min(near, 0.05) * 60 - Math.cos(g.face);
  });
  return score
    .map((v, i) => ({ v, i }))
    .filter((c) => c.v >= 0)
    .sort((a, b) => b.v - a.v || a.i - b.i)
    .slice(0, slugs.length)
    .map(({ i }, n) => ({ slug: slugs[(n * 11) % slugs.length]!, at: i }));
}
