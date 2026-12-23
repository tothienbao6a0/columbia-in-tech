import { describe, expect, it } from 'vitest';
import { createGame } from '../game';
import { createAct } from '../lion-motion';
import { NOTHING, createProwl } from '../prowl';
import { newToy } from '../toys';
import { QUIET } from '../roar';
import { R, onLoop, type Vec3 } from '../world';
import { DANCES, still, strike, type Step } from './acts';
import { actOut } from './crowd-pose';
import { newBody } from '../person';
import { newPose } from '../life-motion';
import { GREETS, bring, bowlOver, createFolk, dismount, greet, greetable, stepCrowd, type CrowdEvent, type Him } from './crowd';
import { createFight, down, hurt, landed, pick, stepFight, type Asked, type Blow, type Mark } from './fight';
import { FOES, bowl, createFoe, send, shielded, stepFoes, strikeFoes, threat, type FoeEvent } from './foes';
import { HAULER, batter, createHauler, pop, sendHauler, stepHauler, strikeHauler, topOf, type HaulerEvent } from './hauler';
import { HEAT, createHeat, levelOf, stepHeat, stir } from './heat';
import { besides, bounds, createThings, knock, settle, spanOf } from './loose';
import { angle, far, len, onward } from './vec';

const dt = 1 / 60, open = { count: 0, spansAt: () => [] }, HERE = onLoop(62, 0);
const ahead = (m: number, left = 0): Vec3 => onward(HERE.dir, HERE.forward.map((x, i) => x * m - HERE.right[i] * left) as Vec3, 1, [0, 0, 0]);
const back: Vec3 = HERE.forward.map((x) => -x) as Vec3;
const lion = () => {
  const g = createGame([...HERE.dir], [...HERE.forward], 0), p = createProwl();
  p.played = true;
  return { g, p, f: createFight() };
};
const ask = (x: Partial<Asked> = {}): Asked => ({ swipe: false, dodge: false, ahead: 0, left: 0, view: [...HERE.forward], ...x });

describe('acts', () => {
  it('every move starts and ends with him in his own gait, and never leaves the numbers', () => {
    const act = createAct();
    for (const step of Object.keys(DANCES) as Step[]) {
      const { dur } = DANCES[step];
      expect(strike(step, 0, false, act).w).toBeLessThan(0.05);
      if (step !== 'slam') expect(strike(step, dur, false, act).w).toBeLessThan(0.05);
      for (let t = 0; t <= dur; t += 0.01) for (const v of [...Object.values(strike(step, t, true, act)).filter((x) => typeof x === 'number'), ...act.paws]) expect(Number.isFinite(v)).toBe(true);
      expect(still(act).w).toBe(0);
    }
  });
});

describe('fight', () => {
  const mark = (dir: Vec3, more: Partial<Mark> = {}): Mark => ({ dir, alt: 0.6, wide: 0.6, tall: 0.6, worth: 2, on: true, ...more });
  it('picks what he is steered at over what is nearer', () => {
    const near = mark(ahead(3, 3)), aimed = mark(ahead(4.5));
    expect(pick([near, aimed], HERE.dir, 0, HERE.forward, true, 6.5, 0)).toBe(aimed);
    expect(pick([mark(ahead(12))], HERE.dir, 0, HERE.forward, true, 6.5, 0)).toBe(null);
  });
  it('strings four different blows from one key, and closes on what it is for', () => {
    const { g, p, f } = lion(), out: Blow[] = [], kinds: string[] = [], m = mark(ahead(5));
    for (let i = 0; i < 160 && kinds.length < 4; i++) {
      stepFight(f, p, g, { ...NOTHING }, ask({ swipe: i % 6 === 0 }), [m], Infinity, dt, out);
      g.pos = onward(g.pos, g.heading, p.run.v * dt, [0, 0, 0]);
      for (const b of out) kinds.push(b.kind), expect(far(g.pos, m.dir)).toBeLessThan(3.2);
    }
    expect(kinds).toEqual(['paw', 'paw', 'round', 'up']);
  });
  it('a dodge just in time buys a slow moment, and nothing touches him in it', () => {
    const { g, p, f } = lion();
    stepFight(f, p, g, { ...NOTHING }, ask({ dodge: true, left: 1 }), [], 0.3, dt, []);
    expect(f.slow).toBeGreaterThan(0.4);
    expect(hurt(f, p, g, ahead(2), 1)).toBe(false);
    const early = lion();
    stepFight(early.f, early.p, early.g, { ...NOTHING }, ask({ dodge: true, left: 1 }), [], Infinity, dt, []);
    expect(early.f.slow).toBe(0);
  });
  it('enough blows put him down, and he always gets up by himself', () => {
    const { g, p, f } = lion();
    for (let i = 0; i < 5 && !down(f); i++) (f.safe = 0), hurt(f, p, g, ahead(2), 0.4);
    expect(down(f)).toBe(true);
    let t = 0;
    for (; down(f) && t < 6; t += dt) stepFight(f, p, g, { ...NOTHING }, ask(), [], Infinity, dt, []);
    expect(t).toBeLessThan(DANCES.floored.dur + 0.1);
    expect(f.daze).toBeLessThan(0.5);
  });
  it('a blow that lands in the air keeps him up', () => {
    const { p, f } = lion();
    p.body.airborne = true;
    p.body.vAlt = -6;
    landed(f, p, { kind: 'paw' } as Blow);
    expect(p.body.vAlt).toBeGreaterThan(0);
  });
});

describe('machines', () => {
  const prey = { dir: HERE.dir, alt: 0, v: [0, 0, 0] as Vec3, open: true, wet: false };
  const blow = (k: Partial<Blow> = {}): Blow => ({ kind: 'paw', dir: HERE.dir, face: HERE.forward, alt: 0, arc: 1.1, reach: 2.5, power: 1, push: 5, lift: 1.5, mirror: false, ...k });
  it('a scout says so well before it charges, and a step aside is enough', () => {
    const s = createFoe('scout', 0), said: FoeEvent[] = [];
    send(s, ahead(5), 0, true);
    s.wait = 0;
    let warned = -1, bit = 0, t = 0;
    for (; t < 6 && bit === 0; t += dt) {
      stepFoes([s], prey, open, 1, () => true, dt, said, () => (bit++, true));
      if (warned < 0 && said.some((e) => e.kind === 'warn')) (warned = t), expect(threat([s], prey)).toBeGreaterThan(0.6);
    }
    expect(warned).toBeGreaterThan(-1);
    expect(t - warned).toBeGreaterThan(0.7);
  });
  it('a curious one bumps him once at the most and goes', () => {
    const s = createFoe('scout', 1);
    send(s, ahead(14), 0, false);
    let bites = 0;
    for (let t = 0; t < 60 && s.on; t += dt) stepFoes([s], prey, open, 1, () => false, dt, [], (_, k) => (bites++, expect(k).toBeLessThan(0.1), true));
    expect(bites).toBeLessThan(2);
    expect(s.on).toBe(false);
  });
  it('a locker shrugs off paws from in front, not from behind, nor a launch', () => {
    const h = createFoe('heavy', 2), said: FoeEvent[] = [];
    send(h, ahead(2), 0, true);
    h.face = [...back];
    expect(shielded(h, HERE.dir)).toBe(true);
    expect(strikeFoes([h], blow(), said)).toBe(0);
    expect(h.hp).toBe(FOES.heavy.hp);
    h.face = [...HERE.forward];
    expect(strikeFoes([h], blow(), said)).toBe(1);
    h.face = [...back];
    h.state = 'circle';
    expect(strikeFoes([h], blow({ kind: 'up', lift: 13 }), said)).toBe(1);
    expect(h.state).toBe('loose');
  });
  it('a flying car is the end of a scout', () => {
    const s = createFoe('scout', 0), car = newToy('car', { half: [2.2, 0.7, 0.9], bounce: 0.2, drag: 2, light: 1, gravity: 20, parts: [], solid: true }, ahead(3), 0.8, [0, 0, 0, 1]);
    send(s, ahead(4), 0, true);
    Object.assign(car, { awake: true, hot: 1, v: HERE.forward.map((x) => x * 12) });
    bowl([s], [car], []);
    expect(s.hp).toBeLessThanOrEqual(0);
  });
  it('one that is done for stays done for while it is still in the air', () => {
    const s = createFoe('scout', 0), said: FoeEvent[] = [];
    send(s, ahead(2), 0, true);
    s.hp = 1;
    strikeFoes([s], blow({ kind: 'up', lift: 13 }), said);
    for (let t = 0; t < 0.9; t += dt) {
      stepFoes([s], prey, open, 1, () => true, dt, said, () => false);
      s.toy.alt = s.alt = 6; // still up there
      s.toy.awake = true;
      if (s.on) expect(strikeFoes([s], blow({ alt: 5, reach: 9, arc: 4 }), said)).toBe(0);
    }
    expect(s.hp).toBeGreaterThan(-3);
  });
  it('heat: one wanders up in a while, trouble brings more, quiet lets it go', () => {
    const h = createHeat(), none = { scout: 0, flyer: 0, heavy: 0 };
    let first = 0;
    for (; first < 40 && !stepHeat(h, none, false, dt); first += dt);
    expect(first).toBeGreaterThan(5);
    expect(first).toBeLessThan(20);
    for (let i = 0; i < 16; i++) stir(h, HEAT.burst);
    expect(levelOf(h)).toBe(4);
    let sent: string | null = null;
    for (let t = 0; t < 40 && !sent; t += dt) sent = stepHeat(h, none, true, dt);
    expect(sent).toBe('big');
    for (let t = 0; t < 40; t += dt) stepHeat(h, none, false, dt);
    expect(levelOf(h)).toBe(0);
  });
});

describe('the big one', () => {
  const up = () => {
    const h = createHauler();
    sendHauler(h, ahead(2.5));
    return h;
  };
  const blow = (alt: number): Blow => ({ kind: 'slam', dir: HERE.dir, face: HERE.forward, alt, arc: 4, reach: 5, power: 2, push: 8, lift: 8, mirror: false });
  it('rings at its feet, and gives from on top; three and it is over', () => {
    const h = up(), out: HaulerEvent[] = [];
    strikeHauler(h, blow(0), out);
    expect(h.drums).toBe(HAULER.drums);
    for (let i = 0; i < 3; i++) {
      h.high = topOf(h);
      h.spared = 0;
      expect(strikeHauler(h, blow(topOf(h)), out)).toBe(true);
    }
    for (let t = 0; t < 2; t += dt) stepHauler(h, { dir: ahead(20), alt: 0, v: [0, 0, 0], open: true, wet: false }, open, dt, out, () => true);
    expect(h.on).toBe(false);
    expect(out.filter((e) => e.kind === 'pop')).toHaveLength(3);
    expect(out.at(-1)!.kind).toBe('end');
  });
  it('a car or a hydrant does it as well, and one blow is not counted twice', () => {
    const h = up(), out: HaulerEvent[] = [], car = newToy('car', { half: [2.2, 0.7, 0.9], bounce: 0.2, drag: 2, light: 1, gravity: 20, parts: [], solid: true }, ahead(2), 0.8, [0, 0, 0, 1]);
    Object.assign(car, { awake: true, hot: 1, v: HERE.forward.map((x) => x * 12) });
    batter(h, [car], [], out);
    expect(h.drums).toBe(2);
    expect(pop(h, out)).toBe(false);
    h.spared = 0;
    batter(h, [], [{ dir: ahead(2.5), t: 1 }], out);
    expect(h.drums).toBe(1);
  });
  it('its arm goes over a lion in the air, and warns first', () => {
    for (const alt of [0, 2]) {
      const h = up(), out: HaulerEvent[] = [];
      let bit = 0;
      for (let t = 0; t < 4; t += dt) stepHauler(h, { dir: ahead(-1.5), alt, v: [0, 0, 0], open: true, wet: false }, open, dt, out, () => (bit++, true));
      expect(out[0].kind).toBe('warn');
      expect(bit > 0).toBe(alt === 0);
    }
  });
});

describe('people', () => {
  const him = (): Him => ({ dir: [...HERE.dir], alt: 0, heading: [...HERE.forward], speed: 0, here: true });
  const quiet = { age: -1, s: 0, o: 0, reach: 0, k: 0 };
  it('a hello, then a ride, then off again on their feet', () => {
    const f = createFolk(0, false, false, 1.7, 'bold'), h = him(), out: CrowdEvent[] = [];
    bring(f, ahead(4), back);
    const run = (s: number) => {
      for (let t = 0; t < s; t += dt) stepCrowd([f], h, quiet, open, () => true, () => {}, dt, out);
    };
    run(0.1);
    expect(greetable([f], h)).toBe(f);
    expect(greet(f, h, out)).not.toBe('mount');
    run(3);
    expect(f.doing).toBe('follow');
    expect(greet(f, h, out)).toBe('mount');
    run(1.5);
    expect(f.doing).toBe('ride');
    expect(far(f.dir, h.dir)).toBeLessThan(0.01);
    dismount(f, h);
    expect(f.doing).toBe('follow');
    expect(far(f.dir, h.dir)).toBeGreaterThan(1);
  });
  it('nobody waves, claps or cheers with a straight arm held out: it reads as a salute', () => {
    const f = createFolk(0, false, false, 1.7), p = newPose();
    let waved = 0;
    f.on = true;
    for (const temper of ['bold', 'wave', 'shy', 'film'] as const) for (const doing of ['calm', 'follow', 'meet', 'ride', 'fist'] as const) for (const greeting of ['five', 'pet', 'hug'] as const) for (let t = 0; t < 12; t += 0.05) {
      Object.assign(f, { temper, doing, greeting, t: t % GREETS[greeting], off: 5, heed: 1, yaw: 0, high: 0, v: [0, 0, 12] });
      const b = newBody();
      Object.assign(p, newPose());
      actOut(f, t, p, b);
      // Raised to the shoulder or higher, away from him: the elbow is well bent.
      if (doing !== 'meet' || greeting === 'five') for (const [arm, elbow] of [[p.armL, p.elbowL], [p.armR, p.elbowR]]) if (arm > 1.2) expect(elbow, `${temper} ${doing} ${greeting} ${arm}`).toBeGreaterThan(0.75);
      if (b.outL > 0.6 && p.elbowL > 1.5) waved++;
    }
    expect(waved).toBeGreaterThan(20);
  });
  it('nobody is knocked about while they are down, however hard he tries', () => {
    const f = createFolk(1, false, false, 1.7);
    bring(f, ahead(3), back);
    let down = 0, most = 0;
    for (let i = 0; i < 60 * 40; i++) {
      bowlOver(f, [3, 0, 0], 4, []);
      stepCrowd([f], { dir: HERE.dir, alt: 0, heading: HERE.forward, speed: 0, here: true }, QUIET, open, () => true, (t) => void (t.awake = false), dt, []);
      down = f.doing === 'loose' || f.doing === 'lie' || f.doing === 'rise' ? down + dt : 0;
      most = Math.max(most, down);
    }
    expect(most).toBeGreaterThan(0.5);
    expect(most).toBeLessThan(5);
  });
  it('knocked over they always get up; sitting down or up on him they are left alone', () => {
    const f = createFolk(1, false, false, 1.7), out: CrowdEvent[] = [];
    bring(f, ahead(4), back);
    expect(bowlOver(f, HERE.forward.map((x) => x * 8) as Vec3, 6, out)).toBe(true);
    let t = 0;
    const flat = (x: { alt: number; awake: boolean; still: number }) => ((x.alt = 0.3), (x.awake = false), (x.still = 1));
    for (; t < 12 && (f.doing === 'loose' || f.doing === 'lie' || f.doing === 'rise'); t += dt) stepCrowd([f], him(), quiet, open, () => true, flat, dt, out);
    expect(t).toBeLessThan(8);
    expect(out.map((e) => e.kind)).toContain('tumble');
    const seat = createFolk(2, true, true, 1.7);
    expect(bowlOver(seat, [1, 0, 0], 5, out)).toBe(false);
  });
});

describe('loose things', () => {
  const frame = { origin: HERE.dir.map((x) => x * R) as Vec3, x: HERE.forward, y: HERE.dir, z: HERE.right };
  const prop = { name: 'car', parts: [{ shape: 'box' as const, at: [0, 0, 0] as Vec3, size: [4.4, 1.4, 1.8] as Vec3, tone: 'red' as const }], footprint: [2.2, 0.9] as [number, number] };
  const make = () => createThings([{ pl: { prop: 'parkedCar' }, prop, frame }], [{ size: { L: 4.5, W: 1.8, H: 1.5 } }]);
  it('knows how big a thing is and where it stands', () => {
    expect(bounds(prop)).toEqual({ centre: [0, 0.7, 0], half: [2.2, 0.7, 0.9] });
    const [car] = make();
    expect(car.toy.alt).toBeCloseTo(0.7, 3);
    expect(besides(car, ahead(3.2))).toBeCloseTo(1, 1);
    expect(besides(car, ahead(0, 1.9))).toBeCloseTo(1, 1);
    const span = { bottom: 0, top: 0 };
    expect(spanOf(car, ahead(2), 0, span)).toBe(true);
    expect(span.top).toBeCloseTo(1.36, 1);
    expect(spanOf(car, ahead(0, 1.5), 0, span)).toBe(false);
  });
  it('a driven car goes back to its lane, on its wheels, and says when it is there', () => {
    const car = make()[1], lane = { dir: ahead(9), face: [...HERE.forward] as Vec3, alt: 0.75 };
    car.toy.dir = ahead(0);
    knock(car, HERE.forward.map((x) => x * 6) as Vec3, 5, 1);
    expect(len(car.toy.v)).toBeGreaterThan(2);
    Object.assign(car.toy, { awake: false, q: [0.7, 0, 0, 0.7] });
    let t = 0, home = false;
    for (; t < 10 && !home; t += dt) home = settle(car, lane, dt);
    expect(home).toBe(true);
    expect(car.out).toBe(false);
    expect(far(car.toy.dir, lane.dir)).toBeLessThan(0.05);
    expect(Math.abs(angle(lane.dir, lane.face, HERE.forward))).toBeLessThan(0.1);
  });
});
