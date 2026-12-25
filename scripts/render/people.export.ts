/* Everyone in figures.bin, posed, as plain numbers Blender can read (kit.py `person`): out/lib.json and out/lib.bin. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { it } from 'vitest';
import { SPAN, STRIDE, dressed, outfit, parse } from './figures/figures';
import { CLIP, FRAMES, ROW, ROWS, bake, type Clip } from './figures/motion';

const here = new URL('.', import.meta.url);

it('writes the people out', () => {
  const raw = gunzipSync(readFileSync(new URL('figures/figures.bin', here)));
  const p = parse(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
  const v = new DataView(p.vertices.buffer, p.vertices.byteOffset), chunks: Float32Array[] = [];
  let at = 0;
  const put = (a: Float32Array) => {
    chunks.push(a);
    at += a.length;
    return [at - a.length, a.length];
  };
  const people = p.variants.map((x, vi) => {
    const l = x.lods[0]!, index = Array.from({ length: l.indexCount }, (_, i) => p.indices[l.firstIndex + i]!);
    const used = [...new Set(index)], to = new Map(used.map((u, i) => [u, i])), n = used.length;
    const rest = new Float32Array(n * 3), part = new Float32Array(n), tone = new Float32Array(n), m = new Float32Array(ROWS * ROW);
    used.forEach((u, i) => {
      const o = (l.baseVertex + u) * STRIDE;
      for (let d = 0; d < 3; d++) rest[i * 3 + d] = (v.getInt16(o + d * 2, true) / 32767) * SPAN;
      part[i] = v.getUint8(o + 6);
      tone[i] = v.getUint8(o + 11) / 127.5;
    });
    bake(x.rig, m);
    // Every frame of every clip, one after the other: a film asks for them all.
    const poses: Record<string, unknown> = {};
    for (const clip of Object.keys(CLIP) as Clip[]) {
      const pos = new Float32Array(FRAMES * n * 3), head: number[] = [];
      for (let f = 0; f < FRAMES; f++) {
        const row = (CLIP[clip] * FRAMES + f) * ROW, start = f * n * 3;
        used.forEach((u, i) => {
          const o = (l.baseVertex + u) * STRIDE;
          for (let k = 0; k < 4; k++) {
            const w = v.getUint8(o + 16 + k) / 255;
            if (!w) continue;
            const b = row + v.getUint8(o + 12 + k) * 12;
            for (let d = 0; d < 3; d++) pos[start + i * 3 + d]! += w * (m[b + d * 4]! * rest[i * 3]! + m[b + d * 4 + 1]! * rest[i * 3 + 1]! + m[b + d * 4 + 2]! * rest[i * 3 + 2]! + m[b + d * 4 + 3]!);
          }
        });
        head.push(...m.subarray(row + 4 * 12, row + 5 * 12));
      }
      poses[clip] = { pos: put(pos), head };
    }
    return {
      name: x.name, height: x.height, stride: x.stride, headY: x.rig.headY, who: x.who ?? null, extra: x.rig.extra ?? null,
      rest: put(rest), part: put(part), tone: put(tone), tri: put(Float32Array.from(index, (u) => to.get(u)!)), poses,
      wears: x.who ? [Array.from(dressed(x.who.wear))] : Array.from({ length: 14 }, (_, s) => Array.from(outfit(s * 7 + 3, vi))),
    };
  });
  mkdirSync(new URL('out/', here), { recursive: true });
  writeFileSync(new URL('out/lib.json', here), JSON.stringify(people));
  const all = new Float32Array(at);
  let o = 0;
  for (const c of chunks) {
    all.set(c, o);
    o += c.length;
  }
  writeFileSync(new URL('out/lib.bin', here), all);
});
