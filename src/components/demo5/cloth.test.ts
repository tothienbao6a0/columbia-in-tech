import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { DRAW, REST, decode, floorAt, momentAt, restOf, shapeAt, totalFor } from './cloth';
import { WIDEST, eyeFor, tableAt } from './view';

const file = gunzipSync(readFileSync(new URL('./silk.bin', import.meta.url)));
const cloth = decode(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
const n = cloth.nu * cloth.nv, shape = () => new Float32Array(n * 4);
/** Where a point lands on the screen, -1 to 1 each way. */
const land = (p: Float32Array, i: number, aspect: number) => {
  const { matrix: m, shift } = eyeFor(aspect), [x, y, z] = [p[i * 4]! - shift, p[i * 4 + 1]!, p[i * 4 + 2]!], w = -z + m[15]!;
  return [(x * m[0]!) / w, (y * m[5]!) / w] as const;
};

describe('the recorded cloth', () => {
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
  it('lies in long open folds: none has its top or a hollow inside the picture', () => {
    const at = shape(), found: string[] = [];
    shapeAt(cloth, 0, at);
    for (let v = 3; v < cloth.nv - 3; v++) for (let u = 3; u < cloth.nu - 3; u++) {
      const i = v * cloth.nu + u, z = at[i * 4 + 2]!, near: number[] = [];
      if (Math.abs(at[i * 4]!) > WIDEST / 2 || Math.abs(at[i * 4 + 1]!) > 0.6 || z < 0.01) continue;
      for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x || y) near.push(at[(i + y * cloth.nu + x) * 4 + 2]!);
      if (z > Math.max(...near) || z < Math.min(...near)) found.push(`${at[i * 4]!.toFixed(2)} ${at[i * 4 + 1]!.toFixed(2)}`);
    }
    expect(found).toEqual([]);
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
