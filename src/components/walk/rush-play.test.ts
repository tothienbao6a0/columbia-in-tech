/**
 * The letter run played through the real streets by two bots: is the clock a
 * game? The plain one does what anyone does at first: hold sprint, follow the
 * arrow, leap now and then. The practised one chains its pounces, cuts the
 * corners it can see past, lets its paws grip before it leaps, and whips round
 * when the next address is behind it. RUSH's clock was set by their times.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { wallAt } from './climb';
import { createGame } from './game';
import { HUB, TOUR, buildWorld } from './layout';
import { marginParts } from './margin';
import { signedAngle, tangent, turned } from './navigation';
import { NOTHING, createProwl, stepProwl, type Command, type Ground } from './prowl';
import { RUSH, alongWay, createRush, startRush, stepRush } from './rush';
import { OPENING, landingPose } from './stage';
import { buildTerrain } from './terrain';
import { R, onLoop, toStreet, type Vec3 } from './world';

const dt = 1 / 60;
const terrain = buildTerrain(THREE, [...buildWorld(), ...marginParts({ small: false })]);
const solid = (p: Vec3, h: number) => terrain.spansAt(p, 0.5).some((s) => s.bottom < h + 0.6 && s.top > h - 0.6);
/** The page keeps the same dice for a run's addresses; here they are seeded. */
const dice = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rounds = { letters: TOUR.map((l) => onLoop(l.s, l.offset).dir), hub: onLoop(HUB.s, HUB.offset).dir };
const start = landingPose(OPENING);

/** What a player goes by. */
type Look = {
  t: number;
  /** Speed ahead and to the side, m/s; and whether it is off the ground, and still going up. */
  v: number;
  slip: number;
  air: boolean;
  rising: boolean;
  /** Radians to the left of straight ahead that the way is, `d` metres along it; and whether it can be run to in a straight line. */
  aim: (d: number) => number;
  clear: (d: number) => boolean;
  /** Is it clear for `d` metres the way it is really going? */
  open: (d: number) => boolean;
};
type Bot = (now: Look) => Partial<Command>;

/** Can it be run in a straight line, `d` metres that way, with room for its shoulders? */
function unbroken(from: Vec3, way: Vec3, d: number) {
  for (let far = 1.5; far <= d; far += 0.75)
    for (const side of [-0.6, 0.6]) {
      const [x, y, z] = from, a = far / R, across = [y * way[2] - z * way[1], z * way[0] - x * way[2], x * way[1] - y * way[0]];
      const p = from.map((v, i) => v * Math.cos(a) + way[i] * Math.sin(a) + (across[i] * side) / R), l = Math.hypot(...p);
      if (wallAt(terrain, [p[0] / l, p[1] / l, p[2] / l], 0)) return false;
    }
  return true;
}

/** Play a whole run: which addresses were reached late (1 is the first), and the score. */
function play(bot: Bot, seed: number) {
  const g = createGame(start.pos, start.heading, 0), p = createProwl(), ground: Ground = { terrain, ready: true, streets: () => false };
  const r = startRush(createRush(dice(seed)), g.pos, g.heading, solid), late: number[] = [];
  let c: Partial<Command> = {}, held = false, way = alongWay(toStreet(g.pos), r.address!);
  for (let f = 0; r.state === 'on' && f < 240 / dt; f++) {
    if (f % 12 === 0) way = alongWay(toStreet(g.pos), r.address!); // five times a second, as the page's arrow does
    const spot = (d: number) => {
      const s = way.at(d);
      return onLoop(s.s, s.offset).dir;
    };
    // It looks and decides 15 times a second.
    if (f % 4 === 0)
      c = bot({
        t: f * dt,
        v: p.run.v,
        slip: p.run.slip,
        air: p.body.airborne,
        rising: p.body.vAlt > 0,
        aim: (d) => signedAngle(g.pos, g.heading, tangent(g.pos, spot(d))),
        clear: (d) => unbroken(g.pos, tangent(g.pos, spot(d)), d * 0.98),
        open: (d) => unbroken(g.pos, turned(g.pos, g.heading, -Math.atan2(p.run.slip, Math.max(1, p.run.v))), d),
      });
    stepProwl(p, g, { ...NOTHING, ...c, leap: !!c.held && !held }, r.flow, ground, rounds, dt);
    held = !!c.held;
    stepRush(r, { pos: g.pos, heading: g.heading, alt: p.body.alt, speed: Math.abs(p.run.v), beats: p.beats, roars: p.roars }, solid, dt);
    for (const b of r.beats) if (b.kind === 'deliver' && !b.inTime) late.push(r.reached);
  }
  return { late, reached: r.reached, time: r.time, letters: r.delivered };
}

const plain: Bot = ({ t, v, aim }) => {
  const a = aim(12 + 0.4 * v);
  return { forward: 1, sprint: true, turn: Math.abs(a) < 0.12 ? 0 : Math.sign(a), held: t % 1.3 < 0.12 };
};

const practised: Bot = ({ v, slip, air, rising, aim, clear, open }) => {
  // It heads for the furthest point of the way it can run straight to: that is the corner cut.
  let far = 7;
  for (const d of [10, 13, 17, 22, 28, 34, 44])
    if (clear(d)) far = d;
    else break;
  const a = aim(far);
  if (Math.abs(a) > 1.9 && !air) return { forward: -1, turn: Math.sign(a), sprint: true };
  // It leaps only once its paws have gripped and where the street runs on far enough to land in, and brakes into a turn it would not make.
  const room = Math.abs(a) < 0.2 && Math.abs(slip) < 2.5 && far >= v * 1.2 && open(v * 1.2);
  const tight = !air && Math.abs(a) > 0.45 && v > 11 && !open(4 + v * 0.35);
  return { forward: tight ? -1 : 1, sprint: true, turn: Math.max(-1, Math.min(1, a * 4)), held: air ? rising && open(v * 0.9) : room };
};

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;

describe('the letter run, played', () => {
  const runs = (bot: Bot) => SEEDS.map((s) => play(bot, s));

  it('is a game: holding sprint down the arrow misses some deadlines, playing it well just about none', () => {
    const p = runs(plain), q = runs(practised);
    // Late or not, everyone gets to the end, and nobody is late while learning.
    for (const r of [...p, ...q]) {
      expect(r.reached).toBe(RUSH.addresses);
      expect(Math.min(99, ...r.late)).toBeGreaterThan(4);
    }
    expect(p.filter((r) => r.late.length).length).toBeGreaterThanOrEqual(SEEDS.length - 1);
    expect(mean(p.map((r) => r.late.length))).toBeGreaterThan(1.5);
    expect(mean(p.map((r) => r.late.length))).toBeLessThan(5);
    expect(mean(q.map((r) => r.late.length))).toBeLessThan(0.7);
    expect(q.filter((r) => !r.late.length).length).toBeGreaterThanOrEqual(SEEDS.length / 2);
    // And skill is speed.
    expect(mean(q.map((r) => r.time))).toBeLessThan(0.9 * mean(p.map((r) => r.time)));
  }, 180_000);
});
