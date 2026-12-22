import { describe, expect, it } from 'vitest';
import { CAP } from './fabric';
import { groundShader } from './ground';
import { streetFrame, streetHeading } from './life-motion';
import { AVENUE, BENDS, JUNCTIONS, K, LOOP, R, SIDE, SIDE_STREETS, bendAt, cityAt, groundAt, latitudeAt, offsetAt, onEquator, onLoop, onSideStreet, propFrame, roadSlope, toStreet, wrap, zoneAt } from './world';

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe('the two cities', () => {
  it('lays the loop round the planet, zones covering all of it', () => {
    expect(LOOP).toBeCloseTo(2 * Math.PI * R);
    expect(zoneAt(0)).toBe('square');
    expect(zoneAt(100 * K)).toBe('broadway');
    expect(zoneAt(260 * K)).toBe('embarcadero');
    expect(zoneAt(400 * K)).toBe('hillside');
    expect(zoneAt(-80 * K)).toBe('square-east');
    expect([0, 100 * K, 260 * K, 400 * K].map(cityAt)).toEqual(['new-york', 'new-york', 'san-francisco', 'san-francisco']);
    expect(wrap(-1)).toBeCloseTo(LOOP - 1);
  });

  it('gives an orthonormal frame along the loop, right pointing to positive offsets', () => {
    for (const s of [0, 37, 211, 500]) {
      const f = onLoop(s, 4);
      expect(dot(f.up, f.forward)).toBeCloseTo(0);
      expect(dot(f.up, f.right)).toBeCloseTo(0);
      expect(dot(f.forward, f.right)).toBeCloseTo(0);
      const nudged = onLoop(s, 5).dir, here = onLoop(s, 4).dir;
      expect(dot(nudged.map((v, k) => v - here[k]), f.right)).toBeGreaterThan(0);
    }
  });

  it('maps street coordinates to the planet and back', () => {
    for (const [s, o] of [[10, 0], [150, -12], [300, 20]]) {
      const back = toStreet(onLoop(s, o).dir);
      expect(back.s).toBeCloseTo(s, 3);
      expect(back.offset).toBeCloseTo(o, 3);
    }
  });

  it('stands props upright with their fronts toward the road', () => {
    for (const offset of [20, -20]) {
      const f = propFrame({ prop: 'x', s: 50, offset });
      expect(Math.hypot(...f.origin)).toBeCloseTo(R);
      const road = onLoop(50, 0).dir.map((v) => v * R);
      const toRoad = road.map((v, k) => v - f.origin[k]);
      expect(dot(f.z, toRoad)).toBeLessThan(0); // the back points away, so the front faces the road
      expect(dot(f.x, f.y)).toBeCloseTo(0);
    }
  });

  it('paves the square’s walk, puts asphalt on Broadway and water beyond the Embarcadero', () => {
    expect(groundAt(0, 2)).toBe('paving');
    expect(groundAt(30, 15)).toBe('lawn');
    expect(groundAt(120 * K, 0)).toBe('asphalt');
    expect(groundAt(120 * K, 9)).toBe('sidewalk');
    expect(groundAt(260 * K, 25)).toBe('water');
  });
});

describe('the bends', () => {
  const offsets = [-88, -79, -60, -33, -14.01, -6, 0, 3, 13.9, 25, 48, 70, 80];

  it('maps the bent street plan to the planet and back, everywhere', () => {
    for (let s = 1; s < LOOP; s += 3.3)
      for (const o of offsets) {
        const back = toStreet(onLoop(s, o).dir);
        expect(back.s).toBeCloseTo(s, 6);
        expect(back.offset).toBeCloseTo(o, 6);
        expect(offsetAt(s, latitudeAt(s, o))).toBeCloseTo(o, 6);
      }
  });

  it('runs forward along the road’s own tangent, with a square frame', () => {
    const h = 0.01;
    for (let s = 1; s < LOOP; s += 7.7)
      for (const o of offsets) {
        const a = onLoop(s - h, o).dir, b = onLoop(s + h, o).dir, f = onLoop(s, o);
        const d = b.map((v, i) => v - a[i]!);
        expect(dot(d, f.forward) / Math.hypot(...d)).toBeCloseTo(1, 5);
        expect(dot(f.forward, f.right)).toBeCloseTo(0, 9);
        expect(dot(f.up, f.forward)).toBeCloseTo(0, 9);
      }
  });

  it('keeps the road its true width round a bend: offsets are metres from the centre line', () => {
    for (const b of BENDS)
      for (const at of [b.at - b.half / 2, b.at, b.at + b.half / 2])
        for (const o of [6, -6]) {
          const p = onLoop(at, o).dir;
          let near = Infinity;
          for (let s = at - 12; s < at + 12; s += 0.05) near = Math.min(near, R * Math.acos(Math.min(1, dot(p, onLoop(s, 0).dir))));
          expect(Math.abs(near - 6)).toBeLessThan(0.5);
        }
  });

  it('closes the view down both streets, and is level at every junction and on the caps’ grid', () => {
    // Standing at one corner, the road has left your line of sight by more than its own width before the next.
    for (const [i, j] of [[0, 1], [1, 2], [3, 4]] as const) {
      const from = JUNCTIONS[i]!, to = JUNCTIONS[j]!;
      let off = 0;
      for (let s = from; s < to; s++) off = Math.max(off, Math.abs(bendAt(s)));
      expect(off).toBeGreaterThan(2 * 6);
    }
    for (const s of JUNCTIONS) expect([bendAt(s), roadSlope(s)].map((v) => +v.toFixed(9) + 0)).toEqual([0, 0]);
    for (const b of BENDS) for (const o of [CAP.from, -CAP.from, 100]) expect(latitudeAt(b.at, o)).toBe(o);
    expect(dot(onEquator(BENDS[0]!.at).dir, onLoop(BENDS[0]!.at, -bendAt(BENDS[0]!.at)).dir)).toBeCloseTo(1, 9);
  });

  it('is the same road for the people, the traffic and the painted ground', () => {
    const f = new Float64Array(9);
    for (let s = 2; s < LOOP; s += 11)
      for (const o of [-7, -3, 3, 7]) {
        streetFrame(s, o, 0.4, f);
        const p = onLoop(s, o);
        // Its up is where it stands; its heading reads back off the planet.
        expect(Math.max(...[0, 1, 2].map((i) => dot([f[i * 3]!, f[i * 3 + 1]!, f[i * 3 + 2]!], p.up)))).toBeCloseTo(1, 9);
        expect(streetHeading(p.dir, [f[3]!, f[4]!, f[5]!])).toBeCloseTo(0.4, 6);
      }
    const { decl } = groundShader(['asphalt']);
    const glsl = (x: number) => { const t = x.toFixed(6).replace(/0+$/, '').replace(/\.$/, '.0'); return x < 0 ? `(${t})` : t; };
    for (const b of BENDS) expect(decl).toContain(`vec3(${glsl(b.at)}, ${glsl(b.half)}, ${glsl(b.reach)})`);
    for (const x of SIDE_STREETS) expect(decl).toContain(`vec3(${glsl(x.s)}, ${glsl(x.side)}, ${glsl(x.from)})`);
  });
});

describe('the side streets', () => {
  it('opens at least six, both sides and both cities, each running out to the avenue on asphalt between sidewalks', () => {
    expect(SIDE_STREETS.length).toBeGreaterThanOrEqual(6);
    for (const city of ['new-york', 'san-francisco']) expect(new Set(SIDE_STREETS.filter((x) => cityAt(x.s) === city).map((x) => x.side)).size).toBe(2);
    for (const x of SIDE_STREETS)
      for (let o = x.from + SIDE.corner + 1; o < AVENUE.from; o += 1) {
        const across = (m: number) => x.s + m / Math.cos(latitudeAt(x.s, x.side * o) / R);
        expect(groundAt(across(0), x.side * o)).toBe('asphalt');
        for (const m of [5, -5]) expect(groundAt(across(m), x.side * o)).toBe('sidewalk');
        expect(onSideStreet(across(12), x.side * o)).toBeNull();
      }
  });
});
