/*
 * Where the flight ends: a city on a ring round the Earth, still being built.
 * Laid out flat, in sky units (x across it, y up from its deck, z along it), and
 * then bent round a small Earth of its own, so that it goes over the horizon as
 * a real one would. The end we come to is open frame; further on people have
 * moved in. No DOM.
 */
import { type P, type Paint, chance, mesher } from './mesh';

/** What a thing is made of (shaders.ts). */
const HULL = 0, TOWER = 1, GLASS = 2, FRAME = 3, DECK = 4, GARDEN = 5, FOIL = 6, TETHER = 7, LAMP = 9;

/** How far the deck is from the middle of its Earth, and which way it runs: across our way, from the right and off to the left. */
export const ROUND = 150;
const HEADING = -0.75;
/** How big a thing is in the sky against how it is laid out below. We never come near: it has to look long, not close. */
const SIZE = 0.55;
/** How far down the lines to the ground are seen before the air has them. */
const DOWN = 17;
/** Where the framework begins, where the deck does, and where it is long out of sight. */
const BEGINS = -3, BUILT = 5.5;
export const ENDS = 135;

const cos = Math.cos(HEADING), sin = Math.sin(HEADING);
/** From flat to round. */
export function bend(p: P): P {
  const [x, y, z] = [p[0] * SIZE, p[1] * SIZE, p[2] * SIZE];
  const turn = z / ROUND, r = ROUND + y, ahead = r * Math.sin(turn);
  return [x * cos + ahead * sin, r * Math.cos(turn) - ROUND, -x * sin + ahead * cos];
}
/** How much of a town there is at a point along it: they stand in clusters, with gardens between. */
const crowded = (z: number) => Math.exp(-((((z - BUILT + 1) % 13) - 5.2) ** 2) / 9);

export function ringMesh(): Float32Array {
  const { face, box, lathe, beam, done } = mesher(bend), R = chance(29);
  const frame: Paint = { made: FRAME, shade: 0.5 }, hull = (): Paint => ({ made: HULL, shade: R() });
  const STEP = 0.8, HALF = 1.25;

  /* ── The keel: three tubes and the bracing between them ── */
  const tubes = [[-HALF, -0.06], [HALF, -0.06], [0, -0.72]] as const;
  for (let z = BEGINS, long = STEP; z < ENDS; z += long) {
    long = z < 40 ? STEP : STEP * 3;
    const near = z < 26, w = near ? 0.026 : 0.036, at = (i: number, z: number): P => [tubes[i]![0], tubes[i]![1], z];
    for (let i = 0; i < 3; i++) {
      beam(at(i, z), at(i, z + long), i === 2 ? 0.1 : 0.07, { made: HULL, shade: 0.35 });
      beam(at(i, z), at((i + 1) % 3, z), w, frame);
      if (near) beam(at(i, z), at((i + 1) % 3, z + long), w * 0.7, frame);
    }
    if (near) for (const x of [-0.75, -0.25, 0.25, 0.75]) beam([x, -0.06, z], [x, -0.06, z + long], 0.018, frame);
  }

  /* ── The deck, panel by panel; the last of it is still going down ── */
  for (let z = BUILT - 6, long = STEP / 2; z < ENDS; z += long) {
    long = z < 40 ? STEP / 2 : STEP * 3;
    for (let i = 0; i < 5; i++) {
      const w = (HALF * 2) / 5, x = -HALF + (i + 0.5) * w;
      if (z < BUILT && R() > ((z - BUILT + 6) / 6) ** 1.6) continue;
      box(x, z + long / 2, w * 0.97, long * 0.96, -0.03, 0.02, { made: DECK, shade: R() });
    }
    if (z >= BUILT) for (const s of [-1, 1]) {
      box(s * (HALF + 0.05), z + long / 2, 0.12, long, -0.12, 0.07, { made: HULL, shade: 0.7 });
      box(s * (HALF + 0.115), z + long / 2, 0.012, long, -0.035, -0.015, { made: LAMP, shade: 0.3 }); // the promenade's lights, all along its edge
    }
  }

  /* ── The towns ── */
  const mast = (x: number, z: number, y: number) => {
    if (R() < 0.3) beam([x, y, z], [x, y + 0.1 + R() * 0.16, z], 0.006, frame);
  };
  const tower = (x: number, z: number, w: number, d: number, h: number) => {
    const shade = R(), made = R() < 0.36 ? GLASS : TOWER, kind = R(), paint: Paint = { made, shade };
    if (kind < 0.24) { // round, drawn in a little at the top
      const r = w * 0.56;
      lathe(x, z, [[r, 0], [r, h * 0.7], [r * 0.93, h * 0.88], [r * 0.74, h]], 20, paint);
      lathe(x, z, [[r * 0.74, h], [r * 0.5, h + 0.02], [0, h + 0.025]], 20, hull());
    } else if (kind < 0.62) { // stepped, each part thinner than the one it stands on
      let y = 0, k = 1;
      for (let i = 0, n = 2 + Math.floor(R() * 2); i < n; i++) {
        const top = i === n - 1 ? h : y + (h - y) * (0.45 + R() * 0.25);
        box(x, z, w * k, d * k, y, top, paint, { lid: hull() });
        y = top;
        k *= 0.68 + R() * 0.16;
      }
      mast(x, z, h);
    } else { // a slab, its top a little smaller
      box(x, z, w, d, 0, h, paint, { taper: 0.72 + R() * 0.28, lid: hull() });
      mast(x, z, h);
    }
  };
  for (let z = BUILT + 0.5; z < ENDS; z += z < 34 ? 0.36 : z < 60 ? 0.6 : 0.9) {
    const town = crowded(z);
    for (let i = 0; i < 6; i++) {
      const x = -1.02 + i * 0.408 + (R() - 0.5) * 0.12;
      if (Math.abs(x) < 0.16) continue; // the avenue down the middle
      if (R() < 0.20 + 0.75 * town) {
        const w = 0.13 + R() * 0.13, h = (0.07 + 0.2 * R()) * (0.5 + town) + 1.45 * town ** 2 * R() ** 1.9 * (1.2 - Math.abs(x) * 0.5);
        tower(x, z + (R() - 0.5) * 0.1, w, 0.16 + R() * 0.15, h);
      } else {
        box(x, z, 0.36, 0.33, 0.02, 0.03, { made: GARDEN, shade: R() });
      }
    }
  }
  // Over some of the gardens a vault: ribs, and thin glass one sees as a gleam.
  for (let z = BUILT + 9.2; z < 40; z += 13) for (let k = 0; k <= 12; k++) for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI, b = ((i + 1) / 14) * Math.PI, at = (t: number): P => [-1.18 * Math.cos(t), 0.52 * Math.sin(t), z + k * 0.3];
    beam(at(a), at(b), 0.014, { made: HULL, shade: 0.9 });
  }

  /* ── What keeps it: wings of foil for the sun, and the lines down to the ground ── */
  for (let z = BUILT + 15.2; z < 60; z += 6.5) for (const s of [-1, 1]) {
    beam([s * HALF, -0.1, z], [s * (HALF + 2.1), -0.1, z], 0.03, frame);
    for (let i = 0; i < 4; i++) for (const t of [-1, 1]) {
      const x0 = s * (HALF + 0.42 + i * 0.42), x1 = x0 + s * 0.38, z0 = z + t * 0.05, z1 = z + t * 0.72;
      face([[x0, -0.1, z0], [x1, -0.1, z0], [x1, -0.1, z1], [x0, -0.1, z1]], { made: FOIL, shade: R() }, [[0, 0], [0.38, 0], [0.38, 0.67], [0, 0.67]]);
    }
  }
  for (const z of [BUILT + 5.2, BUILT + 18.2]) {
    for (let k = 0; k < 12; k++) beam([0, -0.7 - (k * DOWN) / 12, z], [0, -0.7 - ((k + 1) * DOWN) / 12, z], 0.022, { made: TETHER, shade: (k + 0.5) / 12 });
    lathe(0, z, [[0.05, -1.15], [0.34, -0.95], [0.4, -0.8], [0.34, -0.66], [0, -0.6]], 28, { made: HULL, shade: 0.8 });
    for (const y of [-1.9, -3.1]) box(0, z, 0.09, 0.09, y, y + 0.2, { made: LAMP, shade: 0.8 });
  }

  return done();
}
