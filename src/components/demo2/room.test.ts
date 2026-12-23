import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { unpack } from './light';
import { MAP, ROOM, SOURCES, SUNS, SURFACES, cameThrough, depthAt, floorAt, rowAt, sunMix, sunSlope } from './room';

/** Where sun through the mark at height y comes to rest: on the floor or stair, or on the end wall. */
const lands = (y: number, u: number) => {
  for (let z = 0.2; z < ROOM.end; z += 0.002) if (y + sunSlope(u)[1] * z >= floorAt(z)) return { on: 'floor', z };
  return { on: 'end', z: ROOM.end };
};

describe('the sun', () => {
  it('lays the mark along the floor in the morning and stands it whole on the end wall by evening', () => {
    expect(lands(0.5, 0).on).toBe('floor');
    expect(lands(0, 0).on).toBe('floor');
    for (const y of [-0.5, 0, 0.5]) expect(lands(y, 1).on).toBe('end');
    for (const y of [-0.5, 0.5]) expect(y + sunSlope(1)[1] * ROOM.end).toBeGreaterThan(ROOM.top);
  });
  it('only ever sinks', () => {
    for (let u = 0; u < 1; u += 0.05) expect(sunSlope(u + 0.05)[1]).toBeLessThan(sunSlope(u)[1]);
  });
  it('is traced back to where it came in', () => {
    const [a, b] = sunSlope(0.3);
    const [x, y] = cameThrough(0.2 + a * 2, -0.1 + b * 2, 2, 0.3);
    expect(x).toBeCloseTo(0.2);
    expect(y).toBeCloseTo(-0.1);
  });
  it('mixes neighbouring light maps, ends included', () => {
    expect(sunMix(0)).toEqual([0, 0]);
    expect(sunMix(1)).toEqual([SUNS - 2, 1]);
    expect(sunMix(1.2)).toEqual([SUNS - 2, 1]);
    const [i, part] = sunMix(0.5);
    expect((i + part) / (SUNS - 1)).toBeCloseTo(0.5);
  });
});

describe('the room', () => {
  it('has a stair that reaches the end wall in twelve steps', () => {
    expect(floorAt(1)).toBe(ROOM.floor);
    expect(floorAt(ROOM.end)).toBeCloseTo(ROOM.floor - 0.24);
    expect(ROOM.stair.z + ROOM.stair.n * ROOM.stair.run).toBeLessThan(ROOM.end);
  });
  it('finds a depth in its light map and back', () => {
    for (const z of [0.2, 1, 2.5, 3.5]) expect(depthAt(rowAt(z))).toBeCloseTo(z);
  });
  it('comes with light maps of the right size, all lit', () => {
    const file = gunzipSync(readFileSync(new URL('./room.bin', import.meta.url)));
    const { scale, maps } = unpack(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    expect(scale).toHaveLength(SOURCES);
    for (const s of scale) expect(s).toBeGreaterThan(0);
    expect(maps).toHaveLength(SURFACES.length * SOURCES * MAP.w * MAP.h);
    expect(() => unpack(new ArrayBuffer(12))).toThrow('Not the room');
  });
});
