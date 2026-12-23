import { describe, expect, it } from 'vitest';
import { BODY, Crowd, STEP, waveAt, yieldTo } from './crowd';
import { away, inside, keepOut } from './ground';
import { LATE, type Page, plan, twelve } from './plan';
import { random } from './random';
import { SHADOW, TALL, metre, toGround, toPage } from './view';

const page = (width: number, height: number): Page => {
  const pad = width > 700 ? 170 : 20, across = width > 700 ? 5 : 2, names = height * 2.8, rows = Math.ceil(29 / across) * 76, from = names + rows + 200, last = from + 700;
  return {
    width,
    height: from + 1500,
    words: [
      { left: 40, top: 20, right: 190, bottom: 44, air: 10 },
      { left: pad, top: height * 0.4, right: width - pad, bottom: height * 0.4 + 90, air: 18 },
      { left: pad, top: height * 0.4 + 90, right: width - pad * 1.6, bottom: height * 0.4 + 180, air: 18 },
      ...Array.from({ length: 29 }, (_, i) => {
        const left = 40 + (i % across) * (width / across), top = names + Math.floor(i / across) * 76;
        return { left, top, right: left + 120, bottom: top + 44, air: 12 };
      }),
      { left: pad, top: last, right: width - pad * 1.6, bottom: last + 90, air: 18 },
      { left: pad, top: last + 120, right: pad + 110, bottom: last + 180, air: 18 },
    ],
    streams: [
      { top: 0, bottom: height * 1.1, density: width < 700 ? 0.38 : 0.4, standing: 0.18, lie: 'thin' }, { top: height * 2, bottom: height * 2.6, density: 0.42, standing: 0.14, lie: 'grow' }, { top: height * 2.6, bottom: from, density: 0.02, standing: 0, lie: 'even' }],
    friends: { x: width * 0.6, y: height * 1.9 },
    gather: { top: from, bottom: from + 1400 },
  };
};
const run = (crowd: Crowd, seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds / STEP; i++) {
    crowd.step(-10, 60);
    each?.();
  }
};
const nearest = (crowd: Crowd) => {
  let best = Infinity;
  const near = crowd.people.filter((p) => p.z < 60).sort((a, b) => a.x - b.x);
  near.forEach((p, i) => {
    for (let j = i + 1; j < near.length && near[j]!.x - p.x < 1; j++) best = Math.min(best, Math.hypot(near[j]!.x - p.x, near[j]!.z - p.z));
  });
  return best;
};

describe('keepOut', () => {
  it('keeps every body and every shadow off the words', () => {
    const scale = metre(1440), words = { left: 300, top: 400, right: 900, bottom: 480 }, wall = keepOut(words, scale, 0);
    for (let px = 0; px < 1300; px += 13) {
      for (let py = 200; py < 800; py += 13) {
        const { x, z } = toGround(px, py, scale);
        if (inside(wall, x, z)) continue;
        for (let h = 0; h <= TALL; h += 0.1) {
          for (const at of [toPage(x, z, h, scale), toPage(x + SHADOW.x * h, z + SHADOW.z * h, 0, scale)]) {
            expect(at.x > words.left && at.x < words.right && at.y > words.top && at.y < words.bottom).toBe(false);
          }
        }
      }
    }
  });
});

describe('the first brunch', () => {
  it('is twelve people, each with room to stand', () => {
    const all = twelve({ x: 0, z: 0 }, 1, random(3));
    expect(all).toHaveLength(12);
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(BODY * 2)));
  });
});

describe('the crowd', { timeout: 60_000 }, () => {
  for (const [w, h] of [[1440, 900], [390, 844]] as const) {
    it(`never overlaps, never stands on a word, and walks like people at ${w}x${h}`, () => {
      const crowd = new Crowd(plan(page(w, h)));
      let closest = Infinity, sharpest = 0, onWords = 0, footing = 0, slips = 0, steps = 0, stuck = 0;
      run(crowd, 30, () => {
        closest = Math.min(closest, nearest(crowd));
        for (const p of crowd.people) {
          if (p.z > 60) continue;
          if (p.stream >= 0) for (const wall of crowd.square.walls) if (inside(wall, p.x, p.z)) onWords++;
          const moved = Math.hypot(p.x - p.px, p.z - p.pz);
          // The feet turn over with the ground covered, and with nothing else.
          footing = Math.max(footing, Math.abs(p.walked - p.pw - moved / Math.max(0.3, p.stride)));
          if (p.stream < 0 || p.doing !== 'walk') continue;
          steps++;
          sharpest = Math.max(sharpest, Math.abs(p.heading - p.ph) / STEP);
          const side = Math.abs((p.x - p.px) * Math.cos(p.heading) - (p.z - p.pz) * Math.sin(p.heading)) / STEP;
          if (side > 0.35) slips++;
          if (p.speed < 0.1) stuck++;
        }
      });
      expect(onWords).toBe(0);
      expect(footing).toBeLessThan(1e-9);
      expect(closest).toBeGreaterThan(BODY * 2 * 0.8);
      expect(sharpest).toBeLessThan(2.7);
      expect(slips / steps).toBeLessThan(0.02);
      expect(stuck / steps).toBeLessThan(0.06);
    });
  }

  it('is the same crowd from the same seed', () => {
    const [a, b] = [0, 1].map(() => {
      const c = new Crowd(plan(page(1440, 900)));
      run(c, 4);
      return c.people.map((p) => [p.x, p.z, p.walked]);
    });
    expect(a).toEqual(b);
  });

  it('makes way for a visitor and closes up again', () => {
    const crowd = new Crowd(plan(page(1440, 900)));
    run(crowd, 1);
    const at = { x: crowd.square.width / 2, z: 5 };
    crowd.visitor = { ...at, room: 1.5 };
    run(crowd, 5);
    let inIt = 0;
    run(crowd, 4, () => {
      for (const p of crowd.people) if (Math.hypot(p.x - at.x, p.z - at.z) < 1) inIt++;
    });
    expect(inIt / (4 / STEP)).toBeLessThan(0.25);
    crowd.visitor.room = 0;
    run(crowd, 14);
    for (const p of crowd.people) if (p.doing === 'stand' && p.z < 30) expect(Math.hypot(p.x - p.home!.x, p.z - p.home!.z)).toBeLessThan(0.4);
  });

  it('stays whole when the page changes size, either way', () => {
    const crowd = new Crowd(plan(page(1440, 900)));
    run(crowd, 2);
    for (const [w, h] of [[1100, 900], [390, 844], [1920, 1080], [1440, 900]] as const) {
      crowd.resize(plan(page(w, h)));
      expect(nearest(crowd)).toBeGreaterThan(0.25);
      run(crowd, 1);
      expect(nearest(crowd)).toBeGreaterThan(BODY * 2 * 0.75);
      for (const p of crowd.people) if (p.stream >= 0) for (const wall of crowd.square.walls) expect(inside(wall, p.x, p.z)).toBe(false);
    }
  });

  it('gives a visitor exactly the ground he takes', () => {
    const v = { x: 0, z: 0, room: 1.5 };
    expect(Math.hypot(...Object.values(yieldTo({ x: 0.2, z: 0 }, v)))).toBeGreaterThan(1.4);
    expect(yieldTo({ x: 9, z: 0 }, v)).toEqual({ x: 9, z: 0 });
  });

  it('spreads the first street evenly, and it stays so', () => {
    const crowd = new Crowd(plan(page(1440, 900)));
    run(crowd, 45);
    const street = crowd.people.filter((p) => p.z > 0 && p.z < 30 && p.x > 0 && p.x < crowd.square.width);
    const around = street.map((p) => street.filter((q) => Math.hypot(p.x - q.x, p.z - q.z) < 2).length).sort((a, b) => b - a);
    expect(around[Math.floor(around.length / 10)]).toBeLessThan(14);
    expect(crowd.people.filter((p) => p.stream === 0 && p.wheels)).toHaveLength(1);
    // Those standing about in it are of the street too, so none of them brings a second wheelchair.
    expect(street.every((p) => p.street)).toBe(true);
    expect(crowd.people.filter((p) => !p.street)).toHaveLength(crowd.square.spots.length - crowd.square.gathering);
  });

  it('has somebody near a name stop, wave and walk on', () => {
    const crowd = new Crowd(plan(page(1440, 900)));
    run(crowd, 1);
    const who = crowd.hail({ x: 18, z: 5 }, 0, 25)!;
    let highest = 0, moving = 0;
    run(crowd, 7, () => {
      highest = Math.max(highest, waveAt(who.hailed));
      if (who.hailed > 0 && Math.hypot(who.x - who.px, who.z - who.pz) / STEP > 0.3) moving++;
    });
    expect(highest).toBe(1);
    expect(moving).toBeLessThan(10);
    expect([who.doing, who.hailed]).toEqual(['walk', -1]);
    expect(who.speed).toBeGreaterThan(0.5);
  });

  it('lets people come late to the gathering, by a way kept clear', () => {
    for (const [w, h] of [[1440, 900], [390, 844]] as const) {
      const crowd = new Crowd(plan(page(w, h))), late = crowd.people.filter((p) => p.home?.way), { walls } = crowd.square;
      expect(late).toHaveLength(LATE);
      const z = late[0]!.home!.z;
      let onWords = 0;
      for (let i = 0; i < 45 / STEP; i++) {
        crowd.step(z - 14, z + 8);
        for (const p of late) if (walls.some((wall) => away(wall, p.x, p.z) < -0.05)) onWords++;
      }
      expect(onWords).toBe(0);
      expect(late.filter((p) => p.doing === 'stand' && p.speed < 0.1)).toHaveLength(LATE);
      crowd.step(-10, 30);
      expect(late.every((p) => p.doing === 'walk')).toBe(true);
    }
  });

  it('leaves out whoever there is no room for', () => {
    const tight = page(390, 844);
    tight.streams[0]!.density = 4;
    const crowd = new Crowd(plan(tight));
    expect(crowd.people.every((p) => p.doing !== 'walk' || p.with || p.way.length > 0)).toBe(true);
    run(crowd, 0.5);
  });

  it('is quick', () => {
    const crowd = new Crowd(plan(page(1440, 900)));
    const t = performance.now();
    run(crowd, 10);
    const each = (performance.now() - t) / (10 / STEP);
    expect(each).toBeLessThan(25);
  });
});
