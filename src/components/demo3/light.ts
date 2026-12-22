/**
 * The light from morning to sunset, and where the two cities stand, keyed to
 * the time of day (0–7, see dayAt). Colours are linear light unless a name
 * says otherwise. No DOM.
 */
import { type Camera, PACE, type Vec3, clamp, key, mix, smooth } from './flight';

/** What is left of sunlight after the air it crosses at this height, by colour. */
export function sunlight(height: number): Vec3 {
  const h = Math.max(height, 0), degrees = h * 57.3;
  const air = Math.min(26, 1 / (Math.sin(h) + 0.15 * (degrees + 3.885) ** -1.253));
  return [0.0288, 0.071, 0.1642].map((loss) => Math.exp(-(loss + 0.006) * air)) as Vec3;
}

export function lightAt(day: number, camera: Camera) {
  const { height, bearing } = camera.sun;
  const strength = key(day, [[0, 17], [3, 15.5], [7, 14.5]]);
  const grade = key(day, [[0, [1.02, 0.95, 1.05]], [3, [1.04, 0.92, 1.0]], [7, [1.12, 0.74, 1.12]]]);
  return {
    sun: [Math.sin(bearing) * Math.cos(height), Math.sin(height), Math.cos(bearing) * Math.cos(height)] as Vec3,
    sunlight: sunlight(height).map((v, i) => v * strength * grade[i]!) as Vec3,
    /** Skylight, in the shadows. */
    shade: key(day, [[0, [0.13, 0.21, 0.42]], [2, [0.14, 0.23, 0.44]], [5, [0.17, 0.21, 0.4]], [7, [0.17, 0.16, 0.29]]]),
    exposure: key(day, [[0, 8.5], [1.5, 7.8], [5, 10], [7, 12]]),
    haze: key(day, [[0, 0.5], [2, 0.42], [4.8, 0.5], [7, 1.4]]),
    skyLow: key(day, [[0, [1.2, 0.87, 0.95]], [2.5, [1.1, 0.93, 0.95]], [5, [1.16, 0.86, 0.92]], [7, [1.22, 0.78, 0.95]]]),
    skyHigh: key(day, [[0, [0.86, 0.95, 1.16]], [2.5, [0.84, 0.95, 1.17]], [7, [1.08, 0.88, 1.14]]]),
    horizon: key(day, [[0, [0.060, 0.040, 0.027]], [1.6, [0.048, 0.031, 0.022]], [3.2, [0.046, 0.027, 0.014]], [5, [0.032, 0.013, 0.008]], [7, [0.012, 0.002, 0.004]]]),
    /** How much the lens filter lets through at the top of the frame. */
    filter: key(day, [[0, 0.6], [1.5, 0.66], [2.6, 0.64], [4.6, 0.64], [6, 0.62], [7, 0.6]]),
    saturation: key(day, [[0, 1.2], [5, 1.22], [7, 1.28]]),
  };
}

/** The cloud we pass through before the bridge, and the last of the one we came up out of. */
export function cloudAround(day: number, intro: number, still: boolean) {
  const swell = still ? 0 : Math.max(key(day, [[5.3, 0], [5.6, 1.8], [5.78, 1.8], [6.32, 0]]), 1.25 * (1 - smooth(0, 0.85, intro)));
  const white = smooth(0.5, 1.5, swell);
  // Words are set in it, so it has to be bright and even; reduced motion goes there by a dissolve.
  const inside = key(day, [[5.44, 0], [5.6, 1], [5.78, 1], [5.98, 0]]);
  return { swell, white, veil: still ? inside : inside * 0.9 };
}

/** Which city stands in the cloud: only ever one. */
export const thingAt = (day: number): 0 | 1 | 2 => (day < 1.75 ? 2 : day > 5.72 ? 1 : 0);

export function cityAt(day: number, aspect: number, still = false) {
  const wide = clamp((aspect - 0.46) / 1.14);
  return {
    x: mix(-0.9, 0.8, wide),
    ahead: mix(14.5, 12.8, wide) - (still ? 0 : day * PACE),
    /** The cloud closes over it as we leave. */
    sunk: 2.4 * smooth(0.4, 1.4, day),
    closed: 0.7 * smooth(0.3, 1.5, day),
    shown: 1 - smooth(1.05, 1.4, day),
  };
}

export function bridgeAt(day: number, aspect: number, still: boolean) {
  const t = smooth(0.46, 1, aspect), wide = aspect > 1;
  const turn = wide ? -0.62 : mix(-0.27, -0.55, t);
  return {
    x: wide ? 4.15 : mix(1.7, 3.3, t),
    ahead: (wide ? 8.8 : mix(9.6, 9.2, t)) + (still ? 0 : (7 - day) * PACE),
    along: [Math.sin(turn), Math.cos(turn)] as [number, number],
    shown: still ? smooth(5.74, 5.95, day) : 1,
  };
}
