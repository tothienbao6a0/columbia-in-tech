/*
 * The letter run, pure: the game a visitor gets when they take the lion. One
 * address at a time is lit; letters hang in the air along the way to it,
 * some at a run's height, some along the arc of a pounce, so catching them
 * shows the way and teaches the leap. Bring them in before the clock runs out
 * and the streak grows; late still delivers, but the streak starts again.
 * Everything done with style (chained pounces, vaults, walls, catches) builds
 * flow, and flow is speed: the better it is played, the faster it goes.
 */
import type { Beat } from './climb';
import { HUB, TOUR } from './layout';
import { signedAngle, tangent } from './navigation';
import { legLength, legPoint, routeBetween, type Street } from './network';
import { K, R, loopGap, onLoop, toStreet, wrap, type Vec3 } from './world';

export const RUSH = {
  /** Addresses in a run. */
  addresses: 15,
  /** How far off the next one is by the streets, metres: at least, at most. */
  near: 60,
  far: 150,
  /** How close counts as there, metres over the ground; and how high up still does. */
  reach: 6,
  high: 5,
  /**
   * The clock: the way there at this pace (m/s), seconds over, and seconds for each corner; at the first address, and
   * from the `hard`th on. Set by two bots (rush-play.test.ts): holding sprint down the arrow is enough for the first
   * few and not for the rest; chained pounces and cut corners make them all, just.
   */
  pace: [13, 25],
  spare: [7, 1.2],
  corner: 1.2,
  /** And seconds more when the way there starts behind it: it could not have known, and has all its speed to turn round. */
  about: 2.4,
  hard: 6,
  /** How close a letter is caught, metres, round the lion's chest (`tall` times closer above it, so the top of an arc takes a leap); and how far a roar calls them from. */
  catch: 2.4,
  tall: 1.7,
  chest: 1,
  call: 26,
  /** Metres between groups of letters, and from either end of the way. */
  group: 21,
  clear: 12,
} as const;

/** What each thing adds to flow (0..1), and how it drains, per second: running, and standing about. */
export const FLOW = {
  letter: 0.012,
  pounce: [0, 0.12, 0.2],
  vault: 0.09,
  crest: 0.1,
  kick: 0.12,
  wallrun: 0.1,
  bounce: 0.14,
  delivered: 0.12,
  late: 0.05,
  drain: 0.075,
  idle: 0.4,
  /** Below this speed it is standing about, m/s. */
  slow: 5,
} as const;

/** Heights of a group along the arc of a pounce, metres, and of one to run through. */
const ARC = [1.3, 2.5, 3.1, 2.5, 1.3] as const;
const LOW = [1, 1, 1] as const;
const APART = 2.6;

export type Letter = {
  at: Vec3;
  /** Height of its middle, metres. */
  h: number;
  /** Seconds since it was caught, or −1; called by a roar, seconds since. */
  caught: number;
  called: number;
};

export type RushBeat =
  | { kind: 'start' }
  /** `run` counts letters caught in quick succession, from 0. */
  | { kind: 'catch'; run: number }
  | { kind: 'deliver'; inTime: boolean; streak: number }
  | { kind: 'late' }
  | { kind: 'finish'; best: boolean };

export type Rush = {
  /** idle: waiting for someone to run; on: running; done: the result is up. */
  state: 'idle' | 'on' | 'done';
  address: Street | null;
  at: Vec3 | null;
  letters: Letter[];
  /** Seconds left on the clock and what it started from. */
  left: number;
  limit: number;
  /** Addresses reached, letters in the satchel, letters brought in, addresses in a row in time and the longest such row. */
  reached: number;
  carried: number;
  delivered: number;
  streak: number;
  longest: number;
  /** Seconds the run has taken, and since it ended. */
  time: number;
  since: number;
  flow: number;
  /** Letters caught in quick succession, and seconds since the last. */
  chain: number;
  chainFor: number;
  /** The best run there has been: most letters brought in, then least time. */
  best: Score | null;
  recent: Street[];
  rand: () => number;
  beats: RushBeat[];
};
export type Score = { letters: number; time: number };

export const createRush = (rand: () => number, best: Score | null = null): Rush => ({
  state: 'idle', address: null, at: null, letters: [], left: 0, limit: 1, reached: 0, carried: 0, delivered: 0, streak: 0, longest: 0,
  time: 0, since: 0, flow: 0, chain: 0, chainFor: 9, best, recent: [], rand, beats: [],
});

/** Is `a` a better run than `b`? */
export const better = (a: Score, b: Score | null) => !b || a.letters > b.letters || (a.letters === b.letters && a.time < b.time);

/** Where letters may be brought: the stops of the lion's own rounds, the Flatiron, and doors along the loop between. */
export const ADDRESSES: readonly Street[] = [
  HUB,
  ...TOUR,
  ...[66, 205, 262, 318, 452, 512].map((s) => ({ s: wrap(s * K), offset: 4 })),
];

const gap = (a: Street, b: Street) => Math.hypot(loopGap(a.s, b.s), a.offset - b.offset);

/** The spots `d` metres along the way from one place to another, down the middle of the street, and past its end the place itself (the streets' own route stops beside it). */
export function alongWay(from: Street, to: Street): { length: number; corners: number; at: (d: number) => Street } {
  const route = routeBetween(from, to);
  const lengths = route.legs.map(legLength), length = lengths.reduce((n, l) => n + l, 0);
  return {
    length,
    corners: route.legs.length - 1,
    at(d) {
      if (d >= length) return to;
      let left = Math.max(0, d);
      for (let i = 0; i < route.legs.length; i++) {
        if (left <= lengths[i] || i === route.legs.length - 1) return legPoint(route.legs[i], Math.min(left, lengths[i]), 0);
        left -= lengths[i];
      }
      return to;
    },
  };
}

/** How far ahead a way sets off, for a lion facing `heading`: 1 straight on, −1 straight behind. */
const aheadness = (way: { at: (d: number) => Street }, pos: Vec3, heading: Vec3) => {
  const first = way.at(14);
  return Math.cos(signedAngle(pos, heading, tangent(pos, onLoop(first.s, first.offset).dir)));
};

/** The next address: the right distance off, not somewhere just been, and rather on ahead than back the way it came. */
export function pickAddress(r: Rush, pos: Vec3, heading: Vec3): Street {
  const from = toStreet(pos);
  let pick = ADDRESSES[0], most = -Infinity;
  for (const a of ADDRESSES) {
    if (gap(a, from) < RUSH.reach * 2) continue;
    const way = alongWay(from, a), ahead = aheadness(way, pos, heading);
    const off = way.length < RUSH.near ? 3 * (RUSH.near - way.length) : Math.max(0, way.length - RUSH.far);
    const seen = r.recent.findIndex((b) => gap(a, b) < 1);
    // The first two are down the street it is already on: learn to leap before learning to corner.
    const corner = r.reached < 2 && Math.abs(a.offset) > 10 ? 6 : 0;
    const score = ahead * 2 + r.rand() * 1.6 - off * 0.06 - (seen < 0 ? 0 : 8 - seen) - corner;
    if (score > most) (most = score), (pick = a);
  }
  return pick;
}

/** Letters along the way to an address, in groups: a pounce's arc, then a few to run through. None inside anything (`solid`). */
export function layLetters(from: Street, to: Street, solid: (p: Vec3, h: number) => boolean): Letter[] {
  const way = alongWay(from, to), out: Letter[] = [];
  let k = 0;
  for (let d = RUSH.clear; d < way.length - RUSH.clear; d += RUSH.group, k++) {
    const heights = k % 2 ? LOW : ARC;
    heights.forEach((h, i) => {
      const st = way.at(d + i * APART), at = onLoop(st.s, st.offset).dir;
      if (!solid(at, h)) out.push({ at, h, caught: -1, called: -1 });
    });
  }
  return out;
}

/** Seconds to make a way in, with `reached` addresses behind you. */
export function allowed(way: { length: number; corners: number }, reached: number, behind = false): number {
  const t = Math.min(1, reached / RUSH.hard);
  return way.length / (RUSH.pace[0] + (RUSH.pace[1] - RUSH.pace[0]) * t) + RUSH.spare[0] + (RUSH.spare[1] - RUSH.spare[0]) * t + RUSH.corner * way.corners + (behind ? RUSH.about : 0);
}

function setOut(r: Rush, pos: Vec3, heading: Vec3, solid: (p: Vec3, h: number) => boolean) {
  const to = pickAddress(r, pos, heading), from = toStreet(pos);
  r.address = to;
  r.at = onLoop(to.s, to.offset).dir;
  r.recent = [to, ...r.recent].slice(0, 6);
  r.letters = [...r.letters.filter((l) => l.caught >= 0), ...layLetters(from, to, solid)];
  const way = alongWay(from, to);
  r.limit = r.left = allowed(way, r.reached, aheadness(way, pos, heading) < -0.2);
}

/** Start a run from where the lion is. */
export function startRush(r: Rush, pos: Vec3, heading: Vec3, solid: (p: Vec3, h: number) => boolean): Rush {
  Object.assign(r, { state: 'on', letters: [], reached: 0, carried: 0, delivered: 0, streak: 0, longest: 0, time: 0, since: 0, chain: 0, chainFor: 9, recent: [] });
  setOut(r, pos, heading, solid);
  r.beats.push({ kind: 'start' });
  return r;
}

/** Put the run away (the visitor left, or let the lion go). */
export function endRush(r: Rush): Rush {
  Object.assign(r, { state: 'idle', address: null, at: null, letters: [], flow: 0 });
  return r;
}

const build = (r: Rush, by: number) => (r.flow = Math.min(1, r.flow + by));

/** What the lion's own moves are worth. */
export function creditBeats(r: Rush, beats: readonly Beat[]) {
  for (const b of beats) {
    if (b.kind === 'pounce') build(r, FLOW.pounce[b.chain - 1]);
    else if (b.kind === 'vault') build(r, FLOW.vault);
    else if (b.kind === 'crest') build(r, FLOW.crest);
    else if (b.kind === 'kick') build(r, FLOW.kick);
    else if (b.kind === 'wallrun') build(r, FLOW.wallrun);
    else if (b.kind === 'bounce') build(r, FLOW.bounce);
  }
}

export type Mover = { pos: Vec3; heading: Vec3; alt: number; speed: number; beats: readonly Beat[]; roars: boolean };

/** One frame of the run; what happened is left in `r.beats`. */
export function stepRush(r: Rush, lion: Mover, solid: (p: Vec3, h: number) => boolean, dt: number): Rush {
  r.beats.length = 0;
  creditBeats(r, lion.beats);
  r.flow = Math.max(0, r.flow - (lion.speed < FLOW.slow ? FLOW.idle : FLOW.drain) * dt);
  r.chainFor += dt;
  if (r.state === 'done') r.since += dt;

  // Letters caught, by the lion's chest or by its voice.
  for (const l of r.letters) {
    if (l.caught >= 0) {
      l.caught += dt;
      continue;
    }
    const over = Math.acos(Math.min(1, l.at[0] * lion.pos[0] + l.at[1] * lion.pos[1] + l.at[2] * lion.pos[2])) * R;
    if (lion.roars && over < RUSH.call) l.called = 0;
    if (l.called >= 0) l.called += dt;
    // One called comes the faster the longer it has been coming, so it always gets there.
    const arrives = l.called >= 0 && l.called > 0.25 + over * 0.018;
    if (arrives || Math.hypot(over, (lion.alt + RUSH.chest - l.h) * RUSH.tall) < RUSH.catch) {
      l.caught = 0;
      r.chain = r.chainFor < 1.1 ? r.chain + 1 : 0;
      r.chainFor = 0;
      r.carried++;
      build(r, FLOW.letter);
      r.beats.push({ kind: 'catch', run: r.chain });
    }
  }
  if (r.letters.some((l) => l.caught > 0.6)) r.letters = r.letters.filter((l) => l.caught <= 0.6);
  if (r.state !== 'on' || !r.at) return r;

  r.time += dt;
  const was = r.left;
  r.left = Math.max(0, r.left - dt);
  if (was > 0 && r.left === 0) {
    r.streak = 0;
    r.beats.push({ kind: 'late' });
  }
  const off = Math.acos(Math.min(1, r.at[0] * lion.pos[0] + r.at[1] * lion.pos[1] + r.at[2] * lion.pos[2])) * R;
  if (off < RUSH.reach && lion.alt < RUSH.high) {
    const inTime = r.left > 0;
    r.delivered += r.carried;
    r.carried = 0;
    r.reached++;
    r.streak = inTime ? r.streak + 1 : 0;
    r.longest = Math.max(r.longest, r.streak);
    build(r, inTime ? FLOW.delivered : FLOW.late);
    r.beats.push({ kind: 'deliver', inTime, streak: r.streak });
    if (r.reached >= RUSH.addresses) {
      const score = { letters: r.delivered, time: r.time }, best = better(score, r.best);
      if (best) r.best = score;
      Object.assign(r, { state: 'done', since: 0, address: null, at: null });
      r.letters = r.letters.filter((l) => l.caught >= 0);
      r.beats.push({ kind: 'finish', best });
    } else setOut(r, lion.pos, lion.heading, solid);
  }
  return r;
}

/** m:ss */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** A saved best run, or null for anything that is not one. */
export function readBest(text: string | null): Score | null {
  try {
    const v = JSON.parse(text ?? 'null') as Partial<Score> | null;
    return v && Number.isFinite(v.letters) && Number.isFinite(v.time) && v.letters! >= 0 && v.time! > 0 ? { letters: v.letters!, time: v.time! } : null;
  } catch {
    return null;
  }
}

