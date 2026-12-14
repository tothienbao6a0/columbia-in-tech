import { describe, expect, it } from 'vitest';
import { PANORAMA, buildSkyline, type LayerName, type Rgb } from './horizon';
import {
  DEG,
  FLOCK,
  GULLS,
  PLANE,
  baseDrop,
  bearingDir,
  bearingOf,
  birdGlyph,
  contrailAlpha,
  flockBird,
  flockCenter,
  flockSize,
  gullAt,
  horizonDip,
  horizonDistance,
  horizonFrame,
  occurrence,
  occurrenceState,
  planeBasis,
  planePoint,
  planeTrack,
  trackState,
  wingBeat,
  writeContrail,
  type V3,
} from './horizon-motion';
import { R, groundAt, onLoop } from './world';

const v = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: V3) => Math.hypot(a.x, a.y, a.z);
const elevation = (p: V3) => Math.asin(p.y / len(p));
const angleBetween = (a: number, b: number) => Math.abs(((a - b + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);

describe('the horizon', () => {
  it('dips below eye level by the angle of the sight line grazing the planet', () => {
    expect(horizonDip(R, 0)).toBe(0);
    expect(horizonDip(R, 2.5) / DEG).toBeCloseTo(11.1, 1);
    expect(horizonDip(R, 6)).toBeGreaterThan(horizonDip(R, 2.5));
    // The point that far along that sight line lies on the sphere: it is the horizon.
    for (const h of [0.5, 2.1, 2.5, 8]) {
      const dip = horizonDip(R, h), d = horizonDistance(R, h);
      expect(Math.hypot(d * Math.cos(dip), R + h - d * Math.sin(dip))).toBeCloseTo(R, 6);
    }
    expect(horizonDistance(R, 2.5)).toBeCloseTo(25.6, 1);
  });

  it('drops the backdrop just below the horizon line, where the ground hides its feet', () => {
    const h = 2.3, dip = horizonDip(R, h);
    for (const d of [222, 250, 278]) {
      const drop = baseDrop(d, dip);
      const angle = Math.atan2(drop, d);
      expect(angle).toBeGreaterThan(dip);
      expect(angle - dip).toBeLessThan(1 * DEG);
      // The sight line to the base meets the sphere before reaching it: hidden behind the curve.
      const dx = Math.cos(angle), dy = -Math.sin(angle);
      const b = dy * (R + h), c = (R + h) ** 2 - R ** 2;
      expect(b * b - c).toBeGreaterThan(0);
      expect(-b - Math.sqrt(b * b - c)).toBeLessThan(d / dx);
    }
  });

  it('anchors the frame to the planet: south runs along the loop, the Hudson lies west', () => {
    const east = v(), south = v();
    for (const s of [0, 120, 333, 700]) {
      const f = onLoop(s, 3);
      const up = v(...f.up);
      horizonFrame(up, east, south);
      expect(len(east)).toBeCloseTo(1);
      expect(len(south)).toBeCloseTo(1);
      expect(dot(east, up)).toBeCloseTo(0);
      expect(dot(south, up)).toBeCloseTo(0);
      expect(dot(east, south)).toBeCloseTo(0);
      expect(dot(south, v(...f.forward))).toBeGreaterThan(0.99);
      expect(dot(east, v(...f.right))).toBeLessThan(-0.99); // right of the loop is west
    }
    // Riverside's water is at positive offsets, the right of the loop: west, where the Palisades stand.
    expect(groundAt(400, 20)).toBe('water');
    expect(PANORAMA.palisades.from).toBeGreaterThan(180);
    expect(PANORAMA.palisades.to).toBeLessThan(360);
  });

  it('keeps the frame put however the camera turns (it only reads where you stand)', () => {
    const up = v(...onLoop(50, -4).up);
    const e1 = v(), s1 = v(), e2 = v(), s2 = v();
    horizonFrame(up, e1, s1);
    horizonFrame({ ...up }, e2, s2);
    expect(e2).toEqual(e1);
    expect(s2).toEqual(s1);
  });

  it('turns bearings into directions and back', () => {
    const d = v();
    bearingDir(0, 0, d);
    expect(d.z).toBeCloseTo(-1);
    bearingDir(Math.PI / 2, 0, d);
    expect(d.x).toBeCloseTo(1);
    bearingDir(Math.PI, 0, d);
    expect(d.z).toBeCloseTo(1); // south is +z
    for (const b of [0.1, 1.7, 3.3, 5.9]) expect(bearingOf(bearingDir(b, 0.3, d))).toBeCloseTo(b);
  });
});

describe('the panorama', () => {
  const grey: Rgb = [0.5, 0.6, 0.7];
  const tones: Record<LayerName, Rgb> = { near: grey, mid: grey, cliffs: grey, far: grey };
  const layers = buildSkyline(tones, [0.8, 0.85, 0.9]);
  const pts = (name: LayerName) => {
    const l = layers.find((x) => x.name === name)!;
    const out: { bearing: number; y: number; d: number }[] = [];
    for (let i = 0; i < l.positions.length; i += 3) {
      const p = v(l.positions[i], l.positions[i + 1], l.positions[i + 2]);
      out.push({ bearing: bearingOf(p) / DEG, y: (p.y / l.distance) / DEG, d: Math.hypot(p.x, p.z) });
    }
    return out;
  };

  it('stands every layer in its ring, 220–280 m out, from below the base line up', () => {
    for (const l of layers) {
      expect(l.positions.length % 9).toBe(0);
      expect(l.colors.length).toBe(l.positions.length);
      for (const p of pts(l.name)) {
        expect(p.d).toBeGreaterThan(215);
        expect(p.d).toBeLessThan(285);
        expect(p.y).toBeGreaterThanOrEqual(-4.01);
        expect(p.y).toBeLessThan(7);
      }
      expect([...l.colors].every((c) => c >= 0 && c <= 1)).toBe(true);
    }
  });

  it('puts the tallest things where they belong: Midtown south, the bridge north', () => {
    const mid = pts('mid');
    const tallest = mid.reduce((a, b) => (b.y > a.y ? b : a));
    expect(Math.abs(tallest.bearing - PANORAMA.empireState)).toBeLessThan(1); // the Empire State's mast
    const north = mid.filter((p) => p.bearing > 315 || p.bearing < 10);
    expect(Math.max(...north.map((p) => p.y))).toBeGreaterThan(3.4); // the bridge towers
    const wtc = pts('far').reduce((a, b) => (b.y > a.y ? b : a));
    expect(Math.abs(wtc.bearing - PANORAMA.oneWtc)).toBeLessThan(1);
    // East stays low.
    const east = pts('near').filter((p) => p.bearing > 30 && p.bearing < 130);
    expect(Math.max(...east.map((p) => p.y))).toBeLessThan(3);
  });

  it('leaves the river open: nothing near between the south roofs and the north heights', () => {
    const gap = pts('near').filter((p) => p.bearing > PANORAMA.rooftopsSouth.to + 0.5 && p.bearing < PANORAMA.heightsNorth.from - 0.5);
    expect(gap).toHaveLength(0);
  });
});

describe('timing', () => {
  const s = { period: 30, duration: 12, offset: 3, salt: 9 };

  it('happens once per period, for its duration, never overlapping', () => {
    const o = occurrenceState();
    let on = 0, starts = 0, prev = false, prevCycle = NaN;
    const steps = 30000, dt = 0.1;
    for (let k = 0; k < steps; k++) {
      occurrence(k * dt, s, o);
      expect(o.u).toBeGreaterThanOrEqual(0);
      expect(o.u).toBeLessThanOrEqual(1);
      if (o.active) on++;
      if (o.active && !prev) {
        starts++;
        expect(o.cycle).not.toBe(prevCycle);
        prevCycle = o.cycle;
      }
      prev = o.active;
    }
    expect(starts).toBeGreaterThanOrEqual(99);
    expect(starts).toBeLessThanOrEqual(101);
    expect(on / steps).toBeCloseTo(s.duration / s.period, 1);
  });

  it('is deterministic', () => {
    expect(occurrence(123.4, s, occurrenceState())).toEqual(occurrence(123.4, s, occurrenceState()));
  });

  it('does not start a flock or plane before the scene has had a moment', () => {
    const o = occurrenceState();
    for (let t = 0; t < 3.9; t += 0.1) expect(occurrence(t, FLOCK.schedule, o).active).toBe(false);
    for (let t = 0; t < 13.9; t += 0.1) expect(occurrence(t, PLANE.schedule, o).active).toBe(false);
  });
});

describe('the flock', () => {
  const aim = 200 * DEG;

  it('flies 8–14 birds', () => {
    for (let c = 0; c < 50; c++) {
      expect(flockSize(c, FLOCK.max)).toBeGreaterThanOrEqual(9);
      expect(flockSize(c, FLOCK.max)).toBeLessThanOrEqual(13);
      expect(flockSize(c, FLOCK.smallMax)).toBeLessThanOrEqual(8);
    }
  });

  it('crosses the sky above the horizon, through where the camera looked', () => {
    const p = v();
    for (let c = 0; c < 20; c++) {
      for (let u = 0; u <= 1; u += 0.1) {
        flockCenter(c, u, aim, p);
        expect(elevation(p)).toBeGreaterThan(4 * DEG);
        expect(elevation(p)).toBeLessThan(22 * DEG);
        expect(len(p)).toBeGreaterThan(55);
        expect(len(p)).toBeLessThan(95);
      }
      flockCenter(c, 0.5, aim, p);
      expect(angleBetween(bearingOf(p), aim)).toBeLessThan(16 * DEG);
    }
  });

  it('keeps a loose formation: together, not stacked, and moving smoothly', () => {
    const pos = Array.from({ length: 13 }, () => v()), h = v();
    const next = v();
    for (const [c, u, t] of [[3, 0.2, 10], [8, 0.5, 40], [11, 0.9, 77]]) {
      for (let i = 0; i < 13; i++) {
        flockBird(i, c, t, u, aim, pos[i], h);
        expect(len(h)).toBeCloseTo(1);
        // A tenth of a second later, nobody has jumped more than a couple of metres.
        flockBird(i, c, t + 0.1, u + 0.1 / FLOCK.schedule.duration, aim, next, h);
        expect(Math.hypot(next.x - pos[i].x, next.y - pos[i].y, next.z - pos[i].z)).toBeLessThan(2);
      }
      let minGap = Infinity, maxGap = 0;
      for (let i = 0; i < 13; i++)
        for (let j = i + 1; j < 13; j++) {
          const g = Math.hypot(pos[i].x - pos[j].x, pos[i].y - pos[j].y, pos[i].z - pos[j].z);
          minGap = Math.min(minGap, g), maxGap = Math.max(maxGap, g);
        }
      expect(minGap).toBeGreaterThan(0.4);
      expect(maxGap).toBeLessThan(25);
    }
  });

  it('flaps within range, periodically, and holds still while gliding', () => {
    for (let t = 0; t < 10; t += 0.013) {
      const b = wingBeat(t, 3, 0.4, 0.6);
      expect(b).toBeGreaterThanOrEqual(-1);
      expect(b).toBeLessThanOrEqual(1);
      expect(wingBeat(t, 3, 0.4, 0)).toBeCloseTo(wingBeat(t + 1 / 3, 3, 0.4, 0));
    }
    // Somewhere in a long stretch, a fully gliding bird holds its wings near 0.2.
    let held = 0;
    for (let t = 0; t < 30; t += 0.01) if (Math.abs(wingBeat(t, 3, 0.4, 1) - 0.2) < 1e-6) held++;
    expect(held).toBeGreaterThan(100);
  });

  it('draws a bird as a symmetric "v" facing the eye, lifting with the beat', () => {
    const out = new Float32Array(18), pos = v(30, 10, -60);
    birdGlyph(pos, 1.2, 1, out, 0);
    const tipL = v(out[6], out[7], out[8]), tipR = v(out[15], out[16], out[17]);
    expect(Math.hypot(tipL.x - tipR.x, tipL.z - tipR.z)).toBeCloseTo(1.2, 5);
    expect(tipL.y).toBeCloseTo(tipR.y);
    expect(tipL.y).toBeGreaterThan(pos.y);
    // The span lies across the line of sight.
    const span = v(tipR.x - tipL.x, 0, tipR.z - tipL.z);
    expect(dot(span, pos) / (len(span) * len(pos))).toBeCloseTo(0);
    birdGlyph(pos, 1.2, -1, out, 0);
    expect(out[7]).toBeLessThan(pos.y);
  });
});

describe('the gulls', () => {
  it('wheel over the river side, west, low over the horizon', () => {
    const p = v(), h = v();
    for (let k = 0; k < GULLS.count; k++)
      for (let c = 0; c < 20; c++)
        for (let u = 0; u <= 1; u += 0.125) {
          gullAt(k, c, u, p, h);
          expect(angleBetween(bearingOf(p), 270 * DEG)).toBeLessThan(40 * DEG);
          expect(elevation(p)).toBeGreaterThan(-1 * DEG);
          expect(elevation(p)).toBeLessThan(15 * DEG);
          expect(len(h)).toBeCloseTo(1);
        }
  });
});

describe('the plane', () => {
  const aim = 170 * DEG;

  it('flies a straight, level track at a steady pace, high and across the view', () => {
    const t = trackState(), a = v(), b = v(), c = v();
    for (let cycle = 0; cycle < 20; cycle++) {
      planeTrack(cycle, aim, t);
      planePoint(t, 0, a);
      planePoint(t, 0.5, b);
      planePoint(t, 1, c);
      expect(a.y).toBe(c.y);
      expect(Math.hypot(c.x - a.x, c.z - a.z)).toBeCloseTo(PLANE.length);
      expect(b.x).toBeCloseTo((a.x + c.x) / 2);
      expect(b.z).toBeCloseTo((a.z + c.z) / 2);
      expect(angleBetween(bearingOf(b), aim)).toBeLessThan(26 * DEG);
      expect(elevation(b)).toBeGreaterThan(13 * DEG);
      expect(elevation(b)).toBeLessThan(21 * DEG);
      expect(PLANE.length / PLANE.schedule.duration).toBeLessThan(16); // slow
      // Within 25° of square to the line of sight at its middle.
      expect(Math.abs(dot(t.dir, b) / len(b))).toBeLessThan(Math.sin(26 * DEG));
      expect(len(a)).toBeLessThan(600); // inside the camera's far plane
    }
  });

  it('shows its silhouette face-on, nose along the way it flies', () => {
    const t = planeTrack(4, aim, trackState()), p = planePoint(t, 0.3, v());
    const f = v(), u = v(), n = v();
    planeBasis(p, t.dir, f, u, n);
    expect(dot(n, p)).toBeCloseTo(-len(p));
    expect(dot(f, u)).toBeCloseTo(0);
    expect(dot(f, n)).toBeCloseTo(0);
    expect(dot(u, n)).toBeCloseTo(0);
    expect(u.y).toBeGreaterThan(0.9);
    // f is the heading as the eye sees it: the heading less its parts along n and u.
    const dn = dot(t.dir, n), du = dot(t.dir, u);
    const proj = v(t.dir.x - n.x * dn - u.x * du, t.dir.y - n.y * dn - u.y * du, t.dir.z - n.z * dn - u.z * du);
    expect(dot(f, proj) / len(proj)).toBeCloseTo(1);
  });

  it('trails a contrail that fades with age and never reaches back before the plane appeared', () => {
    for (let age = 0; age < 1; age += 0.05) expect(contrailAlpha(age + 0.05, 0.8)).toBeLessThanOrEqual(contrailAlpha(age, 0.8));
    expect(contrailAlpha(0.5, 0.1)).toBe(0); // laid at u = −0.05: before it appeared
    expect(contrailAlpha(1, 0.9)).toBe(0);
    const segs = 12, t = planeTrack(2, aim, trackState());
    const pos = new Float32Array((segs + 1) * 6), rgba = new Float32Array((segs + 1) * 8);
    writeContrail(t, 0.7, segs, [1, 1, 1], 1, pos, rgba);
    const head = planePoint(t, 0.7, v());
    // The trail runs back along the track from the plane.
    const first = v((pos[0] + pos[3]) / 2, (pos[1] + pos[4]) / 2, (pos[2] + pos[5]) / 2);
    const last = v((pos[segs * 6] + pos[segs * 6 + 3]) / 2, 0, (pos[segs * 6 + 2] + pos[segs * 6 + 5]) / 2);
    expect(Math.hypot(first.x - head.x, first.z - head.z)).toBeLessThan(5);
    expect(dot(v(last.x - head.x, 0, last.z - head.z), t.dir)).toBeCloseTo(-(PLANE.gap + PLANE.trail) * PLANE.length, 0);
    expect(rgba[3]).toBeGreaterThan(rgba[segs * 8 + 3]);
    expect([...pos].every(Number.isFinite)).toBe(true);
  });
});
