import { describe, expect, it } from 'vitest';
import type { Part } from './kit';
import { legFK, legIK, newPose, rng, wrapDelta } from './life-motion';
import {
  BIKE,
  BIRD_FLYING,
  BIRD_PERCHED,
  FLAG,
  FLUSH,
  FLUSH_GROUND,
  FLUSH_LAND,
  FLUSH_LEAVE,
  FLUSH_PERCH,
  FRISBEE,
  LEAF,
  PUFF,
  TOSS,
  TOSS_FLY,
  TOSS_HAND,
  TOSS_LANDED,
  arc,
  bannerAngles,
  busk,
  chain,
  clampToLead,
  crankAngle,
  flagAngles,
  flightPoint,
  flushPoint,
  frisbee,
  glance,
  isBanner,
  BANNER_TRIM,
  bannerTrim,
  isLantern,
  leafAt,
  leafFall,
  leafLife,
  lungeCurve,
  newBird,
  newFlush,
  newFrisbee,
  nodBeat,
  pedalFoot,
  perchBird,
  pickPerch,
  puffAt,
  run,
  runStride,
  stepBird,
  stepFlush,
  toss,
  wave,
  wheelAngle,
  wrapAngle,
  type Busk,
  type Hop,
  type Leaf,
  type Puff,
  type Toss,
} from './soul-motion';
import { LOOP } from './world';

const range = (a: number, b: number, step: number) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);

describe('arc and chain', () => {
  it('a throw starts and ends on the line and peaks halfway', () => {
    expect(arc(0, 2)).toBe(0);
    expect(arc(1, 2)).toBe(0);
    expect(arc(0.5, 2)).toBeCloseTo(2);
  });

  it('a chain of straight segments runs out along its axis', () => {
    const out = new Float64Array(10);
    chain([0, 0, 0, 0], 4, 0.5, out);
    expect(Array.from(out)).toEqual([0, 0, 0.5, 0, 1, 0, 1.5, 0, 2, 0]);
  });

  it('every link of a bent chain keeps its length', () => {
    const angles = [0.3, -0.5, 0.8], out = new Float64Array(8);
    chain(angles, 3, 0.4, out);
    for (let i = 0; i < 3; i++) expect(Math.hypot(out[2 * i + 2] - out[2 * i], out[2 * i + 3] - out[2 * i + 1])).toBeCloseTo(0.4);
  });

  it('folds angles into (−π, π]', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-0.5)).toBeCloseTo(-0.5);
    expect(wrapAngle(2 * Math.PI + 0.25)).toBeCloseTo(0.25);
  });
});

describe('flags and banners', () => {
  it('a flag barely moves at the hoist and snaps at the fly', () => {
    const n = 6, a = new Float64Array(n);
    let hoist = 0, fly = 0;
    for (const t of range(0, 20, 0.05)) {
      flagAngles(t, n, 0.7, a);
      hoist = Math.max(hoist, Math.abs(a[0] - FLAG.lean));
      fly = Math.max(fly, Math.abs(a[n - 1] - FLAG.lean));
    }
    expect(fly).toBeGreaterThan(2.5 * hoist);
    expect(fly).toBeLessThan(0.7); // a ripple, never folding back on itself
  });

  it('the wave travels from the hoist to the fly', () => {
    // The fly's turn follows the hoist's with a lag: it peaks later.
    const n = 6, a = new Float64Array(n);
    let tHoist = 0, tFly = 0, best0 = -1, best1 = -1;
    for (const t of range(0, (2 * Math.PI) / FLAG.speed, 0.001)) {
      flagAngles(t, n, 0, a);
      if (a[1] > best0) (best0 = a[1]), (tHoist = t);
      if (a[3] > best1) (best1 = a[3]), (tFly = t);
    }
    const period = (2 * Math.PI) / FLAG.speed;
    expect(((tFly - tHoist + period) % period) / period).toBeGreaterThan(0.2);
  });

  it('a banner sways gently, most at its free bottom', () => {
    const a = new Float64Array(3);
    let top = 0, bottom = 0;
    for (const t of range(0, 30, 0.05)) {
      bannerAngles(t, 3, 1.3, a);
      top = Math.max(top, Math.abs(a[0]));
      bottom = Math.max(bottom, Math.abs(a[2]));
    }
    expect(bottom).toBeGreaterThan(top);
    expect(bottom).toBeLessThan(0.2);
  });

  it("dresses the swaying banner like the painted one: hems and a crown, each on one strip", () => {
    for (const [w, h] of [[0.62, 1.32], [0.46, 0.92]] as const) {
      const strips = 3, seg = h / strips;
      const trim = bannerTrim(w, h, strips);
      expect(trim.length).toBe(BANNER_TRIM);
      for (const t of trim) {
        expect(t.k).toBeGreaterThanOrEqual(0);
        expect(t.k).toBeLessThan(strips);
        // Inside its strip (swings with it, never across a seam) and inside the cloth.
        expect(Math.abs(t.dy) + t.sh / 2).toBeLessThanOrEqual(seg / 2 + 1e-9);
        expect(Math.abs(t.dx) + t.sw / 2).toBeLessThanOrEqual(w / 2 + 1e-9);
      }
      const top = (t: (typeof trim)[number]) => t.k * seg + (seg / 2 - t.dy); // depth of a piece's centre from the banner's top
      const hems = trim.filter((t) => t.sw === w);
      expect(hems.map(top).sort((a, b) => a - b)[0]).toBeLessThan(0.15 * h);
      expect(hems.map(top).sort((a, b) => b - a)[0]).toBeGreaterThan(0.8 * h);
      // A crown: three points over a band, centred across the banner.
      const points = trim.filter((t) => t.sw < 0.1 * w);
      expect(points.length).toBe(3);
      expect(points.reduce((a, t) => a + t.dx, 0)).toBeCloseTo(0, 9);
      const band = trim.find((t) => t.sw > 0.3 * w && t.sw < w)!;
      for (const pt of points) expect(top(pt)).toBeLessThan(top(band));
    }
  });
});

describe('steam', () => {
  const p: Puff = { rise: 0, drift: 0, side: 0, size: 0 };

  it('a puff rises the whole way, leaning downwind', () => {
    let lastRise = -1, lastDrift = -1;
    for (const age of range(0, PUFF.life * 0.999, 0.05)) {
      puffAt(age, 0.3, p);
      expect(p.rise).toBeGreaterThanOrEqual(lastRise);
      expect(p.drift).toBeGreaterThanOrEqual(lastDrift);
      lastRise = p.rise;
      lastDrift = p.drift;
    }
    expect(lastRise).toBeGreaterThan(PUFF.rise * 0.95);
  });

  it('is born small, swells, then dissolves to nothing', () => {
    const born = puffAt(0, 0.3, p).size;
    const mid = puffAt(PUFF.life * 0.5, 0.3, p).size;
    const end = puffAt(PUFF.life * 0.9999, 0.3, p).size;
    expect(born).toBeGreaterThan(0);
    expect(mid).toBeGreaterThan(2 * born);
    expect(end).toBeLessThan(0.01);
  });

  it('loops: one puff can be reused forever', () => {
    const a = { ...puffAt(1.2, 0.5, p) };
    expect(puffAt(1.2 + PUFF.life, 0.5, p).rise).toBeCloseTo(a.rise);
  });
});

describe('leaves', () => {
  const l: Leaf = { ds: 0, dO: 0, h: 0, yaw: 0, rx: 0, rz: 0, scale: 0, landed: false };

  it('falls from where it let go, lands, lies still, then fades away', () => {
    const h0 = 6, seed = 2.4, T = h0 / leafFall(seed);
    leafAt(0, h0, seed, l);
    expect(l.ds).toBeCloseTo(0);
    expect(l.dO).toBeCloseTo(0);
    expect(l.h).toBeCloseTo(h0);
    leafAt(T * 0.5, h0, seed, l);
    expect(l.landed).toBe(false);
    expect(l.h).toBeCloseTo(h0 / 2);
    expect(l.scale).toBe(1);
    const landed = { ...leafAt(T + 0.5, h0, seed, l) };
    expect(landed.landed).toBe(true);
    expect(landed.h).toBeLessThan(0.05);
    expect(landed.rx).toBe(0); // lying flat
    const later = leafAt(T + LEAF.rest - 0.1, h0, seed, l);
    expect(later.ds).toBeCloseTo(landed.ds); // it does not slide once down
    expect(later.scale).toBe(1);
    expect(leafAt(leafLife(h0, seed), h0, seed, l).scale).toBe(0);
  });

  it('swirls and drifts with the breeze rather than dropping straight', () => {
    const h0 = 7, seed = 0.9, T = h0 / leafFall(seed);
    let wander = 0;
    for (const t of range(0, T, 0.1)) wander = Math.max(wander, Math.abs(leafAt(t, h0, seed, l).dO));
    expect(wander).toBeGreaterThan(0.3);
    expect(leafAt(T, h0, seed, l).ds).toBeGreaterThan(LEAF.wind * T - 2);
  });

  it('falls slowly, as leaves do', () => {
    for (const seed of [0, 1.3, 7.7]) {
      expect(leafFall(seed)).toBeGreaterThan(0.3);
      expect(leafFall(seed)).toBeLessThan(1);
    }
  });
});

describe('the busker', () => {
  const b: Busk = { sway: 0, lean: 0, bob: 0, tilt: 0, knee: 0 };

  it('sways side to side and leans back on the long note at the end of each phrase', () => {
    let left = 0, right = 0, back = 0, lift = 0;
    for (const t of range(0, 30, 0.02)) {
      busk(t, b);
      left = Math.max(left, b.sway);
      right = Math.min(right, b.sway);
      back = Math.min(back, b.lean);
      lift = Math.max(lift, b.tilt);
      expect(b.knee).toBeGreaterThan(0);
    }
    expect(left).toBeGreaterThan(0.04);
    expect(right).toBeLessThan(-0.04);
    expect(back).toBeLessThan(-0.1);
    expect(lift).toBeGreaterThan(0.25);
  });

  it('listeners nod forward only, in time', () => {
    for (const t of range(0, 5, 0.01)) {
      const n = nodBeat(t, 1);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(0.07);
    }
  });

  it('a coin leaves the hand on the forward swing, arcs, and lies in the case until the next toss', () => {
    const z: Toss = { phase: 0, u: 0, arm: 0 };
    expect(toss(0.1, 0, z).phase).toBe(TOSS_HAND);
    expect(z.arm).toBeLessThan(0); // the backswing
    toss(TOSS.wind + 0.01, 0, z);
    expect(z.phase).toBe(TOSS_FLY);
    expect(z.arm).toBeGreaterThan(0.5); // released on the way forward
    expect(toss(TOSS.wind + TOSS.flight / 2, 0, z).u).toBeCloseTo(0.5);
    expect(toss(TOSS.wind + TOSS.flight + 0.1, 0, z).phase).toBe(TOSS_LANDED);
    expect(toss(TOSS.period - 0.01, 0, z).phase).toBe(TOSS_LANDED);
    expect(toss(TOSS.period + 0.1, 0, z).phase).toBe(TOSS_HAND);
    expect(toss(3, 3, z).phase).toBe(toss(6, 0, z).phase);
  });
});

describe('frisbee', () => {
  const f = newFrisbee();
  const P = FRISBEE.flight + FRISBEE.hold;

  it('flies from one player to the other and back', () => {
    frisbee(0, f);
    expect(f.flying).toBe(true);
    expect(f.from).toBe(0);
    expect(f.along).toBeCloseTo(0);
    frisbee(FRISBEE.flight * 0.999, f);
    expect(f.along).toBeCloseTo(1, 2);
    frisbee(P + 0.01, f);
    expect(f.from).toBe(1);
    expect(f.along).toBeGreaterThan(0.99);
    frisbee(P + FRISBEE.flight * 0.999, f);
    expect(f.along).toBeCloseTo(0, 2);
    frisbee(2 * P + 0.01, f);
    expect(f.from).toBe(0);
  });

  it('floats in a slow arc that curves to the side, from hand to hand', () => {
    frisbee(0, f);
    expect(f.h).toBeCloseTo(FRISBEE.from);
    expect(f.side).toBeCloseTo(-FRISBEE.hand); // the thrower's right hand
    frisbee(FRISBEE.flight / 2, f);
    expect(f.h).toBeGreaterThan(FRISBEE.from + FRISBEE.lift * 0.9);
    expect(f.side).toBeGreaterThan(FRISBEE.curve * 0.9);
    frisbee(FRISBEE.flight * 0.9999, f);
    expect(f.h).toBeCloseTo(FRISBEE.to, 2);
    expect(f.side).toBeCloseTo(FRISBEE.hand, 2); // the catcher's right hand, facing back
  });

  it('the way back mirrors the way out', () => {
    const out = { ...frisbee(0.7, f) };
    frisbee(P + 0.7, f);
    expect(f.side).toBeCloseTo(-out.side);
    expect(f.along).toBeCloseTo(1 - out.along);
    expect(f.h).toBeCloseTo(out.h);
  });

  it('the catcher reaches before it arrives, holds, winds up and throws back', () => {
    expect(frisbee(0.2, f).reach[1]).toBe(0);
    expect(frisbee(FRISBEE.flight - 0.05, f).reach[1]).toBeGreaterThan(0.9);
    expect(frisbee(FRISBEE.flight + 0.05, f).flying).toBe(false);
    expect(f.reach[1]).toBeGreaterThan(0.9); // still has it up as it lands
    expect(frisbee(P - 0.25, f).arm[1]).toBeLessThan(-0.5); // wound up
    expect(frisbee(P + 0.1, f).arm[1]).toBeGreaterThan(0.5); // follow-through
    expect(f.reach[0]).toBe(0);
  });
});

describe('cycling', () => {
  it('turns the cranks slower than the wheels, by the gear', () => {
    expect(wheelAngle(10) / crankAngle(10)).toBeCloseTo(BIKE.ratio);
    // A brisk 4.5 m/s is a comfortable 40–90 rpm.
    const rpm = (crankAngle(4.5 * 60) / (2 * Math.PI));
    expect(rpm).toBeGreaterThan(40);
    expect(rpm).toBeLessThan(90);
  });

  it('the feet are on opposite pedals, the top one moving forward', () => {
    const l = { forward: 0, down: 0 }, r = { forward: 0, down: 0 };
    pedalFoot(0, 1, 1, l);
    pedalFoot(0, -1, 1, r);
    expect(l.down).toBeCloseTo(BIKE.bbDown - BIKE.crank); // left at the top
    expect(r.down).toBeCloseTo(BIKE.bbDown + BIKE.crank);
    expect((l.forward + r.forward) / 2).toBeCloseTo(BIKE.bbFwd);
    const next = pedalFoot(0.1, 1, 1, { forward: 0, down: 0 });
    expect(next.forward).toBeGreaterThan(l.forward);
  });

  it('the legs can reach the pedals all the way round, and the IK puts the feet on them', () => {
    const H = 1.75, thigh = 0.245 * H, shin = 0.225 * H, f = { forward: 0, down: 0 }, ik = { hip: 0, knee: 0 };
    for (const c of range(0, 2 * Math.PI, 0.1)) {
      for (const side of [1, -1]) {
        pedalFoot(c, side, H / 1.75, f);
        expect(Math.hypot(f.forward, f.down)).toBeLessThan(thigh + shin);
        legIK(thigh, shin, f.forward, f.down, ik);
        const [fw, dn] = legFK(thigh, shin, ik.hip, ik.knee);
        expect(fw).toBeCloseTo(f.forward, 3);
        expect(dn).toBeCloseTo(f.down, 3);
        expect(ik.knee).toBeGreaterThan(0.2); // never locked straight
      }
    }
  });
});

describe('running', () => {
  it('legs swing in opposition with the knees folding high, and the body bounces', () => {
    const p = newPose();
    let fold = 0, bobMin = Infinity, bobMax = -Infinity;
    for (const ph of range(0, 2 * Math.PI, 0.05)) {
      run(ph, 1, p);
      expect(p.hipL + p.hipR).toBeCloseTo(0.16);
      fold = Math.max(fold, p.kneeL, p.kneeR);
      bobMin = Math.min(bobMin, p.bob);
      bobMax = Math.max(bobMax, p.bob);
    }
    expect(fold).toBeGreaterThan(1.4);
    expect(bobMax - bobMin).toBeGreaterThan(0.06);
  });

  it('runs with the elbows bent hard', () => {
    const p = newPose();
    for (const ph of range(0, 2 * Math.PI, 0.3)) {
      run(ph, 1, p);
      expect(p.elbowL).toBeGreaterThan(1.4);
      expect(p.elbowR).toBeGreaterThan(1.4);
    }
  });

  it('a runner covers more ground per stride than a walker', () => {
    expect(runStride(1.75)).toBeGreaterThan(1.4);
  });
});

describe('reactions to the lion', () => {
  it('turns to look at the lion, the right way', () => {
    // Facing +s; lion to the right (+o) → head turns right (negative yaw); to the left → positive.
    expect(glance(0.5, 3, 0)).toBeLessThan(0);
    expect(glance(0.5, -3, 0)).toBeGreaterThan(0);
    expect(glance(3, 0, 0)).toBeCloseTo(0);
  });

  it('works whichever way they face, and across the loop seam', () => {
    expect(glance(-0.5, -3, Math.PI)).toBeLessThan(0); // facing −s, lion on −o: their right
    expect(glance(wrapDelta(1 - (LOOP - 1)), 3, 0)).toBeLessThan(0);
  });

  it('only when it is near, never past the neck, never behind them', () => {
    expect(glance(20, 3, 0)).toBe(0);
    expect(glance(-4, 0.2, 0)).toBe(0);
    expect(Math.abs(glance(0.01, 2, 0, 7, 1.1))).toBeLessThanOrEqual(1.1);
    expect(Math.abs(glance(0.5, 6.5, 0))).toBeLessThan(Math.abs(glance(0.5, 3, 0)));
  });

  it("the kid's wave is an arm raised high, waggling", () => {
    const w = { raise: 0, waggle: 0 };
    expect(wave(1, 0, w).raise).toBe(0);
    expect(w.waggle).toBe(0);
    wave(1, 1, w);
    expect(w.raise).toBeGreaterThan(2);
    let span = 0;
    for (const t of range(0, 1, 0.01)) span = Math.max(span, Math.abs(wave(t, 1, w).waggle));
    expect(span).toBeGreaterThan(0.3);
  });
});

describe('birds', () => {
  const perches = Float64Array.from([0, 0, 5, 10, 2, 6, 30, -5, 9, 400, 0, 4]);

  it('flies from perch to perch in an arc, landing exactly', () => {
    const h: Hop = { s: 0, o: 0, h: 0, heading: 0 };
    flightPoint(0, 0, 0, 5, 10, 2, 6, 2, h);
    expect([h.s, h.o, h.h]).toEqual([0, 0, 5]);
    flightPoint(0.5, 0, 0, 5, 10, 2, 6, 2, h);
    expect(h.h).toBeCloseTo(7.5);
    expect(h.heading).toBeCloseTo(Math.atan2(2, 10));
    flightPoint(1, 0, 0, 5, 10, 2, 6, 2, h);
    expect(h.s).toBeCloseTo(10);
    expect(h.h).toBeCloseTo(6);
  });

  it('crosses the loop seam the short way', () => {
    const h: Hop = { s: 0, o: 0, h: 0, heading: 0 };
    flightPoint(0.5, LOOP - 2, 0, 0, 2, 0, 0, 0, h);
    expect(Math.abs(wrapDelta(h.s))).toBeLessThan(0.01);
  });

  it('picks a perch near the lion, never the one it is on', () => {
    const r = rng(3);
    for (let i = 0; i < 50; i++) {
      const p = pickPerch(perches, 4, 2, 0, 15, 0, r);
      expect(p).toBe(1);
    }
    expect(pickPerch(perches, 4, 395, 0, 15, -1, r)).toBe(3);
    // Nothing in range: the nearest.
    expect(pickPerch(perches, 4, 200, 0, 15, -1, r)).toBe(2);
    expect(pickPerch(Float64Array.from([1, 1, 1]), 1, 0, 0, 10, 0, r)).toBe(-1);
  });

  it('sits, flies to a perch near the lion, and sits again', () => {
    const r = rng(9), b = newBird();
    perchBird(b, perches, 0, 1);
    expect(b.mode).toBe(BIRD_PERCHED);
    stepBird(b, 0.5, perches, 4, 45, -5, r);
    expect(b.mode).toBe(BIRD_PERCHED);
    stepBird(b, 0.6, perches, 4, 45, -5, r);
    expect(b.mode).toBe(BIRD_FLYING);
    expect(b.to).toBe(2);
    let steps = 0;
    while (b.mode === BIRD_FLYING && steps++ < 1000) stepBird(b, 0.05, perches, 4, 45, -5, r);
    expect(b.mode).toBe(BIRD_PERCHED);
    expect(b.at).toBe(2);
    expect([b.s, b.o, b.h]).toEqual([30, -5, 9]);
  });

  it('leaves a low perch early when the lion walks up', () => {
    const low = Float64Array.from([0, 0, 0.8, 10, 0, 5]);
    const b = newBird();
    perchBird(b, low, 0, 100);
    stepBird(b, 0.016, low, 2, 0.5, 0, rng(1));
    expect(b.mode).toBe(BIRD_FLYING);
  });
});

describe('the big dog and the pigeons', () => {
  const perches = Float64Array.from([0, -10, 7, 30, -10, 7]);

  it('pigeons land ahead of the dog, it lunges when it gets close, and they fly off', () => {
    const f = newFlush(), r = rng(4);
    f.wait = 0;
    let dogS = 0;
    stepFlush(f, 0.016, dogS, -3, 0, perches, 2, -4, -1, r);
    expect(f.phase).toBe(FLUSH_LAND);
    expect(f.spotS).toBeCloseTo(FLUSH.ahead);
    expect(f.spotO).toBeGreaterThanOrEqual(-4);
    expect(f.spotO).toBeLessThanOrEqual(-1);
    expect(f.perchS).toBe(0); // the nearest perch to the spot
    for (let t = 0; t < FLUSH.land + 0.1; t += 0.05) stepFlush(f, 0.05, dogS, -3, 0, perches, 2, -4, -1, r);
    expect(f.phase).toBe(FLUSH_GROUND);
    // The dog walks on toward them…
    let lunged = false;
    for (let i = 0; i < 200 && !lunged; i++) {
      dogS += 0.05 * 1.1;
      lunged = stepFlush(f, 0.05, dogS, -3, 0, perches, 2, -4, -1, r);
    }
    expect(lunged).toBe(true);
    expect(Math.hypot(f.spotS - dogS, f.spotO + 3)).toBeLessThan(FLUSH.bolt);
    expect(f.lunge).toBe(0);
    // …they burst up a moment later, and are back on the perch soon after.
    for (let t = 0; t < 0.4; t += 0.05) stepFlush(f, 0.05, dogS, -3, 0, perches, 2, -4, -1, r);
    expect(f.phase).toBe(FLUSH_LEAVE);
    for (let t = 0; t < FLUSH.leave + 0.1; t += 0.05) stepFlush(f, 0.05, dogS, -3, 0, perches, 2, -4, -1, r);
    expect(f.phase).toBe(FLUSH_PERCH);
    expect(f.wait).toBeGreaterThanOrEqual(FLUSH.wait);
  });

  it('they leave anyway if the dog never comes', () => {
    const f = newFlush(), r = rng(5);
    f.wait = 0;
    stepFlush(f, 0.016, 0, -3, 0, perches, 2, -4, -1, r);
    for (let t = 0; t < FLUSH.land + FLUSH.ground + 0.2; t += 0.05) stepFlush(f, 0.05, -50, -3, 0, perches, 2, -4, -1, r);
    expect(f.phase).toBe(FLUSH_LEAVE);
    expect(f.lunge).toBe(-1);
  });

  it('each pigeon glides from the perch to the ground and back up', () => {
    const f = newFlush(), at = { s: 0, o: 0, h: 0, heading: 0, flying: false };
    Object.assign(f, { spotS: 5, spotO: -2, perchS: 0, perchO: -10, perchH: 7 });
    flushPoint(f, 0, at);
    expect(at.h).toBe(7);
    expect(at.flying).toBe(false);
    Object.assign(f, { phase: FLUSH_LAND, t: 0 });
    expect(flushPoint(f, 0, at).h).toBeCloseTo(7);
    expect(at.flying).toBe(true);
    Object.assign(f, { phase: FLUSH_GROUND, t: 1 });
    flushPoint(f, 2, at);
    expect(at.h).toBe(0);
    expect(Math.hypot(at.s - 5, at.o + 2)).toBeLessThan(1);
    Object.assign(f, { phase: FLUSH_LEAVE, t: FLUSH.leave });
    expect(flushPoint(f, 1, at).h).toBeCloseTo(7, 1);
  });

  it('the lunge snaps on and eases off', () => {
    expect(lungeCurve(-1)).toBe(0);
    expect(lungeCurve(0)).toBe(0);
    expect(lungeCurve(0.3)).toBe(1);
    expect(lungeCurve(2)).toBe(0);
  });

  it('the lead holds the dog back', () => {
    const out = { s: 0, o: 0 };
    clampToLead(0, 0, 1, 0.5, 2, out);
    expect([out.s, out.o]).toEqual([1, 0.5]);
    clampToLead(0, 0, 6, 8, 2, out);
    expect(Math.hypot(out.s, out.o)).toBeCloseTo(2);
    expect(out.o / out.s).toBeCloseTo(8 / 6);
    clampToLead(LOOP - 1, 0, 3, 0, 2, out);
    expect(wrapDelta(out.s - (LOOP - 1))).toBeCloseTo(2);
  });
});

describe('finding lamps in the built world', () => {
  const p = (shape: Part['shape'], tone: Part['tone'], size: Part['size']): Part => ({ shape, tone, size, at: [0, 0, 0] });

  it("knows a lamp's banner from a flag panel or an awning", () => {
    expect(isBanner(p('box', 'columbia', [0.62, 1.32, 0.03]))).toBe(true); // College Walk
    expect(isBanner(p('box', 'columbia', [0.46, 0.92, 0.02]))).toBe(true); // street lamps
    expect(isBanner(p('box', 'columbia', [0.64, 1.5, 0.03]))).toBe(false); // a flag panel
    expect(isBanner(p('box', 'columbia', [2.6, 0.26, 0.03]))).toBe(false);
    expect(isBanner(p('box', 'cream', [0.62, 1.32, 0.03]))).toBe(false);
  });

  it("knows a lantern's glass from a window", () => {
    expect(isLantern(p('box', 'glass', [0.32, 0.48, 0.32]))).toBe(true);
    expect(isLantern(p('cylinder', 'glass', [0.3, 0.48, 0.3]))).toBe(true);
    expect(isLantern(p('box', 'glass', [1.2, 1.6, 0.05]))).toBe(false);
  });
});
