/*
 * Camera feel, as pure maths: how fast the lion is turning, how far the
 * camera banks into the turn, and the small sway of each stride. Walk.tsx
 * applies them; nothing here touches three.js.
 */
export type V3 = readonly [number, number, number];

export const FEEL = {
  /** Over the shoulder: metres right of the lion for the camera, and for where it looks. */
  shoulder: 0.8,
  lookShoulder: 0.3,
  /** Roll per rad/s of turning, eased at `bankEase` per second, never past `maxBank`. */
  bank: 0.07,
  bankEase: 3,
  maxBank: 0.09,
  /** Vertical sway at the stride, metres; and how many degrees wider the view opens at a run. */
  sway: 0.02,
  fovOpen: 3,
} as const;

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Signed turn rate (rad/s) from the last heading to this one about `up`; + is a turn to the right. */
export function yawRate(prev: V3, next: V3, up: V3, dt: number): number {
  if (dt <= 0) return 0;
  const c = [prev[1] * next[2] - prev[2] * next[1], prev[2] * next[0] - prev[0] * next[2], prev[0] * next[1] - prev[1] * next[0]] as const;
  const angle = Math.atan2(dot(c, up), Math.min(1, Math.max(-1, dot(prev, next))));
  return -angle / dt; // a heading swinging toward `right` (= fwd × up) turns clockwise seen from above
}

/** Ease the roll toward leaning into the turn. Returns the new roll (rad); negative leans the camera right, into a right turn. */
export function bankStep(roll: number, rate: number, dt: number): number {
  const want = Math.max(-FEEL.maxBank, Math.min(FEEL.maxBank, -rate * FEEL.bank));
  return roll + (want - roll) * Math.min(1, dt * FEEL.bankEase);
}

/** Camera bob for the stride phase (radians) at a walking amount `moving` (0–1). */
export const swayAt = (stride: number, moving: number) => Math.sin(stride * 2) * FEEL.sway * moving;
