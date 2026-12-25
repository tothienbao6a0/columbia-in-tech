/*
 * About's arithmetic: one flight, wound by the scroll and never parked. Up
 * from Morningside Heights, out between Midtown's towers, over the Rockies,
 * down to the Golden Gate, and up until the Earth is round. The middle of it is
 * demo 3's own flight, keyed to the same time of day (0 over New York to 7 at
 * the bridge); the campus comes before 0 and the climb after 7. No DOM.
 */
import { type Camera, clamp, key, mix, smooth, wayAt } from '../demo3/flight';

/* ── The running order, in screens of scroll ── */

/** When each stop's words come and go. The first are up from the start, the last stay. */
export const WORDS: readonly (readonly [from: number, to: number])[] = [[-1, 0.5], [0.75, 1.5], [2.1, 2.95], [3.65, 4.35], [5.45, Infinity]];
/** Screens of scroll in all. */
export const TOTAL = 6.2;
const FADE = 0.15;

/** How far a stop's words are shown: they arrive whole, hold still and leave whole, and no two are ever up together. */
export function wordAt(stop: number, s: number): number {
  const [from, to] = WORDS[stop]!;
  return smooth(from, from + FADE, s) * (to === Infinity ? 1 : 1 - smooth(to - FADE, to, s));
}

/** Where nothing may move, each stop is one picture: the moment it is taken at. */
export const STILLS: readonly number[] = [0, 1.05, 2.55, 4.05, TOTAL];
/** The stop whose picture stands for this point of the scroll. */
export function stopAt(s: number): number {
  let i = 0;
  while (i < WORDS.length - 1 && s > (WORDS[i]![1] + WORDS[i + 1]![0]) / 2) i++;
  return i;
}

/** The day against the scroll. */
const DAYS: readonly (readonly [s: number, day: number])[] = [[0, -1.9], [0.7, -0.9], [1.35, 0], [1.95, 1.25], [2.95, 4.75], [3.2, 5.24], [3.5, 5.75], [3.8, 6.35], [4.3, 7], [5.5, 8.2], [TOTAL, 9]];

/** A curve through the points that never turns back and never changes speed at a step (Fritsch and Carlson). */
export function glide(x: number, points: readonly (readonly [number, number])[]): number {
  const last = points.length - 1;
  if (x <= points[0]![0]) return points[0]![1];
  if (x >= points[last]![0]) return points[last]![1];
  let i = 0;
  while (x >= points[i + 1]![0]) i++;
  const rise = (k: number) => (points[k + 1]![1] - points[k]![1]) / (points[k + 1]![0] - points[k]![0]);
  /** The slope at a point: between those on either side of it, and never more than the gentler one allows. */
  const slope = (k: number) => {
    if (k === 0) return rise(0);
    if (k === last) return rise(last - 1);
    const a = rise(k - 1), b = rise(k);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const [x0, y0] = points[i]!, [x1, y1] = points[i + 1]!, w = x1 - x0, t = (x - x0) / w;
  return y0 * (1 + 2 * t) * (1 - t) ** 2 + slope(i) * w * t * (1 - t) ** 2 + y1 * t * t * (3 - 2 * t) + slope(i + 1) * w * t * t * (t - 1);
}
export const dayAt = (s: number) => glide(s, DAYS);

/* ── The climb ── */

/** The Earth, in kilometres. */
export const EARTH = 6360;
/** How high we are, in kilometres: as high as demo 3 flies until the bridge, then up to the top of the air, where it still has its colours. */
export const altitudeAt = (day: number) => Math.exp(key(day, [[7, Math.log(2.2)], [8.7, Math.log(55)]]));
/** How far below level the horizon is seen from there. */
export const dipAt = (altitude: number) => Math.acos(EARTH / (EARTH + altitude));

/** How high the camera is, in sky units over the cloud's floor. */
export const cameraHeight = (day: number) =>
  key(day, [[-1.9, 1.42], [-0.25, 2.5], [0, 2.45], [1.6, 1.95], [2.2, 2.3], [4.6, 2.3], [5.2, 1.95], [5.8, 1.3], [6.4, 1.6], [7, 1.8]]) + climbAt(day);

/* ── The camera ── */

/** What the measured words ask of the camera: how far down the screen (0–1) the horizon must be under each stop's. */
export type Look = { lines?: readonly number[] };

/** `intro` runs 0–1 as the page opens: the nose comes down out of the climb, as in demo 3. */
export function cameraAt(s: number, view: { w: number; h: number }, { intro = 1, lines = [] }: Look & { intro?: number } = {}): Camera {
  const day = dayAt(s), aspect = view.w / view.h, dip = dipAt(altitudeAt(day)), start = dipAt(2.2);
  const half = aspect > 1 ? 0.44 : mix(0.62, 0.46, clamp((aspect - 0.46) / 0.54));
  // Where the horizon is on the screen: a little under the middle, lower where the words need it.
  let line = key(day, [[-1.9, 0.6], [0, 0.565], [1.5, 0.585], [5, 0.59], [7, 0.585], [7.7, 0.74], [8.7, 0.66]]);
  lines.forEach((needs, i) => {
    const [from, to] = WORDS[i]!, held = smooth(from - 0.35, from + 0.1, s) * (to === Infinity ? 1 : 1 - smooth(to - 0.1, to + 0.35, s));
    line += Math.max(0, needs - line) * held;
  });
  const above = key(day, [[5, 0.062], [7, 0.036], [8.1, 0.062], [9, 0.052]]);
  return {
    x: key(day, [[-1.9, 0], [0, 0], [0.55, 0.1], [1.1, 0]]),
    y: cameraHeight(day) - (1 - intro) * 0.5,
    z: wayAt(day),
    roll: key(day, [[0, 0], [0.42, 0.075], [0.8, -0.05], [1.15, 0]]),
    pitch: Math.atan((line - 0.5) * 2 * half) - (dip - start) + (1 - intro) * 0.27,
    fov: [half * aspect, half],
    sun: {
      height: key(day, [[0, 0.17], [1.4, 0.16], [2.4, 0.104], [4.4, 0.066], [5, 0.062], [7, 0.036]]) + (day > 7 ? above - 0.036 - (dip - start) : 0),
      bearing: key(day, [[0, -1.2], [1.5, -0.75], [3.4, -0.42], [5.4, -0.2], [7, 0], [8.7, mix(0.13, 0.5, clamp((aspect - 0.46) / 1.14))]]),
    },
  };
}
/** How far the whole climb goes, in sky units: past that only the Earth gets further away. */
const CLIMB = 10;
/** How far over the cloud the climb has taken us, in sky units. */
const climbAt = (day: number) => (day <= 7 ? 0 : CLIMB * smooth(6.4, 8.35, day) ** 2 - CLIMB * smooth(6.4, 8.35, 7) ** 2);

/** The horizon a stop's words need, from where they end: clear sky under them, and still some of the world. */
export const lineFor = (bottom: number, height: number) => clamp(bottom / height + 0.12, 0.5, 0.86);
