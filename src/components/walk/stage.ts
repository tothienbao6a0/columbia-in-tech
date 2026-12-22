/*
 * The hero's two stages and the dive between them, as pure maths.
 *
 *   orb   the headline on paper, and below it a round window onto the
 *         planet seen from orbit, turning as the lion does its rounds.
 *   dive  click the orb: the window opens to fill the hero while the camera
 *         falls from orbit onto the lion's shoulder (STAGE.diveSeconds).
 *   play  the world, full bleed, steerable. Esc or the close button rises
 *         back out (the dive run backwards over STAGE.riseSeconds).
 *
 * Walk.tsx owns the camera and the DOM; everything it needs to know about
 * where the camera is at a moment of the dive comes from here.
 */
import { K, LOOP, onLoop, wrap, type Vec3 } from './world';

export type Stage = 'orb' | 'dive' | 'play' | 'rise';

export const STAGE = {
  diveSeconds: 2.1,
  riseSeconds: 1.5,
  /** Seconds the lion stands on its landing, taking in the view, before it goes back to its rounds (any key takes over sooner). */
  restSeconds: 1.8,
  /** Seconds the orb takes to open from nothing when the intro lands. */
  appearSeconds: 0.9,
  /**
   * In orbit the camera looks along the loop's axis, from the sunny side, raised this far (radians)
   * toward the lion. The loop then wraps the top of the globe as a band (its streets, the landmarks on
   * the rim in profile) and the planet turns like a globe as the courier walks. At 0.32 the band sank
   * into the rim and the face of the orb was only the polar city: a generic town, not these two.
   */
  tilt: 0.62,
  /** The planet fills this fraction of the orb's radius. */
  fill: 0.84,
} as const;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutBack = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

/**
 * How far from the planet's centre the camera must be for a planet of radius
 * `R` to show as a disc `discPx` pixels in radius in a view `viewH` pixels tall
 * with a vertical field of view of `fovDeg`.
 */
export function orbitDistance(R: number, discPx: number, viewH: number, fovDeg: number): number {
  const focal = viewH / 2 / Math.tan((fovDeg * Math.PI) / 360);
  const alpha = Math.atan(discPx / focal);
  return R / Math.sin(alpha);
}

/** Interpolate in log space: a fall from orbit slows as it nears the ground, like a real descent. */
export const lerpLog = (a: number, b: number, t: number) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * t);

export type DiveMix = {
  /** Camera height above the ground: 0 = orbit, 1 = the follow camera's (log space, so the last metres slow). */
  fall: number;
  /** Camera direction: 0 = over the lion's back, 1 = the follow camera's. */
  turn: number;
  /** What it looks at: 0 = the planet's centre, 1 = ahead of the lion. */
  look: number;
  /** The sky: 0 = see-through (the page around the planet), 1 = painted. */
  open: number;
  /** The headline and its button: 1 = shown, 0 = gone. */
  text: number;
};

/** Where the dive is at progress t (0 = orb, 1 = play). Rising runs the same curve backwards. */
export function diveMix(t: number): DiveMix {
  const x = clamp01(t);
  return {
    fall: easeInOutCubic(x),
    // Swing round behind the lion while still high; only then come down (no skimming the ground off to one side).
    turn: smooth(0, 0.7, x),
    // Level the gaze before the last metres: looking at the planet's centre from low down stares into the paving.
    look: smooth(0.2, 0.72, x),
    open: easeInOutCubic(clamp01(x / 0.62)),
    text: 1 - smooth(0, 0.3, x),
  };
}


/**
 * The orb's life, in radians of camera motion. `appear` (0–1) is how far into its entrance: it spins in a
 * turn and a half and settles; after that it breathes, precessing slowly so it reads as a solid globe; and
 * it leans toward the cursor (`cx`, `cy` in −1…1 from the orb's centre).
 */
export function orbLife(time: number, appear: number, cx: number, cy: number) {
  const settle = 1 - Math.pow(1 - Math.min(1, Math.max(0, appear)), 3);
  return {
    roll: (1 - settle) * -2.6,
    pitch: 0.07 * Math.sin(time * 0.45) - cy * 0.3,
    yaw: 0.14 * Math.sin(time * 0.27 + 1.3) + cx * 0.32,
  };
}

type V3 = readonly [number, number, number];

/**
 * The light on the orb. The street sun is low and rides with the lion, raking across the street from its
 * left; seen from orbit that left most of the face of the disc in teal shade and the planet read as a dark,
 * muddy coin. From orbit the key comes over the viewer's left shoulder instead (`up` and `left` are its
 * components along the view's up and left, the rest toward the viewer), so the face you see is lit and
 * the terminator wraps the lower right limb like a globe's.
 */
export const ORBIT_SUN = { up: 0.8, left: 0.65 } as const;

/**
 * The direction toward the sun, into `out`: the orbit key (`w` = 0) for a camera at `view` (unit, planet
 * centre to camera) with screen-up `viewUp`, swung to `street` (unit, the street sun) by `w` = 1. Writes, so
 * the frame loop allocates nothing.
 */
export function sunToward(out: [number, number, number], view: V3, viewUp: V3, street: V3, w: number): [number, number, number] {
  // left = view × viewUp (the camera looks along −view).
  const lx = view[1] * viewUp[2] - view[2] * viewUp[1];
  const ly = view[2] * viewUp[0] - view[0] * viewUp[2];
  const lz = view[0] * viewUp[1] - view[1] * viewUp[0];
  const k = clamp01(w), a = (1 - k) / Math.hypot(1, ORBIT_SUN.up, ORBIT_SUN.left);
  out[0] = (view[0] + viewUp[0] * ORBIT_SUN.up + lx * ORBIT_SUN.left) * a + street[0] * k;
  out[1] = (view[1] + viewUp[1] * ORBIT_SUN.up + ly * ORBIT_SUN.left) * a + street[1] * k;
  out[2] = (view[2] + viewUp[2] * ORBIT_SUN.up + lz * ORBIT_SUN.left) * a + street[2] * k;
  const len = Math.hypot(out[0], out[1], out[2]);
  if (len < 1e-6) return ((out[0] = street[0]), (out[1] = street[1]), (out[2] = street[2]), out);
  out[0] /= len;
  out[1] /= len;
  out[2] /= len;
  return out;
}

/** Fog that keeps its look at street level but never swallows the planet seen from altitude `alt` metres. */
export const fogAt = (alt: number) => ({ near: 70 + Math.max(0, alt) * 1.3, far: 220 + Math.max(0, alt) * 2 });

/** The far skyline is a street-level backdrop: it shows only near the ground. */
export const HORIZON_ALT = 30;

/**
 * Where a dive lands: composed shots, one per stretch of the loop, the lion placed and turned so the
 * follow camera frames the place (s and offset in raw plan units like layout.ts RAW, `face` in degrees
 * right of the loop's forward). The dive used to land wherever the courier happened to be: mid-walk
 * facing nowhere, a lamp post filling a third of the frame, the landmark out of shot. Now the globe turns the short
 * way to the nearest of these as the camera falls (swingAt), and the lion stands there a beat before
 * it goes back to its rounds. On a street, the lion and the camera behind it keep out of the traffic's
 * lanes (life-motion.ts TRAFFIC): a car once drove through the landing frame.
 */
export const LANDINGS = [
  /** New York: the Flatiron's prow across the walk and the avenue, square on. */
  { name: 'flatiron', s: 10, offset: -4, face: 115 },
  /** Up Broadway: the diner on the corner, the lofts, the Empire State Building over them (short of the traffic's turn). */
  { name: 'broadway', s: 69, offset: 0, face: 20 },
  /** San Francisco: the Ferry Building's clock tower at the end of the promenade, the bridges over the water. */
  { name: 'embarcadero', s: 211.5, offset: 3.6, face: 40 },
  /** The painted ladies in a row and the Pyramid behind them, from the crown of the road, between the lanes. */
  { name: 'ladies', s: 352, offset: 0.7, face: 30 },
  /** Downtown: the victorian rows and the cable car, between the lanes. */
  { name: 'pyramid', s: 412, offset: -1.2, face: 160 },
] as const;
/**
 * Where the lion waits when the page opens, on the seam between the two cities: from orbit the Empire State
 * Building and the Brooklyn Bridge stand on the rim to the right of it, the Ferry Building and the Golden Gate to
 * the left, so the globe says New York and San Francisco before it has turned.
 */
export const OPENING = { s: 211.5, offset: 3.6, face: 0 } as const;

export type Landing = (typeof LANDINGS)[number];

/** Signed shortest way round the loop from a to b, metres. */
export const loopDelta = (a: number, b: number) => {
  const d = wrap(b - a);
  return d > LOOP / 2 ? d - LOOP : d;
};

/** The landing nearest (either way round the loop) to s, metres. */
export function landingFor(s: number): Landing {
  let best: Landing = LANDINGS[0], d = Infinity;
  for (const l of LANDINGS) {
    const e = Math.abs(loopDelta(s, l.s * K));
    if (e < d) (d = e), (best = l);
  }
  return best;
}

/** Where the lion stands and which way it faces at a landing: unit position and tangent heading on the planet. */
export function landingPose(l: { s: number; offset: number; face: number }): { pos: Vec3; heading: Vec3 } {
  const f = onLoop(l.s * K, l.offset);
  const a = (l.face * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
  return { pos: f.dir, heading: [0, 1, 2].map((i) => f.forward[i] * c + f.right[i] * sn) as Vec3 };
}

/**
 * How far the globe has turned toward the landing at dive progress t: all of it while the camera is still
 * high (the orbit and the follow directions must not pull apart as diveMix's turn takes over).
 */
export const swingAt = (t: number) => smooth(0, 0.35, t);

/** The s the orbit camera hangs over at dive progress t, turning the short way from `from` to `to` (metres). */
export const orbitS = (from: number, to: number, t: number) => wrap(from + loopDelta(from, to) * swingAt(t));
