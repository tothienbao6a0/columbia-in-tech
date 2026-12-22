import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { JUNCTIONS, K, R, cityAt, loopGap, onLoop, onSideStreet, type Vec3 } from './world';
import { placedProps } from './layout';
import { framePoint } from './render';
import { BANNER } from './props/promenade';
import {
  ATLAS_PAD,
  ATLAS_SIZE,
  CELL_NAMES,
  CELL_SIZES,
  STREETS,
  bladeCell,
  boundsOf,
  cellUv,
  facingAxes,
  packAtlas,
  rand,
  scriptStrokes,
  wobble,
  type Facing,
  type Pt,
} from './signs-atlas';
import { CROSSINGS, backing, createSigns, crossingAt, quadFor, roadAt, signGeometry, signQuads, spotsFor } from './signs';

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3) => Math.hypot(...a);
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

describe('the sign atlas', () => {
  const rects = packAtlas();

  it('packs every picture into one 1024² texture, apart and inside it', () => {
    expect(Object.keys(rects).sort()).toEqual([...CELL_NAMES].sort());
    const list = Object.values(rects);
    for (const r of list) {
      expect(r.x).toBeGreaterThanOrEqual(ATLAS_PAD);
      expect(r.y).toBeGreaterThanOrEqual(ATLAS_PAD);
      expect(r.x + r.w + ATLAS_PAD).toBeLessThanOrEqual(ATLAS_SIZE);
      expect(r.y + r.h + ATLAS_PAD).toBeLessThanOrEqual(ATLAS_SIZE);
    }
    for (const [i, a] of list.entries())
      for (const b of list.slice(i + 1)) {
        const apart = a.x + a.w + ATLAS_PAD <= b.x || b.x + b.w + ATLAS_PAD <= a.x || a.y + a.h + ATLAS_PAD <= b.y || b.y + b.h + ATLAS_PAD <= a.y;
        expect(apart).toBe(true);
      }
    expect(packAtlas()).toEqual(rects);
  });

  it('says so when the pictures do not fit', () => {
    expect(() => packAtlas({ a: [600, 600], b: [600, 600] }, 1024, 8)).toThrow(/out of room/);
    expect(() => packAtlas({ a: [1100, 10] }, 1024, 8)).toThrow(/wider/);
  });

  it('maps a cell to texture coordinates with the canvas flipped (row 0 at v = 1)', () => {
    const uv = cellUv({ x: 8, y: 8, w: 128, h: 256 }, 1024, 0);
    expect(uv).toEqual({ u0: 8 / 1024, u1: 136 / 1024, v0: 1 - 264 / 1024, v1: 1 - 8 / 1024 });
    for (const r of Object.values(rects)) {
      const { u0, u1, v0, v1 } = cellUv(r);
      expect(0 <= u0 && u0 < u1 && u1 <= 1 && 0 <= v0 && v0 < v1 && v1 <= 1).toBe(true);
    }
  });

  it('reads every picture from the side it faces: right = up × normal', () => {
    for (const f of ['+x', '-x', '+z', '-z', '+y'] as Facing[]) {
      const { u, v, n } = facingAxes(f);
      expect(cross(u, v).map((c) => c + 0)).toEqual(n.map((c) => c + 0)); // counter-clockwise seen from the front
      // Up × normal is the reading direction, except a flat sign (which reads along +x).
      if (f !== '+y') expect(cross([0, 1, 0], n).map((c) => c + 0)).toEqual(u.map((c) => c + 0));
    }
  });
});

describe('hand-drawn strokes', () => {
  it('wobbles a line by no more than its amplitude, ends included', () => {
    const line: Pt[] = [[0, 0], [100, 0], [100, 50]];
    const w = wobble(line, 2, rand(3));
    expect(w.length).toBeGreaterThan(20);
    const segDist = ([px, py]: Pt, [ax, ay]: Pt, [bx, by]: Pt) => {
      const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
      return Math.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay));
    };
    for (const p of w) expect(Math.min(segDist(p, line[0]!, line[1]!), segDist(p, line[1]!, line[2]!))).toBeLessThanOrEqual(2.0001);
    expect(Math.hypot(w[0]![0], w[0]![1])).toBeLessThanOrEqual(2);
    expect(Math.hypot(w.at(-1)![0] - 100, w.at(-1)![1] - 50)).toBeLessThanOrEqual(2);
    expect(wobble(line, 2, rand(3))).toEqual(w);
  });

  it('writes illegible script that fills its box and no more, the same for the same seed', () => {
    const box = { x: 10, y: 20, w: 300, h: 40 };
    const a = scriptStrokes(5, box, 2);
    expect(a.length).toBeGreaterThanOrEqual(2);
    const [x0, y0, x1, y1] = boundsOf(a);
    expect(x0).toBeGreaterThanOrEqual(box.x - 1e-9);
    expect(y0).toBeGreaterThanOrEqual(box.y - 1e-9);
    expect(x1).toBeLessThanOrEqual(box.x + box.w + 1e-9);
    expect(y1).toBeLessThanOrEqual(box.y + box.h + 1e-9);
    expect(Math.max(x1 - x0 - box.w, y1 - y0 - box.h)).toBeCloseTo(0); // fitted to one side of the box
    expect(scriptStrokes(5, box, 2)).toEqual(a);
    expect(scriptStrokes(6, box, 2)).not.toEqual(a);
    for (const l of a) for (const p of l) expect(Number.isFinite(p[0]) && Number.isFinite(p[1])).toBe(true);
  });
});

describe('the signs on the streets', () => {
  const placed = placedProps();
  const all = placed.flatMap(({ pl, prop, frame }) => spotsFor(pl, prop).map((spot) => ({ pl, prop, frame, spot })));
  const cells = new Set(all.map((a) => a.spot.cell));

  it('names the street at each crossing, one for every junction', () => {
    expect(CROSSINGS.map((c) => c.s * K)).toEqual([...JUNCTIONS]);
    for (const c of CROSSINGS) {
      expect(crossingAt(c.s * K)).toBe(c.street);
      expect(crossingAt((c.s + 8) * K)).toBe(c.street);
    }
  });

  it('pastes every sign on a real board, just proud of it, never in the air', () => {
    const floating = all.filter((a) => !backing(a.prop, a.spot)).map((a) => `${a.pl.prop}@${(a.pl.s / K).toFixed(1)} ${a.spot.cell}`);
    expect(floating).toEqual([]);
    expect(all.length).toBeGreaterThan(120);
  });

  it('hangs the community’s banner on both faces of every lamp post, facing along the street', () => {
    for (const { pl, prop, frame } of placed.filter((p) => p.pl.prop === 'lampPost')) {
      const banners = spotsFor(pl, prop).filter((s) => s.cell === 'banner');
      expect(banners.length).toBe(2);
      // Along the loop, or along the side street it stands on.
      const out = onLoop(pl.s, pl.offset + 0.05).dir.map((v, i) => (v - onLoop(pl.s, pl.offset - 0.05).dir[i]!) * (R / 0.1)) as Vec3;
      const along = onSideStreet(pl.s, pl.offset) ? out : onLoop(pl.s, pl.offset).forward;
      for (const b of banners) expect(Math.abs(dot(quadFor(frame, b).normal, along)) / len(along)).toBeGreaterThan(0.99);
    }
  });

  it('puts the station name on both sides of both subway stairs', () => {
    expect(all.filter((a) => a.spot.cell === 'subway').length).toBe(4);
  });

  it('signs every real street on its blades, each across-blade naming its own crossing', () => {
    for (const s of STREETS) expect(cells.has(bladeCell(s))).toBe(true);
    for (const { pl, prop } of placed.filter((p) => p.pl.prop === 'streetSign')) {
      // It stands at the corner it names, in the city that street is in.
      expect(Math.min(...JUNCTIONS.map((j) => Math.abs(loopGap(pl.s, j))))).toBeLessThan(8);
      expect(roadAt(pl.s)).toBe(cityAt(pl.s) === 'new-york' ? 'Broadway' : 'California St');
      const blades = spotsFor(pl, prop).filter((s) => s.cell.startsWith('blade:'));
      expect(blades.length).toBe(4); // two blades, both faces
      expect(blades.filter((b) => b.cell === bladeCell(roadAt(pl.s))).length).toBe(2);
      expect(blades.filter((b) => b.cell === bladeCell(crossingAt(pl.s))).length).toBe(2);
    }
  });

  it('makes up no addresses: no house number is painted anywhere', () => {
    expect([...CELL_NAMES, ...cells].filter((c) => c.startsWith('number:'))).toEqual([]);
  });

  it('uses the pictures it paints: banners, blades, ghosts, shop boards and flyers', () => {
    for (const c of ['banner', 'subway', 'ghost:panel', 'ghost:wall'] as const) expect(cells.has(c)).toBe(true);
    expect([...cells].filter((c) => c.startsWith('shop:')).length).toBeGreaterThanOrEqual(4);
    expect([...cells].filter((c) => c.startsWith('flyer:')).length).toBeGreaterThanOrEqual(4);
  });

  it('stands each quad on its frame: centred on its spot, true to size, facing out', () => {
    for (const { frame, spot } of all.slice(0, 80)) {
      const q = quadFor(frame, spot);
      const [bl, br, tr, tl] = q.corners;
      const k = frame.scale ?? 1;
      expect(len(sub(br, bl))).toBeCloseTo(spot.size[0] * k, 6);
      expect(len(sub(tl, bl))).toBeCloseTo(spot.size[1] * k, 6);
      expect(len(sub(tr, tl))).toBeCloseTo(spot.size[0] * k, 6);
      const n = cross(sub(br, bl), sub(tl, bl));
      expect(dot(n, q.normal) / len(n)).toBeCloseTo(1, 6);
      expect(len(q.normal)).toBeCloseTo(1, 6);
      // Where the renderer puts that point of the prop (render.ts framePoint: rigid, or bent onto the curve).
      const c = framePoint(frame, spot.at);
      const mid = [0, 1, 2].map((i) => (bl[i]! + tr[i]!) / 2);
      expect(Math.hypot(mid[0]! - c[0]!, mid[1]! - c[1]!, mid[2]! - c[2]!)).toBeLessThan(1e-9);
    }
  });

  it("hangs the painted banner on the square's lamps, on the bent strip where the boards are drawn", () => {
    const walk = all.filter((a) => a.pl.prop === 'promenade');
    // The walk is laid as a bent strip; its banner boards were blank slabs before (signs skipped bent strips).
    expect(walk.length).toBeGreaterThan(0);
    expect(walk.every((a) => a.frame.bent && a.spot.cell === 'banner')).toBe(true);
    const quads = signQuads();
    for (const { frame, spot } of walk) {
      const q = quadFor(frame, spot);
      const mid = [0, 1, 2].map((i) => (q.corners[0][i]! + q.corners[2][i]!) / 2);
      const c = framePoint(frame, spot.at);
      expect(Math.hypot(mid[0]! - c[0]!, mid[1]! - c[1]!, mid[2]! - c[2]!)).toBeLessThan(1e-9);
      expect(len(sub(q.corners[1], q.corners[0]))).toBeCloseTo(BANNER.w - 0.01, 6);
      // Upright: the picture's up is the local up under it, so the banner hangs plumb on the curve.
      const upV = sub(q.corners[3], q.corners[0]);
      const radial = c.map((v) => v / len(c as Vec3));
      expect(dot(upV, radial as Vec3) / len(upV)).toBeCloseTo(1, 6);
      expect(quads.some((qq) => qq.corners.every((p, k) => p.every((v, i) => Math.abs(v - q.corners[k]![i]!) < 1e-9)))).toBe(true);
    }
  });

  it('builds one merged buffer: four corners and two front-facing triangles per sign, uvs inside its cell', () => {
    const quads = signQuads();
    const rects = packAtlas();
    const g = signGeometry(quads, rects);
    expect(g.position.length).toBe(quads.length * 12);
    expect(g.index.length).toBe(quads.length * 6);
    for (let i = 0; i < quads.length; i += 7) {
      const { u0, u1, v0, v1 } = cellUv(rects[quads[i]!.cell]!);
      for (let k = 0; k < 4; k++) {
        const u = g.uv[i * 8 + k * 2]!, v = g.uv[i * 8 + k * 2 + 1]!;
        expect(u >= u0 - 1e-6 && u <= u1 + 1e-6 && v >= v0 - 1e-6 && v <= v1 + 1e-6).toBe(true);
      }
      const p = (j: number): Vec3 => [g.position[j * 3]!, g.position[j * 3 + 1]!, g.position[j * 3 + 2]!];
      const [a, b, c] = [g.index[i * 6]!, g.index[i * 6 + 1]!, g.index[i * 6 + 2]!];
      const n = cross(sub(p(b), p(a)), sub(p(c), p(a)));
      expect(dot(n, [g.normal[a * 3]!, g.normal[a * 3 + 1]!, g.normal[a * 3 + 2]!])).toBeGreaterThan(0);
    }
  });
});

describe('createSigns', () => {
  const doc = (globalThis as { document?: unknown }).document;
  afterEach(() => {
    (globalThis as { document?: unknown }).document = doc;
  });

  it('can be imported where there is no DOM (the server render)', () => {
    expect(doc).toBeUndefined();
    expect(typeof createSigns).toBe('function');
  });

  it('paints the atlas and draws every sign in one toon-lit, near-faded draw call', () => {
    // A canvas whose 2D context accepts every call: enough to run every painter end to end.
    const canvas = { width: 0, height: 0, getContext: () => ctx };
    const ctx: unknown = new Proxy(
      {},
      {
        get: (_, key) => (key === 'canvas' ? canvas : key === 'measureText' ? (t: string) => ({ width: 10 * t.length }) : () => undefined),
        set: () => true,
      },
    );
    (globalThis as { document?: unknown }).document = { createElement: () => canvas };
    const ramp = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    const signs = createSigns(THREE, ramp);
    const meshes: THREE.Mesh[] = [];
    signs.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.length).toBe(1);
    expect(signs.count).toBe(signQuads().length);
    expect(meshes[0]!.geometry.index!.count).toBe(signs.count * 6);
    const mat = meshes[0]!.material as THREE.MeshToonMaterial;
    expect(mat.type).toBe('MeshToonMaterial');
    expect(mat.alphaTest).toBe(0.5);
    const shader = { fragmentShader: THREE.ShaderLib.toon.fragmentShader, vertexShader: THREE.ShaderLib.toon.vertexShader, uniforms: {} };
    mat.onBeforeCompile(shader as never, undefined as never);
    expect(shader.fragmentShader).toContain('nearFaded');
    expect(canvas.width).toBe(ATLAS_SIZE);
    expect(Object.keys(CELL_SIZES).length).toBe(CELL_NAMES.length);
    signs.dispose();
  });
});
