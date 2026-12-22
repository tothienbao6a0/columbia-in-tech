/*
 * Camera feel, as pure maths: how fast the lion is turning, how far the
 * camera banks into the turn, and the small sway of each stride. Walk.tsx
 * applies them; nothing here touches three.js.
 */
export type V3 = readonly [number, number, number];

/**
 * Third-person camera: metres behind and above the lion, and how far ahead and how high it looks. Low, and
 * still looking up a little, so buildings loom. At 1.4 m up gazing +10° the planet's dip put the horizon
 * 89% of the way down the frame: every street shot was two-thirds empty sky and the street a sliver.
 */
export const CAM = { back: 6.4, up: 1.9, ahead: 10, lookUp: 2.8, fov: 47 } as const;

/**
 * Portrait screens show far more sky than street: there the camera comes `closer` (a fraction of `back`),
 * rises `up` metres and lowers its gaze `lookDown` metres, all at full portrait (aspect ≤ 0.5).
 */
export const PORTRAIT = { closer: 0.28, up: 0.4, lookDown: 1.6 } as const;

/** How portrait a view is: 0 at square or wider, 1 at aspect 0.5 or taller. */
export const tallness = (aspect: number) => Math.min(1, Math.max(0, (1 - aspect) / 0.5));

/**
 * The camera's gaze pitch (radians, + up) on flat ground, for a view of `aspect` on the street: from
 * the camera's spot to where it looks.
 */
export function streetPitch(aspect: number): number {
  const t = tallness(aspect);
  return Math.atan2(CAM.lookUp - PORTRAIT.lookDown * t - (CAM.up + PORTRAIT.up * t), CAM.ahead + CAM.back * (1 - PORTRAIT.closer * t));
}

/** Where the horizon of an R-metre planet sits for an eye `eye` metres up gazing `pitch` up: 0 the top of the frame, 1 the bottom. */
export function horizonY(R: number, eye: number, pitch: number, fovDeg: number): number {
  const dip = Math.acos(R / (R + eye));
  return 0.5 + (0.5 * Math.tan(dip + pitch)) / Math.tan((fovDeg * Math.PI) / 360);
}

export const FEEL = {
  /** Over the shoulder: metres right of the lion for the camera, and for where it looks. */
  shoulder: 0.8,
  lookShoulder: 0.3,
  /** Roll per rad/s of turning, eased at `bankEase` per second, never past `maxBank`. */
  bank: 0.07,
  bankEase: 3,
  maxBank: 0.09,
  /** Vertical sway at the stride, metres. */
  sway: 0.02,
} as const;

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Signed turn rate (rad/s) from the last heading to this one about `up`; + is a turn to the right. */
export function yawRate(prev: V3, next: V3, up: V3, dt: number): number {
  if (dt <= 0) return 0;
  const c = [prev[1] * next[2] - prev[2] * next[1], prev[2] * next[0] - prev[0] * next[2], prev[0] * next[1] - prev[1] * next[0]] as const;
  const angle = Math.atan2(dot(c, up), Math.min(1, Math.max(-1, dot(prev, next))));
  return -angle / dt; // a heading swinging toward `right` (= fwd × up) turns clockwise seen from above
}

/**
 * The chase: as the lion opens up, the camera drops behind its haunches and closes in while the view
 * widens, so the street stretches and rushes past but the lion stays as big as it was. `speed` m/s, `flow` 0..1 (a head of steam widens it further).
 */
export const CHASE = { from: 7, full: 19, down: 0.7, closer: 3.4, lookDown: 1.2, fov: 17, flowFov: 4 } as const;
export type Chase = { back: number; up: number; lookUp: number; fov: number };
export function chaseRig(speed: number, flow: number, out: Chase): Chase {
  const t = Math.min(1, Math.max(0, (speed - CHASE.from) / (CHASE.full - CHASE.from))), k = t * t * (3 - 2 * t);
  out.back = 0 - CHASE.closer * k;
  out.up = 0 - CHASE.down * k;
  out.lookUp = 0 - CHASE.lookDown * k;
  out.fov = CHASE.fov * k + CHASE.flowFov * k * flow;
  return out;
}

/** A knock: `k` 0..1 fades in well under half a second; the camera is thrown by it, metres, up and to the side. */
export const SHAKE = { most: 0.16, fade: 7 } as const;
export const fadeShake = (k: number, dt: number) => (k < 0.004 ? 0 : k * Math.exp(-SHAKE.fade * dt));
export function shakeAt(k: number, time: number, out: { x: number; y: number }) {
  out.x = SHAKE.most * k * Math.sin(time * 71) * 0.6;
  out.y = SHAKE.most * k * Math.sin(time * 93 + 1.3);
  return out;
}

/** Ease the roll toward leaning into the turn. Returns the new roll (rad); negative leans the camera right, into a right turn. */
export function bankStep(roll: number, rate: number, dt: number): number {
  const want = Math.max(-FEEL.maxBank, Math.min(FEEL.maxBank, -rate * FEEL.bank));
  return roll + (want - roll) * Math.min(1, dt * FEEL.bankEase);
}

/** Camera bob for the ground covered (metres over ~1.2: radians of its stride) at a walking amount `moving` (0–1). */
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

