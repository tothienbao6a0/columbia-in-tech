import { expect, it } from 'vitest';
import { LANDMARKS, METRE, ONE_WTC, STRIDE, cityMesh, shoulders } from './skyline';

it('is whole triangles of finite numbers with unit normals', () => {
  const mesh = cityMesh();
  expect(mesh.length % (STRIDE * 3)).toBe(0);
  expect(mesh.every(Number.isFinite)).toBe(true);
  for (let i = 0; i < mesh.length; i += STRIDE * 97) expect(Math.hypot(mesh[i + 3]!, mesh[i + 4]!, mesh[i + 5]!)).toBeCloseTo(1, 4);
});
it('is the same city every time', () => {
  expect(cityMesh()).toEqual(cityMesh());
});
it('keeps the towers everyone knows above everything between them', () => {
  const between = Math.max(...shoulders().flatMap((b) => b.tiers.map((t) => t.y1)));
  const top = (name: string) => Math.max(...LANDMARKS.find((b) => b.name === name)!.tiers.map((t) => t.y1));
  for (const name of ['Empire State Building', 'Chrysler Building', 'One Vanderbilt', '432 Park Avenue']) expect(top(name)).toBeGreaterThan(between);
  expect(ONE_WTC.spire).toBeGreaterThan(top('Empire State Building'));
});
it('stands on the ground', () => {
  const mesh = cityMesh();
  let low = Infinity, high = 0;
  for (let i = 1; i < mesh.length; i += STRIDE) { low = Math.min(low, mesh[i]!); high = Math.max(high, mesh[i]!); }
  expect(low).toBe(0);
  expect(high).toBeGreaterThan(541 * METRE);
});
