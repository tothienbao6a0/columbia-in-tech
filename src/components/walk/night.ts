/*
 * The same world after dark, for the roof Home opens on (roof/party.ts): the colours
 * and the light only, so demo 1's morning and its shaders are not touched.
 */

export const NIGHT = {
  sky: { top: '#050a14', horizon: '#0e1a2f', cloud: '#122038', cloudShade: '#0b1526' },
  fog: '#0f1b30',
  hemi: { sky: '#9a98b8', ground: '#4a4458', intensity: 0.36 },
  /** The moon, where the morning's sun was. */
  sun: { color: '#c6c3e2', intensity: 0.5 },
  /** The far town: what it turns to, and how much of its own colour is left. */
  far: { color: '#0b1527', keep: 0.05 },
  ink: '#070d19',
  /** A pane with somebody home, and one without: far past white, since the light on them is dim. */
  lit: [15, 7.8, 2.6],
  dark: [0.05, 0.075, 0.13],
} as const;

/** How much of the city is up: about a third of the panes. */
export const UP = 0.34;

/** Whether the pane standing at (x, y, z) is lit: the same ones every time, with no pattern to see. */
export function isLit(x: number, y: number, z: number): boolean {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s) < UP;
}

/** A street lamp's own glass: a small upright drum, as deep as it is wide, where a window is a sheet. `m` starts its matrix. */
export function isLamp(matrix: ArrayLike<number>, m: number): boolean {
  const size = (c: number) => Math.hypot(matrix[m + c]!, matrix[m + c + 1]!, matrix[m + c + 2]!);
  const [w, h, d] = [size(0), size(4), size(8)];
  return h < 0.6 && h > w && Math.abs(w - d) < 0.02;
}

/**
 * Light the panes: in `color` (three numbers a part) every part in the `glass` colour
 * becomes a lit pane or a dark one, by where it stands (and a lamp is always lit), in `matrix` (sixteen a part).
 */
export function lightPanes(color: Float32Array, matrix: Float32Array, glass: readonly number[]): Float32Array {
  const out = color.slice();
  for (let i = 0; i * 3 < color.length; i++) {
    if (glass.some((g, k) => Math.abs(color[i * 3 + k]! - g) > 1e-5)) continue;
    const at = i * 16 + 12;
    out.set(isLamp(matrix, i * 16) || isLit(matrix[at]!, matrix[at + 1]!, matrix[at + 2]!) ? NIGHT.lit : NIGHT.dark, i * 3);
  }
  return out;
}
