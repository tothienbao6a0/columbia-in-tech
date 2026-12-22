import { describe, expect, it } from 'vitest';
import {
  GAITS,
  GALLOP_CADENCE,
  GATHERED,
  LEGS,
  LION_SCALE,
  ROAR,
  TAIL_CURL,
  TAIL_REST,
  blendGait,
  blink,
  createBodyPose,
  createGaitBlend,
  createLeap,
  gaitBody,
  gaitWeights,
  glance,
  leapShape,
  pawFrom,
  pawPath,
  roarAt,
  solveLeg,
  spring,
  springStep,
  tailStep,
  toSegment,
  twoBone,
  weightShift,
  type TailDrive,
} from './lion-motion';

const W = () => new Float64Array(3);
const buf = (n: number) => new Float64Array(n);
const BAD = [NaN, Infinity, -Infinity, 0, -0, 1e9, -1e9];

/** The gait at a ground speed in m/s. */
const blendAt = (mps: number) => blendGait(gaitWeights(mps, W()), mps / LION_SCALE, createGaitBlend());

describe('gait weights and blend', () => {
  it('stalks slow, trots between, gallops fast, and always sums to 1', () => {
    expect([...gaitWeights(0, W())]).toEqual([1, 0, 0]);
    expect([...gaitWeights(4, W())]).toEqual([0, 1, 0]);
    expect([...gaitWeights(12, W())]).toEqual([0, 0, 1]);
    for (let s = -4; s <= 30; s += 0.1) {
      const w = gaitWeights(s, W());
      expect(w[0] + w[1] + w[2]).toBeCloseTo(1, 12);
      expect(Math.min(...w)).toBeGreaterThanOrEqual(0);
    }
    for (const b of BAD) expect([...gaitWeights(b, W())].every(Number.isFinite)).toBe(true);
  });

  it('strides further as it speeds up, and past a gallop flies further instead of spinning its legs', () => {
    const lens = [1, 4, 9, 14].map((v) => blendAt(v).strideLength);
    for (let i = 1; i < lens.length; i++) expect(lens[i]).toBeGreaterThan(lens[i - 1]);
    for (const v of [8, 10, 14, 18]) expect(v / LION_SCALE / blendAt(v).strideLength).toBeCloseTo(GALLOP_CADENCE, 6);
    // Flat out with the flow full the duty has hit its floor; still no blur.
    expect(24 / LION_SCALE / blendAt(24).strideLength).toBeLessThan(4);
  });
});

describe('paw path', () => {
  const out = buf(4), prev = buf(4);

  it('keeps a planted paw still on the ground while the lion passes over it, at every speed', () => {
    for (const mps of [0.5, 2, 3.5, 6, 9, 15, 23]) {
      const g = blendAt(mps);
      for (let leg = 0; leg < 4; leg++) {
        let cycle = 0, travelled = 0, planted = NaN;
        for (let f = 0; f < 2000; f++) {
          travelled += 0.004;
          cycle += 0.004 / g.strideLength;
          pawPath(cycle - g.offsets[leg], g.duty, g.lift, leg < 2, out);
          if (out[3]) {
            const at = out[0] * g.sweep + travelled;
            if (Number.isNaN(planted)) planted = at;
            expect(at).toBeCloseTo(planted, 9);
            expect(out[1]).toBe(0);
          } else planted = NaN;
        }
      }
    }
  });

  it('is down for exactly the duty fraction and lifts clear in the swing', () => {
    for (const g of Object.values(GAITS)) {
      let down = 0, top = 0;
      for (let i = 0; i < 10000; i++) {
        pawPath(i / 10000, g.duty, g.lift, true, out);
        down += out[3];
        top = Math.max(top, out[1]);
        expect(out[1]).toBeGreaterThanOrEqual(0);
      }
      expect(down / 10000).toBeCloseTo(g.duty, 3);
      expect(top).toBeGreaterThan(g.lift * 0.95);
    }
  });

  it('does not jump at touch-down or lift-off', () => {
    const g = GAITS.trot;
    for (const edge of [0, g.duty]) {
      pawPath(edge - 1e-7, g.duty, g.lift, true, prev);
      pawPath(edge + 1e-7, g.duty, g.lift, true, out);
      for (let k = 0; k < 3; k++) expect(out[k]).toBeCloseTo(prev[k], 4);
    }
  });

  it('stays finite for any input', () => {
    for (const a of BAD) for (const b of BAD) expect([...pawPath(a, b, 0.1, false, out)].every(Number.isFinite)).toBe(true);
  });
});

describe('footfalls', () => {
  const pattern = (name: keyof typeof GAITS, p: number) => {
    const g = GAITS[name], out = buf(4);
    return g.offsets.map((o, i) => pawPath(p - o, g.duty, g.lift, i < 2, out)[3]);
  };

  it('trots on diagonal pairs', () => {
    for (let p = 0; p < 1; p += 0.01) {
      const [fl, fr, hl, hr] = pattern('trot', p);
      expect(fl).toBe(hr);
      expect(fr).toBe(hl);
    }
  });

  it('stalks four-beat, never fewer than two paws down and mostly three', () => {
    let three = 0;
    for (let p = 0; p < 1; p += 0.01) {
      const down = pattern('walk', p).reduce((a, b) => a + b, 0);
      expect(down).toBeGreaterThanOrEqual(2);
      if (down >= 3) three++;
    }
    expect(three).toBeGreaterThan(40);
  });

  it('gallops rotary (LH, RH, RF, LF) with two floats: stretched after the hinds, gathered after the fores', () => {
    const order = GAITS.gallop.offsets.map((o, i) => [o, i] as const).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
    expect(order).toEqual([2, 3, 1, 0]);
    const pose = createBodyPose(), g = Float64Array.from([0, 0, 1]);
    const flex: number[] = [];
    for (let p = 0; p < 1; p += 0.005) if (pattern('gallop', p).every((c) => c === 0)) flex.push(gaitBody(p, g, pose).flex);
    expect(flex.filter((f) => f < -0.2).length).toBeGreaterThan(5);
    expect(flex.filter((f) => f > 0.2).length).toBeGreaterThan(5);
  });
});

describe('legs', () => {
  const ik = buf(5), fk = buf(3);

  it('put the paw exactly on any target in reach, fore and hind, splayed or not', () => {
    for (const leg of [LEGS.front, LEGS.hind])
      for (let dz = -0.24; dz <= 0.24; dz += 0.04)
        for (const dy of [-0.42, -0.36, -0.28])
          for (const dx of [-0.1, 0, 0.08])
            for (const fold of [0, 0.4]) {
              if (Math.hypot(dx, dy, dz) > leg.upper + leg.lower) continue;
              solveLeg(dx, dy, dz, leg, fold, 0, ik);
              pawFrom(ik, leg, fk);
              expect(Math.hypot(fk[0] - dx, fk[1] - dy, fk[2] - dz)).toBeLessThan(1e-6);
              // The paw's angles add up to flat on the ground.
              expect(ik[1] + ik[2] + ik[3] + ik[4]).toBeCloseTo(0, 9);
            }
  });

  it('bend the way a cat does: elbow back, knee forward', () => {
    twoBone(0, -0.3, LEGS.front.upper, LEGS.front.lower, LEGS.front.bend, ik);
    expect(-Math.sin(ik[0])).toBeLessThan(0);
    twoBone(0, -0.3, LEGS.hind.upper, LEGS.hind.lower, LEGS.hind.bend, ik);
    expect(-Math.sin(ik[0])).toBeGreaterThan(0);
  });

  it('point straight at a target out of reach, and stay finite for any input', () => {
    twoBone(0.6, -1, 0.17, 0.17, 1, ik);
    expect(Math.abs(ik[1])).toBeLessThan(0.02);
    expect(ik[0]).toBeCloseTo(Math.atan2(-0.6, 1), 2);
    for (const a of BAD) for (const b of BAD) {
      twoBone(a, b, 0.17, 0.17, 1, ik);
      expect(Number.isFinite(ik[0]) && Number.isFinite(ik[1])).toBe(true);
      expect([...solveLeg(a, b, a, LEGS.hind, b === 0 ? 0 : 0.2, 0, ik)].every(Number.isFinite)).toBe(true);
    }
  });

  it('sees the ground from a leaning, pitched, bent body', () => {
    const f = { y: 0, pitch: 0, roll: 0, yaw: 0, pivotY: 0.47, segPitch: 0, segYaw: 0 };
    expect([...toSegment(0.1, 0, 0.2, f, buf(3))].map((v) => +v.toFixed(9))).toEqual([0.1, -0.47, 0.2]);
    // Lengths survive however it is turned: it only ever rotates about the lifted body and the pivot.
    const g = { y: 0.05, pitch: 0.3, roll: -0.2, yaw: 0.1, pivotY: 0.47, segPitch: -0.25, segYaw: 0.15 };
    const a = [...toSegment(0.1, 0, 0.2, g, buf(3))], b = [...toSegment(-0.3, 0.2, 0.1, g, buf(3))];
    expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeCloseTo(Math.hypot(0.4, 0.2, 0.1), 9);
  });
});

describe('springs', () => {
  const run = (fps: number, seconds: number, target: (t: number) => number) => {
    const s = spring(0);
    const dt = 1 / fps;
    for (let i = 1; i <= Math.round(seconds * fps); i++) springStep(s, target(i * dt), 9, 0.35, dt);
    return s;
  };

  it('settles on its target', () => {
    const s = run(60, 5, () => 1);
    expect(s.x).toBeCloseTo(1, 6);
    expect(s.v).toBeCloseTo(0, 5);
  });

  it('is exact for a held target however the time is sliced', () => {
    const a = spring(0.3), b = spring(0.3);
    a.target = b.target = 1;
    springStep(a, 1, 9, 0.35, 0.6);
    for (let i = 0; i < 60; i++) springStep(b, 1, 9, 0.35, 0.01);
    expect(a.x).toBeCloseTo(b.x, 9);
    expect(a.v).toBeCloseTo(b.v, 9);
  });

  it('chases a moving target the same at 30, 60, 144 and 240 fps', () => {
    const target = (t: number) => Math.sin(t * 4) * 0.5 + Math.sin(t * 9.7) * 0.2;
    const ref = run(240, 2, target);
    for (const fps of [30, 60, 144]) {
      const s = run(fps, 2, target);
      expect(Math.abs(s.x - ref.x)).toBeLessThan(0.01);
    }
  });

  it('chases a steady ramp with the textbook lag and no drift', () => {
    const s = run(60, 6, (t) => t);
    expect(6 - s.x).toBeCloseTo((2 * 0.35) / 9, 6);
    expect(s.v).toBeCloseTo(1, 6);
  });

  it('shrugs off bad input', () => {
    const s = spring(0.5);
    for (const b of BAD) springStep(s, b, 9, 0.35, 1 / 60);
    springStep(s, 1, 9, 0.35, NaN);
    springStep(s, 1, NaN, 0.35, 1 / 60);
    springStep(s, 1, 9, 2, 1 / 60); // overdamped reads as critical
    expect(Number.isFinite(s.x) && Number.isFinite(s.v)).toBe(true);
  });

  it('is deterministic', () => {
    const a = run(60, 1.3, (t) => Math.cos(t));
    const b = run(60, 1.3, (t) => Math.cos(t));
    expect(a).toEqual(b);
  });
});

describe('tail chain', () => {
  const fresh = () =>
    Array.from({ length: TAIL_REST.length * 2 }, (_, i) => {
      const rest = i & 1 ? TAIL_CURL : TAIL_REST;
      let sum = 0;
      for (let k = 0; k <= i >> 1; k++) sum += rest[k];
      return spring(sum);
    });
  const drive = (): TailDrive => ({ pitch: TAIL_REST[0], yaw: TAIL_CURL[0], curl: 1, bendPitch: 0, bendYaw: 0 });

  it('rests in its S-curve', () => {
    const links = fresh(), out = buf(TAIL_REST.length * 2);
    for (let i = 0; i < 120; i++) tailStep(links, drive(), 1 / 60, out);
    TAIL_REST.forEach((r, i) => {
      expect(out[2 * i]).toBeCloseTo(r, 9);
      expect(out[2 * i + 1]).toBeCloseTo(TAIL_CURL[i], 9);
    });
  });

  it('whips: a flick at the root peaks at the tip later', () => {
    const links = fresh(), out = buf(TAIL_REST.length * 2), d = drive();
    const n = TAIL_REST.length;
    const peak = [0, 0], when = [0, 0];
    for (let f = 0; f < 120; f++) {
      d.yaw = TAIL_CURL[0] + (f < 6 ? 0.8 : 0);
      tailStep(links, d, 1 / 60, out);
      const root = links[1].x - TAIL_CURL[0];
      const tip = links[2 * n - 1].x - TAIL_CURL.reduce((a, b) => a + b, 0);
      if (root > peak[0]) (peak[0] = root), (when[0] = f);
      if (tip > peak[1]) (peak[1] = tip), (when[1] = f);
    }
    expect(when[1]).toBeGreaterThan(when[0]);
  });
});

describe('leap', () => {
  const l = createLeap();

  it('is nothing on the ground', () => {
    for (const u of [-1, NaN]) expect(Object.values(leapShape(u, 1, l)).every((v) => v === 0)).toBe(true);
  });

  it('stretches out long off the hind legs, then folds to land forepaws first', () => {
    leapShape(0.18, 1, l);
    expect(l.foreZ).toBeGreaterThan(0.25);
    expect(l.hindZ).toBeLessThan(-0.3);
    expect(l.flex).toBeLessThan(-0.4); // spine thrown straight
    expect(l.pitch).toBeLessThan(-0.2); // nose up
    leapShape(0.85, 1, l);
    expect(l.flex).toBeGreaterThan(0.2);
    expect(l.pitch).toBeGreaterThan(0.2);
    leapShape(1, 1, l);
    expect(l.foreY).toBeLessThanOrEqual(l.hindY);
  });

  it('is smaller for a hop, and finite whatever it is fed', () => {
    const big = { ...leapShape(0.2, 1, l) };
    expect(leapShape(0.2, 0, l).foreZ).toBeLessThan(big.foreZ);
    for (const u of BAD) for (const p of BAD) expect(Object.values(leapShape(u, p, l)).every(Number.isFinite)).toBe(true);
  });
});

describe('roar', () => {
  it('draws a breath, breaks, and is over', () => {
    const r = W();
    expect([...roarAt(-1, r)]).toEqual([0, 0, 0]);
    roarAt(ROAR.breaks * 0.6, r);
    expect(r[0]).toBeGreaterThan(0.8);
    expect(r[1]).toBeLessThan(0.1);
    roarAt(0.5, r);
    expect(r[1]).toBeCloseTo(1, 5);
    expect(r[0]).toBe(0);
    expect(roarAt(ROAR.seconds, r)[1]).toBeCloseTo(0, 6);
  });
});

describe('body over the gait', () => {
  it('flexes the spine both ways and rocks hardest at a gallop', () => {
    const pose = createBodyPose();
    const range = (w: number[], key: 'flex' | 'pitch') => {
      let lo = Infinity, hi = -Infinity;
      for (let p = 0; p < 1; p += 0.01) {
        const v = gaitBody(p, Float64Array.from(w), pose)[key];
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
      return [lo, hi];
    };
    const [flo, fhi] = range([0, 0, 1], 'flex');
    expect(flo).toBeLessThan(-0.1);
    expect(fhi).toBeGreaterThan(0.1);
    const g = range([0, 0, 1], 'pitch'), t = range([0, 1, 0], 'pitch');
    expect(g[1] - g[0]).toBeGreaterThan(3 * (t[1] - t[0]));
    expect(gaitBody(GATHERED, Float64Array.from([0, 0, 1]), pose).flex).toBeCloseTo(fhi, 3);
    expect(range([1, 0, 0], 'flex').map((v) => v + 0)).toEqual([0, 0]); // + 0 folds -0 into 0
  });
});

describe('idle schedules', () => {
  it('glances deterministically, within a head turn, and changes its mind', () => {
    const a = buf(3), b = buf(3);
    const yaws = new Set<number>();
    for (let t = 0; t < 60; t += 0.5) {
      glance(t, a);
      glance(t, b);
      expect([...a]).toEqual([...b]);
      expect(Math.abs(a[0])).toBeLessThanOrEqual(0.95);
      expect(a[2]).toBeGreaterThanOrEqual(0);
      yaws.add(a[0]);
    }
    expect(yaws.size).toBeGreaterThan(5);
  });

  it('blinks briefly and shifts its weight between three stances', () => {
    let shut = 0;
    for (let t = 0; t < 37; t += 0.01) {
      const b = blink(t, 99);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThanOrEqual(1);
      if (b > 0.5) shut++;
    }
    expect(shut).toBeGreaterThan(20);
    expect(shut).toBeLessThan(120);
    expect(blink(1.5, 0.11)).toBeGreaterThan(0.5); // a blink as the head turns
    const shifts = new Set<number>();
    for (let t = 0; t < 200; t += 1) shifts.add(weightShift(t));
    expect([...shifts].sort()).toEqual([-1, 0, 1]);
  });
});
