/**
 * The lion's own rounds, pure and tested: what the lion does with no one
 * playing, so the hero is never still. It lopes along the streets
 * (navigation.ts) to stops on the loop and round its corners and home to the
 * crossing by the Flatiron, eases in and out of its pace, and pauses a beat at
 * each. Played, the lion is prowl.ts's; this only keeps where it is and how long it has been left.
 *
 * Positions are unit vectors on the globe (its own space); headings are
 * unit tangent vectors at that position.
 */
import {
  NAV,
  arc,
  clamp,
  clearerSide,
  nearestStop,
  normalize,
  planPath,
  pursue,
  rejoinGoal,
  rotate,
  roadDirection,
  walkingDistance,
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
import { streetUnder } from './network';
import { R, onLoop, toStreet, type Vec3 } from './world';

export { arc, normalize, tangent };

export const RULES = {
  /** Top speed, radians of arc per second (on the 130 m planet, ~8.5 m/s: a lion's lope). */
  walk: 0.065,
  /** The autopilot's turning speed, radians of heading per second, at full stick. */
  turn: 2.4,
  /** How close counts as reaching a stop or home, radians (~5 m). */
  reach: 0.03,
  /** Seconds of no input before the autopilot takes back over. */
  idle: 6,
  /** Seconds the finished network rests before a new round. */
  encore: 8,
} as const;

/** How the rounds feel: rates of change, so nothing snaps. */
export const FEEL = {
  /** Autopilot speed ramp up and down, per second. */
  autoAccel: 1.6,
  autoBrake: 3,
  /** Autopilot's usual pace, fraction of top speed. */
  cruise: 0.9,
  /** Autopilot turning gain (rad/s of turn per rad of heading error) and its angular acceleration cap, rad/s². */
  turnGain: 2.4,
  turnAccel: 10,
  /** Arrival pauses, seconds. */
  stopPause: 0.5,
  homePause: 1,
  /** Unstick: how long a blocked autopilot pushes before turning away, and for how long it turns. */
  stuckAfter: 0.4,
  unstickFor: 0.8,
  /** Seconds without getting closer before it plans a path even on the road, and how long that lasts. */
  stalledAfter: 5,
  planFor: 6,
  /** Seconds to wait before planning again after a plan found no way. */
  retry: 1.5,
} as const;

/** A stick: how far forward (−1 back), and round to the left (+). */
export type Input = { forward: number; turn: number };

/** What the autopilot remembers between steps (internal; the host need not read it). */
export type NavMemory = {
  /** Signed speed, fraction of RULES.walk (negative = backing up). */
  vel: number;
  /** Current turning speed, rad/s. */
  turnRate: number;
  /** Which way round the loop it is going. */
  way: Way;
  /** Letter it is heading for (−1 = none / the hub). */
  stop: number;
  /** Direction it chose last step, for steady steering. */
  aim: Vec3 | null;
  /** Seconds left to stand still at a stop or at home. */
  pause: number;
  /** Seconds it has pushed without moving, and seconds left of turning away. */
  stuckFor: number;
  unstick: number;
  /** Side it turns to when unsticking or detouring (1 = left). */
  side: Way;
  /** Best distance left to the target so far (by road, or along the path), and seconds since it improved. */
  best: number;
  stalled: number;
  /** A planned way round obstacles (street points), how far along it the lion is, and which target it leads to. */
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
  /** The stop it is on its way home from, or −1. */
  visited: number;
  called: boolean[];
  /** Seconds since the last player input: it goes back to its rounds at RULES.idle (prowl.ts). */
  idleFor: number;
  /** Ground covered so far, metres: the paws keep time with it. */
  travel: number;
  /** Ground actually covered this step (0..1 of RULES.walk), for the gait. */
  moving: number;
  /** Set to that stop on the step it gets home, else −1. */
  justHome: number;
  /** Seconds since the round was finished, or −1 mid-round. */
  finishedFor: number;
  /** Current speed, 0..1 of top speed (eased; `moving` is what was actually covered). */
  speed01?: number;
  /** Where it is headed next (a stop, or home from one), or null. */
  target?: Vec3 | null;
  nav?: NavMemory;
};

export function createNav(): NavMemory {
  return {
    vel: 0, turnRate: 0, way: 1, stop: -1, aim: null, pause: 0, stuckFor: 0, unstick: 0, side: 1,
    best: Infinity, stalled: 0, path: null, pathAt: 0, pathFor: NONE, planFor: 0, retry: 0,
  };
}

export function createGame(start: Vec3, heading: Vec3, cities: number): GameState {
  const pos = normalize(start);
  return {
    pos,
    heading: tangent(pos, heading),
    visited: -1,
    called: Array.from({ length: cities }, () => false),
    idleFor: RULES.idle,
    travel: 0,
    moving: 0,
    justHome: -1,
    finishedFor: -1,
    speed01: 0,
    target: null,
    nav: createNav(),
  };
}

/** Where it should go next: home from a stop, else the nearest stop left. */
export function nextTarget(s: GameState, stops: readonly Vec3[], hub: Vec3): { target: Vec3 | null; stop: number } {
  if (s.visited >= 0) return { target: hub, stop: -1 };
  const stop = nearestStop(s.pos, stops, s.called, s.nav?.stop ?? -1);
  return { target: stop >= 0 ? stops[stop] : null, stop };
}

/** `pathFor` when a path leads to no target. */
const NONE = -3;

/** The autopilot's decision: the input it would give (forward 0..1, turn −1..1), where it is headed, and how it chose. */
export type Decision = Input & {
  target: Vec3 | null;
  stop: number;
  way: Way;
  aim: Vec3;
  path: Street[] | null;
  pathAt: number;
  /** True when it tried to plan and found no way (so it waits before trying again). */
  failed: boolean;
};

/**
 * Which way to walk this step. On the streets it follows them (network.ts);
 * off it, or after stalling, it plans a path round whatever is in the way
 * (A*) and follows that until it is back on a street or at the target.
 */
function chooseDirection(s: GameState, nav: NavMemory, target: Vec3 | null, key: number, way: Way, blocked?: Blocked) {
  const at = toStreet(s.pos);
  let path = nav.pathFor === key ? nav.path : null;
  let pathAt = path ? nav.pathAt : 0;
  let failed = false;
  if (blocked && target) {
    const offRoad = !streetUnder(at);
    let follow = path ? pursue(at, path, pathAt) : null;
    if (follow && (follow.done || follow.stray > NAV.stray)) path = follow = null;
    if (!path && (offRoad || nav.planFor > 0) && nav.retry <= 0) {
      // A tight window first (cheap); a wide one if the way round is longer (behind a whole block, say).
      const goal = rejoinGoal(at, toStreet(target), way);
      path = planPath(at, goal, blocked) ?? planPath(at, goal, blocked, 64, 40000);
      failed = !path;
      follow = path ? pursue(at, path, 0) : null;
    }
    if (path && follow) {
      pathAt = follow.index;
      const aim = onLoop(follow.aim.s, follow.aim.offset).dir;
      const want = arc(s.pos, aim) < 1e-9 ? s.heading : tangent(s.pos, aim);
      return { want, way, reach: Math.min(NAV.feel, streetDistance(at, follow.aim) + 0.7), path, pathAt, failed };
    }
  }
  const road = target ? roadDirection(s.pos, s.heading, target, way) : { dir: strollDirection(s.pos, s.heading, way), way };
  return { want: road.dir, way: road.way, reach: NAV.feel as number, path: null, pathAt: 0, failed };
}

/**
 * The input the autopilot would give: follow the road to the next stop, or
 * home with one, planning round anything solid when off the road; slow for
 * sharp turns, tight spots and arrivals; stand still while pausing. Pure:
 * reads the state (the caller stores what it chose).
 */
export function autopilot(s: GameState, stops: readonly Vec3[], hub: Vec3, blocked?: Blocked): Decision {
  const nav = s.nav ?? createNav();
  const { target, stop } = nextTarget(s, stops, hub);
  const key = target ? stop : NONE;
  const route = chooseDirection(s, nav, target, key, nav.way, blocked);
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
  return { forward, turn, target, stop, way: route.way, aim: dir, path: route.path, pathAt: route.pathAt, failed: route.failed };
}

/** Move `v` toward `to` by at most `up` (when growing in size) or `down` (when shrinking). */
function approach(v: number, to: number, up: number, down: number): number {
  const speeding = Math.abs(to) > Math.abs(v) && to * v >= 0;
  const rate = speeding ? up : down;
  return v < to ? Math.min(to, v + rate) : Math.max(to, v - rate);
}

/** The rounds take the lion over, already going `speed` (a fraction of RULES.walk): what it remembered of its way is stale. */
export function resumeRounds(s: GameState, speed: number) {
  const nav = (s.nav ??= createNav());
  Object.assign(nav, { vel: clamp(speed, 0, 1), turnRate: 0, best: Infinity, stalled: 0, unstick: 0, stuckFor: 0, aim: null, path: null, planFor: 0, retry: 0, pause: 0 });
}

/**
 * One step of the rounds: eased speed and smooth turns. Steps that would end
 * inside something slide along it. When it has been to every stop the round
 * starts over.
 */
export function stepGame(s: GameState, dt: number, stops: readonly Vec3[], hub: Vec3, blocked?: (p: Vec3) => boolean): GameState {
  s.justHome = -1;
  const nav = (s.nav ??= createNav());
  const d = autopilot(s, stops, hub, blocked);
  if (d.stop !== nav.stop || d.target === null || d.path !== nav.path) nav.best = Infinity;
  Object.assign(nav, { way: d.way, stop: d.stop, aim: d.aim, path: d.path, pathAt: d.pathAt, pathFor: d.target ? d.stop : NONE });
  if (d.failed) nav.retry = FEEL.retry;
  s.target = d.target;
  const prefer = d.aim;
  nav.vel = approach(nav.vel, d.forward, FEEL.autoAccel * dt, FEEL.autoBrake * dt);
  const want = d.turn * RULES.turn;
  nav.turnRate += clamp(want - nav.turnRate, -FEEL.turnAccel * dt, FEEL.turnAccel * dt);

  // Turn about the local up (positive = to the left, seen from above).
  if (nav.turnRate) s.heading = tangent(s.pos, rotate(s.heading, s.pos, nav.turnRate * dt));
  // Walk along the heading; a blocked step slides along whatever is in the way.
  const intended = nav.vel * RULES.walk * dt;
  const step = slideStep(s.pos, s.heading, intended, blocked, prefer);
  s.pos = step.pos;
  s.heading = step.heading;
  s.moving = step.moved / (RULES.walk * Math.max(dt, 1e-6));
  s.speed01 = Math.abs(nav.vel);
  s.travel += step.moved * R;

  watchProgress(s, nav, intended, step.moved, dt, blocked);
  nav.pause = Math.max(0, nav.pause - dt);

  if (s.visited < 0) {
    stops.forEach((l, i) => {
      if (s.visited < 0 && !s.called[i] && arc(s.pos, l) < RULES.reach) {
        s.visited = i;
        nav.pause = FEEL.stopPause;
      }
    });
  } else if (arc(s.pos, hub) < RULES.reach) {
    s.called[s.visited] = true;
    s.justHome = s.visited;
    s.visited = -1;
    nav.pause = FEEL.homePause;
    if (s.called.every(Boolean)) s.finishedFor = 0;
  }
  // It rests a while, then sets out again.
  if (s.finishedFor >= 0) {
    s.finishedFor += dt;
    if (s.finishedFor > RULES.encore) {
      s.called.fill(false);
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
  const left = nav.path ? nav.path.length - nav.pathAt : walkingDistance(toStreet(s.pos), toStreet(s.target));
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
