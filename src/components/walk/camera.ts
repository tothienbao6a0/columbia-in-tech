/*
 * Camera feel, as pure maths: how fast the lion is turning, how far the
 * camera banks into the turn, and the small sway of each stride. Walk.tsx
 * applies them; nothing here touches three.js.
 */
export type V3 = readonly [number, number, number];

/** Third-person camera: metres behind and above the lion, and how far ahead and how high it looks. Low, worm's-eye: buildings loom. */
export const CAM = { back: 6.4, up: 1.4, ahead: 10, lookUp: 4.4, fov: 47 } as const;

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

/**
 * The camera up off the street. From `PERCH.from` metres up to `PERCH.full` it rises, steps back and
 * tips its gaze down over the edge; while climbing (`climbing` 0–1) it backs off the wall and rises a
 * little, so the wall and the lion on it both read. The street camera looks up at the buildings: kept
 * on a roof, that stared into the sky, and up against Low's drum it filled the frame with a blank wall
 * or tucked behind the mane. Offsets add to CAM's; written into `out`, so the frame allocates nothing.
 */
export const PERCH = { from: 3, full: 12, back: 1.8, up: 3, ahead: 6, lookDown: 6.2, climbBack: 2.4, climbUp: 1.4, climbLookDown: 1.6 } as const;
export type Perch = { back: number; up: number; ahead: number; lookUp: number };
export const createPerch = (): Perch => ({ back: 0, up: 0, ahead: 0, lookUp: 0 });
export function perchRig(alt: number, climbing: number, out: Perch): Perch {
  const t = Math.min(1, Math.max(0, (alt - PERCH.from) / (PERCH.full - PERCH.from)));
  const hi = t * t * (3 - 2 * t);
  const c = Math.min(1, Math.max(0, climbing));
  out.back = PERCH.back * hi + PERCH.climbBack * c;
  out.up = PERCH.up * hi + PERCH.climbUp * c;
  out.ahead = PERCH.ahead * hi;
  out.lookUp = 0 - PERCH.lookDown * hi - PERCH.climbLookDown * c; // 0 −: no −0 on the street
  return out;
}

/** The camera's gaze pitch (radians, + up) on flat ground for a rig: from (−back, up) to (ahead, lookUp). */
export function gazePitch(rig: Perch): number {
  return Math.atan2(CAM.lookUp + rig.lookUp - (CAM.up + rig.up), CAM.ahead + rig.ahead + CAM.back + rig.back);
}

/** How far the camera may climb to clear something behind the lion before it gives up and pulls in, metres. */
export const CLEAR = { max: 8, margin: 0.8 } as const;

/**
 * Off the street, the camera rises over what is behind the lion rather than crowding in behind its mane:
 * the rise (metres) that puts a camera at `camAlt` clear of every span there, or null if even `CLEAR.max`
 * is not enough (then it pulls in, as on the street).
 */
export function clearance(spans: readonly { bottom: number; top: number }[], camAlt: number): number | null {
  let rise = 0;
  for (const s of spans) if (s.bottom < camAlt + rise + 0.5 && s.top > camAlt + rise - 0.5) rise = Math.max(rise, s.top + CLEAR.margin - camAlt);
  return rise <= CLEAR.max ? rise : null;
}

