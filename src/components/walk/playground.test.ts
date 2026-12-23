/*
 * Two players let loose in the real city from many starts: one with no idea
 * (random keys), one looking for trouble (sprints at walls, dives off roofs,
 * backs into corners). Neither may ever fall through, hang still for good, or
 * be anywhere it cannot get down from.
 */
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { bridgeLegs } from './bridge-legs';
import { createCables, type Cables } from './cables';
import { createGame } from './game';
import { HUB, TOUR, buildWorld } from './layout';
import { fabricParts } from './fabric';
import { joinTerrains } from './loading';
import { marginParts } from './margin';
import { NOTHING, createProwl, stepProwl, type Command, type Ground } from './prowl';
import { QUIET } from './roar';
import { LANDINGS } from './stage';
import { buildTerrain, type Span, type Terrain } from './terrain';
import { layToys, liftAt, stepHydrants, stepToys, type Player, type Playground } from './toys';
import { K, LOOP, R, onLoop, type Vec3 } from './world';

const dt = 1 / 40;
let terrain: Terrain, cables: Cables;
beforeAll(() => {
  const placed = [...buildWorld(), ...marginParts({ small: false }), ...fabricParts({ small: false })], solid = joinTerrains([buildTerrain(THREE, placed), buildTerrain(THREE, bridgeLegs())]);
  cables = createCables(THREE, placed);
  terrain = { count: solid.count, spansAt: (d, m) => cables.spansAt(d, [...solid.spansAt(d, m)] as Span[]) };
}, 120_000);

const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
type Mind = (t: number, r: () => number, last: Command, wedged: boolean) => Command;
const clueless: Mind = (_t, r, last) => (r() > 0.06 ? { ...last, leap: false, roar: false } : { ...NOTHING, forward: r() < 0.8 ? 1 : r() < 0.5 ? -1 : 0, turn: r() < 0.5 ? 0 : r() * 2 - 1, sprint: r() < 0.5, leap: r() < 0.4, held: r() < 0.5, roar: r() < 0.1, roarHeld: r() < 0.1 });
const mean: Mind = (t, r, last) => {
  const run = t % 7;
  if (run < 4.5) return { ...NOTHING, forward: 1, sprint: true, turn: r() < 0.03 ? r() * 2 - 1 : last.turn * 0.95 }; // straight at it, and up it
  if (run < 6) return { ...NOTHING, forward: 1, sprint: true, leap: r() < 0.2, held: run < 5.2 };
  return { ...NOTHING, forward: -1, turn: r() < 0.5 ? 1 : -1, leap: r() < 0.1 };
};

function letLoose(mind: Mind, s: number, offset: number, seed: number, seconds: number) {
  const f = onLoop(s, offset), g = createGame(f.dir, f.forward, 0), p = createProwl(), r = rng(seed), toys: Playground = layed();
  g.idleFor = 0;
  const ground: Ground = { terrain, ready: true, streets: () => false, cables, lift: (d, alt) => liftAt(toys, d, alt) };
  const player: Player = { dir: g.pos, alt: 0, v: [0, 0, 0], up: 0, landed: 0 };
  let c: Command = { ...NOTHING }, still = 0, longest = 0, high = 0, far = 0, from = g.pos;
  const step = (cmd: Command) => {
    stepProwl(p, g, cmd, 0.5, ground, { stops: TOUR.map((l) => onLoop(l.s, l.offset).dir), hub: onLoop(HUB.s, HUB.offset).dir }, dt, true);
    Object.assign(player, { dir: g.pos, alt: p.body.alt, up: p.body.vAlt, v: g.heading.map((x) => x * p.run.v) as Vec3, landed: 0 });
    stepHydrants(toys, player, [], dt);
    stepToys(toys, player, QUIET, terrain, () => true, [], dt);
    expect(Number.isFinite(p.body.alt + g.pos[0] + p.run.v)).toBe(true);
    expect(p.body.alt).toBeGreaterThan(-0.01);
    expect(p.body.alt).toBeLessThan(110);
    // Standing, there is something under the paws.
    if (!p.body.airborne && !p.body.onWall && p.body.alt > 1) expect(terrain.spansAt(g.pos, 0.6).some((w) => w.bottom < p.body.alt + 0.1 && w.top > p.body.alt - 1.2)).toBe(true);
    high = Math.max(high, p.body.alt);
  };
  for (let t = 0; t < seconds; t += dt) {
    c = mind(t, r, c, false);
    step(c);
    const moved = Math.hypot(g.pos[0] - from[0], g.pos[1] - from[1], g.pos[2] - from[2]) * R + Math.abs(p.body.vAlt) * dt + (p.body.onWall ? 1 : 0);
    still = c.forward > 0 && moved < 0.01 ? still + dt : 0;
    longest = Math.max(longest, still);
    far += moved;
    from = g.pos;
  }
  // And from wherever that left him: down on the ground, by nothing cleverer than running and a leap.
  let down = 0;
  while ((p.body.alt > 1.2 || p.body.airborne) && down < 40) {
    step({ ...NOTHING, forward: 1, sprint: false, turn: Math.floor(down / 6) % 2 ? 0.5 * Math.sin(down) : 0, leap: Math.round(down / dt) % 60 === 0 });
    down += dt;
  }
  return { longest, high, far, down, alt: p.body.alt };
}
let laid: Playground | null = null;
const layed = (): Playground => {
  laid ??= layToys(terrain);
  return { toys: [], hydrants: laid.hydrants.map((h) => ({ ...h })) };
};

describe('let loose in the city', () => {
  const starts = [...LANDINGS.map((l) => [l.s * K, l.offset]), ...Array.from({ length: 11 }, (_, i) => [((i + 0.4) * LOOP) / 11, i % 2 ? 6 : -6])];
  for (const [name, mind] of [['a player with no idea', clueless], ['a player looking for trouble', mean]] as const)
    it(`${name} is never stuck, never falls through, and can always get down`, () => {
      let highest = 0;
      starts.forEach(([s, o], i) => {
        const r = letLoose(mind, s, o, 77 + i * 131, 35);
        expect({ i, stuck: r.longest > 2.5 }).toEqual({ i, stuck: false });
        expect({ i, moved: r.far > 60 }).toEqual({ i, moved: true });
        expect({ i, down: r.down < 40, alt: r.alt.toFixed(1) }).toMatchObject({ i, down: true });
        highest = Math.max(highest, r.high);
      });
      expect(highest).toBeGreaterThan(mind === mean ? 15 : 3);
    }, 120_000);
});
