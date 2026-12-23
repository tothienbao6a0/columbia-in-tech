import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { DRAW, REST, alongOf, decode, floorAt, foldsLeft, hauledBy, hemOf, momentAt, restOf, shapeAt, totalFor } from './cloth';
import { WIDEST, eyeFor, tableAt } from './view';

const open = (name: string) => { const file = gunzipSync(readFileSync(new URL(name, import.meta.url))); return decode(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer); };
const cloth = open('./silk.bin'), thrown = open('./throw.bin');
const n = cloth.nu * cloth.nv, shape = () => new Float32Array(n * 4);
/** Where a point lands on the screen, -1 to 1 each way. */
const land = (p: Float32Array, i: number, aspect: number) => {
  const { matrix: m, shift } = eyeFor(aspect), [x, y, z] = [p[i * 4]! - shift, p[i * 4 + 1]!, p[i * 4 + 2]!], w = -z + m[15]!;
  return [(x * m[0]!) / w, (y * m[5]!) / w] as const;
};

it('was cut twice from one piece: both recordings share their threads and size', () => {
  expect([thrown.nu, thrown.nv, thrown.size, thrown.gu, thrown.gv]).toEqual([cloth.nu, cloth.nv, cloth.size, cloth.gu, cloth.gv]);
});

describe.each([['drawn away', cloth], ['thrown over', thrown]])('the recorded cloth, %s', (_, cloth) => {
  it('covers every screen as it lies', () => {
    const at = shape();
    shapeAt(cloth, 0, at);
    for (const aspect of [390 / 844, 820 / 1180, 1215 / 1280, 1434 / 1010, 1.6, 16 / 9, 844 / 390, WIDEST, 3.5]) for (let i = 0; i < n; i++) {
      const u = i % cloth.nu, v = Math.floor(i / cloth.nu);
      if (u && v && u < cloth.nu - 1 && v < cloth.nv - 1) continue;
      const [x, y] = land(at, i, aspect);
      expect(Math.max(Math.abs(x), Math.abs(y)), `edge of the sheet at ${aspect}, ${u} ${v}`).toBeGreaterThan(1);
    }
  });
  it('lies flat where it can be seen: the folds it rests in are drawn, not recorded', () => {
    const at = shape();
    shapeAt(cloth, 0, at);
    for (let i = 0; i < n; i++) if (Math.abs(at[i * 4]!) < WIDEST / 2 && Math.abs(at[i * 4 + 1]!) < 0.6) expect(at[i * 4 + 2]!).toBeLessThan(0.006);
  });
  it('is off every screen by the end', () => {
    const at = shape();
    shapeAt(cloth, cloth.keys - 1, at);
    let seen = 0;
    for (let i = 0; i < n; i++) { const [x, y] = land(at, i, WIDEST); if (Math.abs(x) < 1 && Math.abs(y) < 1) seen++; }
    expect(seen).toBe(0);
  });
  it('passes through what was recorded, and moves without a jump between', () => {
    const a = shape(), b = shape();
    shapeAt(cloth, 5, a);
    expect(a[400]).toBeCloseTo(cloth.points[5 * n * 4 + 400]!, 5);
    shapeAt(cloth, 5 - 1e-4, b);
    for (let i = 0; i < a.length; i += 97) expect(Math.abs(a[i]! - b[i]!)).toBeLessThan(1e-3);
  });
  it('lets the light back onto the sheet beneath once it has gone', () => {
    const light = new Uint8Array(cloth.gu * cloth.gv), mean = () => light.reduce((s, x) => s + x, 0) / light.length;
    floorAt(cloth, 0, light);
    const covered = mean();
    floorAt(cloth, cloth.keys - 1, light);
    expect(mean()).toBeGreaterThan(covered);
  });
});

describe('the scroll', () => {
  it('draws each sheet once, in order, with no gap', () => {
    let before = 0;
    for (let s = 0; s <= totalFor(5); s += 0.01) { const { top, drawn } = momentAt(s, 5); expect(top + drawn).toBeGreaterThanOrEqual(before - 1e-9); before = top + drawn; }
    expect(before).toBe(4);
  });
  it('hauls only the thrown sheet taut, once the hand has crossed it, and never slackens', () => {
    for (let k = 0; k < 100; k++) { expect(hauledBy(0, k / 100)).toBe(0); expect(hauledBy(1, (k + 1) / 100)).toBeGreaterThanOrEqual(hauledBy(1, k / 100)); }
    expect(hauledBy(1, 0.3)).toBe(0);
    expect(hauledBy(1, 0.6)).toBe(1);
  });
  it('takes every recording from its first moment to its last, never backward', () => {
    for (const by of [0, 1]) {
      expect([alongOf(by, 0), alongOf(by, 1)]).toEqual([0, 1]);
      for (let k = 0; k < 100; k++) { const d = k / 100; expect(alongOf(by, (k + 1) / 100)).toBeGreaterThan(alongOf(by, d)); expect(foldsLeft(by, (k + 1) / 100)).toBeLessThanOrEqual(foldsLeft(by, d)); }
      expect(foldsLeft(by, 0)).toBe(1);
    }
  });
  it('rests where it says it rests', () => {
    for (let i = 0; i < 5; i++) expect(momentAt(restOf(i), 5)).toEqual({ top: i, drawn: 0 });
    expect(momentAt(REST + DRAW / 2, 5).drawn).toBeCloseTo(0.5);
  });
});

describe('the view', () => {
  it('puts the middle of the screen on the middle of the table, and comes closer to a very wide one', () => {
    expect(tableAt(0.5, 0.5, 1.6)).toEqual([0, 0]);
    expect(tableAt(1, 0, 1.6)).toEqual([0.8, 0.5]);
    expect(tableAt(1, 0.5, 4)[0]).toBeCloseTo(WIDEST / 2);
  });
});

it('goes once round the hem, always with the outside outside', () => {
  const rim = hemOf(8, 5);
  expect(rim).toHaveLength((2 * (8 + 1) + 2 * (5 + 1) + 4 + 1) * 4);
  for (let i = 0; i < rim.length; i += 4) {
    const [x, y, ox, oy] = rim.subarray(i, i + 4) as unknown as [number, number, number, number];
    expect(Math.min(x, y, 1 - x, 1 - y)).toBeCloseTo(0);
    expect(Math.min(ox, oy, 1 - ox, 1 - oy)).toBeLessThan(-0.7);
    expect(Math.hypot(ox - x, oy - y)).toBeCloseTo(1);
  }
  expect([...rim.slice(0, 2)]).toEqual([...rim.slice(-4, -2)]);
});
