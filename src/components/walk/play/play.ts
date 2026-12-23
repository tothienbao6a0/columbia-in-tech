/*
 * Everything that only happens while somebody plays, put together: the crowd,
 * the machines, what he does to both. It comes with the first dive (Walk.tsx
 * imports it then) and none of it is there, or drawn, on the page.
 *
 * Every frame: `before` reads the keys and takes him over while a move or a
 * greeting has him; he moves (prowl.ts); `after` works out what came of it.
 * All the arithmetic is in the pure modules; here it is only joined up and
 * given its noise.
 */
import type * as THREE_NS from 'three';
import type { GameState } from '../game';
import { createAct } from '../lion-motion';
import type { Command, Prowl } from '../prowl';
import type { World } from '../scene';
import type { Cue } from '../sound-mix';
import { QUIET, type Shock } from '../roar';
import type { Span, Terrain } from '../terrain';
import { placedProps } from '../layout';
import { passed } from '../roar';
import { bigSplash } from '../water';
import { hit, moving, tumble, type Playground, type Plop, type Toy } from '../toys';
import { overWater } from '../ground';
import { R, onLoop, toStreet, type Vec3 } from '../world';
import { DANCES, still, strike, type Step } from './acts';
import { GREETS, bowlOver, bring, clearAt, dismount, greet, greetable, stepCrowd, type CrowdEvent, type Folk, type Him } from './crowd';
import { createCrowdView } from './crowd-view';
import { throwFoe, blast, bowl, clearFor, createFoes, send, soak, stagger, crowdOut, stepFoes, strikeFoes, threat, type Foe, type FoeEvent, type FoeKind, type Prey } from './foes';
import { createFoesView } from './foes-view';
import { createFight, down, hurt, landed, reaches, stepFight, FIGHT, type Asked, type Blow, type Mark } from './fight';
import { batter, createHauler, haulerThreat, sendHauler, stepHauler, strikeHauler, topOf, type HaulerEvent } from './hauler';
import { createHaulerView } from './hauler-view';
import { HEAT, createHeat, stepHeat, stir, turns } from './heat';
import { besides, chain, createThings, knock, settle, shove, spanOf, LOOSE, type Thing } from './loose';
import { createLooseView } from './loose-view';
import { createSparks } from './sparks';
import { add, angle, cross, dot, far, from, len, onward, put, scale, stood, turn, unit } from './vec';

type Three = typeof THREE_NS;
/** What the player asks for beyond running and leaping, this frame. */
export type Extra = { greet: boolean; swipe: boolean; dodge: boolean };
/** How it is felt: the camera's and the sound's, which are Walk.tsx's. */
export type Feel = {
  shake(k: number): void;
  /** Hold the beat, seconds. */
  stop(seconds: number): void;
  knock(arm: number, down: number): void;
  rush(k: number): void;
  cue(name: Cue, k?: number, at?: Vec3): void;
};

export function createPlay(THREE: Three, world: World, terrain: Terrain, seen: (d: Vec3) => boolean, feel: Feel, { small: phone, reduced }: { small: boolean; reduced: boolean }) {
  const { life, lion, fx } = world;
  const group = new THREE.Group();
  group.name = 'play';
  const crowd = createCrowdView(THREE, life, lion.back, phone), sparks = createSparks(THREE, world.ramp, world.tones);
  const foes = createFoes(), foesView = createFoesView(THREE, world.ramp, world.tones, foes), fight = createFight(), heat = createHeat();
  const things = createThings(placedProps(), life.cars), looseView = createLooseView(THREE, world.ramp, world.tones, things);
  const big = createHauler(), bigView = createHaulerView(THREE, world.ramp, world.tones, big), bigSaid: HaulerEvent[] = [];
  let bigMoving = false;
  group.add(crowd.group, foesView.group, looseView.group, bigView.group, sparks.group);
  const act = createAct();
  const him: Him = { dir: [0, 0, 1], alt: 0, heading: [1, 0, 0], speed: 0, here: false };
  const crowdSaid: CrowdEvent[] = [], plops: Plop[] = [];
  let folks: Folk[] = [], rider: Folk | null = null, meeting: Folk | null = null, met = 0, turnUp = 0, clock = 0, playing = false;
  const at = new THREE.Vector3(), up = new THREE.Vector3(), v = new THREE.Vector3(), zero = new THREE.Vector3();
  const marks: Mark[] = [], blows: Blow[] = [], said: FoeEvent[] = [], bodies: Toy[] = foes.map((f) => f.toy);
  const asked: Asked = { swipe: false, dodge: false, ahead: 0, left: 0, view: [1, 0, 0] }, prey: Prey = { dir: him.dir, alt: 0, v: [0, 0, 0], open: true, wet: false };
  const count: Record<FoeKind, number> = { scout: 0, flyer: 0, heavy: 0 };
  let tense = 0, ground: Playground | null = null, lastRoar = false, siren = 0;
  const spot: Vec3 = [0, 0, 0], way: Vec3 = [0, 0, 0];
  let step = 0;
  // The roar he lands with is for whoever is watching: those who came to say hello stand through it.
  let touched = false, hello = false, age = -1;
  const parcelMark: Mark = { dir: [0, 0, 1], alt: 0, wide: 0.5, tall: 0.6, worth: 4, on: false };
  const limp = (t: Toy) => tumble(t, terrain, step, plops);
  const place = (dir: Vec3, alt: number, out = at) => out.set(dir[0], dir[1], dir[2]).multiplyScalar(R + alt);

  const push: Vec3 = [0, 0, 0], w = new THREE.Vector3();
  /** A blow lands on something at (dir, alt): the star, the sparks and the beat it holds. */
  function smack(dir: Vec3, alt: number, k: number, hot = false) {
    place(dir, alt).lerp(w.set(...him.dir).multiplyScalar(R + him.alt + 0.9), 0.3);
    sparks.star(at, 0.8 + 0.9 * k, hot);
    v.copy(at).sub(w).normalize().multiplyScalar(9 + 8 * k);
    sparks.shards(at, v, 7 + Math.round(10 * k), 0.7 + 0.5 * k);
  }
  /** Something bursts: bits everywhere, and whoever is round it feels it. */
  function burst(f: Foe, k: number) {
    place(f.dir, f.alt);
    up.set(...f.dir);
    sparks.star(at, 2.2 + 2 * k);
    sparks.shards(at, up.clone().multiplyScalar(6), 24, 1.5);
    const col = world.tones, away = v.set(...f.toy.v).multiplyScalar(0.35);
    for (let i = 0; i < 4 + 4 * k; i++) sparks.bit(i % 2 ? 'lump' : 'plate', at, up, away, i % 3 === 0 ? col.columbia : i % 3 === 1 ? col.cream : col.slate, 1 + 0.7 * k);
    if (f.kind === 'flyer') sparks.bit('parcel', at, up, away, col.bark, 1);
    fx.puff(at, up, zero, 10, 1.6 + k, 3);
    fx.ring(place(f.dir, 0.05), up, 13 + 8 * k, 0.4);
    feel.cue('bang', k, f.dir);
    feel.shake(0.7 + 0.6 * k);
    feel.stop(0.07);
    blast(foes, f.dir, 3.4 + 1.5 * k, 1, said);
    stir(heat, HEAT.burst);
  }
  function hear() {
    for (let i = 0; i < said.length; i++) {
      const { kind, foe: f, k } = said[i];
      if (kind === 'whack') feel.cue('whack', k, f.dir), smack(f.dir, f.alt, k), feel.stop(f.hp <= 0 ? 0.12 : 0.04 + 0.05 * k), feel.shake(0.3 + 0.5 * k), stir(heat, HEAT.hit);
      else if (kind === 'clang') feel.cue('clang', 0, f.dir), smack(f.dir, f.alt, 0.3, true), feel.stop(0.05), feel.shake(0.25);
      else if (kind === 'warn' || kind === 'beep' || kind === 'bye') feel.cue(kind === 'warn' ? 'warn' : 'beep', kind === 'bye' ? 0 : 1, f.dir);
      else if (kind === 'charge') feel.cue('whoosh', 1, f.dir), fx.puff(place(f.dir, Math.max(0.1, f.alt - f.tall)), up.set(...f.dir), v.set(...f.face).multiplyScalar(-4), 5, 1);
      else if (kind === 'stomp') feel.cue('slam', 0.4, f.dir), feel.shake(0.6), fx.ring(place(f.dir, 0.06), up.set(...f.dir), 15, 0.4), fx.puff(at, up, zero, 14, 1.4, 5);
      else if (kind === 'splash') feel.cue('splash', 0.8, f.dir), world.water.splash(place(f.dir, 0), bigSplash(0.7), zero, 1.2);
      else if (kind === 'burst') burst(f, k);
    }
    said.length = 0;
  }
  const bite = (f: Foe, k: number) => {
    if (!f.hunting && (rider || meeting)) return false; // a nosy one never spoils a ride or a hello
    if (!last || !hurt(fight, last.p, last.g, f.dir, k)) return false;
    feel.cue('whack', 1);
    smack(him.dir, him.alt + 1, 0.8, true);
    feel.stop(0.08);
    feel.shake(0.9);
    feel.knock(-2.6, 0);
    if (rider) dismount(rider, him), (rider = null);
    return true;
  };
  const bitten = (by: Vec3, k: number) => {
    if (!last || !hurt(fight, last.p, last.g, by, k)) return false;
    feel.cue('whack', 1);
    smack(him.dir, him.alt + 1, 1, true);
    feel.stop(0.1);
    feel.shake(1.2);
    feel.knock(-3, 0);
    if (rider) dismount(rider, him), (rider = null);
    return true;
  };
  function heave() {
    for (const { kind, at: dir, alt } of bigSaid) {
      up.set(...dir);
      if (kind === 'warn') feel.cue('warn', 1, dir);
      else if (kind === 'sweep') feel.cue('whoosh', 1, dir), sparks.sweep(place(dir, 1), up, v.set(...big.face), 6.2, -1.9, 5.4, true), feel.shake(0.3);
      else if (kind === 'lob') feel.cue('pounce', 1, dir), fx.puff(place(dir, alt), up, zero, 5, 1.2);
      else if (kind === 'land') feel.cue('slam', 0.4, dir), fx.ring(place(dir, 0.06), up, 14, 0.35), fx.puff(at, up, zero, 9, 1.3, 3), sparks.star(place(dir, 0.6), 1.6), feel.shake(0.4);
      else if (kind === 'clang') feel.cue('clang', 0, dir), smack(dir, alt, 0.35, true), feel.stop(0.04), feel.shake(0.25);
      else if (kind === 'bat') feel.cue('whack', 1, dir), smack(dir, alt, 1), feel.stop(0.1), feel.shake(0.7);
      else {
        // A drum goes, or all of it.
        const end = kind === 'end';
        place(dir, alt);
        sparks.star(at, end ? 7 : 4.2);
        sparks.shards(at, v.copy(up).multiplyScalar(8), end ? 60 : 34, 2);
        for (let i = 0; i < (end ? 14 : 9); i++) sparks.bit(i % 3 ? 'plate' : 'lump', at, up, v.set(...him.heading).multiplyScalar(i % 2 ? 5 : -4), world.tones[(['columbia', 'cream', 'iron', 'red'] as const)[i % 4]], end ? 2.6 : 2);
        for (let i = 0; i < 9; i++) sparks.bit('parcel', at, up, zero, world.tones[i % 2 ? 'bark' : 'cream'], 1);
        fx.puff(at, up, zero, 22, 2.6, 6);
        for (const wait of [0, 0.1]) fx.ring(place(dir, 0.06), up, end ? 40 : 24, 0.6, wait);
        feel.cue('bang', 1, dir);
        feel.stop(end ? 0.16 : 0.12);
        feel.shake(end ? 2 : 1.4);
        feel.rush(0.8);
        blast(foes, dir, end ? 30 : 6, end ? 9 : 1, said);
        if (end) Object.assign(heat, { k: 0, since: 0, next: 24, played: 0, big: false }); // and that is that: the street is his
      }
    }
    bigSaid.length = 0;
  }
  let last: { p: Prowl; g: GameState } | null = null;
  /** Somewhere out of sight for one of them to come from. */
  function dispatch(kind: FoeKind) {
    const f = foes.find((x) => x.kind === kind && !x.on);
    if (!f) return;
    for (let i = 0; i < 8; i++) {
      put(way, him.heading);
      turn(way, him.dir, Math.random() * Math.PI * 2);
      onward(him.dir, way, 17 + 9 * Math.random(), spot);
      if ((kind !== 'flyer' && !clearFor(terrain, spot)) || (i < 6 && seen(spot))) continue;
      send(f, spot, kind === 'flyer' ? 13 : 0, heat.k >= 0.3);
      if (kind === 'heavy') feel.cue('siren', 1, spot);
      return;
    }
    heat.next = 0.3;
  }
  /* ── The street itself ── */
  const lane = { dir: [0, 0, 1] as Vec3, face: [1, 0, 0] as Vec3, alt: 0 }, matrices = life.cars.map(() => new THREE.Matrix4()), drop = new THREE.Matrix4();
  const spans: Span[] = Array.from({ length: 6 }, () => ({ bottom: 0, top: 0, soft: false }));
  const loose: Toy[] = [];
  let held: Toy | null = null, riding = -1, crouch = 0, wail = 0, rumble = 0;
  const under: Vec3 = [0, 0, 0], was: Vec3 = [0, 0, 0];
  /** Where a driving car is this frame. */
  function laneOf(i: number) {
    const c = life.cars[i], f = onLoop(c.s, c.o);
    put(lane.dir, f.dir);
    for (let k = 0; k < 3; k++) lane.face[k] = f.forward[k] * Math.cos(c.heading) + f.right[k] * Math.sin(c.heading);
    lane.alt = c.size.H / 2;
    return lane;
  }
  /** Out of the city's own meshes and into the air. */
  function loosen(t: Thing, along: Vec3, lift: number, k: number, noise = true) {
    if (!t.out) {
      if (loose.length >= LOOSE.most) return false;
      if (t.car >= 0) life.honk(t.car);
      else for (const p of t.parts) world.parts.take(p, true), world.terrain.take(p, true);
      loose.push(t.toy);
      if (ground && !ground.toys.includes(t.toy)) ground.toys.push(t.toy);
    }
    knock(t, along, lift, k);
    stir(heat, t.big ? HEAT.car * k : HEAT.thing);
    if (noise) {
      feel.cue(t.big ? 'whack' : 'clatter', 1, t.dir);
      if (t.big) feel.cue('clang', 0, t.dir);
      if (t.kind === 'trashCan' || t.kind === 'halalCart' || t.kind === 'newsBox' || t.kind === 'planter') for (let i = 0; i < 5; i++) sparks.bit(i % 2 ? 'cup' : 'plate', place(t.dir, t.alt + 0.5), up.set(...t.dir), zero, world.tones[(['cream', 'red', 'leaf', 'columbia', 'limestone'] as const)[i]], 0.6);
    }
    return true;
  }
  /** And back where it stood. */
  function restore(t: Thing) {
    t.out = false;
    t.alarm = t.dent = 0;
    t.back = -1;
    if (t.car >= 0) life.cars[t.car].by = null;
    else for (const p of t.parts) world.parts.take(p, false), world.terrain.take(p, false);
    const i = loose.indexOf(t.toy), j = ground?.toys.indexOf(t.toy) ?? -1;
    if (i >= 0) loose.splice(i, 1);
    if (j >= 0) ground!.toys.splice(j, 1);
  }
  const topple = (t: Thing, by: Toy, speed: number) => {
    shove(by.dir, t.dir, by.v, t.big && by.make.half[0] < 1 ? 0.3 : 0.75, push);
    if (loosen(t, push, Math.min(7, 2 + speed * 0.2), Math.min(1, speed / 18))) scale(by.v, 0.6), smack(t.dir, t.alt, 0.4), feel.shake(0.4);
  };
  /** One frame of all that is loose, after toys.ts has moved it. */
  function street(p: Prowl, g: GameState, shock: Shock, dt: number) {
    let loud = 0;
    for (const t of things) {
      if (t.car >= 0 && !t.out) {
        const l = laneOf(t.car);
        put(t.toy.dir, l.dir);
        t.toy.alt = t.alt = l.alt;
        stood(l.dir, l.face, t.toy.q);
        t.alarm = Math.max(0, t.alarm - dt);
      } else if (settle(t, t.car >= 0 ? laneOf(t.car) : null, dt)) restore(t);
      else if (t.out && t.car < 0 && t.toy !== held && !t.toy.awake && t.toy.still === 0) restore(t); // toys.ts has sent it home
      if (t.out && t.car >= 0) {
        looseView.pose(t, matrices[t.car]).multiply(drop.makeTranslation(0, -t.toy.make.half[1], 0));
        life.cars[t.car].by = matrices[t.car];
      }
      if (t.alarm > 0) loud++;
      // His voice: alarms go off up the street, and what is near jumps.
      if (shock.age >= 0 && shock.k > 0.5 && dot(t.toy.dir, g.pos) > 0.97) {
        const d = far(t.toy.dir, g.pos), at = passed(shock.age, d, shock.reach);
        if (at > 0 && at - dt <= 0) {
          if (t.big) t.alarm = Math.max(t.alarm, 3 + 3 * (1 - d / shock.reach));
          if (d < 9 && !t.out) shove(g.pos, t.dir, him.heading, 0, push), scale(push, t.big ? 0.8 : 2), loosen(t, push, t.big ? 5 : 6, 0.4, false);
        }
      }
    }
    if (loud && (wail -= dt) <= 0) (wail = 1.25), feel.cue('alarm', 0, things.find((t) => t.alarm > 0)?.dir);
    if (ground) chain(things, ground.toys, topple);
    chain(things, bodies, topple);
    // At a gallop, what is small enough goes with him; and people dive clear of what he has sent flying.
    if (Math.abs(p.run.v) > 8 && !p.body.onWall) for (const t of things) if (!t.big && !t.out && dot(t.dir, g.pos) > 0.9998 && besides(t, g.pos) < 1.5 && p.body.alt < t.tall * 2) shove(g.pos, t.dir, him.heading, p.run.v * 0.9, push), loosen(t, push, 5, 0.6), feel.shake(0.3), feel.stop(0.03);
    if (ground && touched) for (const t of ground.toys) {
      if (!t.awake || t.hot <= 0 || len(t.v) < 7) continue;
      for (const f of folks) if (f.on && dot(f.dir, t.dir) > 0.9998 && far(f.dir, t.dir) < Math.max(t.make.half[0], t.make.half[2]) + 0.5 && t.alt < 2.2) bowlOver(f, scale(put(push, t.v), 0.5), 5, crowdSaid);
    }
  }
  /** On a moving roof he goes where it goes. */
  function carry(p: Prowl, g: GameState, dt: number) {
    const i = p.body.airborne || p.body.onWall || p.body.alt < 0.8 ? -1 : life.carUnder(g.pos, 0.35);
    if (i >= 0 && Math.abs(p.body.alt - life.cars[i].size.H) < 0.5) {
      const l = laneOf(i);
      if (riding === i) {
        from(was, l.dir, push);
        if (len(push) < 2) {
          g.pos = [...onward(g.pos, push, 1, spot)];
          const a = angle(l.dir, under, l.face);
          put(way, g.heading);
          g.heading = [...unit(turn(way, g.pos, a))];
        }
      } else feel.cue('land', 0.3);
      riding = i;
      g.idleFor = 0;
      put(was, l.dir);
      put(under, l.face);
    } else riding = -1;
    life.aboard(riding >= 0);
    crouch += ((riding >= 0 ? 1 : 0) - crouch) * (1 - Math.exp(-7 * dt));
  }
  /** What stands nearest his nose, big or small, for his jaws or his shoulder. */
  function reachable(g: GameState): Thing | null {
    let best: Thing | null = null, least = 1.7;
    onward(g.pos, g.heading, 1.1, spot);
    for (const t of things) {
      if (dot(t.toy.dir, g.pos) < 0.9985 || (t.car >= 0 && life.cars[t.car].size.L > 7)) continue;
      const d = besides(t, spot);
      if (d < least) (least = d), (best = t);
    }
    return best;
  }
  const small = (t: Toy) => Math.max(t.make.half[0], t.make.half[2]) < 0.9;

  /** Everybody else his paw might find: what stands loose, and people, who only ever get a fright. */
  function sweepUp(b: Blow) {
    let n = 0;
    if (ground) for (const t of ground.toys) {
      if (t.make.solid || t === held || !reaches(b, t.dir, t.alt, t.make.half[0], t.make.half[1])) continue;
      from(b.dir, t.dir, push);
      const l = len(push) || 1;
      scale(push, (6 + b.push) / l);
      add(push, b.face, 7);
      hit(t, push, 4 + Math.max(0, b.lift) * 0.7, 0.8);
      t.hot = 1.2;
      t.spared = 0.35;
      if (n++ < 2) smack(t.dir, t.alt, 0.25);
    }
    if (n) feel.cue('clatter', 0.8), feel.stop(0.03), stir(heat, HEAT.thing);
    if (ground) for (const h of ground.hydrants) if (h.t < 0 && b.power > 1 && far(h.dir, b.dir) < b.reach) (h.t = 0), feel.cue('burst', 0, h.dir);
    for (const t of things) {
      if (t.toy.spared > 0 || t.toy === held || dot(t.dir, b.dir) < 0.998 || Math.abs(t.toy.alt - b.alt - 0.6) > t.tall + 1.4) continue;
      const d = besides(t, b.dir), off = d < 0.9 ? 0 : Math.abs(angle(b.dir, b.face, from(b.dir, t.dir, push)));
      if (d > b.reach * (t.big ? 0.75 : 0.9) || off > b.arc + 0.35) continue;
      shove(b.dir, t.dir, b.face, b.kind === 'slam' ? 0 : 4 + b.push * 0.7, push);
      if (loosen(t, push, t.big ? (b.lift > 10 ? 12 : b.kind === 'slam' ? 7 : 2.4) : 3 + Math.max(0, b.lift) * 0.8, b.power > 1 ? 1 : 0.6)) n++, smack(t.dir, t.alt, t.big ? 0.8 : 0.4), feel.shake(t.big ? 0.6 : 0.3), feel.stop(0.05);
    }
    if (b.kind === 'slam' || b.kind === 'round') for (const f of folks) {
      const d = far(f.dir, b.dir);
      if (!f.on || d > b.reach * 0.8 || Math.abs(f.alt - b.alt) > 2) continue;
      scale(from(b.dir, f.dir, push), (5 + b.push * 0.4) / (d || 1));
      bowlOver(f, push, 6, crowdSaid);
    }
    return n;
  }
  /** His own part: the paws that landed, and what a move looks and sounds like. */
  function brawl(p: Prowl, g: GameState) {
    for (const e of fight.events) {
      if (e === 'swing') {
        const s = fight.step, air = p.body.airborne;
        feel.cue('whoosh', s === 'spin' || s === 'launch' ? 1 : 0);
        up.set(...g.pos);
        v.set(...g.heading);
        w.crossVectors(up, v).normalize();
        if (s === 'swipe' || s === 'claw') {
          // A hook, a little downhill from the shoulder it came off.
          const m = fight.mirror ? -1 : 1;
          place(g.pos, p.body.alt + 1);
          at.addScaledVector(v, 0.5);
          sparks.sweep(at, up.addScaledVector(w, 0.4 * m).addScaledVector(v, -0.18).normalize(), v, 2.1, -1.3 * m, 1.1 * m);
        } else if (s === 'spin') sparks.sweep(place(g.pos, p.body.alt + 0.75), up, v, 2.9, -2.6, 3.4, true);
        else sparks.sweep(place(g.pos, p.body.alt + 1).addScaledVector(v, 0.6), w, v, 2.3, s === 'launch' ? 1.1 : -1.6, s === 'launch' ? -1.7 : 1.3);
        if (!air && s !== 'spin') fx.puff(place(g.pos, p.body.alt), up.set(...g.pos), v.multiplyScalar(-3), 3, 0.8);
      } else if (e === 'dodge') feel.cue('whoosh', 0), fx.puff(place(g.pos, p.body.alt), up.set(...g.pos), zero, 7, 1.1);
      else if (e === 'read') feel.cue('wind', 1), feel.rush(0.5);
      else if (e === 'dive') feel.cue('whoosh', 1), feel.rush(0.7), feel.knock(2, 60);
      else if (e === 'floored') feel.cue('slam', 0.6);
      else if (e === 'up') feel.cue('purr');
    }
    fight.events.length = 0;
    for (const b of blows) {
      b.dir = g.pos;
      b.face = g.heading;
      b.alt = p.body.alt;
      const n = strikeFoes(foes, b, said) + (strikeHauler(big, b, bigSaid) ? 1 : 0);
      if (b.kind === 'slam') feel.cue('slam', 0.7), feel.shake(1.1), feel.stop(0.09), fx.ring(place(g.pos, b.alt + 0.05), up.set(...g.pos), 20, 0.5), fx.puff(at, up, zero, 18, 1.5, 5);
      if (n + sweepUp(b)) landed(fight, p, b);
      if (n) feel.knock(b.kind === 'up' ? 1.6 : -1, b.kind === 'spike' ? 60 : 0);
    }
    blows.length = 0;
  }

  /** Somebody comes round a corner, out of sight. */
  function gather(dt: number) {
    if ((turnUp -= dt) > 0) return;
    turnUp = 0.5;
    let near = 0;
    for (const f of crowd.extras) if (f.on && f.off < 34) near++;
    if (near >= Math.min(crowd.extras.length, 9)) return;
    const f = crowd.extras.find((x) => !x.on || (x.off > 34 && x.unseen > 1 && x.doing === 'calm'));
    if (!f) return;
    for (let i = 0; i < 6; i++) {
      put(way, him.heading);
      turn(way, him.dir, Math.random() * Math.PI * 2);
      onward(him.dir, way, 14 + 14 * Math.random(), spot);
      if (seen(spot) || !clearAt(terrain, spot)) continue;
      return bring(f, spot, scale(way, -1));
    }
  }
  const answer = () => {
    for (const e of crowdSaid) {
      const { folk: f } = e;
      if (e.kind === 'tumble') stir(heat, HEAT.person), feel.cue('clatter', 0.4 * e.k, f.dir), fx.puff(place(f.dir, f.alt + 0.3), up.set(...f.dir), zero, 4, 1);
      else if (e.kind === 'drop') {
        const { a, hat, cup } = crowd.lookOf(f);
        up.set(...f.dir);
        v.set(...f.toy.v).multiplyScalar(0.5).addScaledVector(up, 3);
        if (a.hairStyle === 'cap' || a.hairStyle === 'beanie' || a.hairStyle === 'brim') sparks.bit('hat', place(f.dir, f.alt + f.h), up, v, hat);
        if (a.coffee) {
          sparks.bit('cup', place(f.dir, f.alt + 1.1), up, v, cup);
        }
      }
    }
    crowdSaid.length = 0;
  };

  return {
    group,
    foes,
    fight,
    heat,
    /** What is left of time (1: all of it): the slow moment a late dodge buys. In real seconds. */
    tempo(real: number) {
      if (fight.slow <= 0) return 1;
      fight.slow -= real;
      return reduced ? 1 : FIGHT.slow + (1 - FIGHT.slow) * Math.max(0, 1 - fight.slow / 0.16);
    },
    /** How much of a fight he is in, 0..1, eased: the camera gives it room. */
    tense: () => (playing ? tense : 0),
    /** Is there one of them near enough to say which key? */
    facing: () => playing && (big.on || foes.some((f) => f.on && far(f.dir, him.dir) < 9)),
    things,
    big,
    sendBig: (d: Vec3) => sendHauler(big, d),
    /** What stands over a point that has come loose. */
    spansAt(dir: Vec3, margin: number, out: Span[]) {
      let n = 0;
      for (const t of things) if (t.out && t.toy !== moving.toy && t.toy !== held && n < spans.length && spanOf(t, dir, margin, spans[n])) out.push(spans[n++]);
      if (big.on && !bigMoving && n < spans.length && far(dir, big.dir) < big.wide + margin) (spans[n].bottom = 0), (spans[n].top = topOf(big)), (spans[n].soft = false), out.push(spans[n]);
    },
    /** What he is doing over the top of his run, for lion.ts. */
    act,
    folks: () => folks,
    rider: () => rider,
    /** Is somebody petting him? Then he is worth seeing from the side. */
    tender: () => meeting !== null && meeting.greeting !== 'mount',
    /** Is there somebody the key would greet? */
    near: () => playing && !rider && !meeting && greetable(folks, him) !== null,
    /** A visitor dives in: somebody is there to meet them, or (too late for that, `early` false) soon comes along. */
    enter(pos: Vec3, heading: Vec3, early: boolean) {
      playing = true;
      touched = hello = false;
      age = -1;
      group.visible = true;
      life.direct(crowd.cast);
      turnUp = 1.5;
      for (const f of crowd.extras) f.on = false;
      big.on = false;
      held = null;
      for (const f of foes) f.on = false;
      Object.assign(heat, createHeat());
      Object.assign(fight, createFight());
      const first = crowd.extras[0];
      for (const [ahead, round] of [[7, 0.28], [7, -0.28], [6, 0.6], [6, -0.6], [9, 0.1], [5, 1]]) {
        put(way, heading);
        turn(way, pos, round);
        onward(pos, way, ahead, spot);
        if (!early || !clearAt(terrain, spot)) continue;
        bring(first, spot, scale(way, -1));
        break;
      }
    },
    /** And goes: everybody back to their own morning. */
    leave() {
      playing = false;
      group.visible = false;
      rider = meeting = null;
      still(act);
      life.direct(null);
      sparks.clear();
      for (const f of foes) f.on = false;
      tense = 0;
      big.on = false;
      for (const q of big.parcels) q.on = false;
      held = null;
      riding = -1;
      life.aboard(false);
      for (const t of things) if (t.out) restore(t);
      if (ground) ground.bodies = undefined;
      for (const f of folks) Object.assign(f, { doing: 'calm', heed: 0, hat: 1, cup: 1, met: 0, on: f.own });
    },
    /** Before he moves. */
    before(p: Prowl, g: GameState, c: Command, x: Extra, look: THREE_NS.Vector3, dt: number) {
      if (!playing) return;
      last = last ?? { p, g };
      touched ||= !!(c.forward || c.turn || c.leap || c.roar || x.greet || x.swipe || x.dodge);
      marks.length = 0;
      for (const f of foes) if (f.on && f.fuse < 0) marks.push(f);
      for (const t of things) if (t.toy !== held && dot(t.dir, g.pos) > 0.9985) marks.push(t);
      carry(p, g, dt);
      // Something in his jaws: either key lets fly with it, at whoever he is facing.
      if (held && (x.greet || x.swipe)) {
        const t = held;
        held = null;
        let aim: Foe | null = null;
        for (const f of foes) if (f.on && f.toy !== t && far(f.dir, g.pos) < 24 && Math.abs(angle(g.pos, g.heading, from(g.pos, f.dir, push))) < 1.6 && (!aim || far(f.dir, g.pos) < far(aim.dir, g.pos))) aim = f;
        if (aim) (g.heading = [...unit(from(g.pos, aim.dir, push))]);
        else put(push, g.heading);
        const d = aim ? far(aim.dir, g.pos) : 14;
        hit(t, scale(push, 22), aim ? Math.max(2, (aim.alt - t.alt + 0.5 * t.make.gravity * (d / 22) ** 2) / (d / 22)) : 6, 0.9);
        for (const f of foes) if (f.toy === t) (f.state = 'loose'), (f.t = 0);
        Object.assign(t, { hot: 2, spared: 0.4, afloat: false });
        Object.assign(fight, { step: 'toss', t: 0, hit: null, mirror: false });
        feel.cue('whoosh', 1);
        x.greet = x.swipe = false;
      }
      if (big.on) marks.push(big);
      for (const q of big.parcels) if (q.on && !q.back) (parcelMark.on = true), (parcelMark.dir = q.toy.dir), (parcelMark.alt = q.toy.alt), marks.push(parcelMark);
      const near = Math.min(threat(foes, prey), haulerThreat(big, prey));
      asked.swipe = x.swipe;
      asked.dodge = x.dodge;
      asked.ahead = c.forward;
      asked.left = c.turn;
      look.toArray(asked.view);
      if (x.swipe || x.dodge) (g.idleFor = 0), (p.played = true);
      // A leap out of the way is as good as a roll.
      if (c.leap && near < FIGHT.late && !p.body.airborne && fight.safe <= 0 && !down(fight)) (fight.slow = FIGHT.late * 0.8), (fight.safe = 0.5), (fight.read = true), feel.cue('wind', 1);
      stepFight(fight, p, g, c, asked, marks, near, dt, blows);
      if (fight.step) {
        if (meeting) (meeting.doing = 'follow'), (meeting.t = 0), (meeting = null);
        strike(fight.step, fight.step === 'slam' && fight.diving ? Math.min(fight.t, 0.29) : fight.t, fight.mirror, act);
        return;
      }
      if (x.greet) {
        g.idleFor = 0;
        if (rider) dismount(rider, him), (rider = null), feel.cue('pounce', 1);
        else if (!meeting) {
          const f = greetable(folks, him), t = f || p.body.airborne ? null : reachable(g);
          if (!f && !p.body.airborne) {
            // Nobody to greet: a loose thing goes in his jaws, a car gets his shoulder.
            let toy: Toy | null = t && !t.big && small(t.toy) ? t.toy : null, least = 2.4;
            if (ground) for (const o of ground.toys) if (!o.make.solid && small(o) && far(o.dir, g.pos) < least) (least = far(o.dir, g.pos)), (toy = o);
            for (const o of foes) if (o.on && o.kind === 'scout' && o.fuse < 0 && (o.state === 'dizzy' || o.state === 'rise') && far(o.dir, g.pos) < 3) throwFoe(o, scale(put(push, g.heading), 0), 0, 0), (toy = o.toy);
            if (toy) {
              if (t && toy === t.toy) loosen(t, scale(put(push, g.heading), 0), 0, 0.2);
              held = toy;
              feel.cue('clatter', 0.4);
            } else if (t) {
              shove(g.pos, t.dir, g.heading, 15, push);
              loosen(t, push, 2.6, 0.9);
              Object.assign(fight, { step: 'launch', t: 0.09, hit: null, mirror: false });
              smack(t.dir, 0.9, 0.9);
              feel.shake(0.8);
              feel.stop(0.07);
            }
          }
          if (f && !p.body.airborne && !p.body.onWall) {
            const how = greet(f, him, crowdSaid);
            meeting = f;
            met = 0;
            if (how === 'five') feel.cue('pounce', 1);
            else feel.cue('purr');
          }
        }
      }
      if (meeting) {
        met += dt;
        g.idleFor = 0;
        const { greeting } = meeting, dance: Step = greeting === 'hug' ? 'pet' : greeting === 'mount' ? 'kneel' : greeting;
        strike(dance, met, greeting !== 'five' && meeting.side > 0, act);
        if (greeting === 'five' && met >= 0.6 && met - dt < 0.6) {
          feel.cue('clap');
          sparks.star(place(him.dir, 1.45).addScaledVector(v.set(...him.heading), 1.25), 0.55);
        }
        if (meeting.doing === 'ride') rider = meeting;
        const off = met > 0.55 && greeting !== 'mount' && (c.forward || c.leap || c.roar || x.swipe);
        if (met > GREETS[greeting] || met > DANCES[dance].dur || meeting.doing !== 'meet' || off) {
          if (off && meeting.doing === 'meet') (meeting.doing = 'follow'), (meeting.t = 0);
          meeting = null;
        } else {
          c.forward = c.turn = 0;
          c.leap = c.held = c.roar = c.roarHeld = false;
          p.run.v *= Math.exp(-12 * dt);
          p.run.slip = p.run.yaw = p.run.spin = 0;
        }
      } else still(act);
      // On a roof: low, legs wide, leaning with it.
      if (crouch > 0.03 && !meeting && act.w === 0) {
        act.w = crouch;
        act.y = -0.1;
        act.roll = 0.05 * Math.sin(clock * 3.1);
        act.pitch = 0.04;
        act.nod = act.face = act.yaw = act.flex = act.spin = act.over = act.flip = act.jaw = 0;
      }
    },
    /** After he has moved and been placed: everybody else's turn. */
    after(p: Prowl, g: GameState, shock: Shock, time: number, dt: number) {
      if (!playing) return;
      clock = time;
      step = dt;
      Object.assign(him, { dir: g.pos, alt: p.body.alt, heading: g.heading, speed: Math.abs(p.run.v), here: p.played });
      if (crowd.own.length + crowd.extras.length !== folks.length) folks = [...crowd.own, ...crowd.extras];
      gather(dt);
      const play = world.play();
      if (play && ground !== play.ground) ground = play.ground;
      if (ground) ground.bodies = bodies;
      // ── The machines ──
      prey.dir = g.pos;
      prey.alt = p.body.alt;
      prey.open = fight.safe <= 0 && !down(fight);
      prey.wet = overWater(g.pos) && p.body.alt < 1;
      brawl(p, g);
      crowdOut(foes, g.pos, p.body.alt);
      if (held) {
        onward(g.pos, g.heading, 1.65 + held.make.half[2] * 0.4, held.dir);
        held.alt = p.body.alt + 1;
        stood(held.dir, cross(held.dir, g.heading, push), held.q);
        held.awake = false;
        held.hot = 0;
        held.still = 0;
        held.up = 0;
        scale(held.v, 0);
        const o = foes.find((f) => f.toy === held);
        if (o && !o.on) held = null;
        else if (o) (o.state = 'loose'), (o.t = 0.1), put(o.dir, held.dir), (o.alt = held.alt);
        if (act.w === 0) (act.y = act.pitch = act.roll = act.yaw = act.flex = act.face = act.spin = act.over = act.flip = 0), (act.w = 1), (act.jaw = 0.7), (act.nod = -0.25);
      }
      street(p, g, shock, dt);
      const roaring = shock.age >= 0 && shock.age < dt * 2.5;
      if (roaring && !lastRoar) stagger(foes, g.pos, Math.min(26, shock.reach), Math.min(1.2, shock.k), said);
      lastRoar = roaring;
      stepFoes(foes, prey, terrain, turns(heat), seen, dt, said, bite);
      for (const f of foes) if (f.on && f.state === 'loose' && f.toy !== held) limp(f.toy);
      bowl(foes, bodies, said);
      if (ground) bowl(foes, ground.toys, said), soak(foes, ground.hydrants, said);
      hear();
      if (big.on || big.parcels.some((q) => q.on)) {
        for (let i = 0; i < 3; i++) prey.v[i] = g.heading[i] * p.run.v;
        bigMoving = true;
        stepHauler(big, prey, terrain, dt, bigSaid, bitten);
        bigMoving = false;
        batter(big, bodies, ground?.hydrants ?? [], bigSaid);
        if (ground) batter(big, ground.toys, [], bigSaid);
        // What is in its road goes out of it; it does not stop for a parked car.
        if (big.on && big.state === 'come') for (const t of things) if (!t.out && dot(t.dir, big.dir) > 0.999 && besides(t, big.dir) < 2.3) shove(big.dir, t.dir, big.face, 5, push), loosen(t, push, 4, 0.7);
        for (const f of folks) if (f.on && big.on && f.doing !== 'loose' && dot(f.dir, big.dir) > 0.9995 && far(f.dir, big.dir) < 2.4) bowlOver(f, scale(put(push, big.face), 6), 5, crowdSaid);
        heave();
      }
      let watched = false, close = 0;
      count.scout = count.flyer = count.heavy = 0;
      for (const f of foes) {
        if (!f.on) continue;
        count[f.kind]++;
        const d = far(f.dir, g.pos);
        if (d < 30 && Math.abs(f.alt - p.body.alt) < 9) watched = true;
        if (d < 13 && f.hunting) close++;
      }
      const next = stepHeat(heat, count, watched, dt);
      if (big.on) (watched = watched || far(big.dir, g.pos) < 34), (close += far(big.dir, g.pos) < 20 ? 1 : 0);
      if (next === 'big') {
        // Round the corner, on the tarmac, with everything on it lit.
        for (let i = 0; i < 24 && !big.on; i++) {
          onward(g.pos, turn(put(way, g.heading), g.pos, Math.random() * 6.3), 22 + 6 * Math.random(), spot);
          if (clearFor(terrain, spot) && (i > 12 || !seen(spot))) sendHauler(big, spot), feel.cue('siren', 1, spot), feel.cue('engine', 0, spot);
        }
        if (!big.on) heat.big = false;
      } else if (next) dispatch(next);
      if (big.on && (rumble -= dt) <= 0) (rumble = 0.75), feel.cue('engine', 0, big.dir);
      if (heat.k > 2.6 && watched && (siren -= dt) <= 0) (siren = 5.5), feel.cue('siren', 0, foes.find((f) => f.on)?.dir);
      tense += ((close || fight.step ? 1 : 0) - tense) * (1 - Math.exp(-(close ? 3 : 1.1) * dt));
      plops.length = 0;
      if (shock.age < 0 || shock.age < age || age < 0) hello = shock.age >= 0 && !touched;
      age = shock.age;
      stepCrowd(folks, him, hello ? QUIET : shock, terrain, seen, limp, dt, crowdSaid);
      for (const w of plops) world.water.splash(place(w.dir, 0), bigSplash(w.hard), zero, 0.8), feel.cue('splash', w.hard, w.dir);
      rider = null;
      for (const f of folks) if (f.on && f.doing === 'ride') rider = f;
      answer();
      crowd.at(clock);
      if (rider) lion.group.updateWorldMatrix(true, true);
      crowd.draw(clock);
    },
    draw(dt: number, camera: THREE_NS.Camera) {
      if (playing) sparks.update(dt, camera), foesView.draw(clock, camera), looseView.draw(clock), bigView.draw(clock);
    },
    /** For a script to look round by. */
    where: (f: Folk) => ({ ...toStreet(f.dir), far: far(f.dir, him.dir) }),
    at: (s: number, o: number) => onLoop(s, o).dir,
    dispose() {
      crowd.dispose();
      sparks.dispose();
      foesView.dispose();
      looseView.dispose();
      bigView.dispose();
    },
  };
}
export type Play = ReturnType<typeof createPlay>;
