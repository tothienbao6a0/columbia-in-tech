/**
 * "Letters to Morningside": the hero game's rules, pure and tested. A lion
 * courier walks the planet; a letter from each alumni city waits somewhere
 * on the loop; carry it to Low Library's steps. With no one playing,
 * an autopilot makes the rounds so the hero is never still: it follows the
 * road (navigation.ts), eases in and out of its walk, and pauses a beat at
 * each pickup and delivery.
 *
 * Positions are unit vectors on the globe (its own space); headings are
 * unit tangent vectors at that position.
 */
import {
  NAV,
  arc,
  chooseWay,
  clamp,
  clearerSide,
  nearestLetter,
  normalize,
  planPath,
  pursue,
  rejoinGoal,
  rotate,
  roadDirection,
  routeLength,
  signedAngle,
  slideStep,
  smoothstep,
  steer,
  streetDistance,
  strollDirection,
  tangent,
  turned,
  type Blocked,
  type Street,
  type Way,
} from './navigation';
import { R, onLoop, toStreet, type Vec3 } from './world';

export { arc, normalize, tangent };

export const RULES = {
  /** Top speed, radians of arc per second (on the 130 m planet, ~8.5 m/s: a lion's lope). */
  walk: 0.065,
  /** Holding Shift: how much faster than `walk` the player can run. */
  sprint: 1.45,
  /** Turning speed, radians of heading per second, at full stick. */
  turn: 2.4,
  /** How close counts as reaching a letter or the delivery spot, radians (~5 m). */
  reach: 0.03,
  /** Seconds of no input before the autopilot takes back over. */
  idle: 6,
  /** Seconds the finished network stays lit before a new round. */
  encore: 8,
} as const;

/** How the walk feels: rates of change, so nothing snaps. */
export const FEEL = {
  /** Player speed ramp, fraction of top speed per second (full speed in under 0.1 s). */
  playerAccel: 12,
  /** Player slowdown on letting go, per second (a short glide, not a skid). */
  playerBrake: 9,
  /** Autopilot speed ramp up and down, per second. */
  autoAccel: 1.6,
  autoBrake: 3,
  /** Autopilot's usual pace, fraction of top speed. */
  cruise: 0.9,
  /** Autopilot turning gain (rad/s of turn per rad of heading error) and its angular acceleration cap, rad/s². */
  turnGain: 2.4,
  turnAccel: 10,
  /** Arrival pauses, seconds. */
  pickupPause: 0.5,
  deliverPause: 1,
  /** Unstick: how long a blocked autopilot pushes before turning away, and for how long it turns. */
  stuckAfter: 0.4,
  unstickFor: 0.8,
  /** Seconds without getting closer before it plans a path even on the road, and how long that lasts. */
  stalledAfter: 5,
  planFor: 6,
  /** Seconds to wait before planning again after a plan found no way. */
  retry: 1.5,
} as const;

/** Stick input; `sprint` (Shift) lets the player run past top walking speed. */
export type Input = { forward: number; turn: number; sprint?: boolean };

/** What the autopilot remembers between steps (internal; the host need not read it). */
export type NavMemory = {
  /** Signed speed, fraction of RULES.walk (negative = backing up). */
  vel: number;
  /** Current turning speed, rad/s. */
  turnRate: number;
  /** Which way round the loop it is going. */
  way: Way;
  /** Letter it is heading for (−1 = none / the hub). */
  letter: number;
  /** Direction it chose last step, for steady steering. */
  aim: Vec3 | null;
  /** Seconds left to stand still after a pickup or delivery. */
  pause: number;
  /** Seconds it has pushed without moving, and seconds left of turning away. */
  stuckFor: number;
  unstick: number;
  /** Side it turns to when unsticking or detouring (1 = left). */
  side: Way;
  /** Best distance left to the target so far (by road, or along the path), and seconds since it improved. */
  best: number;
  stalled: number;
  /** A planned way round obstacles (street points), how far along it the courier is, and which target it leads to. */
  path: Street[] | null;
  pathAt: number;
  pathFor: number;
  /** Seconds left of planning even on the road (after stalling), and before planning again after a failed plan. */
  planFor: number;
  retry: number;
};

export type GameState = {
  pos: Vec3;
  heading: Vec3;
  /** Index of the city whose letter the lion carries, or −1. */
  carrying: number;
  delivered: boolean[];
  /** Seconds since the last player input (autopilot when ≥ RULES.idle). */
  idleFor: number;
  /** Total walk phase, for the gait. */
  stride: number;
  /** Ground actually covered this step (0..1 of RULES.walk), for the gait. */
  moving: number;
  /** Set on the step a letter is delivered. */
  justDelivered: number;
  /** Seconds since the last letter of the round landed, or −1 mid-round. */
  finishedFor: number;
  /** Current speed, 0..1 of top speed (eased; `moving` is what was actually covered). */
  speed01?: number;
  /** Seconds since the last delivery (for a little hop), or −1 before the first. */
  celebrate?: number;
  /** Where the courier is headed next (a letter, or the hub with one in its mouth), or null. */
  target?: Vec3 | null;
  nav?: NavMemory;
};

export function createNav(): NavMemory {
  return {
    vel: 0, turnRate: 0, way: 1, letter: -1, aim: null, pause: 0, stuckFor: 0, unstick: 0, side: 1,
    best: Infinity, stalled: 0, path: null, pathAt: 0, pathFor: NONE, planFor: 0, retry: 0,
  };
}

export function createGame(start: Vec3, heading: Vec3, cities: number): GameState {
  const pos = normalize(start);
  return {
    pos,
    heading: tangent(pos, heading),
    carrying: -1,
    delivered: Array.from({ length: cities }, () => false),
    idleFor: RULES.idle,
    stride: 0,
    moving: 0,
    justDelivered: -1,
    finishedFor: -1,
    speed01: 0,
    celebrate: -1,
    target: null,
    nav: createNav(),
  };
}

/** Where the courier should go next: the hub with a letter, else the nearest letter left. */
export function nextTarget(s: GameState, letters: readonly Vec3[], hub: Vec3): { target: Vec3 | null; letter: number } {
  if (s.carrying >= 0) return { target: hub, letter: -1 };
  const letter = nearestLetter(s.pos, letters, s.delivered, s.nav?.letter ?? -1);
  return { target: letter >= 0 ? letters[letter] : null, letter };
}

/** `pathFor` when a path leads to no target. */
const NONE = -3;

/** The autopilot's decision: the input it would give (forward 0..1, turn −1..1), where it is headed, and how it chose. */
export type Decision = Input & {
  target: Vec3 | null;
  letter: number;
  way: Way;
  aim: Vec3;
  path: Street[] | null;
  pathAt: number;
  /** True when it tried to plan and found no way (so it waits before trying again). */
  failed: boolean;
};

/**
 * Which way to walk this step. On the road it follows the road (the carrot);
 * off it, or after stalling, it plans a path round whatever is in the way
 * (A*) and follows that until it is back on the road or at the target.
 */
function chooseDirection(s: GameState, nav: NavMemory, target: Vec3 | null, key: number, way: Way, blocked?: Blocked) {
  const at = toStreet(s.pos);
  let path = nav.pathFor === key ? nav.path : null;
  let pathAt = path ? nav.pathAt : 0;
  let failed = false;
  if (blocked && target) {
    const offRoad = Math.abs(at.offset) > NAV.band;
    let follow = path ? pursue(at, path, pathAt) : null;
    if (follow && (follow.done || follow.stray > NAV.stray)) path = follow = null;
    if (!path && (offRoad || nav.planFor > 0) && nav.retry <= 0) {
      // A tight window first (cheap); a wide one if the way round is longer (behind Butler, say).
      const goal = rejoinGoal(at, toStreet(target), way);
      path = planPath(at, goal, blocked) ?? planPath(at, goal, blocked, 64, 40000);
      failed = !path;
      follow = path ? pursue(at, path, 0) : null;
    }
    if (path && follow) {
      pathAt = follow.index;
      const aim = onLoop(follow.aim.s, follow.aim.offset).dir;
      const want = arc(s.pos, aim) < 1e-9 ? s.heading : tangent(s.pos, aim);
      return { want, reach: Math.min(NAV.feel, streetDistance(at, follow.aim) + 0.7), path, pathAt, failed };
    }
  }
  const want = target ? roadDirection(s.pos, s.heading, target, way) : strollDirection(s.pos, s.heading, way);
  return { want, reach: NAV.feel as number, path: null, pathAt: 0, failed };
}

/**
 * The input the autopilot would give: follow the road to the next letter, or
 * home with one, planning round anything solid when off the road; slow for
 * sharp turns, tight spots and arrivals; stand still while pausing. Pure:
 * reads the state (the caller stores what it chose).
 */
export function autopilot(s: GameState, letters: readonly Vec3[], hub: Vec3, blocked?: Blocked): Decision {
  const nav = s.nav ?? createNav();
  const { target, letter } = nextTarget(s, letters, hub);
  const at = toStreet(s.pos);
  const way = target ? chooseWay(at.s, toStreet(target).s, nav.way) : nav.way;
  const key = target ? letter : NONE;
  const route = chooseDirection(s, nav, target, key, way, blocked);
  const want = nav.unstick > 0 ? turned(s.pos, s.heading, nav.side * 1.4) : route.want;
  const { dir, clear } = steer(s.pos, want, blocked, nav.aim, nav.unstick > 0 ? NAV.feel : route.reach);

  const err = signedAngle(s.pos, s.heading, dir);
  const turn = clamp((err * FEEL.turnGain) / RULES.turn, -1, 1);
  const sharp = clamp(1 - (Math.abs(err) - 0.25) / 1.2, 0.12, 1);
  const room = clamp(0.3 + clear / 3, 0.3, 1);
  const reachM = RULES.reach * R;
  const arrive = target ? 0.45 + 0.55 * smoothstep((arc(s.pos, target) * R - reachM) / 8) : 0.45;
  const pace = nav.unstick > 0 ? 0.55 : FEEL.cruise;
  const forward = nav.pause > 0 ? 0 : pace * sharp * room * arrive;
  return { forward, turn, target, letter, way, aim: dir, path: route.path, pathAt: route.pathAt, failed: route.failed };
}

/** Move `v` toward `to` by at most `up` (when growing in size) or `down` (when shrinking). */
function approach(v: number, to: number, up: number, down: number): number {
  const speeding = Math.abs(to) > Math.abs(v) && to * v >= 0;
  const rate = speeding ? up : down;
  return v < to ? Math.min(to, v + rate) : Math.max(to, v - rate);
}

/**
 * One step. Player input wins whenever it is non-zero (turning at once,
 * speed up to full in a blink); otherwise the autopilot drives once the
 * player has been idle long enough, with eased speed and smooth turns. Steps
 * that would end inside something slide along it. When every letter is
 * delivered the round starts over.
 */
export function stepGame(s: GameState, input: Input, dt: number, letters: readonly Vec3[], hub: Vec3, blocked?: (p: Vec3) => boolean): GameState {
  s.justDelivered = -1;
  const nav = (s.nav ??= createNav());
  const playing = input.forward !== 0 || input.turn !== 0;
  const resumed = !playing && s.idleFor < RULES.idle && s.idleFor + dt >= RULES.idle;
  s.idleFor = playing ? 0 : s.idleFor + dt;
  const auto = !playing && s.idleFor >= RULES.idle;
  if (resumed) Object.assign(nav, { best: Infinity, stalled: 0, unstick: 0, stuckFor: 0, aim: null, path: null, planFor: 0, retry: 0 });

  let prefer: Vec3 | undefined;
  if (playing) {
    const top = input.sprint && input.forward > 0 ? RULES.sprint : 1;
    nav.vel = approach(nav.vel, clamp(input.forward * top, -0.5, top), FEEL.playerAccel * dt, FEEL.playerBrake * dt);
    nav.turnRate = clamp(input.turn, -1, 1) * RULES.turn;
    s.target = nextTarget(s, letters, hub).target;
  } else if (auto) {
    const d = autopilot(s, letters, hub, blocked);
    if (d.letter !== nav.letter || d.target === null || d.path !== nav.path) nav.best = Infinity;
    Object.assign(nav, { way: d.way, letter: d.letter, aim: d.aim, path: d.path, pathAt: d.pathAt, pathFor: d.target ? d.letter : NONE });
    if (d.failed) nav.retry = FEEL.retry;
    s.target = d.target;
    prefer = d.aim;
    nav.vel = approach(nav.vel, d.forward, FEEL.autoAccel * dt, FEEL.autoBrake * dt);
    const want = d.turn * RULES.turn;
    nav.turnRate += clamp(want - nav.turnRate, -FEEL.turnAccel * dt, FEEL.turnAccel * dt);
  } else {
    nav.vel = approach(nav.vel, 0, 0, FEEL.playerBrake * dt);
    nav.turnRate = 0;
  }

  // Turn about the local up (positive = to the left, seen from above).
  if (nav.turnRate) s.heading = tangent(s.pos, rotate(s.heading, s.pos, nav.turnRate * dt));
  // Walk along the heading; a blocked step slides along whatever is in the way.
  const intended = nav.vel * RULES.walk * dt;
  const step = slideStep(s.pos, s.heading, intended, blocked, prefer);
  s.pos = step.pos;
  s.heading = step.heading;
  s.moving = step.moved / (RULES.walk * Math.max(dt, 1e-6));
  s.speed01 = Math.abs(nav.vel);
  s.stride += step.moved * 110;

  if (auto) watchProgress(s, nav, intended, step.moved, dt, blocked);
  nav.pause = Math.max(0, nav.pause - dt);
  if (s.celebrate !== undefined && s.celebrate >= 0) s.celebrate += dt;

  if (s.carrying < 0) {
    letters.forEach((l, i) => {
      if (s.carrying < 0 && !s.delivered[i] && arc(s.pos, l) < RULES.reach) {
        s.carrying = i;
        nav.pause = FEEL.pickupPause;
      }
    });
  } else if (arc(s.pos, hub) < RULES.reach) {
    s.delivered[s.carrying] = true;
    s.justDelivered = s.carrying;
    s.carrying = -1;
    nav.pause = FEEL.deliverPause;
    s.celebrate = 0;
    if (s.delivered.every(Boolean)) s.finishedFor = 0;
  }
  // A finished network stays lit for a while, then a new round begins.
  if (s.finishedFor >= 0) {
    s.finishedFor += dt;
    if (s.finishedFor > RULES.encore) {
      s.delivered.fill(false);
      s.finishedFor = -1;
    }
  }
  return s;
}

/**
 * The autopilot's self-check. Pushing without moving for a moment means it is
 * wedged: turn toward the clearer side for a beat (unstick). Walking without
 * getting any closer for several seconds means the feelers are circling a
 * dead end: plan a proper path round it, even on the road (stalled).
 */
function watchProgress(s: GameState, nav: NavMemory, intended: number, moved: number, dt: number, blocked?: Blocked) {
  nav.unstick = Math.max(0, nav.unstick - dt);
  nav.planFor = Math.max(0, nav.planFor - dt);
  nav.retry = Math.max(0, nav.retry - dt);
  const pushing = nav.vel > 0.15 && nav.pause <= 0;
  if (pushing && moved < Math.abs(intended) * 0.3) nav.stuckFor += dt;
  else nav.stuckFor = Math.max(0, nav.stuckFor - 2 * dt);
  if (nav.stuckFor > FEEL.stuckAfter && nav.unstick <= 0) {
    nav.side = clearerSide(s.pos, s.heading, blocked);
    nav.unstick = FEEL.unstickFor;
    nav.stuckFor = 0;
  }
  if (!s.target || nav.pause > 0) return;
  // Distance left: along the path when following one, else by road.
  const left = nav.path ? nav.path.length - nav.pathAt : routeLength(toStreet(s.pos), toStreet(s.target), nav.way);
  if (left < nav.best - 1) {
    nav.best = left;
    nav.stalled = 0;
  } else if ((nav.stalled += dt) > FEEL.stalledAfter) {
    nav.planFor = FEEL.planFor;
    nav.path = null;
    nav.stalled = 0;
    nav.best = Infinity;
  }
}
