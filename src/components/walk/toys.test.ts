import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildWorld, isBlocked, placedProps } from './layout';
import { validateProp } from './kit';
import { LANDINGS } from './stage';
import { QUIET } from './roar';
import { buildTerrain, type Terrain } from './terrain';
import { overWater } from './ground';
import { ballGeometry } from './toys-view';
import { FLOAT, GEYSER, KINDS, axisOf, goHome, layToys, liftAt, newToy, reachDown, standing, stepHydrants, stepToys, waterAt, type Hydrant, type Kind, type Knock, type Player, type Playground, type Plop, type Toy } from './toys';
import { K, LOOP, R, loopGap, onLoop, toStreet, type Vec3 } from './world';

const open: Terrain = { count: 0, spansAt: () => [] };
const dt = 1 / 60;
const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const at = (s: number, o = 0, speed = 0, more: Partial<Player> = {}): Player => {
  const f = onLoop(s, o);
  return { dir: f.dir, alt: 0, v: f.forward.map((x) => x * speed) as Vec3, up: 0, landed: 0, ...more };
};
const one = (kind: Kind, s = 100): Toy => {
  const dir = onLoop(s, 0).dir, q = standing(dir, 0.3), alt = KINDS[kind].half[1];
  return newToy(kind, KINDS[kind], dir, alt, q, 0);
};

describe('the playthings laid out', () => {
  let p: Playground, terrain: Terrain;
  beforeAll(() => {
    terrain = buildTerrain(THREE, buildWorld());
    p = layToys(terrain);
  }, 60_000);
  it('stand on open ground, clear of the furniture, and few enough to draw', () => {
    for (const t of p.toys) expect(isBlocked(t.dir)).toBe(false);
    expect(p.toys.length).toBeGreaterThan(120);
    expect(p.toys.length).toBeLessThan(340);
    expect(p.hydrants.length).toBeGreaterThan(10);
    expect(p.hydrants.filter((h) => !h.ours).length).toBe(placedProps().filter((x) => x.pl.prop === 'hydrant').length);
  });
  it('stand clear of everything that is climbed or run into', () => {
    const inside = p.toys.filter((t) => terrain.spansAt(t.dir).some((s) => s.top > 0.5 && s.bottom < t.alt + 0.2));
    expect(inside.map((t) => ({ k: t.kind, ...toStreet(t.dir) }))).toEqual([]);
  });
  it('are in sight of wherever he lands, and never far anywhere on the loop', () => {
    for (const l of LANDINGS) {
      const ahead = [...p.toys.map((t) => toStreet(t.dir).s), ...p.hydrants.map((h) => h.s)].filter((s) => loopGap(s, l.s * K) > 6 && loopGap(s, l.s * K) < 50);
      expect({ l: l.name, some: ahead.length > 8 }).toEqual({ l: l.name, some: true });
      expect(p.hydrants.some((h) => loopGap(h.s, l.s * K) > 8 && loopGap(h.s, l.s * K) < 60)).toBe(true);
    }
    for (let s = 0; s < LOOP; s += 10) expect(Math.min(...p.toys.map((t) => Math.abs(loopGap(toStreet(t.dir).s, s))))).toBeLessThan(45);
  });
  it('rest on what is under them, and are made of sound parts', () => {
    for (const k of Object.keys(KINDS) as Kind[]) {
      const low = Math.min(...KINDS[k].parts.filter((x) => x.shape !== 'torus').map((x) => x.at[1]));
      expect(low).toBeCloseTo(-KINDS[k].half[1], 1);
      expect(validateProp({ name: k, parts: [0, 1, 2, 3].flatMap(() => KINDS[k].parts), footprint: [1, 1] })).toEqual([]);
    }
  });
});

describe('the beach ball', () => {
  it('is a ball all over, closed, facing out, in panels between two caps', () => {
    const tone = (r: number) => new THREE.Color(r, 0, 0), g = ballGeometry(THREE, 0.8, [tone(0.2), tone(0.5), tone(0.7)], tone(1));
    const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), seen = new Set<string>();
    let area = 0;
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i), b.fromBufferAttribute(p, i + 1), d.fromBufferAttribute(p, i + 2);
      for (const v of [a, b, d]) expect(v.length()).toBeCloseTo(0.8, 5);
      const face = b.clone().sub(a).cross(d.clone().sub(a));
      expect(face.dot(a)).toBeGreaterThan(0);
      area += face.length() / 2;
      const cap = c.getX(i) === 1;
      seen.add(c.getX(i).toFixed(1));
      if (cap) expect(Math.abs(a.y)).toBeGreaterThan(0.7);
      expect(new THREE.Vector3().fromBufferAttribute(n, i).dot(a)).toBeCloseTo(0.8, 5);
    }
    expect(area / (4 * Math.PI * 0.64)).toBeGreaterThan(0.95);
    expect([...seen].sort()).toEqual(['0.2', '0.5', '0.7', '1.0']);
  });
});

describe('a thing knocked flying', () => {
  const run = (t: Toy, terrain: Terrain, seconds: number, first: Player, shock = QUIET) => {
    const p: Playground = { toys: [t], hydrants: [] }, knocks: Knock[] = [];
    let high = 0, struck = 0;
    for (let i = 0; i < seconds / dt; i++) {
      stepToys(p, i < 3 ? first : at(400), shock, terrain, () => true, knocks, dt);
      struck += knocks.length;
      high = Math.max(high, t.alt);
      expect(t.alt).toBeGreaterThan(0);
    }
    return { high, struck };
  };
  for (const kind of Object.keys(KINDS) as Kind[])
    it(`${kind}: goes with him, comes down, and lies flat and still`, () => {
      const t = one(kind), f = onLoop(100, 0);
      const { high, struck } = run(t, open, 25, at(99.2, 0, 15));
      expect(struck).toBe(1); // once, not every frame
      expect(high).toBeGreaterThan(0.8);
      expect(dot([t.dir[0] - f.dir[0], t.dir[1] - f.dir[1], t.dir[2] - f.dir[2]], f.forward) * R).toBeGreaterThan(3);
      expect(t.awake).toBe(false);
      expect(t.alt).toBeCloseTo(reachDown(t, t.dir), 2);
      if (!KINDS[kind].round) expect(Math.max(...[0, 1, 2].map((i) => Math.abs(dot(axisOf(t.q, i), t.dir))))).toBeGreaterThan(0.99);
    });
  it('falls in the bay with a splash, once a drop, and floats there', () => {
    const t = one('ball'), dir = onLoop(320, 30).dir, plops: Plop[] = [];
    expect(overWater(dir)).toBe(true);
    Object.assign(t, { dir, alt: 7, q: standing(dir, 0), awake: true });
    let n = 0, hard = 0;
    for (let i = 0; i < 25 / dt; i++) {
      stepToys({ toys: [t], hydrants: [] }, at(100), QUIET, open, () => true, [], dt, plops);
      n += plops.length;
      for (const p of plops) hard = Math.max(hard, p.hard);
    }
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(6);
    expect(hard).toBeGreaterThan(0.5);
    expect(t).toMatchObject({ awake: false, afloat: true });
    expect(t.alt).toBeCloseTo(0.8 * (1 - FLOAT.sunk), 2);
    // On the street the same fall is no splash.
    const dry = one('ball');
    Object.assign(dry, { alt: 7, awake: true });
    for (let i = 0; i < 200; i++) stepToys({ toys: [dry], hydrants: [] }, at(400), QUIET, open, () => true, [], dt, plops), expect(plops).toEqual([]);
  });
  it('never goes through a wall', () => {
    const wall: Terrain = { count: 1, spansAt: (d, m = 0) => (Math.abs(toStreet(d).s - 106) < 0.5 + m ? [{ bottom: 0, top: 9 }] : []) };
    const t = one('ball');
    for (let i = 0; i < 600; i++) {
      stepToys({ toys: [t], hydrants: [] }, i < 3 ? at(99.2, 0, 20) : at(400), QUIET, wall, () => true, [], dt);
      expect(toStreet(t.dir).s).toBeLessThan(106);
    }
  });
  it('jumps when the street is shaken, by a landing or a roar, away from it', () => {
    const t = one('crate');
    stepToys({ toys: [t], hydrants: [] }, at(97, 0, 0, { landed: 25 }), QUIET, open, () => true, [], dt);
    expect(t.up).toBeGreaterThan(3);
    const u = one('crate'), shock = { ...QUIET, age: 0, s: 92, o: 0 };
    for (let i = 0; i < 30; i++) (shock.age += dt), stepToys({ toys: [u], hydrants: [] }, at(92), shock, open, () => true, [], dt);
    expect(toStreet(u.dir).s).toBeGreaterThan(100.3);
  });
  it('goes home only once nobody can see either place', () => {
    const t = one('box');
    const p = { toys: [t], hydrants: [] };
    let seen = true;
    const step = (n: number, lion: Player) => {
      for (let i = 0; i < n; i++) stepToys(p, lion, QUIET, open, () => seen, [], dt);
    };
    step(3, at(99.2, 0, 15));
    step(60 * 20, at(300));
    expect(t.dir).not.toEqual(t.home.dir);
    seen = false;
    step(60, at(toStreet(t.dir).s + 12)); // too near
    expect(t.dir).not.toEqual(t.home.dir);
    step(2, at(300));
    expect(t.dir).toEqual(t.home.dir);
    goHome(t);
    expect(t.awake).toBe(false);
  });
});

describe('a hydrant', () => {
  const f = onLoop(100, 7), p: Playground = { toys: [], hydrants: [{ dir: f.dir, s: 100, offset: 7, ours: true, t: -1 }] };
  it('bursts under a pounce or a sprint, not a stroll past, throws him up, and is whole again after', () => {
    const burst: Hydrant[] = [];
    stepHydrants(p, at(99.5, 7, 3), burst, dt);
    expect(burst).toHaveLength(0);
    stepHydrants(p, at(99.5, 7, 12), burst, dt);
    expect(burst).toHaveLength(1);
    for (let i = 0; i < 20; i++) stepHydrants(p, at(200), burst, dt);
    expect(liftAt(p, f.dir, 0)).toBe(GEYSER.throw);
    expect(liftAt(p, onLoop(103, 7).dir, 0)).toBe(0);
    for (let i = 0; i < 60 * 8; i++) stepHydrants(p, at(200), burst, dt);
    expect(p.hydrants[0].t).toBe(-1);
    expect(liftAt(p, f.dir, 0)).toBe(0);
  });
  it('stands a column of water that shoots up and sinks away', () => {
    expect(waterAt(-1)).toBe(0);
    expect(waterAt(0.4)).toBeGreaterThan(GEYSER.tall);
    expect(waterAt(3)).toBeCloseTo(GEYSER.tall, 5);
    expect(waterAt(GEYSER.lasts - 0.05)).toBeLessThan(0.5);
  });
});
