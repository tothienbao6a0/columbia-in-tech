import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import baked from './atlas.json';
import { type Atlas, type Face, HEAD, MAP_WIDTH, MAX_ROOMS, PER_CARD, cardTexels, faceTransform, mapData } from './map';

const atlas = baked as Atlas;
const PUBLIC = join(process.cwd(), 'public/demo-2/rooms');

describe.each(atlas.rooms.map((r) => [r.file, r] as const))('%s', (_, room) => {
  const [x0, x1, D, H] = room.box;
  const corners: Record<Face, number[][]> = {
    back: [[x0, 0], [x1, H]],
    floor: [[x0, 0], [x1, D]],
    ceil: [[x0, 0], [x1, D]],
    left: [[0, 0], [D, H]],
    right: [[0, 0], [D, H]],
  };
  const inside = (u: number, v: number, at: number[], w: number, h: number) => {
    const x = u * atlas.layer - room.x - at[0];
    const y = v * atlas.layer - room.y - at[1];
    expect(x).toBeGreaterThan(-1.5);
    expect(x).toBeLessThan(w + 1.5);
    expect(y).toBeGreaterThan(-1.5);
    expect(y).toBeLessThan(h + 1.5);
  };

  it('finds the corners of every wall inside that wall’s own picture', () => {
    for (const face of Object.keys(corners) as Face[]) {
      const [ou, ov, su, sv] = faceTransform(face, room, atlas.layer);
      const { at, k, rect } = room.faces[face];
      for (const [a, b] of corners[face]) inside(ou + su * a, ov + sv * b, at, (rect[2] - rect[0]) * k, (rect[3] - rect[1]) * k);
    }
  });

  it('finds the corners of every card inside its own picture, and stands it in the room', () => {
    for (const c of room.cards) {
      const [u0, v0, u1, v1, ou, ov, su, sv, w0, w1] = cardTexels(c, room, atlas.layer);
      for (const [u, v] of [[u0, v0], [u1, v1]]) inside(ou + su * u, ov + sv * v, c.at, (u1 - u0) * c.k, (v1 - v0) * c.k);
      expect(w1).toBeGreaterThan(w0);
      expect(w1).toBeLessThan(D + 0.6);
    }
  });

  it('keeps its pictures from overlapping', () => {
    const boxes = [...Object.values(room.faces), ...room.cards].map(({ at, k, rect }) => [at[0], at[1], at[0] + (rect[2] - rect[0]) * k, at[1] + (rect[3] - rect[1]) * k]);
    boxes.forEach((a, i) => {
      expect(a[2]).toBeLessThanOrEqual(room.size[0] + 1);
      expect(a[3]).toBeLessThanOrEqual(room.size[1] + 1);
      boxes.slice(i + 1).forEach((b) => expect(a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1).toBe(false));
    });
  });

  it('has its three pictures', () => {
    for (const end of ['.avif', '-s.avif', '-d.webp']) expect(existsSync(join(PUBLIC, room.file + end))).toBe(true);
  });
});

describe('the table', () => {
  it('fits every room and card', () => {
    expect(atlas.rooms.length).toBeLessThanOrEqual(MAX_ROOMS);
    for (const r of atlas.rooms) expect(HEAD + r.cards.length * PER_CARD).toBeLessThanOrEqual(MAP_WIDTH);
    expect(mapData(atlas).every(Number.isFinite)).toBe(true);
  });
  it('gives every room its own rectangle, inside a layer', () => {
    atlas.rooms.forEach((a, i) => {
      expect(a.layer).toBeLessThan(atlas.layers);
      expect(a.x + a.size[0]).toBeLessThanOrEqual(atlas.layer);
      expect(a.y + a.size[1]).toBeLessThanOrEqual(atlas.layer);
      for (const b of atlas.rooms.slice(i + 1)) expect(a.layer === b.layer && a.x < b.x + b.size[0] && b.x < a.x + a.size[0] && a.y < b.y + b.size[1] && b.y < a.y + a.size[1]).toBe(false);
    });
  });
});
