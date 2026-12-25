/*
 * The whole of it (play.ts: people, machines, cars, the big one) let loose in
 * the real city with nobody sensible at the keys: one who hits everything, one
 * who greets everybody, one who stands there. Nobody is ever stuck, nothing is
 * ever nowhere, everyone who falls gets up, and it always calms down.
 */
import * as THREE from 'three';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { bridgeLegs } from '../bridge-legs';
import { createCables, type Cables } from '../cables';
import { fabricParts } from '../fabric';
import { createGame } from '../game';
import { TONES } from '../kit';
import { HUB, TOUR, buildWorld } from '../layout';
import { createLife } from '../life';
import { createLion } from '../lion';
import { joinTerrains } from '../loading';
import { marginParts } from '../margin';
import { NOTHING, createProwl, stepProwl, type Command, type Ground } from '../prowl';
import { QUIET, carries, type Shock } from '../roar';
import type { World } from '../scene';
import { buildTerrain, type Solid, type Span } from '../terrain';
import { layToys, liftAt, stepHydrants, stepToys, type Player } from '../toys';
import { R, onLoop, toStreet, type Vec3 } from '../world';
import { createPlay, type Extra } from './play';
import { send } from './foes';
import { angle, far, from as toward, onward } from './vec';

const dt = 1 / 40;
let solid: Solid, cables: Cables;
beforeAll(() => {
  const placed = [...buildWorld(), ...marginParts({ small: false }), ...fabricParts({ small: false })];
  solid = joinTerrains([buildTerrain(THREE, placed), buildTerrain(THREE, bridgeLegs())]);
  cables = createCables(THREE, placed);
}, 120_000);

const color = () => new THREE.Color('#aaaaaa');
function start(s: number, o: number) {
  const ramp = new THREE.Texture(), tones = Object.fromEntries(TONES.map((t) => [t, color()])) as World['tones'];
  const life = createLife(THREE, ramp, { small: true }), lion = createLion(THREE, ramp, { coat: color(), mane: color(), paper: color() });
  const nothing = () => {};
  const taken = { n: 0 };
  let play: ReturnType<typeof createPlay> | null = null;
  const spans: Span[] = [], roof: Span = { bottom: 0, top: 0 };
  const terrain = {
    count: solid.count,
    spansAt(d: Vec3, m = 0) {
      spans.length = 0;
      spans.push(...solid.spansAt(d, m));
      if ((roof.top = life.carAt(d, m))) spans.push(roof);
      play?.spansAt(d, m, spans);
      return cables.spansAt(d, spans);
    },
  };
  const toys = layToys(solid), trees: never[] = [];
  const world = { life, lion, ramp, tones, fx: { puff: nothing, ring: nothing, shed: nothing }, water: { splash: nothing }, terrain: solid, parts: { take: (_: unknown, away: boolean) => void (taken.n += away ? 1 : -1) }, play: () => ({ ground: toys, cables, trees }) } as unknown as World;
  const f = onLoop(s, o), g = createGame(f.dir, f.forward, 0), p = createProwl();
  const heard = new Map<string, number>();
  play = createPlay(THREE, world, terrain, (d) => d[0] * g.pos[0] + d[1] * g.pos[1] + d[2] * g.pos[2] > 0.99, { shake: nothing, stop: nothing, knock: nothing, rush: nothing, cue: (n) => void heard.set(n, (heard.get(n) ?? 0) + 1) }, { small: true, reduced: false });
  const ground: Ground = { terrain, ready: true, streets: () => false, cables, lift: (d, alt) => liftAt(toys, d, alt) };
  const player: Player = { dir: g.pos, alt: 0, v: [0, 0, 0], up: 0, landed: 0 }, shock: Shock = { ...QUIET }, look = new THREE.Vector3(), camera = new THREE.PerspectiveCamera();
  const rounds = { stops: TOUR.map((l) => onLoop(l.s, l.offset).dir), hub: onLoop(HUB.s, HUB.offset).dir };
  let time = 0;
  play.enter(g.pos, g.heading, true);
  return {
    play, g, p, life, heard, toys, taken,
    step(c: Command, x: Extra) {
      const cmd = { ...c };
      time += dt;
      play!.before(p, g, cmd, x, look.set(...g.heading), dt);
      stepProwl(p, g, cmd, 0.5, ground, rounds, dt, true);
      if (shock.age >= 0 && (shock.age += dt) > 2) shock.age = -1;
      if (p.roars) {
        const st = toStreet(g.pos);
        Object.assign(shock, { age: 0, s: st.s, o: st.offset, ...carries(p.power) });
      }
      play!.after(p, g, shock, time, dt);
      life.update(time, dt, g.pos, g.heading, Math.abs(p.run.v), shock);
      Object.assign(player, { dir: g.pos, alt: p.body.alt, up: p.body.vAlt, v: g.heading.map((k) => k * p.run.v) as Vec3, landed: p.beats.reduce((n, b) => (b.kind === 'land' ? b.speed : n), 0) });
      stepToys(toys, player, shock, terrain, () => true, [], dt);
      stepHydrants(toys, player, [], dt);
      play!.draw(dt, camera);
    },
  };
}
type World1 = ReturnType<typeof start>;
function sane({ play, g, p, toys }: World1) {
  expect(Number.isFinite(g.pos[0] + g.heading[0] + p.body.alt + p.run.v + p.run.slip + play.act.y + play.fight.daze)).toBe(true);
  expect(Math.hypot(...g.pos)).toBeCloseTo(1, 3);
  expect(p.body.alt).toBeGreaterThan(-0.01);
  expect(p.body.alt).toBeLessThan(115);
  for (const f of play.foes) if (f.on) expect(Number.isFinite(f.alt + f.dir[0] + f.v[0]) && f.alt > -1.5 && f.alt < 130, `${f.kind} ${f.state} ${f.alt}`).toBe(true);
  for (const f of play.folks()) if (f.on) expect(Number.isFinite(f.alt + f.dir[0] + f.toy.alt) && f.alt > -1.5, `${f.doing} ${f.alt}`).toBe(true);
  for (const t of toys.toys) expect(Number.isFinite(t.alt + t.dir[0] + t.q[0]) && t.alt > -3 && t.alt < 130, `${t.kind} ${t.alt}`).toBe(true);
}
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const none: Extra = { greet: false, swipe: false, dodge: false };
// play.ts puts people and machines down by Math.random: here the same game every time, or a run now and then has too quiet a one.
let chance = rng(1);
beforeAll(() => void vi.spyOn(Math, 'random').mockImplementation(() => chance()));
beforeEach(() => void (chance = rng(2026)));
afterAll(() => void vi.restoreAllMocks());

describe('all of it, let loose', () => {
  const starts: [number, number][] = [[62, 0], [120, 3], [300, -5], [420, 4], [560, 0], [700, -6]];
  it('a brawler: never stuck, never nowhere, and everybody gets up', () => {
    let fought = 0, bursts = 0, loosened = 0, big = 0;
    for (const [i, [s, o]] of starts.entries()) {
      const w = start(s, o), r = rng(31 + i * 97);
      let c: Command = { ...NOTHING }, held = 0, from = w.g.pos, floored = 0;
      const lying = new Map<unknown, number>();
      if (i % 2) w.play.heat.k = 4.4;
      for (let t = 0; t < 60; t += dt) {
        if (r() < 0.06) c = { ...NOTHING, forward: r() < 0.8 ? 1 : 0, turn: r() < 0.6 ? 0 : r() * 2 - 1, sprint: r() < 0.5, leap: r() < 0.35, held: r() < 0.4, roar: r() < 0.12 };
        else c = { ...c, leap: false, roar: false };
        // Half of them have some idea: they go for what is nearest and hit it when it is near.
        const foe = i % 3 ? w.play.foes.filter((f) => f.on && f.fuse < 0).sort((a, b) => far(a.dir, w.g.pos) - far(b.dir, w.g.pos))[0] : undefined, close = !!foe && far(foe.dir, w.g.pos) < 6;
        if (foe && far(foe.dir, w.g.pos) < 25) c = { ...c, forward: 1, turn: Math.max(-1, Math.min(1, 2 * angle(w.g.pos, w.g.heading, toward(w.g.pos, foe.dir, [0, 0, 0])))) };
        w.step(c, { greet: r() < 0.01, swipe: r() < (foe ? (close ? 0.15 : 0) : 0.12), dodge: r() < 0.02 });
        sane(w);
        const moved = Math.hypot(...w.g.pos.map((x, k) => x - from[k])) * R + Math.abs(w.p.body.vAlt) * dt;
        held = c.forward > 0 && moved < 0.01 && !w.p.body.onWall ? held + dt : 0;
        expect(held, `held at ${t} by ${w.play.fight.step}`).toBeLessThan(3.6);
        from = w.g.pos;
        floored = w.play.fight.step === 'floored' ? floored + dt : 0;
        expect(floored).toBeLessThan(3.2);
        for (const f of w.play.folks()) {
          const n = f.on && (f.doing === 'loose' || f.doing === 'lie' || f.doing === 'rise') ? (lying.get(f) ?? 0) + dt : 0;
          lying.set(f, n);
          expect(n, `somebody down: ${f.doing}`).toBeLessThan(14);
        }
        if (w.play.big.on) big++;
        loosened = Math.max(loosened, w.play.things.filter((x) => x.out).length);
      }
      fought += w.heard.get('whack') ?? 0;
      bursts += w.heard.get('bang') ?? 0;
      w.play.leave();
      expect(w.play.things.some((x) => x.out)).toBe(false);
      expect(w.taken.n).toBe(0); // every part of the city is back where it was
      expect(w.life.cars.every((x) => x.by === null)).toBe(true);
    }
    expect(fought).toBeGreaterThan(30);
    expect(bursts).toBeGreaterThan(15);
    expect(loosened).toBeGreaterThan(2); // at once; 3 to 8 in eleven different games
    expect(big).toBeGreaterThan(0);
  }, 240_000);

  it('a friend: greets, rides about, and is let go of again', () => {
    let met = 0, rode = 0;
    for (const [i, [s, o]] of starts.slice(0, 3).entries()) {
      const w = start(s, o), r = rng(5 + i);
      for (let t = 0; t < 30; t += dt) {
        w.step({ ...NOTHING, forward: t % 6 > 4 ? 1 : 0, turn: t % 12 > 10 ? 0.6 : 0, leap: r() < 0.004 }, { ...none, greet: Math.round(t / dt) % 90 === 20 });
        sane(w);
        if (w.play.rider()) rode++;
      }
      met += w.heard.get('purr') ?? 0;
    }
    expect(met).toBeGreaterThan(2);
    expect(rode).toBeGreaterThan(10);
  }, 120_000);

  it('somebody is near enough to greet at once, a machine comes within 30 s, and left alone it goes', () => {
    const w = start(62, 0);
    let person = Infinity, came = Infinity, near = Infinity, hits = 0;
    for (let t = 0; t < 60; t += dt) {
      w.step(NOTHING, none);
      sane(w);
      if (w.play.near()) person = Math.min(person, t);
      for (const f of w.play.foes) if (f.on) (came = Math.min(came, t)), Math.hypot(...f.dir.map((x, k) => x - w.g.pos[k])) * R < 9 && (near = Math.min(near, t));
      if (w.play.fight.events.includes('floored')) hits++;
    }
    expect(person).toBeLessThan(10);
    expect(came).toBeLessThan(30);
    expect(near).toBeLessThan(30);
    expect(hits).toBe(0);
    expect(w.play.heat.k).toBeLessThan(0.3);
  }, 60_000);

  it('a machine that is only nosy never costs him his passenger', () => {
    const w = start(62, 0);
    let rode = 0, bumped = false;
    for (let t = 0; t < 45 && rode < 12; t += dt) {
      w.g.idleFor = 0;
      const rider = w.play.rider(), nosy = w.play.foes[0];
      w.step(NOTHING, { ...none, greet: !rider && Math.round(t / dt) % 90 === 20 });
      if (!w.play.rider()) {
        expect(rider, `thrown off after ${rode} s`).toBeNull();
        continue;
      }
      if (!rode) send(nosy, onward(w.g.pos, w.g.heading.map((x) => x * 6) as Vec3, 1, [0, 0, 0]), 0, false);
      rode += dt;
      bumped ||= nosy.bumped && nosy.state === 'rest';
    }
    expect(rode).toBeGreaterThan(11);
    expect(bumped).toBe(true);
  }, 60_000);

  it('the roar he arrives with knocks nobody over; one that is asked for does', () => {
    for (const asked of [false, true]) {
      const w = start(62, 0);
      let fell = false;
      if (!asked) w.p.due = true;
      for (let t = 0; t < 3; t += dt) w.step({ ...NOTHING, roar: asked && t < 2 * dt }, none), (fell ||= w.play.folks().some((f) => f.on && f.doing === 'loose'));
      expect(w.p.roared).toBeLessThan(3);
      expect(fell).toBe(asked);
    }
  }, 60_000);

  it('keep winning and the big one comes, from nothing, in a couple of minutes; and it can be beaten', () => {
    for (const seed of [3, 11, 29]) {
      const w = start(62, 0), r = rng(seed);
      let came = Infinity, over = Infinity;
      for (let t = 0; t < 300 && over === Infinity; t += dt) {
        const targets = w.play.big.on ? [w.play.big] : w.play.foes.filter((f) => f.on && f.fuse < 0), at = targets.sort((a, b) => far(a.dir, w.g.pos) - far(b.dir, w.g.pos))[0];
        const d = at ? far(at.dir, w.g.pos) : 99, off = at ? angle(w.g.pos, w.g.heading, toward(w.g.pos, at.dir, [0, 0, 0])) : 0;
        // Someone who runs at the nearest, jumps now and then and clicks a few times a second.
        w.step({ ...NOTHING, forward: d > 2.5 || at === w.play.big ? 1 : 0, turn: Math.max(-1, Math.min(1, 2 * off)), sprint: d > 12, leap: r() < (at === w.play.big && d < 9 ? 0.05 : 0.01), held: r() < 0.5 }, { ...none, swipe: r() < (d < 7 ? 0.12 : 0.01), dodge: r() < 0.01 });
        sane(w);
        if (w.play.big.on) came = Math.min(came, t);
        else if (came < Infinity && w.play.heat.k < 0.5) over = t;
      }
      expect(came).toBeLessThan(180);
      expect(over).toBeLessThan(300);
    }
  }, 120_000);

  it('run away and it cools', () => {
    const w = start(62, 0);
    w.play.heat.k = 3.5;
    for (let t = 0; t < 30; t += dt) {
      for (const f of w.play.foes) f.on = false; // out of their sight
      w.step(NOTHING, none);
    }
    expect(w.play.heat.k).toBeLessThan(0.3);
  }, 60_000);
});
