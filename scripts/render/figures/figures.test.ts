import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { portraits } from '@/data/site';
import { ATTRIBUTES, STRIDE, outfit, parse } from './figures';
import { BONE, BONES, CLIP, FLAT, FRAMES, OFF, RISE, ROW, ROWS, bindJoints, pose, type Clip, type Rig, type V } from './motion';

const packed = readFileSync(fileURLToPath(new URL('./figures.bin', import.meta.url))), raw = gunzipSync(packed);
const people = parse(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer), walkers = people.variants.filter((v) => v.rig.extra !== 'chair');
/** Where a point of the mesh goes at a frame, exactly as the shader works it out. */
const placed = (variant: number, clip: Clip, frame: number, bone: number, [x, y, z]: V): V => {
  const { moves } = people.variants[variant]!, { data: d, width } = people.bones, across = width * 4 / ROW;
  const o = ((Math.floor(moves / across) * ROWS + CLIP[clip] * FRAMES + (frame % FRAMES)) * across + (moves % across)) * ROW + bone * 12;
  return [0, 4, 8].map((k) => d[o + k]! * x + d[o + k + 1]! * y + d[o + k + 2]! * z + d[o + k + 3]!) as V;
};
const bend = (g: Rig, p: number) => { const { p: j } = pose(g, 'walk', p), down = (a: V, b: V) => Math.atan2(b[2] - a[2], a[1] - b[1]) * 180 / Math.PI; return down(j[BONE.thighL]!, j[BONE.shinL]!) - down(j[BONE.shinL]!, j[BONE.footL]!); };

describe('walking', () => {
  it.each(walkers.map((v) => [v.name, v] as const))('%s: the planted foot goes back with the ground, and nowhere else', (_, v) => {
    const i = people.variants.indexOf(v), g = v.rig, step = v.stride / FRAMES;
    for (const [bone, x, from] of [[BONE.footL, g.hip[0], 0], [BONE.footR, -g.hip[0], FRAMES / 2]] as const) {
      const heel: V = [x, 0, g.heelZ], ball: V = [x, 0, g.ballZ];
      for (let f = 0; f < Math.floor(OFF * FRAMES); f++) {
        const on = (f + 1) / FRAMES <= FLAT ? heel : f / FRAMES >= FLAT ? ball : null; if (!on) continue;
        const a = placed(i, 'walk', f + from, bone, on), b = placed(i, 'walk', f + 1 + from, bone, on);
        expect(Math.abs(a[2] - b[2] - step)).toBeLessThan(0.0002); expect(Math.abs(b[0] - a[0])).toBeLessThan(0.0002); expect(Math.abs(b[1])).toBeLessThan(0.0002);
      }
    }
  });
  it.each(walkers.map((v) => [v.name, v] as const))('%s: legs keep their length, stay out of the ground, and bend like real ones', (_, { rig: g }) => {
    for (let k = 0; k < 200; k++) {
      const { r, p } = pose(g, 'walk', k / 200), far = (a: number, b: number) => Math.hypot(...p[a]!.map((x, i) => x - p[b]![i]!));
      expect(far(BONE.thighL, BONE.shinL)).toBeCloseTo(g.hip[1] - g.kneeY, 3); expect(Math.abs(far(BONE.shinL, BONE.footL) - (g.kneeY - g.ankleY))).toBeLessThan(0.002);
      const m = r[BONE.footL]!, f = p[BONE.footL]!; for (const z of [g.heelZ, g.ballZ]) expect(f[1] - m[4] * g.ankleY + m[5] * z).toBeGreaterThan(-0.002);
    }
    /* Loading the leg, passing over it, and swinging it, in degrees. */
    expect(bend(g, 0.12)).toBeGreaterThan(12); expect(bend(g, 0.12)).toBeLessThan(g.extra === 'cane' ? 28 : 26);
    expect(bend(g, 0.36)).toBeLessThan(14);
    expect(bend(g, 0.73)).toBeGreaterThan(50); expect(bend(g, 0.73)).toBeLessThan(68);
  });
  it('nothing jumps, not even from the last frame to the first', () => {
    // One expectation a body and clip: a million of them take longer than the arithmetic.
    for (const { name, rig: g } of people.variants) for (const clip of Object.keys(CLIP) as Clip[]) {
      let was = pose(g, clip, -1 / 200), far = 0, turned = 0;
      for (let k = 0; k <= 200; k++) {
        const now = pose(g, clip, k / 200);
        for (let b = 0; b < BONES; b++) {
          far = Math.max(far, Math.hypot(...now.p[b]!.map((x, i) => x - was.p[b]![i]!)));
          turned = Math.max(turned, ...now.r[b]!.map((x, i) => Math.abs(x - was.r[b]![i]!)));
        }
        was = now;
      }
      expect(far, `${name}, ${clip}`).toBeLessThan(0.045);
      expect(turned, `${name}, ${clip}`).toBeLessThan(0.16);
    }
  });
  it('the foot is flat between landing and pushing off', () => { const { r } = pose(walkers[0]!.rig, 'walk', (FLAT + RISE) / 2); expect(r[BONE.footL]![4]).toBeCloseTo(1, 6); });
});

describe('sitting', () => {
  it.each(walkers.map((v) => [v.name, v] as const))('%s: feet on the floor, seat at a chair\'s height, knees forward', (_, { rig: g }) => {
    for (let k = 0; k < 40; k++) {
      const { p, r } = pose(g, 'sit', k / 40);
      expect(p[BONE.pelvis]![1]).toBeCloseTo(0.555, 2);
      for (const [thigh, shin, foot] of [[BONE.thighL, BONE.shinL, BONE.footL], [BONE.thighR, BONE.shinR, BONE.footR]] as const) {
        expect(p[foot]![1] - r[foot]![4]! * g.ankleY).toBeGreaterThan(-0.03);
        expect(p[foot]![1]).toBeLessThan(g.ankleY + 0.03);
        expect(p[shin]![2] - p[thigh]![2]).toBeGreaterThan(0.25);
      }
    }
  });
});

describe('figures.bin', () => {
  it('is no larger than a photograph', () => expect(packed.length).toBeLessThan(900_000));
  it('has a figurine for everyone with a portrait', () => {
    const made = people.variants.flatMap((v) => v.who?.slug ?? []);
    for (const photo of Object.values(portraits)) expect(made).toContain(photo.replace(/^.*\/|\.\w+$/g, ''));
  });
  it('has whole bodies: every corner in range, every weight shared out, every joint inside the body', () => {
    const { vertices, indices, variants } = people, view = new DataView(vertices.buffer, vertices.byteOffset, vertices.byteLength), total = vertices.byteLength / STRIDE, weight = ATTRIBUTES.at(-1)!.offset;
    for (const { lods, height, rig, who } of variants) {
      for (const { baseVertex, firstIndex, indexCount } of lods) {
        let top = 0, outside = 0, unshared = 0; // counted, not asserted one by one
        expect(indexCount % 3).toBe(0);
        for (let i = firstIndex; i < firstIndex + indexCount; i++) { const o = (baseVertex + indices[i]!) * STRIDE; if (!(o < total * STRIDE)) { outside++; continue; } top = Math.max(top, view.getInt16(o + 2, true) / 32767 * 2.5); if ([0, 1, 2, 3].reduce((s, k) => s + vertices[o + weight + k]!, 0) !== 255) unshared++; }
        expect(outside).toBe(0); expect(unshared).toBe(0);
        expect(Math.abs(top - height)).toBeLessThan(0.13); // their heads are drawn larger than life, to be told apart from above
      }
      /* The wheelchair is the only one with more, and there are few of them. */
      const chair = rig.extra === 'chair'; expect(lods[0]!.indexCount / 3).toBeLessThan(chair ? 2000 : who ? 2700 : 1100); expect(lods[1]!.indexCount / 3).toBeLessThan(chair ? 520 : who ? 420 : 300);
      for (const [, y] of bindJoints(rig)) { expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThan(height); }
    }
  });
});

describe('outfit', () => {
  it('dresses the same person the same way, and different people differently', () => {
    expect(outfit(7, 2)).toEqual(outfit(7, 2)); expect(new Set(Array.from({ length: 200 }, (_, i) => outfit(i, 1).join())).size).toBe(200);
    for (let i = 0; i < 300; i++) for (const x of outfit(i)) { expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(1); }
  });
});
