/*
 * How he fights, pure: one key strung into a combo, a dodge, a dive out of
 * the air, and what being hit does to him. It drives the lion he already is
 * (prowl.ts): it turns him on his target, throws him the distance and hands
 * back the blow at the moment it lands. Who is there to be hit, and what a
 * blow does to them, is foes.ts's and play.ts's.
 */
import type { GameState } from '../game';
import type { Command, Prowl } from '../prowl';
import type { Vec3 } from '../world';
import { DANCES, type Step } from './acts';
import { angle, clamp, dot, far, from, lay, len, put, scale, turn, unit } from './vec';

export const FIGHT = {
  /** How far off he will go for something, metres; and in the air, up or down as well. */
  reach: 6.5,
  airReach: 8,
  /** As fast as he crosses that, m/s. */
  close: 34,
  /** A press this long before he is ready still counts; a combo goes on this long after a blow, seconds. */
  early: 0.28,
  string: 0.5,
  /** The dodge: how fast, how much of it nothing touches him, and until the next, seconds. */
  dodge: 15,
  safe: 0.32,
  again: 0.12,
  /** Dodging with a blow this near is worth a slow moment, seconds of it (real ones), and what is left of time. */
  late: 0.62,
  slow: 0.24,
  /** How fast he gets his wits back, per second, and how long before he starts to. */
  calm: 0.16,
  calmAfter: 2.2,
  /** Diving, m/s; and how wide it hits. */
  dive: 30,
  slam: 5.2,
} as const;

/** What a press does, in order; each: when it lands, when the next may start, how far round him it reaches (radians either side), how hard. */
type Hit = { step: Step; mirror?: boolean; at: number; until: number; next: number; arc: number; reach: number; power: number; push: number; lift: number };
export const COMBO: readonly Hit[] = [
  { step: 'swipe', at: 0.12, until: 0.13, next: 0.21, arc: 1.1, reach: 2.5, power: 1, push: 5, lift: 1.5 },
  { step: 'swipe', mirror: true, at: 0.12, until: 0.13, next: 0.21, arc: 1.1, reach: 2.5, power: 1, push: 6, lift: 1.5 },
  { step: 'spin', at: 0.15, until: 0.34, next: 0.42, arc: Math.PI, reach: 3.1, power: 1, push: 11, lift: 3.5 },
  { step: 'launch', at: 0.17, until: 0.2, next: 0.36, arc: 1, reach: 2.8, power: 1, push: 1.5, lift: 13.5 },
];
export const AIR: readonly Hit[] = [
  { step: 'claw', at: 0.12, until: 0.13, next: 0.22, arc: 1.6, reach: 2.8, power: 1, push: 1, lift: 6 },
  { step: 'claw', mirror: true, at: 0.12, until: 0.13, next: 0.22, arc: 1.6, reach: 2.8, power: 1, push: 1, lift: 6 },
  { step: 'spike', at: 0.18, until: 0.2, next: 0.34, arc: 2, reach: 3, power: 2, push: 9, lift: -24 },
];

/** Something he might go for. `worth` breaks ties: a machine before a bin. */
export type Mark = { dir: Vec3; alt: number; /** Half its width and height, metres. */ wide: number; tall: number; worth: number; on: boolean };
/** A blow landing now: where from, which way, how high, and how. */
export type Blow = { kind: 'paw' | 'round' | 'up' | 'spike' | 'slam'; dir: Vec3; face: Vec3; alt: number; arc: number; reach: number; power: number; push: number; lift: number; mirror: boolean };
export type Asked = { swipe: boolean; dodge: boolean; /** The stick as the camera has it: ahead and to the left, −1..1. */ ahead: number; left: number; view: Vec3 };

export type Fight = {
  /** What he is doing, for how long, and with which paw. */
  step: Step | null;
  t: number;
  mirror: boolean;
  hit: Hit | null;
  struck: boolean;
  /** Which of the string comes next, on the ground and in the air; and seconds since the last blow. */
  chain: number;
  air: number;
  since: number;
  /** Presses waiting. */
  wantSwipe: number;
  wantDodge: number;
  mark: Mark | null;
  /** The way the dodge goes (a tangent), seconds safe, and until he may again. */
  way: Vec3;
  safe: number;
  rest: number;
  diving: boolean;
  /** 0..1: how shaken he is; and seconds since he was last hit. */
  daze: number;
  sore: number;
  /** Real seconds of slow time left. */
  slow: number;
  /** The next blow hits harder: he read them. */
  read: boolean;
  /** What happened this frame, for the noise and the camera. */
  events: ('swing' | 'dodge' | 'read' | 'dive' | 'hurt' | 'floored' | 'up')[];
};
export const createFight = (): Fight => ({ step: null, t: 0, mirror: false, hit: null, struck: false, chain: 0, air: 0, since: 9, wantSwipe: 0, wantDodge: 0, mark: null, way: [0, 0, 0], safe: 0, rest: 0, diving: false, daze: 0, sore: 99, slow: 0, read: false, events: [] });

export const down = (f: Fight) => f.step === 'floored';
/** Is he in the middle of something the stick should wait for? */
export const busy = (f: Fight) => f.step !== null;

const to: Vec3 = [0, 0, 0], want: Vec3 = [0, 0, 0];

/** What he is going for: nearest, and nearest to the way he is steered. */
export function pick(marks: readonly Mark[], dir: Vec3, alt: number, way: Vec3, steered: boolean, reach: number, up: number): Mark | null {
  let best: Mark | null = null, least = Infinity;
  for (const m of marks) {
    if (!m.on || dot(m.dir, dir) < 0.99) continue;
    const d = len(from(dir, m.dir, to)) - m.wide;
    if (d > reach || m.alt - m.tall > alt + 1.7 + up || m.alt + m.tall < alt - 0.6 - up) continue;
    const off = d < 0.5 ? 0 : Math.abs(angle(dir, way, to));
    if (off > (steered ? 1.5 : 2.6) && d > 1.6) continue;
    const cost = d + off * (steered ? 3.4 : 1.6) - m.worth;
    if (cost < least) (least = cost), (best = m);
  }
  return best;
}

function start(f: Fight, step: Step, mirror: boolean, hit: Hit | null) {
  Object.assign(f, { step, mirror, hit, t: 0, struck: false });
}

/** He is hit from `by` (a direction on the planet), hard enough to shake him by `k`. False: it went through nothing. */
export function hurt(f: Fight, p: Prowl, g: GameState, by: Vec3, k: number): boolean {
  if (f.safe > 0 || down(f)) return false;
  f.daze += k;
  f.sore = 0;
  f.chain = f.air = 0;
  f.diving = false;
  f.wantSwipe = f.wantDodge = 0;
  from(by, g.pos, to);
  lay(to, g.pos);
  const l = len(to);
  if (l < 0.01) scale(put(to, g.heading), -1);
  else scale(to, 1 / l);
  const out = f.daze >= 1, hard = out ? 10 : 7, a = angle(g.pos, g.heading, to);
  Object.assign(p.run, { v: Math.cos(a) * hard, slip: -Math.sin(a) * hard, yaw: 0, spin: 0 });
  Object.assign(p.body, { onWall: false, airborne: true, air: 0, off: 5, flung: true, vAlt: out ? 7 : 3.5, coil: -1, soar: 0, side: 0 });
  start(f, out ? 'floored' : 'hurt', Math.sin(a) < 0, null);
  f.safe = out ? 99 : 0.5;
  f.events.push(out ? 'floored' : 'hurt');
  return true;
}

/**
 * One frame, before he moves: reads what is asked, and writes over the
 * command and his speeds while a move has him. `threat`: seconds until
 * something reaches him, or Infinity. Blows that land are pushed on `out`.
 */
export function stepFight(f: Fight, p: Prowl, g: GameState, c: Command, ask: Asked, marks: readonly Mark[], threat: number, dt: number, out: Blow[]) {
  const { run, body } = p;
  f.events.length = out.length = 0;
  f.since += dt;
  f.sore += dt;
  f.rest -= dt;
  if (f.safe > 0 && !down(f)) f.safe -= dt;
  if (f.sore > FIGHT.calmAfter) f.daze = Math.max(0, f.daze - FIGHT.calm * dt);
  f.wantSwipe = ask.swipe ? FIGHT.early : f.wantSwipe - dt;
  f.wantDodge = ask.dodge ? FIGHT.early : f.wantDodge - dt;
  if (!body.airborne && f.since > FIGHT.string && !f.step) f.chain = 0;
  if (!body.airborne) f.air = 0;

  // ── Which way the stick points, over the ground ──
  const steered = Math.abs(ask.ahead) + Math.abs(ask.left) > 0.2;
  put(want, steered ? ask.view : g.heading);
  lay(want, g.pos);
  unit(want);
  if (steered) turn(want, g.pos, Math.atan2(ask.left, ask.ahead));

  if (f.step) f.t += dt;
  if (f.step === 'floored') {
    if (f.t >= DANCES.floored.dur) (f.step = null), (f.daze = 0.25), (f.safe = 1.2), f.events.push('up');
  } else if (f.step && !f.diving && f.t >= DANCES[f.step].dur) f.step = null;

  const free = !f.step || (f.hit ? f.t >= f.hit.next : f.step === 'hurt' ? f.t > 0.24 : f.step === 'toss' && f.t > 0.2);
  // ── Out of the way ──
  if (f.wantDodge > 0 && f.rest <= 0 && !down(f) && !f.diving && !body.onWall && (free || f.step === 'hurt' || (f.hit && f.step !== 'spin'))) {
    f.wantDodge = 0;
    if (!steered) scale(want, -1); // away, with nothing said
    put(f.way, want);
    const a = angle(g.pos, g.heading, want);
    const step: Step = Math.abs(a) > 2.2 ? 'backflip' : Math.abs(a) < 0.5 ? 'dash' : 'roll';
    start(f, step, a > 0, null);
    f.safe = FIGHT.safe;
    f.rest = DANCES[step].dur + FIGHT.again;
    f.events.push('dodge');
    if (threat < FIGHT.late) (f.slow = FIGHT.late), (f.read = true), (f.safe = 0.6), f.events.push('read');
  } else if (f.wantSwipe > 0 && free && !down(f) && !f.diving && !body.onWall && !(f.step === 'roll' && f.t < 0.2)) {
    f.wantSwipe = 0;
    const up = body.airborne && (body.alt > 0.9 || body.vAlt > 0);
    if (up) {
      const mark = f.air < AIR.length ? pick(marks, g.pos, body.alt, want, steered, FIGHT.airReach, 3.5) : null;
      if (mark && mark.alt + mark.tall > body.alt - 2.5 && mark.alt - mark.tall > 0.6) {
        const hit = AIR[f.air++];
        f.mark = mark;
        start(f, hit.step, !!hit.mirror, hit);
        f.events.push('swing');
      } else if (body.alt > 1.4) {
        start(f, 'slam', false, null);
        f.diving = true;
        f.mark = pick(marks, g.pos, body.alt, want, steered, 7, 40);
        body.vAlt = 4;
        body.soar = 0;
        f.events.push('dive');
      }
    } else {
      const hit = COMBO[f.chain % COMBO.length];
      f.chain++;
      f.mark = pick(marks, g.pos, body.alt, want, steered, FIGHT.reach, 0);
      if (!f.mark && steered) turn(g.heading, g.pos, clamp(angle(g.pos, g.heading, want), -0.9, 0.9));
      start(f, hit.step, !!hit.mirror, hit);
      f.events.push('swing');
    }
  }

  if (!f.step) return;
  g.idleFor = 0;
  // ── While it has him ──
  if (f.step === 'roll' || f.step === 'backflip' || f.step === 'dash') {
    const k = 1 - 0.75 * Math.max(0, (f.t - 0.2) / 0.2), a = angle(g.pos, g.heading, f.way);
    c.forward = c.turn = 0;
    Object.assign(run, { v: Math.cos(a) * FIGHT.dodge * k, slip: -Math.sin(a) * FIGHT.dodge * k, yaw: 0, spin: 0 });
    if (body.airborne) body.vAlt = Math.max(body.vAlt, 0.5);
    return;
  }
  if (f.step === 'hurt' || f.step === 'floored') {
    c.forward = c.turn = 0;
    c.leap = c.held = c.roar = false;
    run.yaw = 0;
    if (f.step === 'floored' && f.t > 0.6) run.v = run.slip = 0;
    return;
  }
  const { mark, hit } = f;
  if (mark?.on) {
    from(g.pos, mark.dir, to);
    const d = len(to);
    if (d > 0.3) {
      scale(to, 1 / d);
      turn(g.heading, g.pos, clamp(angle(g.pos, g.heading, to), -26 * dt, 26 * dt));
      unit(lay(g.heading, g.pos));
    }
    if (hit && !f.struck) {
      // Be there, an arm's length off, as it lands.
      const left = Math.max(0.03, hit.at - f.t), gap = d - mark.wide * 0.55 - 1.5;
      run.v = clamp(gap / left, -8, FIGHT.close);
      if (body.airborne) body.vAlt = clamp((mark.alt - 0.5 - body.alt) / left, -20, 20);
    } else if (hit) {
      run.v *= Math.exp(-9 * dt);
      if (body.airborne) body.vAlt = Math.max(body.vAlt, mark.on && f.air < AIR.length ? 1.5 : body.vAlt);
    }
    run.slip = run.yaw = run.spin = 0;
    c.forward = c.turn = 0;
  } else if (hit) {
    if (!f.struck) run.v = Math.max(run.v, 7);
    c.turn *= 0.4;
    if (body.airborne && !f.struck) body.vAlt = Math.max(body.vAlt, 1);
  }
  if (f.diving) {
    c.forward = c.turn = 0;
    c.leap = c.held = false;
    if (f.t > 0.16) {
      body.vAlt = -FIGHT.dive;
      const m = f.mark;
      run.v = m?.on ? clamp((len(from(g.pos, m.dir, to)) - 1.3) / Math.max(0.06, body.alt / FIGHT.dive), 0, 26) : run.v * Math.exp(-3 * dt);
    }
    if (!body.airborne && f.t > 0.1) {
      f.diving = false;
      f.step = null;
      out.push({ kind: 'slam', dir: g.pos, face: g.heading, alt: body.alt, arc: Math.PI, reach: FIGHT.slam, power: 2, push: 8, lift: 8, mirror: false });
      f.since = 0;
    }
    return;
  }
  if (hit && f.t >= hit.at && !f.struck) {
    f.struck = true;
    f.since = 0;
    const kind: Blow['kind'] = hit.step === 'spin' ? 'round' : hit.step === 'launch' ? 'up' : hit.step === 'spike' ? 'spike' : 'paw';
    out.push({ kind, dir: g.pos, face: g.heading, alt: body.alt, arc: hit.arc, reach: hit.reach, power: hit.power + (f.read ? 1 : 0), push: hit.push * (f.read ? 1.4 : 1), lift: hit.lift, mirror: !!hit.mirror });
  }
}

/** A blow found something: he hangs there for the next. */
export function landed(f: Fight, p: Prowl, b: Blow) {
  f.read = false;
  if (p.body.airborne && b.kind === 'paw') (p.body.vAlt = 5), (p.body.flung = true);
  if (p.body.airborne && b.kind === 'spike') p.body.vAlt = 6;
}

/** Does this blow reach something `wide` across and `tall` up and down at a place? */
export function reaches(b: Blow, dir: Vec3, alt: number, wide: number, tall: number): boolean {
  if (dot(b.dir, dir) < 0.995) return false;
  const d = far(b.dir, dir);
  if (d > b.reach + wide || alt + tall < b.alt - 1.2 || alt - tall > b.alt + 2.4) return false;
  return d < wide + 0.8 || Math.abs(angle(b.dir, b.face, from(b.dir, dir, to))) < b.arc;
}
