import { describe, expect, it } from 'vitest';
import { type Vec3, wayAt } from '../demo3/flight';
import { STRIDE } from '../demo3/skyline';
import { CROSSING } from '../demo3/sky';
import { campusMesh } from './campus';
import { TOTAL, altitudeAt, cameraAt, dayAt, dipAt } from './flight';
import { chance, mesher } from './mesh';
import { ENDS, ROUND, bend } from './ring';
import { AIR, edit } from './shaders';
import { JOURNEY, campusAt, prepare } from './world';

const view = { w: 1440, h: 900 };
const at = (s: number, drift = 0) => {
  const camera = cameraAt(s, view);
  return JOURNEY.at({ day: dayAt(s), intro: 1, time: 0, still: false, camera, lean: [0, 0], foot: 0, words: [] }, view.w / view.h, drift);
};
const stands = (s: number) => at(s).meshes.map((m) => m.name);

describe('what stands where', () => {
  it('is the campus and New York, then nothing but mountains and the bridge, then the ring', () => {
    expect(stands(0)).toEqual(['campus', 'city']);
    expect(stands(1.6)).toContain('city');
    expect(at(2.6).thing).toBe(3);
    expect(at(4).thing).toBe(1);
    expect(stands(TOTAL)).toEqual(['ring']);
  });
  it('is never taken away or put up while it can be seen', () => {
    for (let s = 0.005; s <= TOTAL; s += 0.005) {
      const a = at(s - 0.005), b = at(s);
      // The mountains go and the bridge comes behind the bank of cloud, as in demo 3 (light.test.ts there).
      if (a.thing !== b.thing && !(a.thing === 3 && b.thing === 1)) expect([s, Math.max(a.shown, b.shown) < 0.12]).toEqual([s, true]);
    }
  });
  it('has the campus behind us before it goes', () => {
    let last = 0;
    for (let s = 0; s < TOTAL; s += 0.01) if (stands(s).includes('campus')) last = s;
    // Everything of it that is still ahead of the camera then would vanish.
    const camera = cameraAt(last, view), low = campusAt(view.w / view.h), mesh = campusMesh();
    let ahead = -Infinity;
    for (let i = 2; i < mesh.length; i += STRIDE) ahead = Math.max(ahead, mesh[i]!);
    expect(low.z + ahead).toBeLessThan(camera.z);
  });
  it('asks for nothing the shaders cannot be given: every value is a number', () => {
    for (let s = 0; s <= TOTAL; s += 0.1) for (const v of Object.values(at(s, 2).more!)) expect([v].flat().every(Number.isFinite)).toBe(true);
  });
  it('brings the ring down from out of sight to where it stays', () => {
    const lift = (s: number) => at(s).more!.uLift as number;
    expect(lift(5)).toBeGreaterThan(20);
    expect(lift(TOTAL)).toBe(0);
    for (let s = 5; s < TOTAL; s += 0.02) expect(lift(s + 0.02)).toBeLessThanOrEqual(lift(s));
  });
});

describe('the ending', () => {
  /** Where a direction is on the screen, 0 to 1 across. */
  const across = (x: number, z: number, camera: ReturnType<typeof cameraAt>) => 0.5 + (x - camera.x) / (z - camera.z) / camera.fov[0] / 2;
  it.each([['a laptop', { w: 1440, h: 900 }], ['a phone', { w: 390, h: 844 }]])('keeps the sun in the picture and over the Earth\'s edge to the last, on %s', (_, v) => {
    for (let s = 4.4; s <= TOTAL; s += 0.05) {
      const c = cameraAt(s, v), x = across(Math.tan(c.sun.bearing) + c.x, 1 + c.z, c);
      expect(x).toBeGreaterThan(0.05);
      expect(x).toBeLessThan(0.95);
      expect(c.sun.height).toBeGreaterThan(-dipAt(altitudeAt(dayAt(s))));
    }
  });
  it('stays far from the ring: nothing of it ever comes near enough to look like a model', () => {
    const mesh = prepare(), c = cameraAt(TOTAL, view), at_ = at(TOTAL).meshes[0]!;
    let near = Infinity;
    for (let i = 0; i < mesh.length; i += STRIDE * 3) near = Math.min(near, Math.hypot(mesh[i]! + at_.x - c.x, mesh[i + 1]! - c.y, mesh[i + 2]! + at_.z - c.z));
    expect(near).toBeGreaterThan(16);
  });
});

describe('the meshes', () => {
  it.each([['campus', campusMesh], ['ring', prepare]] as const)('%s is whole triangles of finite numbers with unit normals', (_, build) => {
    const mesh = build();
    expect(mesh.length % (STRIDE * 3)).toBe(0);
    expect(mesh.length / STRIDE).toBeLessThan(420_000);
    expect(mesh.every(Number.isFinite)).toBe(true);
    let wrong = 0;
    for (let i = 0; i < mesh.length; i += STRIDE * 31) {
      const long = Math.hypot(mesh[i + 3]!, mesh[i + 4]!, mesh[i + 5]!);
      if (Math.abs(long - 1) > 1e-3 && long !== 0) wrong++;
    }
    expect(wrong).toBe(0);
  });
  it('is the same campus every time', () => expect(campusMesh()).toEqual(campusMesh()));
  it('works the ring out once', () => expect(prepare()).toBe(prepare()));
  it('bends the ring round its Earth: as high over it at the far end as here, and going down as it goes away', () => {
    const middle: Vec3 = [0, -ROUND, 0];
    const high = (z: number) => Math.hypot(...bend([0, 0, z]).map((x, i) => x - middle[i]!));
    expect(high(ENDS)).toBeCloseTo(high(0));
    expect(bend([0, 0, ENDS])[1]).toBeLessThan(-10);
  });
  it('has the way past the campus clear: nothing of it where the camera flies', () => {
    const low = campusAt(1.6), mesh = campusMesh(), eye = cameraAt(0, view);
    for (let i = 0; i < mesh.length; i += STRIDE) {
      const x = mesh[i]! + low.x - eye.x, y = mesh[i + 1]!, z = mesh[i + 2]! + low.z;
      if (Math.abs(x) < 0.1 && z > wayAt(-1.9) && z < wayAt(0.4)) {
        let s = 0;
        while (s < 1.6 && cameraAt(s, view).z < z) s += 0.02;
        expect(y).toBeLessThan(cameraAt(s, view).y);
      }
    }
  });
});

describe('the shapes', () => {
  it('face outwards, and grow past the room they started with', () => {
    const { box, done } = mesher(([x, y, z]) => [x, y, z]);
    for (let i = 0; i < 6000; i++) box(0, 0, 2, 2, 0, 1, { made: 3, shade: 0.25 });
    const mesh = done();
    expect(mesh.length).toBe(6000 * 5 * 6 * STRIDE);
    expect(mesh[mesh.length - 2]).toBe(3);
    expect(mesh[mesh.length - 1]).toBe(0.25);
    expect(Math.abs(mesh[mesh.length - STRIDE + 4]!)).toBe(1); // the lid, level
  });
  it('gives a point\'s worth of an outline no broken normal', () => {
    const { lathe, done } = mesher(([x, y, z]) => [x, y, z]);
    lathe(0, 0, [[1, 0], [0, 1]], 8, { made: 0 });
    expect(done().every(Number.isFinite)).toBe(true);
  });
  it('takes the same chances every time', () => {
    const a = chance(7), b = chance(7);
    for (let i = 0; i < 50; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe('the shaders', () => {
  it('stop at once if demo 3\'s no longer has what is changed in it', () => {
    expect(edit('a b a', [['a', 'c']])).toBe('c b c');
    expect(() => edit('a', [['z', 'c']])).toThrow(/no longer has/);
  });
  it('are our own where the flight differs and demo 3\'s where it does not', () => {
    for (const same of ['volume', 'heights', 'gather', 'shadow', 'land', 'cityDepth', 'mountainsDepth']) expect(JOURNEY.shaders[same]).toEqual(CROSSING.shaders[same]);
    for (const ours of ['air', 'picture', 'clouds', 'city', 'mountains']) expect(JOURNEY.shaders[ours]).not.toEqual(CROSSING.shaders[ours]);
    expect(JOURNEY.shaders.air![1]).toBe(AIR);
  });
});
