/* Where the camera and the lamp stand. Lengths are in screen heights; the table is z = 0. */

import { smooth } from './cloth';

/** Widest screen the cloth was cut for. Wider ones come closer, so its sides never show. */
export const WIDEST = 2.14;
const FAR = 2.6;

export type View = { matrix: Float32Array; eye: [number, number, number]; /** Screen heights across the picture's height. */ tall: number; /** Where along the sheet the middle of the screen is. */ shift: number };

/** A narrow screen looks at the part of the sheet where the folds are, not at its calm middle, and from further up. */
export const shiftFor = (aspect: number) => 0.35 * narrow(aspect);
const narrow = (aspect: number) => 1 - smooth(0.55, 1.45, aspect);

/** Straight above, so that the words lie square on the screen. */
export function eyeFor(aspect: number): View {
  const tall = Math.min(1 + 0.22 * narrow(aspect), WIDEST / aspect), eye = FAR * tall, half = tall / 2, near = 0.4 * tall, far = eye + 1;
  const f = eye / half, a = -(far + near) / (far - near), b = (-2 * far * near) / (far - near);
  // Column major: a perspective, after stepping back by `eye`.
  return { matrix: new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, a, -1, 0, 0, -a * eye + b, eye]), eye: [0, 0, eye], tall, shift: shiftFor(aspect) };
}

/** A point of the screen (0 to 1, from the top left) on the table. */
export const tableAt = (x: number, y: number, aspect: number): [number, number] => {
  const { tall } = eyeFor(aspect);
  return [(x - 0.5) * aspect * tall, (0.5 - y) * tall];
};

/** The lamp looks down along its light, parallel, over the whole table. */
export const lampView = (() => {
  const d = [-0.5, 0.5, 1], l = Math.hypot(...d), z = d.map((c) => c / l) as [number, number, number];
  const x = [z[1], -z[0], 0].map((c) => -c / Math.hypot(z[0], z[1])) as [number, number, number];
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]] as const, r = 1.75;
  return new Float32Array([x[0] / r, y[0] / r, -z[0] / r, 0, x[1] / r, y[1] / r, -z[1] / r, 0, x[2] / r, y[2] / r, -z[2] / r, 0, 0, 0, 0, 1]);
})();
