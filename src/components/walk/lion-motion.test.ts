import { describe, expect, it } from 'vitest';
import {
  GAITS,
  GALLOP_PACE,
  GROUND_PER_STRIDE,
  JUMP_LAND,
  JUMP_PEAK,
  JUMP_TAKEOFF,
  LEG,
  TAIL_CURL,
  TAIL_REST,
  SPINE_BLEND,
  ankleAt,
  bendSpine,
  blendGait,
  blink,
  createBodyPose,
  createGaitBlend,
  createJumpShape,
  gaitBody,
  gaitWeights,
  glance,
  hipInGround,
  jumpShape,
  pawPath,
  reachFrom,
  spring,
  springStep,
  tailStep,
  twoBone,
  weightShift,
  type TailDrive,
} from './lion-motion';

const W = () => new Float64Array(3);
const buf = (n: number) => new Float64Array(n);
const BAD = [NaN, Infinity, -Infinity, 0, -0, 1e9, -1e9];

/** Blend for a speed (0..1), with ground speed at that fraction of a 5.3 lion-units/s top. */
const blendAt = (speed: number) => blendGait(gaitWeights(speed, W()), speed * 5.3, createGaitBlend());

describe('scale', () => {
  it('turns stride units into lion units of ground (130 m planet, 110 per radian, ×1.6 group)', () => {
    expect(GROUND_PER_STRIDE).toBeCloseTo(130 / 110 / 1.6, 10);
  });
});

describe('gait weights and blend', () => {
  it('walks slow, trots in the middle, gallops at the top, and always sums to 1', () => {
    expect([...gaitWeights(0, W())]).toEqual([1, 0, 0]);
    expect([...gaitWeights(0.4, W())]).toEqual([0, 1, 0]);
    expect([...gaitWeights(1, W())]).toEqual([0, 0, 1]);
    for (let s = -0.5; s <= 1.5; s += 0.01) {
      const w = gaitWeights(s, W());
      expect(w[0] + w[1] + w[2]).toBeCloseTo(1, 12);
      expect(Math.min(...w)).toBeGreaterThanOrEqual(0);
    }
    for (const b of BAD) expect([...gaitWeights(b, W())].every(Number.isFinite)).toBe(true);
  });

  it('strides further per cycle as it speeds up, and lengthens the gallop float rather than spinning faster', () => {
    const lens = [0.05, 0.4, 0.8].map((s) => blendAt(s).strideLength);
    expect(lens[1]).toBeGreaterThan(lens[0]);
    expect(lens[2]).toBeGreaterThan(lens[1]);
    const w = gaitWeights(1, W());
    const slow = blendGait(w, GALLOP_PACE, createGaitBlend());
    const fast = blendGait(w, GALLOP_PACE * 1.5, createGaitBlend());
    expect(fast.duty).toBeLessThan(slow.duty);
    // Cadence (cycles per second) holds steady past the pace.
    expect(GALLOP_PACE / slow.strideLength).toBeCloseTo((GALLOP_PACE * 1.5) / fast.strideLength, 6);
  });
});

describe('paw path', () => {
  const out = buf(4), prev = buf(4);

  it('keeps a planted paw still on the ground while the lion walks over it, in every gait', () => {
    for (const speed of [0.05, 0.25, 0.4, 0.6, 0.85, 1]) {
      const g = blendAt(speed);
      for (let leg = 0; leg < 4; leg++) {
        let cycle = 0, travelled = 0, planted = NaN;
        for (let f = 0; f < 2000; f++) {
          const ground = 0.004; // lion units this step
          travelled += ground;
          cycle += ground / g.strideLength;
          pawPath(cycle - g.offsets[leg], g.duty, g.sweep, g.lift, leg < 2, out);
          if (out[3]) {
            const at = out[0] + travelled; // where the paw is on the ground
            if (Number.isNaN(planted)) planted = at;
            expect(at).toBeCloseTo(planted, 9);
            expect(out[1]).toBeLessThanOrEqual(0.0281); // flat, or rolling onto its toes
          } else planted = NaN;
        }
      }
    }
  });

  it('is on the ground for exactly the duty fraction and lifts clear in swing', () => {
    for (const g of Object.values(GAITS)) {
      let down = 0, maxY = 0;
      const n = 10000;
      for (let i = 0; i < n; i++) {
        pawPath(i / n, g.duty, g.sweep, g.lift, true, out);
        down += out[3];
        if (!out[3]) maxY = Math.max(maxY, out[1]);
        expect(out[1]).toBeGreaterThanOrEqual(0);
      }
      expect(down / n).toBeCloseTo(g.duty, 3);
      expect(maxY).toBeGreaterThan(g.lift * 0.95);
    }
  });

  it('is continuous across touch-down and lift-off', () => {
    const g = GAITS.trot;
    for (const edge of [0, g.duty]) {
      pawPath(edge - 1e-7, g.duty, g.sweep, g.lift, true, prev);
      pawPath(edge + 1e-7, g.duty, g.sweep, g.lift, true, out);
      for (let k = 0; k < 3; k++) expect(out[k]).toBeCloseTo(prev[k], 4);
    }
  });

  it('stays finite for any input', () => {
    for (const a of BAD) for (const b of BAD) {
      pawPath(a, b, 0.3, 0.1, false, out);
      expect([...out].every(Number.isFinite)).toBe(true);
    }
  });
});

describe('footfalls', () => {
  /** Contact pattern of the four legs at cycle phase p. */
  const pattern = (name: keyof typeof GAITS, p: number) => {
    const g = GAITS[name], out = buf(4);
    return g.offsets.map((o, i) => pawPath(p - o, g.duty, g.sweep, g.lift, i < 2, out)[3]);
  };

  it('trots on diagonal pairs', () => {
    for (let p = 0; p < 1; p += 0.01) {
      const [fl, fr, hl, hr] = pattern('trot', p);
      expect(fl).toBe(hr);
      expect(fr).toBe(hl);
    }
  });

  it('walks four-beat with at least two paws down', () => {
    let three = 0;
    for (let p = 0; p < 1; p += 0.01) {
      const down = pattern('walk', p).reduce((a, b) => a + b, 0);
      expect(down).toBeGreaterThanOrEqual(2);
      if (down >= 3) three++;
    }
    expect(three).toBeGreaterThan(40);
  });

  it('gallops rotary (LH, RH, RF, LF) with floats when no paw is down', () => {
    const order = GAITS.gallop.offsets.map((o, i) => [o, i] as const).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
    expect(order).toEqual([2, 3, 1, 0]); // hind-left, hind-right, front-right, front-left
    let flight = 0;
    for (let p = 0; p < 1; p += 0.005) if (pattern('gallop', p).every((c) => c === 0)) flight++;
    expect(flight).toBeGreaterThan(20);
  });
});

describe('two-bone leg', () => {
  const ik = buf(2), fk = buf(2);

  it('puts the ankle on any reachable target', () => {
    for (let i = 0; i < 400; i++) {
      const r = 0.05 + (i % 20) * 0.0145; // up to 0.33 of 0.34
      const a = -1.2 + (i / 400) * 2.4;
      const dz = -r * Math.sin(a), dy = -r * Math.cos(a);
      for (const bend of [1, -1]) {
        twoBone(dz, dy, LEG.upper, LEG.lower, bend, ik);
        ankleAt(ik[0], ik[1], LEG.upper, LEG.lower, fk);
        expect(fk[0]).toBeCloseTo(dz, 9);
        expect(fk[1]).toBeCloseTo(dy, 9);
      }
    }
  });

  it('bends forelegs with the joint in front and hind legs with it behind', () => {
    for (const bend of [1, -1]) {
      twoBone(0, -0.28, LEG.upper, LEG.lower, bend, ik);
      const kneeZ = -LEG.upper * Math.sin(ik[0]);
      expect(Math.sign(kneeZ)).toBe(bend);
    }
  });

  it('points straight at a target out of reach', () => {
    twoBone(0.3, -0.5, LEG.upper, LEG.lower, 1, ik);
    expect(Math.abs(ik[1])).toBeLessThan(0.02);
    ankleAt(ik[0], ik[1], LEG.upper, LEG.lower, fk);
    expect(Math.atan2(fk[0], fk[1])).toBeCloseTo(Math.atan2(0.3, -0.5), 2);
  });

  it('stays finite for any input', () => {
    for (const a of BAD) for (const b of BAD) {
      twoBone(a, b, LEG.upper, LEG.lower, 1, ik);
      expect([...ik].every(Number.isFinite)).toBe(true);
    }
  });

  it('reaches a ground target from a pitched, rolled, flexed body', () => {
    const hip = buf(3);
    hipInGround(0.1, 0.38, 0.18, 0.43, -0.08, 0.0, 0.12, 0.05, hip);
    reachFrom(hip, 0.076, 0.25, 1, ik);
    ankleAt(ik[0], ik[1], LEG.upper, LEG.lower, fk); // in the hip's parent frame…
    const c = Math.cos(hip[2]), s = Math.sin(hip[2]); // …rotated back into the ground frame
    expect(hip[0] + fk[1] * c - fk[0] * s).toBeCloseTo(0.076, 9);
    expect(hip[1] + fk[1] * s + fk[0] * c).toBeCloseTo(0.25, 9);
  });

  it('lowers the front hip when the body pitches nose-down', () => {
    const level = hipInGround(0.1, 0.38, 0.18, 0.43, 0, 0, 0, 0, buf(3));
    expect([...level]).toEqual([0.38, 0.18, 0]);
    expect(hipInGround(0.1, 0.38, 0.18, 0.43, 0, 0, 0.1, 0, buf(3))[0]).toBeLessThan(0.38);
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

describe('jump', () => {
  const js = createJumpShape();

  it('does nothing when not jumping', () => {
    for (const j of [-1, NaN, -0.2]) {
      jumpShape(j, js);
      expect(Object.values(js).every((v) => v === 0)).toBe(true);
    }
  });

  it('arcs from 0 to a ~0.9 m peak and back to 0', () => {
    expect(jumpShape(0, js).lift).toBe(0);
    expect(jumpShape(1, js).lift).toBe(0);
    expect(jumpShape(JUMP_TAKEOFF, js).lift).toBe(0);
    expect(jumpShape(JUMP_LAND, js).lift).toBeCloseTo(0, 12);
    expect(jumpShape((JUMP_TAKEOFF + JUMP_LAND) / 2, js).lift).toBeCloseTo(JUMP_PEAK, 9);
    expect(JUMP_PEAK).toBeCloseTo(0.9, 9);
    for (let j = 0; j <= 1; j += 0.01) expect(jumpShape(j, js).lift).toBeGreaterThanOrEqual(0);
  });

  it('crouches before take-off, stretches off the ground, tucks, squashes on landing, and ends at rest', () => {
    jumpShape(0.12, js);
    expect(js.crouch).toBeGreaterThan(0.06);
    expect(js.stretch).toBeLessThan(0);
    expect(js.lift).toBe(0);
    expect(jumpShape(0.25, js).stretch).toBeGreaterThan(0.1);
    expect(jumpShape(0.49, js).tuck).toBeGreaterThan(0.95);
    expect(jumpShape(0.5, js).air).toBe(1);
    expect(jumpShape(0.75, js).reach).toBeGreaterThan(0.5);
    jumpShape(0.9, js);
    expect(js.stretch).toBeLessThan(-0.1);
    expect(js.crouch).toBeGreaterThan(0.05);
    jumpShape(1, js);
    for (const v of Object.values(js)) expect(Math.abs(v)).toBeLessThan(1e-9);
    jumpShape(0, js);
    for (const v of Object.values(js)) expect(Math.abs(v)).toBeLessThan(1e-9);
  });

  it('stays finite for any phase', () => {
    for (const j of [...BAD, 0.5, 2]) expect(Object.values(jumpShape(j, js)).every(Number.isFinite)).toBe(true);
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

describe('trunk bend', () => {
  /** A column of points (and unit normals) down the trunk's length at height y. */
  const column = (y: number, n: number) => {
    const p = new Float32Array(3 * n), nr = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      p.set([0.05, y, -0.35 + (0.7 * i) / (n - 1)], 3 * i);
      const a = i * 0.37;
      nr.set([0, Math.cos(a), Math.sin(a)], 3 * i);
    }
    return { p, nr };
  };

  it('is the identity unbent', () => {
    const { p, nr } = column(0.1, 50);
    const out = new Float32Array(p.length), outN = new Float32Array(p.length);
    bendSpine(p, nr, 0, out, outN);
    expect([...out]).toEqual([...p]);
    expect([...outN]).toEqual([...nr]);
  });

  it('turns the chest with the fore segment and the rump with the hind, with no tear between', () => {
    const flex = 0.3;
    const { p, nr } = column(0.12, 701);
    const out = new Float32Array(p.length), outN = new Float32Array(p.length);
    bendSpine(p, nr, flex, out, outN);
    const rot = (y: number, z: number, a: number) => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
    for (let i = 0; i < 701; i++) {
      const [x, y, z] = [p[3 * i], p[3 * i + 1], p[3 * i + 2]];
      expect(out[3 * i]).toBe(x); // the bend is about x
      if (Math.abs(z) > SPINE_BLEND) {
        const [ry, rz] = rot(y, z, (Math.sign(z) * flex) / 2);
        expect(out[3 * i + 1]).toBeCloseTo(ry, 5);
        expect(out[3 * i + 2]).toBeCloseTo(rz, 5);
      }
      expect(Math.hypot(outN[3 * i], outN[3 * i + 1], outN[3 * i + 2])).toBeCloseTo(1, 5);
      if (i > 0) {
        // Neighbours 1 mm apart stay close: one smooth trunk, not a chest and a rump.
        const d = Math.hypot(out[3 * i + 1] - out[3 * i - 2], out[3 * i + 2] - out[3 * i - 1]);
        expect(d).toBeLessThan(0.0016);
      }
    }
  });

  it('stays finite for any flex', () => {
    const { p, nr } = column(0.1, 10);
    const out = new Float32Array(p.length), outN = new Float32Array(p.length);
    for (const b of BAD) {
      bendSpine(p, nr, b, out, outN);
      expect([...out, ...outN].every(Number.isFinite)).toBe(true);
    }
  });
});

