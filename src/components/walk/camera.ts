/*
 * Camera feel, as pure maths: how fast the lion is turning, how far the
 * camera banks into the turn, and the small sway of each stride. Walk.tsx
 * applies them; nothing here touches three.js.
 */
import { spring, springStep, type Spring } from './lion-motion';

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
  bank: 0.075,
  bankEase: 4,
  maxBank: 0.12,
  /** Metres it looks into a turn, per rad/s, and at most: the corner comes into view before he is round it. */
  lead: 1.1,
  maxLead: 2.6,
  /** Vertical sway at the stride, metres. */
  sway: 0.02,
} as const;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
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
export const CHASE = { from: 7, full: 19, down: 0.88, closer: 3.9, lookDown: 1.35, fov: 21, flowFov: 6 } as const;
export type Chase = { back: number; up: number; lookUp: number; fov: number };
export function chaseRig(speed: number, flow: number, out: Chase): Chase {
  const k = smooth(CHASE.from, CHASE.full, speed);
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
 * tips its gaze down over the edge (the street camera, kept on a roof, stared into the sky). Offsets add
 * to CAM's; written into `out`, so the frame allocates nothing.
 */
export const PERCH = { from: 3, full: 12, back: 1.8, up: 3, ahead: 6, lookDown: 6.2 } as const;
/**
 * Climbing: square behind him, a wall fills the frame and there is no height in it. So the camera swings
 * round (`yaw`, radians) until it looks along the wall, and pulls out. At the foot it sits low and looks up
 * at how far there is to go; within `near` metres of the top it has risen over the edge and looks down,
 * so the roof and the town behind it open up as he comes over.
 */
export const SCALE = { yaw: 0.98, back: 2.6, foot: { up: -0.9, lookUp: 2.4 }, top: { up: 2.7, lookUp: -2.2 }, near: [6.5, 0.8] } as const;
export type Perch = { back: number; up: number; ahead: number; lookUp: number; yaw: number };
export const createPerch = (): Perch => ({ back: 0, up: 0, ahead: 0, lookUp: 0, yaw: 0 });
/** `climbing` 0..1 is how far into the climb he is; `toTop` how many metres of wall are left. `yaw` comes out unsigned: the caller picks the side. */
export function perchRig(alt: number, climbing: number, toTop: number, out: Perch): Perch {
  const hi = smooth(PERCH.from, PERCH.full, alt), c = Math.min(1, Math.max(0, climbing));
  const top = 1 - smooth(SCALE.near[1], SCALE.near[0], toTop), mix = (a: number, b: number, k: number) => a + (b - a) * k;
  out.back = mix(PERCH.back * hi, SCALE.back, c);
  out.up = mix(PERCH.up * hi, mix(SCALE.foot.up, SCALE.top.up, top), c);
  out.ahead = mix(PERCH.ahead * hi, 0, c);
  out.lookUp = mix(0 - PERCH.lookDown * hi, mix(SCALE.foot.lookUp, SCALE.top.lookUp, top), c); // 0 −: no −0 on the street
  out.yaw = SCALE.yaw * c * (1 - 0.45 * top);
  return out;
}

/** Hanging on the wind, `soar` 0..1: the camera falls back and rises, looks down past him at the town coming up, and the view opens. Added to the two rigs. */
export const SOAR = { back: 2.6, up: 1.5, lookDown: 2.4, fov: 11 } as const;
export function soarRig(soar: number, perch: Perch, chase: Chase) {
  perch.back += SOAR.back * soar;
  perch.up += SOAR.up * soar;
  perch.lookUp -= SOAR.lookDown * soar;
  chase.fov += SOAR.fov * soar;
}

/** Filling his chest for a held roar, standing: the camera comes round to his cheek and in, to see it coming, and goes back as the voice dies. `held` seconds of breath, or −1; eased by the caller. */
export const BREATH = { from: 0.25, full: 0.8, yaw: 1.75, back: 3.6, up: 0.9, /** A portrait screen has no room for him side on: further round, further off. */ tall: { yaw: 0.6, back: 1.7 } } as const;
export const breathAt = (held: number, speed: number) => (held < 0 || speed > 3 ? 0 : smooth(BREATH.from, BREATH.full, held));
/** Which cheek it comes round to: the side it is on if the way there is clear, else the other, else neither (0) and it stays behind him. `open(side)` 0..1 is how much of the way is clear. */
export function pickCheek(open: (side: 1 | -1) => number, now: number): 1 | -1 | 0 {
  const side = now < 0 ? -1 : 1, other = side < 0 ? 1 : -1;
  return open(side) >= 1 ? side : open(other) >= 1 ? other : 0;
}

/**
 * Meeting him: when the visitor lands, the camera is in front of him, low, for the roar, and then swings
 * round behind as the street lights up. `yaw` is how far round from behind (radians), the rest replace the
 * street rig's back and heights by `k` 0..1.
 */
export const MEET = { yaw: -2.6, back: 3.1, up: 0.75, lookUp: 1.95, rouse: 0.84, hold: 1.05, swing: 0.95, cut: 0.42 } as const;
/** How much of the meeting is left `t` seconds after landing; from `left` (seconds after landing, or Infinity) the visitor has taken over, and it is quicker. */
export function meetAt(t: number, left = Infinity): number {
  const from = Math.min(MEET.hold, left), over = left < MEET.hold ? MEET.cut : MEET.swing;
  return t < 0 ? 0 : 1 - smooth(from, from + over, t);
}

/**
 * Time itself: as he bursts over the top of something tall it hangs for a moment, `since` real seconds
 * after, `tall` 0..1 how much of a height it was. The world slows with him.
 */
export const HANG = { from: 5, full: 9, slow: 0.34, in: 0.07, hold: 0.42, out: 0.45 } as const;
export const hangFor = (height: number) => smooth(HANG.from, HANG.full, height);
export function tempoAt(since: number, tall: number): number {
  if (since < 0 || since >= HANG.in + HANG.hold + HANG.out) return 1;
  const k = smooth(0, HANG.in, since) * (1 - smooth(HANG.in + HANG.hold, HANG.in + HANG.hold + HANG.out, since));
  return 1 - (1 - HANG.slow) * k * tall;
}

/** Weight: the camera is on a sprung arm. A landing drives it down, a take-off leaves it behind; it swings back once and is still. */
export const ARM = { omega: 13, zeta: 0.55, most: 0.5, land: 5, leap: 1.6, lens: 7 } as const;
export type Arm = { dip: Spring; lens: Spring };
export const createArm = (): Arm => ({ dip: spring(), lens: spring() });
/** A blow, `k` 0..1: down on the arm (+) or up (−), and out with the lens, degrees a second. */
export function knockArm(a: Arm, down: number, lens = 0) {
  a.dip.v -= down;
  a.lens.v += lens;
}
/** One step; `dip` metres (− down) and `lens` degrees wider come back, never past their limits. */
export function stepArm(a: Arm, dt: number, out: { dip: number; lens: number }) {
  out.dip = Math.max(-ARM.most, Math.min(ARM.most, springStep(a.dip, 0, ARM.omega, ARM.zeta, dt)));
  out.lens = Math.max(-ARM.lens, Math.min(ARM.lens, springStep(a.lens, 0, 9, 0.8, dt)));
  return out;
}

/** How far he gets away from the camera when he puts on speed (+ metres) or closes on it when he brakes, by how far his speed is from the one it is used to. */
export const lagAt = (speed: number, used: number) => Math.max(-0.7, Math.min(1.5, (speed - used) * 0.17));

/** The camera's gaze pitch (radians, + up) on flat ground for a rig: from (−back, up) to (ahead, lookUp). */
export function gazePitch(rig: Perch): number {
  return Math.atan2(CAM.lookUp + rig.lookUp - (CAM.up + rig.up), CAM.ahead + rig.ahead + CAM.back + rig.back);
}

/**
 * Among the bridges' steel there is always a leg, a strut or the road between him and where the camera
 * would like to be. These are the places it may go instead: so far round him (radians) and up (metres),
 * nearest to where it was first.
 */
export const LINES: readonly { yaw: number; up: number }[] = [
  { yaw: 0, up: 0 }, { yaw: 0, up: 3 }, { yaw: 0.6, up: 0.8 }, { yaw: -0.6, up: 0.8 }, { yaw: 0, up: -2.2 }, { yaw: 1.2, up: 0.8 }, { yaw: -1.2, up: 0.8 },
  { yaw: 0.8, up: 4 }, { yaw: -0.8, up: 4 }, { yaw: 1.2, up: -2 }, { yaw: -1.2, up: -2 }, { yaw: 2, up: 1 }, { yaw: -2, up: 1 }, { yaw: 2.8, up: 1.5 },
];
/** Seconds he may be hidden before it does anything; seconds the first place must have been clear before it goes back there; how quickly it moves, 1/s; how near it may be pulled in, and how far it keeps off the steel, metres. */
export const LINE = { blink: 0.07, settle: 0.35, ease: 7, near: 1.9, off: 0.45, out: 3 } as const;
/** Which place to take, now at `now`: `open(i)` 0..1 is how much of the way from him to place i is clear, `calm` seconds the first has been. It stays where it is while that is clear. */
export function pickLine(open: (i: number) => number, now: number, calm: number): number {
  const clear = (i: number) => open(i) >= 1;
  if (now && calm >= LINE.settle) return 0;
  if (clear(now)) return now;
  const from = LINES[now], order = LINES.map((l, i) => ({ i, d: Math.abs(l.yaw - from.yaw) + 0.18 * Math.abs(l.up - from.up) + 0.25 * Math.abs(l.yaw) })).sort((a, b) => a.d - b.d);
  let best = now, most = open(now);
  for (const { i } of order) {
    if (clear(i)) return i;
    if (open(i) > most + 0.05) (best = i), (most = open(i));
  }
  return best;
}

/** The most of the half-view he may be off the middle of it, before the camera turns after him. */
export const HOLD = 0.72;
/** How far (radians) to turn a look that is `off` radians from him, `half` the narrower half-angle of the view, to keep him in it. */
export const turnToHold = (off: number, half: number) => Math.max(0, off - half * HOLD);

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

