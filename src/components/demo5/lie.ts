/*
 * How each sheet lies while its words are read. The recording holds the cloth in motion; the folds it rests in are
 * drawn here, sheet by sheet, so that they fall around the words and stay sharp at any size. Each fold is a line it runs along, a width,
 * a height, and how steeply it drops on the side away from the light. No DOM here: silk.ts turns it into a picture
 * of heights, and the sheet is raised by that.
 */
import { clamp } from './cloth';

/** One fold. Lengths are in screen heights, angles in radians. */
export type Fold = {
  /** Where it is gathered, and the way it runs from there. */
  x: number; y: number; angle: number;
  /** How far it bends over its length. */
  bend: number;
  /** Half its width where it is gathered, and how much wider for each length along. */
  wide: number; widen: number;
  tall: number;
  /** How sharply the shaded side drops: its width as a share of the lit side's. */
  sharp: number;
  /** Where along it it begins to sink, and where it has gone. */
  sinks: number; gone: number;
  phase: number;
  /** Which side slopes gently, seen along it: 1 left, -1 right. */
  face: 1 | -1;
};
/** Cloth held together at one point, falling open from it. `at` is on the screen: -1 to 1 each way, y up. */
export type Fan = { at: [number, number]; toward: number; spread: number; folds: number; wide: number; tall: number; from: number; to: number; bend?: number; sharp?: number; ragged?: number; stray?: number; face?: 1 | -1; seed: number };

export const MOST = 18;
const DEG = Math.PI / 180;

export function gather(fans: Fan[], halfWide: number, halfTall: number): Fold[] {
  return fans.flatMap((f) => {
    let seed = f.seed * 7919 + 1;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 4; i++) rnd();
    return Array.from({ length: f.folds }, (_, k) => {
      const share = f.folds > 1 ? (k + (rnd() - 0.5) * (f.stray ?? 0.6)) / (f.folds - 1) - 0.5 : 0, size = 0.55 + 0.9 * rnd();
      const sinks = f.from + (rnd() - 0.5) * (f.ragged ?? 0.4);
      return {
        x: f.at[0] * halfWide, y: f.at[1] * halfTall, angle: (f.toward + share * f.spread) * DEG, bend: (f.bend ?? 0) * (0.6 + 0.8 * rnd()),
        wide: f.wide * 0.35 * size, widen: f.wide * 0.65 * size, tall: f.tall * size * (0.65 + 0.75 * rnd()), sharp: clamp((f.sharp ?? 0.4) * (0.7 + 0.7 * rnd()), 0.12, 1),
        sinks, gone: sinks + (f.to - f.from) * (0.7 + 0.6 * rnd()), phase: rnd() * 6.283, face: f.face ?? 1,
      };
    });
  }).slice(0, MOST);
}

/** As the shader takes them: three groups of four for each. */
export function packed(folds: Fold[]): Float32Array {
  const out = new Float32Array(MOST * 12);
  folds.forEach((f, i) => out.set([f.x, f.y, f.angle, f.bend, f.wide, f.widen, f.tall, f.sharp, f.sinks, f.gone, f.phase, f.face], i * 12));
  return out;
}

/** The five sheets, for a wide screen and for a tall one. */
export const LIES: { wide: Fan[]; tall: Fan[] }[] = [
  { // the headline is below: everything pours in from the upper right
    wide: [{ at: [1.5, 2.5], toward: 212, spread: 64, folds: 10, wide: 0.13, tall: 0.085, from: 1.3, to: 2.9, bend: 0.13, sharp: 0.36, ragged: 0.5, face: -1, seed: 5 }],
    tall: [{ at: [2.9, 1.7], toward: 218, spread: 62, folds: 9, wide: 0.13, tall: 0.085, from: 1.2, to: 2.4, bend: 0.13, sharp: 0.36, ragged: 0.5, face: -1, seed: 5 }],
  },
  { // small names all over it: the folds sweep in below them and down beside them, so that no crease runs along one
    wide: [
      { at: [1.5, -1.97], toward: 149, spread: 23, folds: 8, wide: 0.11, tall: 0.095, from: 1.08, to: 2.29, bend: 0.13, sharp: 0.4, seed: 341 },
      { at: [1.14, 2.3], toward: 250, spread: 14, folds: 4, wide: 0.11, tall: 0.085, from: 1.09, to: 2.29, bend: 0.22, sharp: 0.4, face: -1, seed: 380 },
    ],
    tall: [{ at: [2.2, -1.42], toward: 150, spread: 31, folds: 8, wide: 0.12, tall: 0.08, from: 0.79, to: 1.32, bend: 0.24, sharp: 0.45, seed: 101 }],
  },
  {
    wide: [{ at: [1.3, 2.4], toward: 232, spread: 60, folds: 9, wide: 0.13, tall: 0.08, from: 1.0, to: 3.2, bend: 0.1, sharp: 0.4, face: -1, seed: 11 }],
    tall: [{ at: [2.4, 1.6], toward: 226, spread: 60, folds: 9, wide: 0.13, tall: 0.08, from: 1.0, to: 2.6, bend: 0.1, sharp: 0.4, face: -1, seed: 11 }],
  },
  {
    wide: [{ at: [1.4, -1.9], toward: 148, spread: 70, folds: 10, wide: 0.08, tall: 0.075, from: 0.9, to: 1.9, bend: -0.12, sharp: 0.45, seed: 14 }],
    tall: [{ at: [2.2, -1.5], toward: 135, spread: 70, folds: 9, wide: 0.08, tall: 0.075, from: 0.7, to: 1.5, bend: -0.12, sharp: 0.45, seed: 14 }],
  },
  {
    wide: [{ at: [1.0, 2.4], toward: 262, spread: 46, folds: 9, wide: 0.13, tall: 0.062, from: 1.6, to: 3.6, bend: 0.14, sharp: 0.4, face: -1, seed: 34 }],
    tall: [{ at: [2.2, 1.7], toward: 240, spread: 60, folds: 9, wide: 0.13, tall: 0.085, from: 1.0, to: 2.6, bend: 0.12, sharp: 0.42, face: -1, seed: 21 }],
  },
];
