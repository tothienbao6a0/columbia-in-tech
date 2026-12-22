import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BODY, leapHeight } from './climb';
import { buildWorld } from './layout';
import { OPENING, landingPose } from './stage';
import { ADDRESSES, FLOW, RUSH, allowed, alongWay, better, clock, createRush, endRush, layLetters, pickAddress, readBest, startRush, stepRush, type Mover, type Rush } from './rush';
import { buildTerrain, TERRAIN } from './terrain';
import { wallOf } from './climb';
import { onLoop, toStreet, type Vec3 } from './world';

const dt = 1 / 60;
const terrain = buildTerrain(THREE, buildWorld());
const solid = (p: Vec3, h: number) => terrain.spansAt(p, 0.5).some((s) => s.bottom < h + 0.6 && s.top > h - 0.6);
const clear = () => false;
/** Always the same dice. */
const dice = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const start = landingPose(OPENING);
const mover = (o: Partial<Mover> = {}): Mover => ({ pos: start.pos, heading: start.heading, alt: 0, speed: 12, beats: [], roars: false, ...o });
const kinds = (r: Rush) => r.beats.map((b) => b.kind);
const put = (r: Rush, o: Partial<Mover> = {}) => stepRush(r, mover({ pos: r.at!, ...o }), clear, dt);

describe('where letters go', () => {
  it('has open doors: every address can be stood at', () => {
    for (const a of ADDRESSES) {
      const at = onLoop(a.s, a.offset).dir;
      expect({ a, blocked: wallOf(terrain.spansAt(at, TERRAIN.wallMargin), 0) }).toEqual({ a, blocked: null });
    }
  });

  it('hangs letters on every way, none inside anything, every one in reach of a run or a pounce', () => {
    const highest = leapHeight(BODY.pounce[0]) + RUSH.chest + RUSH.catch / RUSH.tall;
    for (const a of ADDRESSES)
      for (const b of ADDRESSES) {
        if (a === b || alongWay(a, b).length < RUSH.near) continue;
        const ls = layLetters(a, b, solid);
        expect(ls.length).toBeGreaterThan(3);
        for (const l of ls) {
          expect(solid(l.at, l.h)).toBe(false);
          expect(l.h).toBeLessThan(highest);
        }
      }
  });

  it('sends you somewhere worth the run, on ahead rather than back, and not where you have just been', () => {
    const r = startRush(createRush(dice()), start.pos, start.heading, clear);
    const seen: string[] = [];
    let pos = start.pos;
    for (let i = 0; i < 40; i++) {
      const a = pickAddress(r, pos, start.heading), way = alongWay(toStreet(pos), a);
      expect(way.length).toBeGreaterThan(RUSH.near * 0.6);
      expect(way.length).toBeLessThan(RUSH.far * 1.8);
      const key = `${a.s},${a.offset}`;
      expect(seen.slice(-3)).not.toContain(key);
      seen.push(key);
      r.recent = [a, ...r.recent].slice(0, 6);
      pos = onLoop(a.s, a.offset).dir;
    }
    expect(new Set(seen).size).toBeGreaterThan(5);
  });
});

describe('the run', () => {
  it('counts a row of addresses in time, breaks it when late, and still takes the letters', () => {
    const r = startRush(createRush(dice()), start.pos, start.heading, clear);
    r.carried = 5;
    put(r);
    expect(r.beats.find((b) => b.kind === 'deliver')).toEqual({ kind: 'deliver', inTime: true, streak: 1 });
    put(r);
    expect([r.streak, r.reached, r.carried]).toEqual([2, 2, 0]);
    expect(r.delivered).toBeGreaterThanOrEqual(5);
    r.left = dt / 2;
    stepRush(r, mover(), clear, dt);
    expect(kinds(r)).toContain('late');
    expect(r.streak).toBe(0);
    stepRush(r, mover(), clear, dt);
    expect(kinds(r)).not.toContain('late'); // told once
    r.carried = 3;
    const had = r.delivered;
    put(r);
    expect(r.delivered).toBeGreaterThanOrEqual(had + 3);
    expect([r.streak, r.longest]).toEqual([0, 2]);
  });

  it('starts down the street: no corners until the third address', () => {
    for (let seed = 1; seed < 40; seed++) {
      const r = startRush(createRush(dice(seed)), start.pos, start.heading, clear);
      expect(Math.abs(r.address!.offset)).toBeLessThan(10);
      put(r);
      expect(Math.abs(r.address!.offset)).toBeLessThan(10);
    }
  });

  it('is over after the last address, keeps the best, and starts afresh', () => {
    const r = startRush(createRush(dice()), start.pos, start.heading, clear);
    for (let i = 0; i < RUSH.addresses; i++) (r.carried = 2), put(r);
    expect(r.state).toBe('done');
    expect(kinds(r)).toContain('finish');
    expect(r.best!.letters).toBe(r.delivered);
    const best = r.best;
    startRush(r, start.pos, start.heading, clear);
    expect([r.state, r.reached, r.delivered, r.best]).toEqual(['on', 0, 0, best]);
    endRush(r);
    expect([r.state, r.letters.length, r.at, r.flow]).toEqual(['idle', 0, null, 0]);
  });

  it('gives a fair clock: a run is enough while you learn, never a stroll; from the hard one on it takes more than a sprint in a straight line', () => {
    const r = startRush(createRush(dice()), start.pos, start.heading, clear);
    const way = alongWay(toStreet(start.pos), r.address!);
    expect(way.length / 10.5).toBeLessThan(r.limit);
    expect(way.length / 4).toBeGreaterThan(r.limit);
    for (const length of [70, 110, 150])
      for (const corners of [0, 1, 2]) {
        const way = { length, corners };
        // Every address on is tighter than the one before, until it is as tight as it gets; and it can be made.
        for (let n = 1; n <= RUSH.hard; n++) expect(allowed(way, n)).toBeLessThan(allowed(way, n - 1));
        expect(allowed(way, RUSH.addresses - 1)).toBe(allowed(way, RUSH.hard));
        expect(length / 21).toBeLessThan(allowed(way, RUSH.hard));
        expect(allowed(way, 9, true)).toBe(allowed(way, 9) + RUSH.about); // time to turn round
        expect(length / 10.5).toBeGreaterThan(allowed(way, RUSH.hard) - RUSH.corner * corners);
      }
  });
});

describe('letters and flow', () => {
  const one = (h = 1) => {
    const r = startRush(createRush(dice()), start.pos, start.heading, clear);
    r.letters = [{ at: start.pos, h, caught: -1, called: -1 }];
    return r;
  };
  it('are caught in passing, a quick run of them counted, one overhead only in the air', () => {
    const r = one();
    r.letters.push({ at: start.pos, h: 1.3, caught: -1, called: -1 });
    stepRush(r, mover(), clear, dt);
    expect(r.beats).toEqual([{ kind: 'catch', run: 0 }, { kind: 'catch', run: 1 }]);
    const high = one(3.1); // the top of an arc
    stepRush(high, mover(), clear, dt);
    expect(high.carried).toBe(0);
    stepRush(high, mover({ alt: 1.5 }), clear, dt);
    expect(high.carried).toBe(1);
  });
  it('come to a roar from down the street, and always arrive', () => {
    const r = one();
    const st = toStreet(start.pos);
    r.letters[0].at = onLoop(st.s + RUSH.call - 2, st.offset).dir;
    stepRush(r, mover({ roars: true }), clear, dt);
    for (let i = 0; i < 60 && !r.carried; i++) stepRush(r, mover(), clear, dt);
    expect(r.carried).toBe(1);
  });
  it('builds with style, drains with time, faster standing about, and stays 0 to 1', () => {
    const r = one();
    r.letters = [];
    stepRush(r, mover({ beats: [{ kind: 'pounce', chain: 1 }] }), clear, dt);
    const plain = r.flow;
    r.flow = 0;
    stepRush(r, mover({ beats: [{ kind: 'pounce', chain: 3 }] }), clear, dt);
    expect(r.flow).toBeGreaterThan(plain * 2);
    for (let i = 0; i < 30; i++) stepRush(r, mover({ beats: [{ kind: 'bounce' }, { kind: 'vault' }] }), clear, dt);
    expect(r.flow).toBeLessThanOrEqual(1);
    const left = (speed: number) => {
      r.flow = 1;
      for (let i = 0; i < 60; i++) stepRush(r, mover({ speed }), clear, dt);
      return r.flow;
    };
    expect(left(12)).toBeCloseTo(1 - FLOW.drain, 2);
    expect(left(0)).toBeCloseTo(1 - FLOW.idle, 2);
  });
});

describe('the best run', () => {
  it('is most letters, then least time', () => {
    expect(better({ letters: 3, time: 99 }, null)).toBe(true);
    expect(better({ letters: 30, time: 99 }, { letters: 29, time: 9 })).toBe(true);
    expect(better({ letters: 30, time: 99 }, { letters: 30, time: 98 })).toBe(false);
  });
  it('reads back what was saved and nothing else', () => {
    expect(readBest(JSON.stringify({ letters: 40, time: 170.5 }))).toEqual({ letters: 40, time: 170.5 });
    for (const bad of [null, '', '{', '4', '{"letters":"4","time":3}', '{"letters":4,"time":0}', '[]']) expect(readBest(bad)).toBeNull();
    expect(clock(170.9)).toBe('2:50');
    expect(clock(9)).toBe('0:09');
  });
});

describe('the way to an address', () => {
  it('ends at the address itself, not at the middle of the road beside it: the arrow once led players past the door', () => {
    for (const to of ADDRESSES)
      for (const from of [{ s: to.s - 5, offset: 0 }, { s: to.s + 3, offset: -3 }, { s: to.s + 90, offset: 2 }]) {
        const end = alongWay(toStreet(onLoop(from.s, from.offset).dir), to).at(9999);
        expect(Math.hypot(end.s - to.s, end.offset - to.offset), `${to.s} from ${from.s}`).toBeLessThan(RUSH.reach / 2);
      }
  });
});
