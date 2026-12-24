/*
 * The start of About: Low Library, its steps and its plaza, to its published
 * measures (metres; x to the viewer's left, z away from the viewer, 0 at the
 * portico's columns), as parts of the same kit the two cities are built from.
 * It stands at a pole of the planet, on a terrace of its own (world.ts).
 */
import { box, cone, cylinder, dome, sphere, steps, torus, wedge, type Part, type Tone } from '../walk/kit';
import { inscription, pediment, place, roll } from '../walk/props/classical';

/** The levels: the plaza at 0, the terrace, the portico's floor; a column's height; the wings' roof; the foot of the dome. */
export const LEVEL = { terrace: 5.2, floor: 8.9, column: 10.7, roof: 26.5, drum: 35.7, top: 46.3 } as const;
const { terrace: T, floor: F, column: C, roof: ROOF, drum: DRUM, top: TOP } = LEVEL;
/** The middle of the dome. */
const CZ = 29;
/** The campus's own ground, half its width, and where it begins and ends in z. */
export const GROUND = { x: 60, from: -74, to: 50 } as const;

const P: Part[] = [];
const add = (...p: Part[]) => void P.push(...p);
const LS: Tone = 'limestone', GR: Tone = 'granite';

/** A cornice right round a block: a band, a shelf, its cap. */
function crownRound(z: number, w: number, d: number, y: number, k = 1) {
  add(box(0, y, z, w + 0.5 * k, 0.55 * k, d + 0.5 * k, LS), box(0, y + 0.55 * k, z, w + 1.9 * k, 0.45 * k, d + 1.9 * k, LS), box(0, y + k, z, w + 1.3 * k, 0.4 * k, d + 1.3 * k, GR));
}
function pane(x: number, y: number, z: number, w: number, h: number) {
  add(box(x, y - 0.3, z - 0.08, w + 0.9, h + 0.75, 0.3, 'cream'), box(x, y, z - 0.2, w, h, 0.16, 'glass'));
}

/* ── The library: a Greek cross, its corners filled lower ── */
add(box(0, T, CZ, 59, F - T, 31, GR), box(0, F, CZ, 58, ROOF - F - 1.3, 30, LS));
crownRound(CZ, 58, 30, ROOF - 1.3);
add(box(0, T, CZ - 1.5, 37, F - T, 49, GR), box(0, F, CZ - 1, 35.5, ROOF - F + 0.4, 46, LS));
crownRound(CZ - 1, 35.5, 46, ROOF + 0.4);
for (const s of [-1, 1]) {
  for (const x of [21, 25.6]) for (const [y, h] of [[10.6, 3.4], [16, 3], [21, 2.2]] as const) pane(s * x, y, CZ - 15, 1.7, h);
  for (const y of [14.9, 20]) add(box(s * 23.3, y, CZ - 15.1, 11.6, 0.35, 0.5, GR));
  add(box(s * 16.75, F, 5.1, 1.5, C, 1.6, LS));
}
/* The portico: ten Ionic columns, 3.2 m apart. */
function column(x: number, z: number) {
  add(
    box(x, F, z, 1.8, 0.27, 1.8, LS), cylinder(x, F + 0.27, z, 1.65, 0.42, LS), cylinder(x, F + 0.69, z, 1.3, C - 1.55, 'cream'),
    box(x, F + C - 0.42, z, 1.75, 0.42, 1.5, LS), roll(x - 0.72, F + C - 0.62, z - 0.72, 0.66, 1.44, LS), roll(x + 0.72, F + C - 0.62, z - 0.72, 0.66, 1.44, LS),
  );
}
for (let i = 0; i < 10; i++) column(-14.4 + i * 3.2, 0);
for (const s of [-1, 1]) column(s * 14.4, 3.1);
const A = F + C;
add(box(0, A, 2.3, 30.6, 0.9, 6, LS), box(0, A + 0.9, 2.3, 30.4, 1.2, 5.8, 'cream'), box(0, A + 2.1, 2.3, 31.2, 0.35, 6.4, LS));
for (let i = 0; i < 38; i++) add(box(-15.1 + i * 0.816, A + 2.2, -1.05, 0.42, 0.4, 0.5, LS));
add(box(0, A + 2.6, 2.3, 32.8, 0.65, 8.1, LS), box(0, A + 3.25, 2.6, 30.4, 4.1, 6, LS), box(0, A + 7.35, 2.6, 31.4, 0.55, 6.9, GR));
add(...inscription('THE LIBRARY OF COLUMBIA UNIVERSITY', 0, A + 1.1, -0.62, 0.56, 0.72, 'bronze').map((p) => ({ ...p, at: [-p.at[0], p.at[1], p.at[2]] as Part['at'] })));
for (let k = 0; k < 4; k++) add(box(0, A + 6.4 - k * 0.72, -0.44, [17, 14, 21, 25][k]!, 0.2, 0.1, GR));
for (let i = 0; i < 9; i++) {
  const x = -12.8 + i * 3.2;
  if (i === 4) add(box(x, F, 5.8, 3.4, 7.4, 0.6, 'cream'), box(x, F, 5.5, 2.3, 6.2, 0.5, 'bronze'), box(x, F + 0.2, 5.3, 1.7, 5, 0.3, 'glass'));
  else pane(x, F + 1.2, 6, 1.35, 3.5), pane(x, F + 6.6, 6, 1.35, 2.5);
}
/* The drum, eight sides with a half-round window in the front, and the dome, in steps. */
const DR = 17.2, SIDE = 2 * DR * Math.tan(Math.PI / 8);
const eight = (r: number, y: number, h: number, tone: Tone) => {
  for (let i = 0; i < 4; i++) add(box(0, y, CZ, 2 * r * Math.tan(Math.PI / 8), h, 2 * r, tone, (i * Math.PI) / 4));
};
eight(DR, ROOF, DRUM - ROOF - 1.1, LS);
eight(DR + 0.5, DRUM - 1.1, 0.5, LS);
eight(DR + 1.2, DRUM - 0.6, 0.6, GR);
for (let i = 0; i < 8; i++) {
  const a = (i * Math.PI) / 4, y = ROOF + 1.2;
  add(...place([
    roll(0, y, -0.12, 13.4, 0.4, 'cream'), roll(0, y, -0.3, 11.8, 0.4, 'glass'),
    ...[-3.6, 0, 3.6].map((x) => box(x, y, -0.42, 0.45, Math.sqrt(34.8 - x * x), 0.3, 'cream')), box(0, y + 2.7, -0.4, 10.3, 0.3, 0.3, 'cream'),
    box(0, ROOF - 5, -0.5, SIDE - 0.2, 6.2, 0.4, LS),
  ], DR * Math.sin(a), CZ - DR * Math.cos(a), -a));
}
for (let i = 0; i < 4; i++) add(cylinder(0, DRUM + i * 0.42, CZ, 33.2 - i * 0.9, 0.42, LS));
add(dome(0, DRUM + 1.6, CZ, 29.6, 'cream', (TOP - DRUM - 1.6) / 14.8), torus(0, TOP - 0.15, CZ, 3, 0.3, LS));

/* ── The way up: the great steps, the landing with Alma Mater, the terrace, the portico's own flight ── */
/** `n` steps, `w` wide, from the front at z0, y0 to the back at z1, y1. */
const flight = (w: number, z0: number, z1: number, y0: number, y1: number, n: number) => add(...steps(0, y0, z0, w, n, (y1 - y0) / n, (z1 - z0) / n, LS));
flight(27.5, -9.4, -1.4, T, F, 12);
add(box(0, T, 2, 34, F - T, 8, GR), box(0, 0, 16, 110, T, 67, GR), box(0, T - 0.02, -15, 58, 0.06, 5, 'paving'));
for (const s of [-1, 1]) {
  add(box(s * 15.6, T, -5.6, 3.6, F - T, 8.6, GR), box(s * 15.6, F, -5.6, 4, 0.3, 9, LS));
  // The bronze lamps on the cheek blocks.
  add(cylinder(s * 15.6, F + 0.3, -8.2, 1.5, 0.5, 'copper'), cylinder(s * 15.6, F + 0.8, -8.2, 0.7, 2.2, 'copper'), sphere(s * 15.6, F + 3.2, -8.2, 0.75, 'cream'));
  for (let k = 0; k < 6; k++) add(sphere(s * 15.6 + 0.75 * Math.cos(k * 1.047), F + 2.75, -8.2 + 0.75 * Math.sin(k * 1.047), 0.6, 'cream'));
  // The terrace wall either side, with its urns.
  add(box(s * 38, 1.6, -13.2, 34, T - 0.7, 8, GR), box(s * 38, T + 0.9, -13.2, 34.6, 0.3, 8.6, LS), box(s * 38, T + 1.2, -14, 31, 1.1, 3, 'leafDeep'));
  add(cylinder(s * 23, T + 1.2, -15.8, 1.5, 0.4, LS), cylinder(s * 23, T + 1.6, -15.8, 0.7, 0.5, LS), { ...cone(s * 23, T + 3.4, -15.8, 2.3, 1.5, LS), rot: [Math.PI, 0, 0] }, cylinder(s * 23, T + 3.3, -15.8, 2.4, 0.2, LS));
}
flight(42, -24.5, -17.5, 3.4, T, 6);
flight(42, -33.5, -27.5, 1.6, 3.4, 6);
add(box(0, 0, -22, 42, 3.4, 11, GR), box(0, 0, -22, 100, 1.6, 23, GR));
flight(100, -38.5, -33.4, 0, 1.6, 5);
/** Where the steps are, for those who sit on them: the height of the great flight at z. */
export const treadAt = (z: number) => {
  const run = (y0: number, y1: number, z0: number, z1: number, n: number) => y0 + ((Math.floor(((z - z0) / (z1 - z0)) * n) + 1) * (y1 - y0)) / n;
  if (z < -38.5) return 0;
  if (z < -33.5) return Math.min(1.6, run(0, 1.6, -38.5, -33.4, 5));
  if (z < -27.5) return run(1.6, 3.4, -33.5, -27.5, 6);
  if (z < -24.5) return 3.4;
  if (z < -17.5) return run(3.4, T, -24.5, -17.5, 6);
  return T;
};
/* Alma Mater: enthroned, arms open, a sceptre in one hand. */
const M = -25.4, B: Tone = 'copper';
add(box(0, 3.4, M, 4, 0.7, 4, GR), box(0, 4.1, M, 3.1, 1.7, 3.1, GR), box(0, 5.8, M, 3.4, 0.25, 3.4, LS));
add(box(0, 6, M + 0.5, 2.2, 1.25, 1.7, B), box(0, 6, M + 1.25, 2.1, 3.1, 0.35, B), sphere(0, 6.5, M - 0.15, 2.1, B, 0.55), sphere(0, 6.9, M + 0.25, 1.35, B, 1.35), sphere(0, 8.62, M + 0.15, 0.72, B, 1.1), torus(0, 9.25, M + 0.2, 0.7, 0.14, B));
for (const s of [-1, 1]) {
  add(box(s * 1.15, 6, M + 0.2, 0.3, 1.9, 2, B), sphere(s * 0.45, 6, M - 0.85, 0.85, B, 1.35), sphere(s * 0.78, 7.8, M + 0.1, 0.62, B));
  add({ shape: 'cylinder', at: [s * 0.8, 8.05, M + 0.05], size: [0.34, 1.25, 0.34], rot: [-0.45, 0, -s * 1.15], tone: B });
}
add(cylinder(-1.95, 7.1, M - 0.42, 0.12, 2.6, B), sphere(-1.95, 9.6, M - 0.42, 0.34, B));

/* ── The plaza: brick in a grid of stone, two fountains, the walk, the lawns this side of it ── */
const W = GROUND.x;
add(box(0, -17, (GROUND.from + GROUND.to) / 2, 2 * W, 17, GROUND.to - GROUND.from, GR), box(0, -0.35, (GROUND.from + GROUND.to) / 2, 2 * W + 1.4, 0.38, GROUND.to - GROUND.from + 1.4, LS));
add(box(0, 0, -49.5, 112, 0.05, 21.5, 'brownstone'));
for (let i = -9; i <= 9; i++) add(box(i * 6, 0.02, -49.5, 0.8, 0.06, 21.5, 'paving'));
for (let k = 0; k < 4; k++) add(box(0, 0.02, -40 - k * 6.4, 112, 0.065, 0.8, 'paving'));
add(box(0, 0, -64, 118, 0.07, 6.4, 'paving'));
for (const s of [-1, 1]) {
  add(cylinder(s * 31, 0, -50, 9.4, 0.7, GR), cylinder(s * 31, 0.62, -50, 8.4, 0.12, 'water'), cylinder(s * 31, 0.6, -50, 1, 1.6, GR), cylinder(s * 31, 2.2, -50, 3.6, 0.35, GR), sphere(s * 31, 2.5, -50, 0.9, LS));
  add(box(s * 33, 0, -70.6, 48, 0.12, 5.4, 'grass'), box(s * 33, 0, -67.6, 48, 0.9, 0.9, 'leafDeep'));
}

/* ── The halls round it: stone below, brick above, a green copper roof ── */
function hall(x: number, z: number, w: number, d: number, h: number, turn: number, y0 = 0) {
  const q: Part[] = [box(0, y0, 0, w, h * 0.27, d, LS), box(0, y0 + h * 0.27, 0, w - 0.3, h * 0.7, d - 0.3, 'brick'), box(0, y0 + h * 0.27, 0, w + 0.5, 0.5, d + 0.5, LS), box(0, y0 + h * 0.8, 0, w + 0.4, 0.4, d + 0.4, LS), box(0, y0 + h * 0.965, 0, w + 2, 0.7, d + 2, LS)];
  // A hipped roof: a long gable, its ends closed by brick pediments.
  const top = y0 + h * 0.965 + 0.7, rise = d * 0.3;
  q.push(wedge(0, top, -(d + 2) / 4, w + 1.6, rise, (d + 2) / 2, 'copper'), wedge(0, top, (d + 2) / 4, w + 1.6, rise, (d + 2) / 2, 'copper', Math.PI));
  for (const s of [-1, 1]) q.push(box(s * w * 0.34, top, 0, 1.7, rise + 2, 2.7, 'brick'), box(s * w * 0.34, top + rise + 2, 0, 2.1, 0.35, 3.1, LS));
  const n = Math.max(3, Math.round(w / 4));
  for (const side of [0, Math.PI])
    for (let i = 0; i < n; i++) {
      const u = ((i - (n - 1) / 2) * w) / n;
      for (const [y, hh] of [[0.06, 0.15], [0.33, 0.18], [0.56, 0.17], [0.85, 0.08]] as const)
        q.push(...place([box(u, y0 + h * y - 0.25, -d / 2 - 0.05, 2.2, h * hh + 0.6, 0.3, 'cream'), box(u, y0 + h * y, -d / 2 - 0.16, 1.5, h * hh, 0.3, 'glass')], 0, 0, side));
    }
  const m = Math.max(2, Math.round(d / 5));
  for (const side of [Math.PI / 2, -Math.PI / 2])
    for (let i = 0; i < m; i++)
      for (const [y, hh] of [[0.06, 0.15], [0.33, 0.18], [0.56, 0.17], [0.85, 0.08]] as const) {
        const u = ((i - (m - 1) / 2) * d) / m;
        q.push(...place([box(u, y0 + h * y - 0.25, -w / 2 - 0.05, 2.2, h * hh + 0.6, 0.3, 'cream'), box(u, y0 + h * y, -w / 2 - 0.16, 1.5, h * hh, 0.3, 'glass')], 0, 0, side));
      }
  add(...place(q, x, z, turn));
}
hall(49, -46, 34, 15, 17, Math.PI / 2);
hall(-49, -46, 34, 15, 17, Math.PI / 2);
hall(48, 18, 40, 16, 17, Math.PI / 2, T);
hall(-48, 30, 24, 16, 17, Math.PI / 2, T);
/* St Paul's: a brick cross under a tiled green dome. */
add(box(-47, T, 4, 15, 12, 20, 'brick'), box(-47, T + 12, 4, 16, 0.6, 21, LS), cylinder(-47, T + 12, 4, 14, 7, 'brick'), cylinder(-47, T + 18.6, 4, 15.2, 0.8, LS), dome(-47, T + 19.4, 4, 14.4, 'copper', 0.8), cylinder(-47, T + 24.6, 4, 2.2, 2, LS), cone(-47, T + 26.6, 4, 2.6, 1.5, 'copper'));
for (let i = 0; i < 12; i++) add(box(-47 + 7 * Math.sin(i * 0.5236), T + 13.8, 4 - 7 * Math.cos(i * 0.5236), 1.4, 3.6, 0.3, 'glass', -i * 0.5236));
add(...place([...pediment(0, T + 12, 0, 15.6, 3.6, 1.2, LS), box(0, T, -0.7, 5, 7, 0.4, 'glass')], -47, -6.4, 0));

export const campus: readonly Part[] = P;

/** What stands on it at its true size: plane trees, lamps, benches. In the same metres; world.ts plants them. */
export const PLANTED: readonly { prop: 'tree' | 'lamp' | 'bench'; at: readonly [x: number, y: number, z: number]; size?: number; turn?: number }[] = [-1, 1].flatMap((s) => [
  ...([[30, T, -5, 0.95], [37, T, -7, 1.1], [45, T, -5, 1], [31, T, 4, 1.05], [40, 0, -37, 0.85], [55, 0, -69, 0.9]] as const).map(([x, y, z, size]) => ({ prop: 'tree' as const, at: [s * x, y, z] as const, size })),
  ...[10, 23, 45].map((x) => ({ prop: 'lamp' as const, at: [s * x, 0, -60.6] as const })),
  ...[16, 24].map((x) => ({ prop: 'bench' as const, at: [s * x, 0, -61] as const, turn: Math.PI })),
]);
