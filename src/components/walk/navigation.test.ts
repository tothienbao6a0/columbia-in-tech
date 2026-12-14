import { describe, expect, it, vi } from 'vitest';

// layout.ts imports '@/data/site'; vitest has no '@' alias configured, so point it at the real file.

import { RULES, createGame, stepGame } from './game';

/** Time budgets below were measured at walk 0.06 rad/s; scale them with the lion's actual pace. */
const PACE = 0.06 / RULES.walk;
import { HUB, LETTERS, isBlocked } from './layout';
import {
  NAV,
  arc,
  carrot,
  chooseWay,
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
  wayGap,
  type Street,
} from './navigation';
import { K, LOOP, R, onLoop, toStreet, zoneAt, type Vec3 } from './world';

const at = (s: number, offset: number) => onLoop(s, offset).dir;
/** A solid box on the street plan, s and offset ranges in metres. */
const box = (s0: number, s1: number, o0: number, o1: number) => (p: Vec3) => {
  const q = toStreet(p);
  return q.s >= s0 && q.s <= s1 && q.offset >= o0 && q.offset <= o1;
};
const either = (...fs: ((p: Vec3) => boolean)[]) => (p: Vec3) => fs.some((f) => f(p));

describe('the road', () => {
  it('takes the shorter way round the loop, and sticks with its choice near the halfway point', () => {
    expect(chooseWay(10, 60)).toBe(1);
    expect(chooseWay(10, LOOP - 20)).toBe(-1); // 30 m back beats LOOP − 30 m on
    expect(chooseWay(LOOP - 5, 15)).toBe(1); // across the seam
    expect(wayGap(10, LOOP - 20, -1)).toBeCloseTo(30);
    const half = LOOP / 2;
    expect(chooseWay(0, half - 2)).toBe(1);
    expect(chooseWay(0, half - 2, -1)).toBe(-1); // other way only 4 m longer: keep going
    expect(chooseWay(0, half - 20, -1)).toBe(1); // 40 m longer: turn round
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

  it('walks the promenade along Riverside, either way, easing over at its ends', () => {
    const mid = 260 * K;
    expect(zoneAt(mid)).toBe('riverside');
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
      heading = roadDirection(p, heading, goal, 1);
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

describe('the autopilot on the real Morningside', () => {
  const letterDirs = LETTERS.map((l) => onLoop(l.s, l.offset).dir);
  const hubDir = onLoop(HUB.s, HUB.offset).dir;
  const idle = { forward: 0, turn: 0 };

  it('delivers every letter from the opening shot without ever getting stuck or walking into anything', () => {
    const start = onLoop(HUB.s, -6); // as Walk.tsx opens
    const s = createGame(start.dir, start.right, LETTERS.length);
    const dt = 1 / 60;
    let t = 0, delivered = 0, lastProgress = 0, worstGap = 0, wanderedOff = 0, throughHedge = 0, carrying = -1;
    for (let i = 0; i < 60 * 900 * PACE && s.finishedFor < 0; i++) {
      stepGame(s, idle, dt, letterDirs, hubDir, isBlocked);
      t += dt;
      expect(isBlocked(s.pos)).toBe(false);
      if (s.carrying !== carrying) {
        // Each pickup and each delivery is progress; the longest wait between them is one leg.
        worstGap = Math.max(worstGap, t - lastProgress);
        lastProgress = t;
        carrying = s.carrying;
      }
      if (s.justDelivered >= 0) delivered++;
      // On the road, away from letters and the hub, it keeps to its lane (the promenade along Riverside).
      const farFromStops = [...letterDirs, hubDir].every((d) => arc(s.pos, d) * R > 22);
      const here = toStreet(s.pos);
      const riverside = zoneAt(here.s) === 'riverside';
      if (farFromStops && Math.abs(here.offset - laneAt(here.s, s.nav!.way)) > 2) wanderedOff++;
      // Never through the park's hedge and fence (offset −0.5 to −3) along Riverside.
      if (riverside && here.offset < -0.5 && here.offset > -3) throughHedge++;
    }
    expect(delivered).toBe(LETTERS.length);
    expect(s.finishedFor).toBeGreaterThanOrEqual(0);
    expect(t).toBeLessThan(12.5 * 60 * PACE); // ~11.3 min at walk 0.06 for 11 round trips
    expect(worstGap).toBeLessThan(75 * PACE); // the longest leg, hub to the far side of the planet, ~60 s at walk 0.06
    expect(wanderedOff).toBe(0);
    expect(throughHedge).toBe(0);
  });

  it('finds its way back from wherever a player left it: behind buildings, in courtyards, far off the road', () => {
    let runs = 0, worst = 0;
    for (let s0 = 5; s0 < LOOP; s0 += 41) {
      for (const o0 of [-60, -33, -20, 20, 33, 60]) {
        const p = onLoop(s0, o0);
        if (isBlocked(p.dir)) continue;
        runs++;
        const s = createGame(p.dir, runs % 2 ? p.forward : p.right, LETTERS.length);
        let t = 0;
        for (let i = 0; i < 60 * 20 * PACE && s.carrying < 0; i++) {
          stepGame(s, idle, 1 / 60, letterDirs, hubDir, isBlocked);
          t += 1 / 60;
          expect(isBlocked(s.pos)).toBe(false);
        }
        expect({ s0, o0, picked: s.carrying >= 0 }).toEqual({ s0, o0, picked: true });
        worst = Math.max(worst, t);
      }
    }
    expect(runs).toBeGreaterThan(80);
    // Feelers alone (no planning) take ~20 s from the worst spots, circling dead ends; planned, under 13 s.
    expect(worst).toBeLessThan(15 * PACE);
  });

  it('brings a letter home from behind Butler Library, the long way round the building', () => {
    // Straight across is through Butler; the way round its end is outside a tight planning window.
    for (const [s0, o0] of [[2, -60], [LOOP - 3, -90]]) {
      const p = onLoop(s0, o0);
      const s = createGame(p.dir, p.forward, LETTERS.length);
      s.carrying = 0;
      let t = 0;
      for (let i = 0; i < 60 * 40 && s.carrying >= 0; i++) {
        stepGame(s, idle, 1 / 60, letterDirs, hubDir, isBlocked);
        t += 1 / 60;
      }
      expect(s.delivered[0]).toBe(true);
      expect(t).toBeLessThan(25);
    }
  });
});
