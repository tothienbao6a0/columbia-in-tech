import { describe, expect, it } from 'vitest';

// layout.ts imports '@/data/site'; vitest has no '@' alias configured, so point it at the real file.

import { FEEL, RULES, createGame, stepGame } from './game';

/** Seconds the autopilot needs for a distance by the streets, never slowing: what its real times are held to. */
const seconds = (from: Street, to: Street) => walkingDistance(from, to) / (RULES.walk * R * FEEL.cruise);
import { fabricBlocked } from './fabric';
import { HUB, TOUR, isBlocked } from './layout';
import { marginBlocked } from './margin';
import { LANDINGS, OPENING, STAGE, landingPose } from './stage';
import {
  NAV,
  arc,
  carrot,
  laneAt,
  clearance,
  nearestLetter,
  planPath,
  pursue,
  roadDirection,
  slideStep,
  steer,
  streetDistance,
  walkArc,
  walkingDistance,
  wayGap,
  type Street,
} from './navigation';
import { routeBetween, streetUnder } from './network';
import { K, LOOP, R, SIDE_STREETS, groundAt, loopGap, onLoop, toStreet, zoneAt, type Vec3 } from './world';

const at = (s: number, offset: number) => onLoop(s, offset).dir;
/** A solid box on the street plan, s and offset ranges in metres. */
const box = (s0: number, s1: number, o0: number, o1: number) => (p: Vec3) => {
  const q = toStreet(p);
  return q.s >= s0 && q.s <= s1 && q.offset >= o0 && q.offset <= o1;
};
const either = (...fs: ((p: Vec3) => boolean)[]) => (p: Vec3) => fs.some((f) => f(p));

describe('the road', () => {
  it('takes the shorter way round the loop, across its seam too', () => {
    const way = (from: number, to: number) => routeBetween({ s: from, offset: 0 }, { s: to, offset: 0 }).legs[0].way;
    expect(way(10, 60)).toBe(1);
    expect(way(10, LOOP - 20)).toBe(-1); // 30 m back beats LOOP − 30 m on
    expect(way(LOOP - 5, 15)).toBe(1);
    expect(wayGap(10, LOOP - 20, -1)).toBeCloseTo(30);
  });

  it('aims a few metres ahead in its lane, easing over to a spot beside the road only near it', () => {
    const far = carrot({ s: 100, offset: 0 }, { s: 200, offset: 12 }, 1);
    expect(far.s).toBeCloseTo(100 + NAV.look);
    expect(far.offset).toBeCloseTo(NAV.lane); // keeps right
    const back = carrot({ s: 100, offset: 0 }, { s: 20, offset: 12 }, -1);
    expect(back.s).toBeCloseTo(100 - NAV.look);
    expect(back.offset).toBeCloseTo(-NAV.lane); // right of travel is the other side going back
    const near = carrot({ s: 190, offset: 1 }, { s: 200, offset: 12 }, 1);
    expect(near.offset).toBeGreaterThan(NAV.lane);
    expect(near.offset).toBeLessThan(12);
    expect(carrot({ s: 197, offset: 3 }, { s: 200, offset: 12 }, 1)).toEqual({ s: 200, offset: 12 });
  });

  it('walks the promenade along the Embarcadero, either way, easing over at its ends', () => {
    const mid = 260 * K;
    expect(zoneAt(mid)).toBe('embarcadero');
    expect(laneAt(mid, 1)).toBeCloseTo(NAV.promenade);
    expect(laneAt(mid, -1)).toBeCloseTo(NAV.promenade);
    expect(laneAt(120 * K, 1)).toBeCloseTo(NAV.lane);
    expect(laneAt(120 * K, -1)).toBeCloseTo(-NAV.lane);
    // No jump at the zone's edge: a metre's walk never moves the lane more than ~0.6 m.
    for (let s = 190 * K; s < 210 * K; s += 1) expect(Math.abs(laneAt(s + 1, -1) - laneAt(s, -1))).toBeLessThan(0.8);
    expect(carrot({ s: mid, offset: 0 }, { s: mid + 100, offset: 0 }, 1).offset).toBeCloseTo(NAV.promenade);
    // A letter lying in the hedge is reached across it, from the promenade side.
    expect(carrot({ s: mid, offset: 4 }, { s: mid + 3, offset: -2.5 }, 1).offset).toBeGreaterThan(-0.5);
  });

  it('follows the curve of the loop instead of cutting its chord', () => {
    // Walk 120 m by the road direction alone: it should stay in lane all the way.
    let p = at(0, 0), heading = onLoop(0, 0).forward;
    const goal = at(140, 2.5);
    for (let i = 0; i < 1200; i++) {
      heading = roadDirection(p, heading, goal, 1).dir;
      p = walkArc(p, heading, 0.1 / R).pos; // 0.1 m steps
      if (toStreet(p).s < 120) expect(Math.abs(toStreet(p).offset - NAV.lane)).toBeLessThan(1.3);
    }
    expect(toStreet(p).s).toBeGreaterThan(115);
  });

  it('heads for the letter nearest by road, not as the crow flies, and does not dither on ties', () => {
    // From the road at s = 0: B is nearer as the crow flies (34 m) but 48 m by road; A is 36 m either way.
    const letters = [at(36, 0), at(24, 24), at(LOOP - 60, 0)];
    expect(arc(at(0, 0), letters[1])).toBeLessThan(arc(at(0, 0), letters[0]));
    expect(nearestLetter(at(0, 0), letters, [false, false, false])).toBe(0);
    expect(nearestLetter(at(0, 0), letters, [true, false, false])).toBe(1);
    expect(nearestLetter(at(0, 0), letters, [true, true, false])).toBe(2);
    // Two letters nearly equidistant: keep the current pick.
    const tie = [at(20, 0), at(LOOP - 22, 0)];
    expect(nearestLetter(at(0, 0), tie, [false, false], 1)).toBe(1);
    expect(nearestLetter(at(0, 0), tie, [false, false])).toBe(0);
  });
});

describe('feelers and sliding', () => {
  const wall = box(10, 12, -6, 6); // a 2 m thick wall across the road, 10 m ahead

  it('measures free ground ahead', () => {
    const fwd = onLoop(6, 0).forward;
    expect(clearance(at(6, 0), fwd, wall)).toBeLessThan(4.5);
    expect(clearance(at(6, 0), fwd, wall)).toBeGreaterThan(3);
    expect(clearance(at(0, 0), fwd)).toBe(NAV.feel); // nothing solid
  });

  it('steers round a wall toward the clearer side, and straight when clear', () => {
    const p = at(8, 4); // wall ahead, its end 2 m to the right (offset +6)
    const want = onLoop(8, 4).forward;
    expect(steer(at(0, 0), want, wall).dir).toEqual(want);
    const { dir } = steer(p, want, wall);
    const right = onLoop(8, 4).right;
    expect(dir[0] * right[0] + dir[1] * right[1] + dir[2] * right[2]).toBeGreaterThan(0.2); // turned right, round the end
  });

  it('slides along a wall it walks into at an angle', () => {
    let p = at(9, -3);
    const f = onLoop(9, -3);
    // 45° into the wall, toward +s and +offset.
    let h = f.forward.map((v, k) => v + f.right[k]) as Vec3;
    h = h.map((v) => v / Math.hypot(...h)) as Vec3;
    let walked = 0;
    for (let i = 0; i < 60; i++) {
      const r = slideStep(p, h, 0.1 / R, wall);
      expect(wall(r.pos)).toBe(false);
      walked += r.moved * R;
      p = r.pos;
      h = r.heading;
    }
    expect(toStreet(p).s).toBeLessThan(10); // never went through
    expect(toStreet(p).offset).toBeGreaterThan(0); // slid along it, to the right
    expect(walked).toBeGreaterThan(2.5);
  });

  it('stands still when every way is solid', () => {
    const p = at(0, 0), h = onLoop(0, 0).forward;
    expect(slideStep(p, h, 0.01, () => true)).toEqual({ pos: p, heading: h, moved: 0 });
  });
});

describe('path planning', () => {
  it('plans round a U-shaped trap that the straight line runs into', () => {
    // A cup open toward −s: walls behind (+s), and on both sides; start inside, goal beyond its back.
    const cup = either(box(20, 22, -8, 8), box(5, 22, 8, 10), box(5, 22, -10, -8));
    const from: Street = { s: 15, offset: 0 }, to: Street = { s: 35, offset: 0 };
    const path = planPath(from, to, cup)!;
    expect(path).not.toBeNull();
    expect(path[0]).toEqual(from);
    expect(path[path.length - 1]).toEqual(to);
    for (const q of path) expect(cup(at(q.s, q.offset))).toBe(false);
    for (let i = 1; i < path.length; i++) expect(streetDistance(path[i - 1], path[i])).toBeLessThan(1.6);
    expect(Math.min(...path.map((q) => q.s))).toBeLessThan(5); // went out the open end
    expect(Math.max(...path.map((q) => Math.abs(q.offset)))).toBeGreaterThan(10); // and round the side
  });

  it('gives up (null) when the goal is walled in', () => {
    const ring = either(box(28, 30, -6, 6), box(40, 42, -6, 6), box(28, 42, 4, 6), box(28, 42, -6, -4));
    expect(planPath({ s: 10, offset: 0 }, { s: 35, offset: 0 }, ring, 12)).toBeNull();
  });

  it('follows a path a few metres ahead and knows when it is at the end', () => {
    const path = Array.from({ length: 21 }, (_, i) => ({ s: 100 + i, offset: 0 }));
    const f = pursue({ s: 103, offset: 0.5 }, path, 0);
    expect(f.index).toBe(3);
    expect(f.aim.s).toBeGreaterThan(105);
    expect(streetDistance({ s: 103, offset: 0.5 }, f.aim)).toBeLessThanOrEqual(NAV.pursue);
    expect(f.done).toBe(false);
    expect(pursue({ s: 119.5, offset: 0 }, path, 15).done).toBe(true);
    expect(pursue({ s: 103, offset: 9 }, path, 0).stray).toBeGreaterThan(NAV.stray);
  });
});

describe('the autopilot in the two cities', () => {
  const letterDirs = TOUR.map((l) => onLoop(l.s, l.offset).dir);
  const hubDir = onLoop(HUB.s, HUB.offset).dir;
  const idle = { forward: 0, turn: 0 };
  // Everything that stands, as scene.ts streetBlocked has it: the plan, the blocks behind it, the town past the avenues.
  const blocked = (p: Vec3) => isBlocked(p) || marginBlocked(p) || fabricBlocked(p);

  it('delivers every letter from the opening shot without ever getting stuck or walking into anything', () => {
    const start = onLoop(HUB.s, -6); // as Walk.tsx opens
    const s = createGame(start.dir, start.right, TOUR.length);
    const dt = 1 / 60;
    let t = 0, delivered = 0, lastProgress = 0, wanderedOff = 0, inside = 0, outOfLane = 0, carrying = -1;
    let legFrom = toStreet(s.pos);
    const streets = new Set<string>();
    for (let i = 0; i < 60 * 1200 && s.finishedFor < 0; i++) {
      stepGame(s, idle, dt, letterDirs, hubDir, blocked);
      t += dt;
      if (blocked(s.pos)) inside++; // counted, not asserted: this runs ~50,000 times
      if (s.carrying !== carrying) {
        // Each pickup and each delivery ends a leg: about as long as the streets make it, plus the pause and the turn.
        const from = legFrom, to = s.carrying >= 0 ? TOUR[s.carrying] : HUB;
        const leg = t - lastProgress;
        expect({ to, leg, slow: leg > seconds(from, to) * 1.25 + 5 }).toEqual({ to, leg, slow: false });
        legFrom = toStreet(s.pos);
        lastProgress = t;
        carrying = s.carrying;
      }
      if (s.justDelivered >= 0) delivered++;
      // Away from letters and the hub it stays on the streets, and out in the open loop in its lane (the promenade on the Embarcadero).
      const farFromStops = [...letterDirs, hubDir].every((d) => arc(s.pos, d) * R > 22);
      const here = toStreet(s.pos), on = streetUnder(here);
      if (on) streets.add(on.kind);
      if (farFromStops && !on) wanderedOff++;
      const corner = SIDE_STREETS.some((x) => Math.abs(loopGap(here.s, x.s)) < 12);
      if (farFromStops && !corner && on?.kind === 'loop' && Math.abs(here.offset - laneAt(here.s, s.nav!.way)) > 2) outOfLane++;
    }
    expect(inside).toBe(0);
    expect([...streets].sort()).toEqual(['avenue', 'loop', 'side']); // the round really turns off
    expect(outOfLane).toBe(0);
    expect(delivered).toBe(TOUR.length);
    expect(s.finishedFor).toBeGreaterThanOrEqual(0);
    expect(wanderedOff).toBe(0);
  }, 20_000);

  it('walks away from every landing within seconds, on open pavement, to the next letter', () => {
    for (const l of [...LANDINGS, OPENING]) {
      const { pos, heading } = landingPose(l), at = toStreet(pos);
      expect(['paving', 'sidewalk', 'asphalt']).toContain(groundAt(at.s, at.offset));
      for (const [ds, dof] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) expect(blocked(onLoop(at.s + ds!, at.offset + dof!).dir)).toBe(false);
      // As Walk.tsx sets the lion down: it rests a moment, then its rounds call. Every round's next letter, near or far.
      const s = createGame(pos, heading, TOUR.length);
      s.idleFor = RULES.idle - STAGE.diveSeconds - STAGE.restSeconds;
      let t = 0, left = Infinity, picked = false;
      for (let i = 0; i < 60 * 60 && (!picked || left === Infinity); i++) {
        stepGame(s, idle, 1 / 60, letterDirs, hubDir, blocked);
        t += 1 / 60;
        picked ||= s.carrying >= 0;
        if (left === Infinity && arc(s.pos, pos) * R > 3) left = t;
        expect(blocked(s.pos)).toBe(false);
      }
      expect({ l, away: left < STAGE.diveSeconds + STAGE.restSeconds + 3 }).toEqual({ l, away: true });
      expect({ l, picked }).toEqual({ l, picked: true });
    }
  });

  it('finds its way back from wherever a player left it: behind buildings, in courtyards, far off the road', () => {
    let runs = 0, worst = 0, inside = 0;
    for (let s0 = 5; s0 < LOOP; s0 += 41) {
      for (const o0 of [-60, -33, -20, 20, 33, 60]) {
        const p = onLoop(s0, o0);
        if (blocked(p.dir)) continue;
        runs++;
        const s = createGame(p.dir, runs % 2 ? p.forward : p.right, TOUR.length);
        let t = 0;
        for (let i = 0; i < 60 * 40 && s.carrying < 0; i++) {
          stepGame(s, idle, 1 / 60, letterDirs, hubDir, blocked);
          t += 1 / 60;
          if (blocked(s.pos)) inside++; // counted, not asserted: this runs ~100,000 times
        }
        expect({ s0, o0, picked: s.carrying >= 0 }).toEqual({ s0, o0, picked: true });
        worst = Math.max(worst, t - Math.min(...TOUR.map((l) => seconds({ s: s0, offset: o0 }, l))));
      }
    }
    expect(inside).toBe(0);
    expect(runs).toBeGreaterThan(70);
    // Over what the streets alone would take: feeling a way out of a yard with houses on every side, 17.8 s at worst.
    expect(worst).toBeLessThan(19);
  }, 20_000);

  it('brings a letter home from the city beyond the avenues, round whole blocks', () => {
    // Behind the arch's row, and from streets of the caps no side street leads straight to.
    for (const [s0, o0] of [[2, -60], [LOOP - 3, -88], [60, 117], [700, -117]]) {
      const p = onLoop(s0, o0);
      const s = createGame(p.dir, p.forward, TOUR.length);
      s.carrying = 0;
      let t = 0;
      for (let i = 0; i < 60 * 40 && s.carrying >= 0; i++) {
        stepGame(s, idle, 1 / 60, letterDirs, hubDir, blocked);
        t += 1 / 60;
      }
      expect(s.delivered[0]).toBe(true);
      expect(t).toBeLessThan(seconds({ s: s0, offset: o0 }, HUB) + 14);
    }
  });
});
