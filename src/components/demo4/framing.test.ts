import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { portraits } from '@/data/site';
import faces from './faces.json';
import { ASPECT, cutOut, frame, measured } from './framing';

const photos = Object.values(portraits);

it('has everyone cut out and measured', () => {
  expect(photos.filter((p) => !measured(p) || !existsSync(`public${cutOut(p)}`))).toEqual([]);
  expect(cutOut('/people/someone-new.jpg')).toBe('/people/someone-new.jpg');
});

it('stands everyone on the bottom line, side to side, with the head in the frame', () => {
  for (const [photo, [, y, height, floor]] of Object.entries(faces) as unknown as [string, [number, number, number, number]][]) {
    const { size, left, top } = frame(`/people/${photo}.jpg`);
    expect(top + floor * size, photo).toBeGreaterThanOrEqual(1 - 1e-9);
    expect(left, photo).toBeLessThanOrEqual(1e-9);
    expect(left + size, photo).toBeGreaterThanOrEqual(ASPECT - 1e-9);
    expect(top + (y - height / 2) * size, photo).toBeGreaterThan(-0.01);
  }
});
