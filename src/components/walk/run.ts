/*
 * How the lion runs when you have it, pure: a heavy animal with a great deal
 * of push. It digs in and accelerates, carries its speed through a turn and
 * slides out of a hard one, brakes on locked paws, and whips round on the
 * spot when it is asked to go back. game.ts turns these speeds into places on
 * the planet; the autopilot does not use them (it strolls, see game.ts).
 *
 * Everything is in metres and seconds. `turn` is + to the left, as in game.ts;
 * `slip` is + to the lion's right.
 */
export const RUN = {
  /** Top speeds, m/s: running, sprinting, and what a full head of steam (flow 1) adds to each. */
  top: 10.5,
  sprint: 15.5,
  flow: 5.5,
  /** Push off the ground, m/s²: from a standstill, and what is left of it at top speed. */
  drive: 34,
  driveAtTop: 9,
  /** Letting go: it runs on and pulls up. Over its top speed (after a pounce) it eases back gently. */
  coast: 13,
  over: 5,
  /** Braking on locked paws, m/s². */
  brake: 38,
  /** Steering, rad/s: standing, and at full sprint; and how fast the turn itself builds, rad/s². */
  turnSlow: 4.4,
  turnFast: 2.15,
  turnBuild: 26,
  /** Braking into a turn swings the tail out: this much more turn. */
  drift: 1.55,
  /** Grip, 1/s: how fast sideways speed is scrubbed off, running and with the paws locked; none in the air. */
  grip: 11,
  gripLocked: 3.2,
  /** In the air it can still bend its path a little. */
  airTurn: 0.8,
  airDrive: 6,
  /** Below this speed, going back means spinning round (rad/s), not backing up. */
  spinBelow: 4,
  spin: 11,
  /** Speeds over which locked paws throw up a slide (m/s). */
  skidFrom: 3,
} as const;

export type RunInput = {
  /** −1 (back) … 1. */
  forward: number;
  /** −1 (right) … 1 (left). */
  turn: number;
  sprint?: boolean;
  /** Head of steam, 0..1 (rush.ts). */
  flow?: number;
  /** Paws off the ground. */
  air?: boolean;
};

export type Run = {
  /** Speed along the way it faces, m/s. */
  v: number;
  /** Speed sideways, m/s, + right. */
  slip: number;
  /** Turning rate, rad/s, + left. */
  yaw: number;
  /** 0..1: how hard the paws are sliding. */
  skid: number;
  /** Radians still to spin of a turn-round (signed, + left), or 0. */
  spin: number;
  /** Came out of a turn-round last step: its last bit of yaw is spent. */
  spun: boolean;
  /** Has turned round for a held back key: back now means onward, until it is let go. */
  away: boolean;
};

export const createRun = (v = 0): Run => ({ v, slip: 0, yaw: 0, skid: 0, spin: 0, spun: false, away: false });

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const toward = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

/** The fastest it runs under its own power for this input, m/s. */
export const topSpeed = (i: RunInput) => (i.sprint ? RUN.sprint : RUN.top) + RUN.flow * clamp(i.flow ?? 0, 0, 1);

/** The turning rate the stick asks for at a speed, rad/s for a full stick. */
export const turnAt = (v: number) => RUN.turnFast + (RUN.turnSlow - RUN.turnFast) / (1 + Math.pow(Math.abs(v) / 8, 2));

/**
 * One step of the run. The heading turns by `yaw · dt` after it (the caller
 * does that); what the turn takes from the speed along the old heading shows
 * up as slip, which grip then scrubs off, so momentum is never invented.
 */
export function stepRun(r: Run, input: RunInput, dt: number): Run {
  if (!(dt > 0)) return r;
  const stick = clamp(input.turn, -1, 1), air = !!input.air;
  if (input.forward >= 0) r.away = false;
  const back = input.forward < 0 && !r.away;
  const ahead = back ? 0 : Math.min(1, Math.abs(input.forward));

  if (r.spun) r.yaw = 0;
  r.spun = false;
  // Back, from a stop or nearly: whip round, toward the way it is steered.
  if (back && !air && !r.spin && r.v < RUN.spinBelow) r.spin = Math.PI * (stick < 0 ? -1 : 1);
  if (r.spin) {
    // Fast through the middle, easing onto the new line.
    const rate = Math.max(2.5, RUN.spin * Math.min(1, 0.35 + Math.abs(r.spin))), step = Math.min(Math.abs(r.spin), rate * dt);
    r.yaw = (Math.sign(r.spin) * step) / dt;
    r.spin = Math.abs(r.spin) - step < 1e-6 ? 0 : r.spin - Math.sign(r.spin) * step;
    r.v = toward(r.v, 0, RUN.brake * dt);
    if (!r.spin) {
      r.spun = true;
      // Out of the spin already running, if the key is still down.
      if (input.forward < 0) (r.away = true), (r.v = 3);
    }
    r.slip *= Math.exp(-RUN.gripLocked * dt);
    r.skid = toward(r.skid, 0.5, dt * 10);
    return r;
  }

  const locked = back && !air && r.v > 0;
  const speed = Math.abs(r.v);
  const want = stick * turnAt(speed) * (locked ? RUN.drift : 1) * (air ? RUN.airTurn : 1);
  r.yaw = toward(r.yaw, want, RUN.turnBuild * dt * (Math.sign(want) !== Math.sign(r.yaw) || !want ? 1.6 : 1));

  // Along: drive falls off as it nears its top; brakes when told to.
  const top = topSpeed(input) * ahead;
  if (locked) r.v = Math.max(0, r.v - RUN.brake * dt);
  else if (r.v < top) {
    const near = clamp(r.v / Math.max(top, 1), 0, 1);
    r.v = Math.min(top, r.v + (air ? RUN.airDrive : RUN.drive + (RUN.driveAtTop - RUN.drive) * near) * dt);
  } else if (!air) r.v = Math.max(top, r.v - (ahead > 0 ? RUN.over : RUN.coast) * dt);

  // The turn leaves some of its speed pointing the old way.
  const a = r.yaw * dt, c = Math.cos(a), s = Math.sin(a), v = r.v;
  r.v = v * c - r.slip * s;
  r.slip = v * s + r.slip * c;
  // Grip bends the slide back into the run: what it takes from the side it gives ahead, short of all of it.
  if (!air) {
    const side = r.slip;
    r.slip *= Math.exp(-(locked ? RUN.gripLocked : RUN.grip) * dt);
    if (r.v > 0 && !locked) r.v = Math.sqrt(r.v * r.v + 0.92 * (side * side - r.slip * r.slip));
  }
  const slide = locked ? clamp((r.v - RUN.skidFrom) / 5, 0, 1) : clamp((Math.abs(r.slip) - 2.4) / 4, 0, 0.6);
  r.skid = air ? 0 : toward(r.skid, slide, dt * (slide > r.skid ? 12 : 6));
  return r;
}
