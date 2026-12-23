import { expect, it } from 'vitest';
import { CITY_SUN } from './light';
import { LANDMARKS, METRE, ONE_WTC, STRIDE, cityMesh, shadowView, shoulders } from './skyline';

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
it('fits the whole city into the sun\'s view of it', () => {
  const mesh = cityMesh(), { turn, move } = shadowView(mesh, CITY_SUN);
  let most = 0;
  for (let i = 0; i < mesh.length; i += STRIDE)
    for (const row of [0, 1, 2]) most = Math.max(most, Math.abs([0, 1, 2].reduce((sum, c) => sum + turn[c * 3 + row]! * mesh[i + c]!, move[row]!)));
  expect(most).toBeLessThan(1);
  expect(most).toBeGreaterThan(0.98);
});
it('puts tanks on roofs, never on a spire, and marks the landmarks from the rest', () => {
  const between = shoulders(), tanked = between.filter((b) => b.tanks?.length);
  expect(tanked.length).toBeGreaterThan(20);
  for (const b of tanked) {
    expect(b.tiers.every((t) => (t.taper ?? 1) > 0.9)).toBe(true);
    for (const tank of b.tanks!) expect(b.tiers.some((t) => t.y1 === tank.y - 3 && Math.abs(tank.dx - (t.dx ?? 0)) + tank.r < t.w / 2 + 0.1 && Math.abs(tank.dz - (t.dz ?? 0)) + tank.r < t.d / 2 + 0.1)).toBe(true);
  }
  const mesh = cityMesh();
  const kinds = new Set<number>();
  for (let i = 9; i < mesh.length; i += STRIDE) kinds.add(Math.floor(mesh[i]!));
  expect([...kinds].sort()).toEqual([0, 1]);
});
