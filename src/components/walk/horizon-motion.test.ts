import { describe, expect, it } from 'vitest';
import { LAYERS, LAYER_SINK, PANORAMA, STREET, STREET_GROUPS, STREET_TONES, buildSkyline, buildStreet, sinkStreet, type LayerName, type Rgb, type StreetGroup, type StreetTone } from './horizon';
import {
  DEG,
  FLOCK,
  GULLS,
  PLANE,
  SKY_LIFE,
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
  loopPosition,
  occurrence,
  occurrenceState,
  planeBasis,
  planePoint,
  planeTrack,
  stretchWeight,
  trackState,
  wingBeat,
  writeContrail,
  type V3,
} from './horizon-motion';
import { LOOP, R, ZONES, groundAt, onLoop, toStreet } from './world';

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

  it('anchors the frame to the planet: south runs along the loop, the bay lies west', () => {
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
    // The bay is at positive offsets, the right of the loop: west, where the Palisades and the headlands stand.
    expect(groundAt(400, 20)).toBe('water');
    for (const shore of [PANORAMA.palisades, PANORAMA.headlands]) {
      expect(shore.from).toBeGreaterThan(180);
      expect(shore.to).toBeLessThanOrEqual(360);
    }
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
  const cities = { 'new-york': buildSkyline('new-york', tones, [0.8, 0.85, 0.9]), 'san-francisco': buildSkyline('san-francisco', tones, [0.8, 0.85, 0.9]) };
  const pts = (name: LayerName, city: keyof typeof cities = 'new-york') => {
    const l = cities[city].find((x) => x.name === name)!;
    const out: { bearing: number; y: number; d: number }[] = [];
    for (let i = 0; i < l.positions.length; i += 3) {
      const p = v(l.positions[i], l.positions[i + 1], l.positions[i + 2]);
      out.push({ bearing: bearingOf(p) / DEG, y: (p.y / l.distance) / DEG, d: Math.hypot(p.x, p.z) });
    }
    return out;
  };

  it('stands every layer in its ring, 220–280 m out, from below the base line up, in both cities', () => {
    for (const [city, layers] of Object.entries(cities) as [keyof typeof cities, typeof cities['new-york']][]) for (const l of layers) {
      expect(l.positions.length % 9).toBe(0);
      expect(l.colors.length).toBe(l.positions.length);
      for (const p of pts(l.name, city)) {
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

  it('stands San Francisco’s own marks round its bay: Sutro Tower south, the Bay Bridge over the water', () => {
    const at = (from: number, to: number) => (['near', 'mid', 'cliffs', 'far'] as const).flatMap((n) => pts(n, 'san-francisco')).filter((p) => p.bearing > from && p.bearing < to);
    const top = (ps: { bearing: number; y: number }[]) => ps.reduce((a, b) => (b.y > a.y ? b : a));
    expect(Math.abs(top(at(PANORAMA.twinPeaks.from, PANORAMA.twinPeaks.to)).bearing - PANORAMA.sutro)).toBeLessThan(3);
    const { from, to, towers } = PANORAMA.bayBridge;
    expect(Math.min(...towers.map((b) => Math.abs(top(at(from, to)).bearing - b)))).toBeLessThan(1.5);
    // Past its own tallest spire: the other city sinks out of sight.
    for (const c of ['new-york', 'san-francisco'] as const) for (const n of ['near', 'mid', 'cliffs', 'far'] as const) expect(LAYER_SINK).toBeGreaterThan(Math.max(0, ...pts(n, c).map((p) => p.y)));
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

  it('crosses the sky low over the skyline, through where the camera looked', () => {
    const p = v();
    for (let c = 0; c < 20; c++) {
      for (let u = 0; u <= 1; u += 0.1) {
        flockCenter(c, u, aim, p);
        expect(elevation(p)).toBeGreaterThan(1 * DEG);
        expect(elevation(p)).toBeLessThan(8 * DEG);
        expect(len(p)).toBeGreaterThan(55);
        expect(len(p)).toBeLessThan(95);
      }
      flockCenter(c, 0.5, aim, p);
      expect(angleBetween(bearingOf(p), aim)).toBeLessThan(16 * DEG);
    }
  });

  it('never flies a bird up into the headline', () => {
    const p = v(), h = v();
    for (let c = 0; c < 40; c++)
      for (let u = 0; u <= 1; u += 0.05)
        for (let i = 0; i < FLOCK.max; i++) {
          flockBird(i, c, c * 7.3 + u * 20, u, aim, p, h);
          expect(elevation(p)).toBeLessThan(SKY_LIFE.ceiling - 0.5 * DEG); // room for the wings
          expect(elevation(p)).toBeGreaterThan(0);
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
          expect(elevation(p)).toBeLessThan(SKY_LIFE.ceiling - 1 * DEG);
          expect(len(h)).toBeCloseTo(1);
        }
  });
});

describe('the plane', () => {
  const aim = 170 * DEG;

  it('flies a straight, level track at a steady pace, low over the skyline and across the view', () => {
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
      expect(elevation(b)).toBeGreaterThan(3.5 * DEG);
      expect(elevation(b)).toBeLessThan(7.5 * DEG);
      // Under the headline, and over the skyline's tops, all the way along.
      for (let u = 0; u <= 1; u += 0.05) {
        planePoint(t, u, c);
        expect(elevation(c)).toBeLessThan(SKY_LIFE.ceiling - 1 * DEG);
        expect(elevation(c)).toBeGreaterThan(1 * DEG);
      }
      planePoint(t, 1, c);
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

describe('the street layer', () => {
  const hex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  const fog = hex('#cfe6e2');
  const tones = Object.fromEntries(Object.entries(STREET_TONES).map(([k, h]) => [k, hex(h)])) as Record<StreetTone, Rgb>;
  const layer = buildStreet(tones, fog);
  const deg = (y: number) => y / STREET.distance / DEG;
  type Tri = { b: number[]; y: number[] };
  const tris = (groups: StreetGroup[]): Tri[] => {
    const out: Tri[] = [];
    for (const r of layer.ranges) {
      if (!groups.includes(r.group)) continue;
      for (let i = r.start; i < r.start + r.count; i += 3) {
        const b: number[] = [], y: number[] = [];
        for (let k = 0; k < 3; k++) {
          const o = (i + k) * 3;
          b.push(bearingOf(v(layer.positions[o], 0, layer.positions[o + 2])) / DEG);
          y.push(deg(layer.positions[o + 1]));
        }
        if (Math.max(...b) - Math.min(...b) > 180) for (let k = 0; k < 3; k++) if (b[k] < 180) b[k] += 360;
        out.push({ b, y });
      }
    }
    return out;
  };
  /** The silhouette's top (degrees over the base line) at a bearing: the highest point of any triangle under it. */
  const topAt = (ts: Tri[], bearing: number) => {
    let top = -Infinity;
    for (const t of ts)
      for (const x of [bearing, bearing + 360]) {
        for (let k = 0; k < 3; k++) {
          const a = k, c = (k + 1) % 3;
          const [b0, b1, y0, y1] = [t.b[a], t.b[c], t.y[a], t.y[c]];
          if ((x < Math.min(b0, b1)) || (x > Math.max(b0, b1))) continue;
          const y = b1 === b0 ? Math.max(y0, y1) : y0 + ((y1 - y0) * (x - b0)) / (b1 - b0);
          top = Math.max(top, y);
        }
      }
    return top;
  };
  const ny = tris(['new-york']), bay = tris(['bay']), sf = tris(['san-francisco']);
  const sweep = (from: number, to: number, step = 0.25) => {
    const out: number[] = [];
    for (let b = from; b < to; b += step) out.push(b);
    return out;
  };

  it('stands in its ring just past the ground, nearer than the far skyline, from below the base line up', () => {
    expect(STREET.distance).toBeLessThan(Math.min(...Object.values(LAYERS).map((l) => l.distance)));
    expect(layer.positions.length % 9).toBe(0);
    expect(layer.colors.length).toBe(layer.positions.length);
    expect(layer.normals.length).toBe(layer.positions.length);
    for (let i = 0; i < layer.positions.length; i += 3) {
      const d = Math.hypot(layer.positions[i], layer.positions[i + 2]);
      expect(d).toBeGreaterThan(STREET.distance - 2); // insets keep it one plane for the ink: < 1% of its distance
      expect(d).toBeLessThan(STREET.distance + 1.5);
      expect(deg(layer.positions[i + 1])).toBeGreaterThanOrEqual(-4.01);
      expect(deg(layer.positions[i + 1])).toBeLessThan(STREET.sink);
    }
    expect([...layer.colors].every((c) => c >= 0 && c <= 1)).toBe(true);
  });

  it('keeps its groups contiguous, in order', () => {
    expect(layer.ranges.map((r) => r.group)).toEqual([...STREET_GROUPS]);
    let next = 0;
    for (const r of layer.ranges) {
      expect(r.start).toBe(next);
      expect(r.count % 3).toBe(0);
      next += r.count;
    }
    expect(next).toBe(layer.positions.length / 3);
  });

  it('faces every triangle and normal toward the eye (the ink pass draws front faces only)', () => {
    const P = layer.positions, N = layer.normals;
    for (let i = 0; i < P.length; i += 9) {
      const ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], az = P[i + 5] - P[i + 2];
      const bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], bz = P[i + 8] - P[i + 2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      expect(nx * P[i] + ny * P[i + 1] + nz * P[i + 2]).toBeLessThanOrEqual(1e-6); // counter-clockwise seen from the origin
    }
    for (let i = 0; i < N.length; i += 3) {
      expect(Math.hypot(N[i], N[i + 1], N[i + 2])).toBeCloseTo(1);
      expect(N[i + 1]).toBe(0);
      expect(N[i] * P[i] + N[i + 2] * P[i + 2]).toBeLessThan(0);
    }
  });

  /** Tall enough to read over the ground's limb (HORIZON.margin, 0.45°, over the base line), lower under the bridge. */
  const least = (b: number) => (b >= STREET.bridgeWindow.from || b <= STREET.bridgeWindow.to - 360 ? 0.9 : 1.2);

  it('fills the middle distance all the way round, in both cities', () => {
    for (const [city, ts] of Object.entries({ ny, sf })) for (const b of sweep(0, 360)) expect(topAt(ts, b), `${city} bearing ${b}`).toBeGreaterThan(least(b));
  });

  it('opens over the bay on the Embarcadero, and fills the rest', () => {
    const W = STREET.bayWindow;
    for (const b of sweep(0, 360)) {
      const top = topAt(bay, b);
      if (b > W.from && b < W.to) expect(top, `bearing ${b}`).toBe(-Infinity);
      else if (b < W.from - 2 || b > W.to + 2) expect(top, `bearing ${b}`).toBeGreaterThan(least(b));
    }
  });

  it('stays low under Midtown, Sutro Tower and the bridges, so they show over it', () => {
    const M = STREET.midtownWindow, B = STREET.bridgeWindow;
    for (const b of sweep(M.from, M.to)) expect(topAt(ny, b), `bearing ${b}`).toBeLessThan(M.top);
    for (const b of sweep(B.from + 2, B.to)) expect(topAt(ny, b % 360), `bearing ${b}`).toBeLessThan(B.top);
    const S = STREET.sutroWindow, W = STREET.bayWindow;
    for (const ts of [bay, sf]) for (const b of sweep(S.from, S.to)) expect(topAt(ts, b), `bearing ${b}`).toBeLessThan(S.top);
    expect(S.from).toBeLessThan(PANORAMA.sutro - 5);
    expect(S.to).toBeGreaterThan(PANORAMA.sutro + 5);
    // The Bay Bridge stands over open water, end to end.
    expect(W.from).toBeLessThan(PANORAMA.bayBridge.from);
    expect(W.to).toBeGreaterThan(PANORAMA.bayBridge.to);
    // The far landmarks it must not hide: the Empire State and Chrysler, and the bridge deck (1.5° over the base line).
    expect(M.from).toBeLessThan(PANORAMA.chrysler - 5);
    expect(M.to).toBeGreaterThan(PANORAMA.oneWtc + 5);
    expect(B.top).toBeLessThan(1.5);
    expect(B.from).toBeLessThan(PANORAMA.gwb.west - 5);
    expect(B.to).toBeGreaterThan(PANORAMA.gwb.east + 5);
  });

  it('raises its towers where they stand: the clock tower and two spires in New York, Coit Tower, the twin spires', () => {
    const peak = (ts: Tri[], b: number) => Math.max(...sweep(b - 0.5, b + 0.5, 0.02).map((x) => topAt(ts, x)));
    expect(peak(ny, 308)).toBeGreaterThan(5); // the clock tower's lantern
    expect(peak(ny, 308)).toBeGreaterThan(Math.max(...sweep(296, 300).map((x) => topAt(ny, x))) + 2);
    expect(peak(ny, 108)).toBeGreaterThan(4.5);
    expect(peak(ny, 226)).toBeGreaterThan(4.5);
    expect(peak(bay, 46)).toBeGreaterThan(4.5); // Coit Tower
    expect(peak(bay, 46)).toBeGreaterThan(Math.max(...sweep(34, 40).map((x) => topAt(bay, x))) + 1.5);
    expect(peak(sf, 247.4)).toBeGreaterThan(4.3);
    expect(peak(sf, 249.4)).toBeGreaterThan(4.3);
  });

  it('reads as a nearer plane: every tone darker than the nearest far layer, even hazed', () => {
    const luma = (c: Rgb) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    const far = luma(hex(LAYERS.near.tone));
    for (const [k, c] of Object.entries(tones)) {
      const hazed = c.map((x, i) => x + (fog[i] - x) * STREET.haze) as unknown as Rgb;
      expect(luma(hazed), k).toBeLessThan(far - 0.03);
    }
    // Its feet fade toward the fog, where the ground's last metres melt to (ground.ts).
    let feet = 0, n = 0;
    for (let i = 0; i < layer.positions.length; i += 3) if (deg(layer.positions[i + 1]) <= 0) (feet += luma([layer.colors[i], layer.colors[i + 1], layer.colors[i + 2]])), n++;
    expect(feet / n).toBeGreaterThan(far);
  });

  it('sinks a hidden group wholly below the base line, and only that group', () => {
    const base = layer.positions.slice(), out = layer.positions.slice();
    const sink = STREET.distance * Math.tan(STREET.sink * DEG);
    sinkStreet(base, out, layer.ranges, { 'new-york': sink, bay: 0, 'san-francisco': 0 });
    for (const r of layer.ranges)
      for (let vtx = r.start; vtx < r.start + r.count; vtx++) {
        const y = out[vtx * 3 + 1];
        if (r.group === 'new-york') expect(deg(y)).toBeLessThan(0);
        else expect(y).toBe(base[vtx * 3 + 1]);
      }
    sinkStreet(base, out, layer.ranges, { 'new-york': 0, bay: 0, 'san-francisco': sink });
    const hill = layer.ranges.find((r) => r.group === 'san-francisco')!;
    for (let vtx = hill.start; vtx < hill.start + hill.count; vtx++) expect(deg(out[vtx * 3 + 1])).toBeLessThan(0);
  });
});

describe('the two skylines', () => {
  const grey: Rgb = [0.5, 0.5, 0.5];
  const tones = { near: grey, mid: grey, cliffs: grey, far: grey } as Record<LayerName, Rgb>;
  it('a sunk skyline is wholly below the base line, its tallest spire included', () => {
    for (const city of ['new-york', 'san-francisco'] as const)
      for (const l of buildSkyline(city, tones, grey)) {
        let top = -Infinity;
        for (let i = 1; i < l.positions.length; i += 3) top = Math.max(top, l.positions[i]);
        expect(top - l.distance * Math.tan(LAYER_SINK * DEG), `${city} ${l.name}`).toBeLessThan(0);
      }
  });
});

describe('where you are on the loop', () => {
  it('reads the street plan’s s from a planet-space point', () => {
    for (let s = 0; s < LOOP; s += 37.3) {
      const f = onLoop(s, 3);
      const p = v(f.dir[0] * (R + 1.6), f.dir[1] * (R + 1.6), f.dir[2] * (R + 1.6));
      expect(loopPosition(p, R)).toBeCloseTo(toStreet(f.dir).s, 6);
    }
  });

  it('shows the bay on the Embarcadero, not elsewhere, easing at the ends', () => {
    const rz = ZONES.find((z) => z.name === 'embarcadero')!;
    const w = (s: number) => stretchWeight(s, rz.from, rz.to, LOOP, STREET.blend);
    expect(w((rz.from + rz.to) / 2)).toBe(1);
    expect(w(rz.from - STREET.blend)).toBe(0);
    expect(w(rz.to + STREET.blend)).toBe(0);
    expect(w(0)).toBe(0);
    expect(w(rz.from)).toBeCloseTo(0.5);
    expect(w(rz.to)).toBeCloseTo(0.5);
    let last = -1;
    for (let s = rz.from - STREET.blend; s <= rz.from + STREET.blend; s += 0.5) {
      expect(w(s)).toBeGreaterThanOrEqual(last);
      last = w(s);
    }
    // A zone across the loop's seam.
    const seam = (s: number) => stretchWeight(s, LOOP - 30, 40, LOOP, 10);
    expect(seam(0)).toBe(1);
    expect(seam(LOOP - 10)).toBe(1);
    expect(seam(200)).toBe(0);
    expect(seam(LOOP - 30)).toBeCloseTo(0.5);
  });
});
