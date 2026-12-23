import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { RULES, arc, createGame } from './game';
import { buildWorld } from './layout';
import { HUB, TOUR } from './layout';
import { NOTHING, createProwl, poseOf, stepProwl, type Command, type Ground } from './prowl';
import { wallAt } from './climb';
import { marginParts } from './margin';
import { tangent } from './navigation';
import { RUN } from './run';
import { buildTerrain, type Span, type Terrain } from './terrain';
import { R, onLoop, toStreet, type Vec3 } from './world';

const dt = 1 / 60;
const rounds = { stops: TOUR.map((l) => onLoop(l.s, l.offset).dir), hub: onLoop(HUB.s, HUB.offset).dir };
const open: Terrain = { count: 0, spansAt: () => [] };
/** A flat world with something standing where `at` says, by metres along the loop and off it. */
const standing = (at: (s: number, o: number, margin: number) => Span[]): Terrain => ({
  count: 1,
  spansAt(dir, margin = 0) {
    const st = toStreet(dir), s = st.s > 400 ? st.s - 2 * Math.PI * R : st.s;
    return at(s, st.offset, margin);
  },
});
const wall = (from: number, to: number, top: number) => standing((s, _o, m) => (s > from - m && s < to + m ? [{ bottom: 0, top }] : []));

function lion(terrain: Terrain, at = { s: 0, offset: 0 }) {
  const f = onLoop(at.s, at.offset), g = createGame(f.dir, f.forward, 0), p = createProwl();
  g.idleFor = 0;
  const ground: Ground = { terrain, ready: true, streets: () => false };
  const beats: string[] = [];
  const go = (c: Partial<Command>, seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds / dt); i++) {
      stepProwl(p, g, { ...NOTHING, ...c, leap: !!c.leap && i === 0 }, 0, ground, rounds, dt);
      beats.push(...p.beats.map((b) => b.kind));
      each?.();
    }
  };
  return { g, p, go, beats, ground, s: () => ((toStreet(g.pos).s + 400) % (2 * Math.PI * R)) - 400 };
}

describe('the played lion', () => {
  it('covers the ground its speed says, and says how far for the paws', () => {
    const l = lion(open);
    l.go({ forward: 1, sprint: true }, 2);
    const a = [...l.g.pos] as Vec3, t = l.g.travel;
    l.go({ forward: 1, sprint: true }, 1);
    expect(arc(a, l.g.pos) * R).toBeCloseTo(RUN.sprint, 0);
    expect(l.g.travel - t).toBeCloseTo(arc(a, l.g.pos) * R, 1);
    expect(poseOf(l.p, l.g).pace).toBeCloseTo(RUN.sprint, 0);
  });

  it('jumps on a press just before it lands, and just after it runs off an edge', () => {
    const l = lion(open);
    l.go({ forward: 1 }, 1);
    l.go({ forward: 1, leap: true, held: true }, 0.7);
    while (l.p.body.vAlt > -8.5 && l.p.body.airborne) l.go({ forward: 1 }, dt); // a tenth of a second or so above the ground
    expect(l.p.body.airborne).toBe(true);
    l.go({ forward: 1, leap: true, held: true }, 0.4);
    expect(l.beats.filter((b) => b === 'pounce')).toHaveLength(2);
    expect(l.p.body.chain).toBe(2); // and it chained

    const roof = lion(standing((s) => (s < 6 ? [{ bottom: 0, top: 5 }] : [])));
    roof.p.body.alt = 5;
    while (!roof.p.body.airborne) roof.go({ forward: 1 }, dt);
    roof.go({ forward: 1 }, 0.06);
    roof.go({ forward: 1, leap: true, held: true }, 0.15);
    expect(roof.beats).toContain('pounce');
  });

  it('chains three pounces, each longer than the last, and loses the chain by waiting', () => {
    const l = lion(open);
    l.go({ forward: 1, sprint: true }, 1.5);
    const lengths: number[] = [];
    for (let i = 0; i < 3; i++) {
      const from = l.g.travel;
      l.go({ forward: 1, sprint: true, leap: true, held: true }, 0.1);
      while (l.p.body.airborne) l.go({ forward: 1, sprint: true, held: true }, dt);
      lengths.push(l.g.travel - from);
    }
    expect(lengths[1]).toBeGreaterThan(lengths[0]);
    expect(lengths[2]).toBeGreaterThan(lengths[1]);
    expect(lengths[0]).toBeGreaterThan(10);
    l.go({ forward: 1 }, 0.6);
    expect(l.p.body.chain).toBe(0);
  });

  it('goes higher the longer the key is held', () => {
    const top = (hold: number) => {
      const l = lion(open);
      let most = 0;
      l.go({ leap: true, held: true }, hold, () => (most = Math.max(most, l.p.body.alt)));
      l.go({ turn: 0.01 }, 1, () => (most = Math.max(most, l.p.body.alt)));
      return most;
    };
    expect(top(0.5)).toBeGreaterThan(top(0.08) * 1.6);
  });

  it('vaults a car without breaking stride', () => {
    const l = lion(wall(12, 14, 1.45));
    let slowest = Infinity;
    l.go({ forward: 1 }, 0.8);
    l.go({ forward: 1 }, 1.4, () => (slowest = Math.min(slowest, l.p.run.v)));
    expect(l.beats).toContain('vault');
    expect(l.beats).not.toContain('wall');
    expect(slowest).toBeGreaterThan(RUN.top * 0.9);
    expect(l.s()).toBeGreaterThan(18);
  });

  it('runs up a tower with the speed it brought and bursts over the top still running', () => {
    const slow = lion(wall(4, 40, 9)), fast = lion(wall(16, 40, 9));
    const climbFor = (l: ReturnType<typeof lion>, sprint: boolean) => {
      while (!l.p.body.onWall) l.go({ forward: 1, sprint }, dt);
      let t = 0;
      while (l.p.body.onWall && t < 5) l.go({ forward: 1, sprint }, dt), (t += dt);
      return t;
    };
    expect(climbFor(fast, true)).toBeLessThan(climbFor(slow, false) * 0.92);
    expect(fast.p.run.v).toBeGreaterThan(5);
    fast.go({ forward: 1 }, 1);
    expect(fast.p.body.alt).toBeCloseTo(9, 5);
  });

  it('meets a wall at a slant and runs along it, not up it and not to a stop', () => {
    const l = lion(standing((_s, o, m) => (o > 4 - m ? [{ bottom: 0, top: 20 }] : [])));
    l.go({ forward: 1, turn: -1 }, 0.18);
    l.go({ forward: 1 }, 2.5);
    expect(l.beats).not.toContain('wall');
    expect(l.p.run.v).toBeGreaterThan(8);
    expect(l.s()).toBeGreaterThan(15);
  });

  it('leaping beside a wall runs along it for a moment, and kicks off it away from the wall', () => {
    const l = lion(standing((_s, o, m) => (o > 1 - m ? [{ bottom: 0, top: 20 }] : [])));
    l.go({ forward: 1, sprint: true }, 1);
    l.go({ forward: 1, sprint: true, leap: true, held: true }, 0.5);
    expect(l.beats).toContain('wallrun');
    expect(l.p.body.side).toBe(1);
    l.go({ forward: 1, sprint: true, leap: true, held: true }, 0.3);
    expect(l.beats).toContain('kick');
    expect(toStreet(l.g.pos).offset).toBeLessThan(-0.5);
  });

  it('skids to a stop on the back key, then whips round and runs the other way', () => {
    const l = lion(open);
    l.go({ forward: 1, sprint: true }, 2);
    const at = l.s();
    let slid = 0, furthest = at;
    l.go({ forward: -1 }, 1.4, () => ((slid = Math.max(slid, l.p.run.skid)), (furthest = Math.max(furthest, l.s()))));
    expect(slid).toBeGreaterThan(0.8);
    expect(furthest - at).toBeGreaterThan(1.5); // it had weight
    expect(l.s()).toBeLessThan(furthest - 3);
    expect(l.p.run.v).toBeGreaterThan(5);
  });

  it('goes back to its rounds when left, and comes to hand at the speed it was going', () => {
    const l = lion(open);
    l.go({ forward: 1 }, 1);
    l.go({}, RULES.idle + 1.5);
    expect(l.p.played).toBe(false);
    expect(l.g.moving).toBeGreaterThan(0.2);
    const v = l.p.run.v;
    l.go({ forward: 1 }, dt);
    expect(l.p.played).toBe(true);
    expect(Math.abs(l.p.run.v - v)).toBeLessThan(1);
  });

  it('holds the breath while the key is down, and roars harder the longer it was held and the higher he stands', () => {
    const power = (hold: number, alt = 0) => {
      const l = lion(alt ? standing(() => [{ bottom: 0, top: alt }]) : open);
      l.p.body.alt = alt;
      let roars = 0;
      l.go({ turn: 0.01 }, 0.1);
      stepProwl(l.p, l.g, { ...NOTHING, roar: true, roarHeld: hold > 0 }, 0, l.ground, rounds, dt);
      l.go({ roarHeld: true }, hold, () => (roars += l.p.roars ? 1 : 0));
      expect(roars).toBe(0);
      l.go({}, 0.5, () => (roars += l.p.roars ? 1 : 0));
      expect(roars).toBe(1);
      return l.p.power;
    };
    expect(power(1.3)).toBeGreaterThan(power(0) * 3);
    expect(power(1.3, 30)).toBeGreaterThan(power(1.3) * 1.7);
  });

  it('roars when told to, not again until it has its breath back', () => {
    const l = lion(open);
    let roars = 0;
    l.go({ roar: true }, 1.3, () => (roars += l.p.roars ? 1 : 0));
    expect(roars).toBe(1);
    expect(poseOf(l.p, l.g).roar).toBe(-1);
  });
});

describe('the played lion in the two cities', () => {
  const terrain = buildTerrain(THREE, buildWorld());
  const ground: Ground = { terrain, ready: true, streets: () => false };

  it('is never stuck: from anywhere on the loop, any way it faces, forward always gets somewhere', () => {
    let worst = Infinity;
    for (let i = 0; i < 90; i++) {
      const f = onLoop((i * 2 * Math.PI * R) / 90, ((i * 7) % 11) - 5), g = createGame(f.dir, f.forward, 0), p = createProwl();
      g.idleFor = 0;
      const a = i * 2.399, h = f.forward.map((v, k) => v * Math.cos(a) + f.right[k] * Math.sin(a)) as Vec3;
      g.heading = h;
      let path = 0;
      let last = 0, still = 0, stillest = 0;
      for (let t = 0; t < 60 * 5; t++) {
        const alt = p.body.alt;
        stepProwl(p, g, { ...NOTHING, forward: 1 }, 0, ground, rounds, dt);
        const d = Math.abs(g.travel - last) + Math.abs(p.body.alt - alt);
        last = g.travel;
        path += d;
        still = d < 0.01 ? still + dt : 0;
        stillest = Math.max(stillest, still);
      }
      worst = Math.min(worst, path);
      expect(stillest, `start ${i}`).toBeLessThan(0.7);
    }
    expect(worst).toBeGreaterThan(15);
  }, 60_000);

  it('climbs the Flatiron', () => {
    const f = onLoop(0, 0), g = createGame(f.dir, f.right, 0), p = createProwl();
    g.idleFor = 0;
    let peak = 0;
    for (let i = 0; i < 60 * 8; i++) {
      stepProwl(p, g, { ...NOTHING, forward: 1 }, 0, ground, rounds, dt);
      peak = Math.max(peak, p.body.alt);
    }
    expect(peak).toBeGreaterThan(20);
  });

  it('is never pinned: standing where a balcony or a rail already overlaps it, it eases out and runs on', () => {
    // Two spots behind the street where a run once ended for good: a step was refused for ending inside, and every step was too short to end outside.
    const town = buildTerrain(THREE, [...buildWorld(), ...marginParts({ small: false })]);
    for (const [s, offset, alt] of [[386.4, -59.9, 0], [294.6, 67, 2.8]]) {
      const f = onLoop(s, offset), g = createGame(f.dir, f.forward, 0), p = createProwl();
      expect(wallAt(town, f.dir, alt)).toBe(true);
      g.idleFor = 0;
      p.body.alt = alt;
      g.heading = tangent(g.pos, onLoop(offset > 0 ? 286 : 371.6, offset > 0 ? 55 : -47.9).dir);
      for (let i = 0; i < 90; i++) stepProwl(p, g, { ...NOTHING, forward: 1, sprint: true }, 0, { terrain: town, ready: true, streets: () => false }, rounds, dt);
      expect(arc(g.pos, f.dir) * R, `from ${s}`).toBeGreaterThan(2);
    }
  });
});
