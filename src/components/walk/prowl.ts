/*
 * The lion when it is yours, pure: the run (run.ts) and the body (climb.ts)
 * put together on the planet, with what each does to the other. A pounce
 * lunges, a wall turns speed into height, a kick off one turns it round, a
 * wall met at a slant is run along instead of climbed. Left alone it goes
 * back to its rounds (game.ts), at the speed it was going.
 *
 * Walk.tsx reads the keys and draws what this says; prowl.test.ts plays it.
 */
import { CABLE, type Cables } from './cables';
import { BODY, createBody, leapPhase, leapPower, stepInWorld, wallAt, wallOf, type Beat, type Body, type Lift } from './climb';
import { RULES, resumeRounds, stepGame, type GameState } from './game';
import { cross, rotate, signedAngle, slideStep, tangent, turned, type Blocked } from './navigation';
import { RUN, createRun, stepRun, type Run } from './run';
import { TERRAIN, type Terrain } from './terrain';
import { ROAR } from './lion-motion';
import { R, type Vec3 } from './world';

export const PROWL = {
  /** Longest step over the ground taken at once, metres: nothing solid is thinner than this and its margins. */
  stride: 0.3,
  /** A wall met at more than this slant (radians off square) is run along, not up. */
  glance: 0.75,
  /** How fast it comes round to run along one, rad/s, and the share of its speed a second of scraping costs. */
  align: 9,
  scrape: 0.9,
  /** Pushing this long without getting anywhere, it goes up whatever the slant. */
  wedged: 0.22,
  /** Easing out of something it is inside: how it feels for the way (metres), how far, and how fast it goes (m/s). */
  out: { step: 0.1, most: 1.6, speed: 6 },
  /** Seconds between roars; the point in its breath a held one waits at (lion-motion.ts roarAt), and how long it takes to fill the chest. */
  roarEvery: 1.4,
  breathAt: 0.14,
  fill: 1.1,
  /** A roar from a height carries: full strength is worth this many metres up. */
  roarHigh: 26,
  /** Up and down it eases from its feet: a kick off a wall in passing turns it this far, radians. */
  kickTurn: 0.75,
} as const;

/** What the player asks for this frame. */
export type Command = {
  forward: number;
  turn: number;
  sprint: boolean;
  /** The leap key went down this frame; and is down. */
  leap: boolean;
  held: boolean;
  /** The roar key likewise: a tap barks, a held one fills the chest until it is let go. */
  roar: boolean;
  roarHeld: boolean;
};
export const NOTHING: Command = { forward: 0, turn: 0, sprint: false, leap: false, held: false, roar: false, roarHeld: false };

export type Prowl = {
  run: Run;
  body: Body;
  /** Is it the player's just now (not on its rounds)? */
  played: boolean;
  /** Seconds since its last roar began, or a large number. */
  roared: number;
  /** Seconds it has pushed and gone nowhere. */
  wedged: number;
  /** What happened this frame. */
  beats: Beat[];
  /** Seconds it has been drawing breath for one, or −1; the voice still to come; and how strong it is, 0..1 and past 1 from up high. */
  breath: number;
  voice: boolean;
  power: number;
  /** Did a roar break this frame? Is one due whoever has the lion (its greeting)? */
  roars: boolean;
  due: boolean;
};

export const createProwl = (): Prowl => ({ run: createRun(), body: createBody(), played: false, roared: 99, wedged: 0, beats: [], breath: -1, voice: false, power: 0, roars: false, due: false });

export type Ground = { terrain: Terrain; ready: boolean; /** The street plan, for the rounds. */ streets: Blocked; /** What throws it up (a burst hydrant). */ lift?: Lift; cables?: Cables };
export type Rounds = { stops: readonly Vec3[]; hub: Vec3 };

const PROBE = { spread: 0.35, step: 0.25, reach: 2.25 } as const;

/** How far off square it is to the wall ahead, radians (0 head-on, + when the wall falls away to its right); 0 for something narrow. */
export function slantOf(terrain: Terrain, pos: Vec3, heading: Vec3, alt: number): number {
  const feel = (side: number) => {
    const dir = turned(pos, heading, -side * PROBE.spread);
    const hit = (d: number) => {
      const p: Vec3 = [pos[0] + (dir[0] * d) / R, pos[1] + (dir[1] * d) / R, pos[2] + (dir[2] * d) / R], l = Math.hypot(p[0], p[1], p[2]);
      return wallOf(terrain.spansAt([p[0] / l, p[1] / l, p[2] / l], TERRAIN.wallMargin), alt) !== null;
    };
    let d = PROBE.step;
    while (d <= PROBE.reach && !hit(d)) d += PROBE.step;
    if (d > PROBE.reach) return Infinity;
    // Close up, a coarse reading of both sides reads any slant as square: halve in on the face.
    let near = d - PROBE.step;
    for (let i = 0; i < 4; i++) hit((near + d) / 2) ? (d = (near + d) / 2) : (near = (near + d) / 2);
    return d;
  };
  const right = feel(1), left = feel(-1);
  if (right === Infinity && left === Infinity) return 0;
  if (right === Infinity) return 1.2;
  if (left === Infinity) return -1.2;
  return Math.atan2((right - left) * Math.cos(PROBE.spread), (right + left) * Math.sin(PROBE.spread));
}

/** The breath, the wait at the top of it while the key is held, and the voice. */
function drawBreath(p: Prowl, c: Command, canPlay: boolean, dt: number) {
  if (((c.roar && canPlay) || p.due) && p.breath < 0 && !p.voice && p.roared > PROWL.roarEvery) {
    p.breath = p.roared = 0;
    p.due = false;
    return;
  }
  p.roared += dt;
  if (p.breath >= 0) {
    p.breath += dt;
    if (p.roared < PROWL.breathAt) return;
    if (c.roarHeld && canPlay) return void (p.roared = PROWL.breathAt);
    const full = Math.min(1, Math.max(0, (p.breath - PROWL.breathAt) / PROWL.fill));
    p.power = 0.25 + 0.75 * full + Math.min(1, p.body.alt / PROWL.roarHigh);
    p.breath = -1;
    p.voice = true;
  }
  if (p.voice && p.roared >= ROAR.breaks) {
    p.voice = false;
    p.roars = true;
  }
}

/** On a cable: drawn to the middle of it and round to face along it, unless it is steered off; and no faster than the paws can hold. */
function balance(p: Prowl, g: GameState, cables: Cables, steer: number, dt: number) {
  const on = cables.at(g.pos).find((c) => Math.abs(c.alt - p.body.alt) < 0.7);
  if (!on) return;
  p.run.v = Math.min(p.run.v, CABLE.top);
  p.run.slip *= Math.exp(-12 * dt);
  const k = (on.off * (1 - Math.exp(-CABLE.draw * dt))) / R, at = g.pos.map((v, i) => v + on.to[i] * k), l = Math.hypot(...at);
  g.pos = [at[0] / l, at[1] / l, at[2] / l];
  g.heading = tangent(g.pos, g.heading);
  if (Math.abs(steer) > 0.4) return;
  let off = signedAngle(g.pos, g.heading, tangent(g.pos, on.along));
  if (Math.abs(off) > Math.PI / 2) off -= Math.sign(off) * Math.PI; // downhill is a way along it too
  g.heading = turned(g.pos, g.heading, off * Math.min(1, CABLE.align * dt));
}

/** What a beat of the body does to the run. */
function answer(p: Prowl, g: GameState, beat: Beat) {
  const { run } = p;
  if (beat.kind === 'pounce') run.v = Math.max(run.v, Math.min(RUN.sprint + RUN.flow + 3, Math.max(run.v, 4) + BODY.lunge[beat.chain - 1]));
  else if (beat.kind === 'vault') run.v += 0.6;
  else if (beat.kind === 'bounce') run.v = Math.min(RUN.sprint + RUN.flow, run.v + 1.5);
  else if (beat.kind === 'wall') Object.assign(run, { v: Math.min(run.v, 2), slip: 0 });
  else if (beat.kind === 'crest') run.v = Math.max(run.v, BODY.crestOn);
  else if (beat.kind === 'kick') {
    // Square on, it springs back the way it came; in passing, out from the wall.
    if (!beat.side) g.heading = turned(g.pos, g.heading, Math.PI);
    else g.heading = turned(g.pos, g.heading, beat.side * PROWL.kickTurn);
    run.v = Math.max(beat.side ? run.v + 1.5 : 0, BODY.kickOff + (beat.side ? 3 : 0));
    run.slip = run.yaw = run.spin = 0;
  } else if (beat.kind === 'land' && beat.speed > 20) run.v *= 0.75; // from a great height, it costs
}

/** From inside something's margin (a balcony it came down half under, a rail it rose beside), the nearest way out: a direction and how far, or null in the open. */
export function wayOut(terrain: Terrain, pos: Vec3, heading: Vec3, alt: number): { dir: Vec3; far: number } | null {
  if (!wallAt(terrain, pos, alt)) return null;
  for (let far = PROWL.out.step; far <= PROWL.out.most; far += PROWL.out.step)
    for (let k = 0; k < 12; k++) {
      const dir = turned(pos, heading, (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6)), p = [0, 1, 2].map((i) => pos[i] + (dir[i] * far) / R), l = Math.hypot(p[0], p[1], p[2]);
      if (!wallAt(terrain, [p[0] / l, p[1] / l, p[2] / l], alt)) return { dir, far };
    }
  return null;
}

/** Move over the ground by the run's speeds, sliding round what is in the way. Returns the metres covered. */
function travel(p: Prowl, g: GameState, terrain: Terrain, forward: boolean, dt: number): number {
  const { run, body } = p;
  if (run.yaw) g.heading = tangent(g.pos, rotate(g.heading, g.pos, run.yaw * dt));
  const speed = Math.hypot(run.v, run.slip);
  if (speed < 1e-3) return 0;
  // Already inside something, every step would be refused for ending inside: ease out of it first.
  const out = body.onWall ? null : wayOut(terrain, g.pos, g.heading, body.alt);
  if (out) {
    const by = Math.min(out.far, PROWL.out.speed * dt);
    g.pos = slideStep(g.pos, out.dir, by / R).pos;
    g.heading = tangent(g.pos, g.heading);
    return by;
  }
  // The way it goes is not quite the way it faces: it slides out of its turns. (slip is to the right; angles are to the left)
  const drift = -Math.atan2(run.slip, run.v);
  const want = speed * dt;
  const step = slideStep(g.pos, turned(g.pos, g.heading, drift), want / R, (at) => wallAt(terrain, at, body.alt));
  const from = g.pos;
  g.pos = step.pos;
  g.heading = turned(g.pos, step.heading, -drift);
  const moved = step.moved * R;
  if (moved < want * 0.999 && !body.onWall) {
    if (moved < want * 0.2) {
      // Square into it. What it cannot climb or vault stops it.
      run.v *= Math.exp(-14 * dt);
      run.slip = 0;
      if (forward) p.wedged += dt;
    } else {
      // Along it: come round to the way it is sliding, and lose a little for the scrape.
      const along: Vec3 = tangent(g.pos, [g.pos[0] - from[0], g.pos[1] - from[1], g.pos[2] - from[2]]);
      const off = signedAngle(g.pos, g.heading, along);
      g.heading = turned(g.pos, g.heading, Math.sign(off) * Math.min(Math.abs(off), PROWL.align * dt));
      run.v *= 1 - PROWL.scrape * (1 - moved / want) * Math.min(1, dt * 8);
      run.slip *= Math.exp(-10 * dt);
    }
  } else p.wedged = Math.max(0, p.wedged - dt);
  return moved * Math.sign(run.v || 1);
}

/**
 * One frame. Any command takes the lion; RULES.idle seconds after the last
 * one it goes back to its rounds. `flow` (0..1, flow.ts) raises its top speed.
 */
export function stepProwl(p: Prowl, g: GameState, c: Command, flow: number, ground: Ground, rounds: Rounds, dt: number, canPlay = true): Prowl {
  p.beats.length = 0;
  p.roars = false;
  const { run, body } = p;
  const asked = canPlay && (c.forward !== 0 || c.turn !== 0 || c.leap || c.held || c.roar || c.roarHeld);
  g.idleFor = asked ? 0 : g.idleFor + dt;
  const played = asked || g.idleFor < RULES.idle;
  if (played && !p.played) {
    // From its rounds, at the pace it was going.
    Object.assign(run, createRun((g.nav?.vel ?? 0) * RULES.walk * R));
    run.yaw = g.nav?.turnRate ?? 0;
  }
  if (!played && p.played) resumeRounds(g, run.v / (RULES.walk * R));
  p.played = played;
  drawBreath(p, c, canPlay, dt);

  // Off the street, or played: what stands there is real height. The rounds keep to the street plan.
  const heights = ground.ready && (played || body.alt > 0.3);
  if (!played) {
    stepGame(g, dt, rounds.stops, rounds.hub, heights ? (at) => wallAt(ground.terrain, at, body.alt) : ground.streets);
    Object.assign(run, { v: (g.nav?.vel ?? 0) * RULES.walk * R, slip: 0, yaw: g.nav?.turnRate ?? 0, skid: 0, spin: 0, away: false });
    stepInWorld(body, ground.terrain, g.pos, g.heading, heights, { onward: heights, pushing: heights, speed: run.v, press: false, held: false }, dt, p.beats);
    for (const b of p.beats) answer(p, g, b);
    return p;
  }

  const n = Math.max(1, Math.ceil(((Math.abs(run.v) + Math.abs(run.slip) + 1) * dt) / PROWL.stride)), h = dt / n;
  let covered = 0;
  const seen = p.beats.length;
  let read = seen;
  for (let i = 0; i < n; i++) {
    const forward = run.away ? c.forward < 0 : c.forward > 0;
    if (body.onWall) {
      // On a wall the run is the climb: it only presses on, and can work its way along.
      run.v = Math.min(run.v, 2);
      run.slip = 0;
      run.yaw = c.turn * 1.6;
    } else stepRun(run, { forward: c.forward, turn: c.turn, sprint: c.sprint, flow, air: body.airborne }, h);
    covered += ground.ready ? travel(p, g, ground.terrain, forward, h) : travelStreet(p, g, ground.streets, h);
    if (!ground.ready) continue;
    // A wall met at a slant is run along, unless that has got it nowhere.
    let pushing = forward && !run.spin;
    if (pushing && !body.onWall && p.wedged < PROWL.wedged && wallAhead(ground.terrain, g, body.alt)) pushing = Math.abs(slantOf(ground.terrain, g.pos, g.heading, body.alt)) < PROWL.glance;
    stepInWorld(body, ground.terrain, g.pos, g.heading, true, { onward: forward && !run.spin, pushing, speed: run.v, press: c.leap && i === 0, held: c.held, haul: c.sprint }, h, p.beats, ground.lift);
    if (ground.cables && !body.airborne && !body.onWall && body.alt > 1) balance(p, g, ground.cables, c.turn, h);
    if (body.onWall) p.wedged = 0;
    for (; read < p.beats.length; read++) answer(p, g, p.beats[read]);
  }
  g.travel += covered;
  g.moving = Math.abs(covered) / (RULES.walk * R * Math.max(dt, 1e-6));
  g.speed01 = Math.min(1, Math.abs(run.v) / (RULES.walk * R));
  return p;
}

const wallAhead = (t: Terrain, g: GameState, alt: number) => {
  const d = 0.9 / R, p: Vec3 = [g.pos[0] + g.heading[0] * d, g.pos[1] + g.heading[1] * d, g.pos[2] + g.heading[2] * d];
  return wallAt(t, p, alt);
};

/** Before the heights are in: on the street plan, as the rounds go. */
function travelStreet(p: Prowl, g: GameState, streets: Blocked, dt: number): number {
  if (p.run.yaw) g.heading = tangent(g.pos, rotate(g.heading, g.pos, p.run.yaw * dt));
  const step = slideStep(g.pos, g.heading, (p.run.v * dt) / R, streets);
  g.pos = step.pos;
  g.heading = step.heading;
  return step.moved * R;
}

/** The right of a heading. */
export const rightOf = (pos: Vec3, heading: Vec3): Vec3 => cross(heading, pos);

/** What the rig needs to show it (lion.ts LionInput, all but the clock). */
export function poseOf(p: Prowl, g: GameState) {
  const { run, body } = p, up = body.climbing > 0.5 && body.onWall;
  let landed = 0;
  for (const b of p.beats) if (b.kind === 'land') landed = Math.max(landed, Math.min(1, b.speed / 16));
  return {
    pace: up ? body.vClimb : body.side ? run.v : g.moving * RULES.walk * R * Math.sign(run.v || 1),
    slip: run.slip,
    turn: -run.yaw,
    skid: run.skid,
    coil: body.coil >= 0 ? Math.min(1, 0.4 + body.coil / BODY.crouch) : 0,
    leap: leapPhase(body),
    power: leapPower(body),
    landed,
    roar: p.roared < ROAR.seconds ? p.roared : -1,
    held: p.breath,
  };
}
