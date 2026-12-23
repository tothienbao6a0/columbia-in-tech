/*
 * The world's heights, for climbing. Every solid part (not foliage, not thin
 * poles, not rings) becomes an oriented box in planet space, indexed in a
 * 4 m grid. Asked about a point on the planet, it answers with the vertical
 * spans of whatever stands there, so the lion can step up stairs, stand on
 * roofs, and know what wall it is pressed against.
 *
 * Built once at load from the same placed parts the renderer draws.
 */
import type * as THREE_NS from 'three';
import { isSoft } from './kit';
import { partMatrix, type PlacedPart } from './render';
import { R, type Vec3 } from './world';

type Three = typeof THREE_NS;

export const TERRAIN = {
  cell: 4,
  /** Parts thinner than this (half-width, both ways) are poles and railings: walk past them. */
  thin: 0.12,
  /** Highest altitude the column search looks at, metres. */
  maxAlt: 72,
  /** Walls are this much wider than their parts, so the lion stops before its nose is in the stone. */
  wallMargin: 0.3,
  /** Half as wide as this, anything can stand between him and the camera: he shows round it. */
  slim: 0.27,
} as const;

/** The unit shape each part scales: base on y = 0, half-width 0.5 (domes and rings are lower). */
const SHAPE_Y: Record<string, [number, number]> = { dome: [0.25, 0.25], torus: [0, 0.1] };

/** `soft`: it springs what lands on it. `rail`: a cable underfoot (cables.ts). */
export type Span = { bottom: number; top: number; soft?: boolean; rail?: boolean };

export type Terrain = {
  /** Parts indexed. */
  count: number;
  /** The vertical spans (metres above the ground) of every part standing at this point, walls widened by `margin`. */
  spansAt(dir: Vec3, margin?: number): Span[];
};
/** The same with the parts' own boxes at hand, for what stands in the way of a look. */
export type Solid = Terrain & {
  /** How far along the line from `a` to `b` (metres, from the planet's middle) the first thing big enough to hide him stands, 0..1; 1: nothing does. What `a` itself is inside does not count. */
  sight(a: Vec3, b: Vec3): number;
  /** Take a part away (true: something has knocked it loose) or put it back. Says whether it was one of these. */
  take(p: PlacedPart, away: boolean): boolean;
};

/** The middle one of three: a thing's lesser width, seen from its broad side. */
const middle = (h: readonly number[]) => Math.max(Math.min(h[0], h[1]), Math.min(Math.max(h[0], h[1]), h[2]));

export function buildTerrain(THREE: Three, placed: readonly PlacedPart[]): Solid {
  const m = new THREE.Matrix4();
  const e = m.elements;
  const centers: number[] = [], axes: number[] = [], halves: number[] = [];
  const softs: boolean[] = [], sheets: boolean[] = [];
  let solid = 0;
  const grid = new Map<number, number[]>();
  const key = (x: number, y: number, z: number) => ((x + 128) * 256 + y + 128) * 256 + z + 128; // the planet is ~100 cells across
  const C = TERRAIN.cell;
  for (const p of placed) {
    const part = p.part;
    if (part.tone === 'leaf' || part.tone === 'leafDeep' || part.shape === 'torus' || part.cable) continue;
    partMatrix(THREE, p.frame, part, m);
    const [cy, hyUnit] = SHAPE_Y[part.shape] ?? [0.5, 0.5];
    // Columns of the matrix: the unit box's x, y, z edges in the world.
    const col = (i: number) => [e[i * 4], e[i * 4 + 1], e[i * 4 + 2]];
    const ax = col(0), ay = col(1), az = col(2);
    const c = [e[12] + ay[0] * cy, e[13] + ay[1] * cy, e[14] + ay[2] * cy];
    const lens = [Math.hypot(...ax), Math.hypot(...ay), Math.hypot(...az)];
    if (lens.some((l) => l < 1e-6)) continue;
    const h = [lens[0] * 0.5, lens[1] * hyUnit, lens[2] * 0.5];
    const unit = [ax, ay, az].map((a, i) => a.map((v) => v / lens[i]));
    const rc = Math.hypot(c[0], c[1], c[2]);
    const up = [c[0] / rc, c[1] / rc, c[2] / rc];
    // Half-extents across the ground.
    const horiz: number[] = [];
    for (let i = 0; i < 3; i++) {
      const d = Math.abs(unit[i][0] * up[0] + unit[i][1] * up[1] + unit[i][2] * up[2]);
      horiz.push(h[i] * Math.sqrt(Math.max(0, 1 - d * d)));
    }
    const sortedH = horiz.filter((x) => x > 1e-4).sort((a, b) => b - a);
    // A sheet (a sail, a hoarding) stops nobody, but it hides him: only sight() knows it is there.
    const sheet = sortedH.length < 2 || sortedH[1] < TERRAIN.thin;
    if (sheet && middle(h) < TERRAIN.slim) continue;
    const id = softs.length;
    centers.push(...c);
    for (const u of unit) axes.push(...u);
    halves.push(...h);
    softs.push(isSoft(part));
    sheets.push(sheet);
    if (!sheet) solid++;
    // Insert into every grid cell its world box touches.
    const ext = [0, 1, 2].map((k) => h[0] * Math.abs(unit[0][k]) + h[1] * Math.abs(unit[1][k]) + h[2] * Math.abs(unit[2][k]) + TERRAIN.wallMargin);
    const lo = [0, 1, 2].map((k) => Math.floor((c[k] - ext[k]) / C)), hi = [0, 1, 2].map((k) => Math.floor((c[k] + ext[k]) / C));
    for (let x = lo[0]; x <= hi[0]; x++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let z = lo[2]; z <= hi[2]; z++) {
          const k = key(x, y, z);
          const list = grid.get(k);
          if (list) list.push(id);
          else grid.set(k, [id]);
        }
  }

  const n = softs.length;
  const seen = new Uint32Array(n), gone = new Uint8Array(n);
  let stamp = 0;
  const out: Span[] = [];
  return {
    count: solid,
    spansAt(dir, margin = 0) {
      stamp++;
      out.length = 0;
      for (let a = -2; a <= TERRAIN.maxAlt; a += C * 0.5) {
        const r = R + a;
        const list = grid.get(key(Math.floor((dir[0] * r) / C), Math.floor((dir[1] * r) / C), Math.floor((dir[2] * r) / C)));
        if (!list) continue;
        for (const id of list) {
          if (seen[id] === stamp || sheets[id] || gone[id]) continue;
          seen[id] = stamp;
          // Where the line up from here enters and leaves the part itself: a long flat deck stands higher over the
          // curve at its ends than at its middle, and is as solid there. The margin widens it, never raises it.
          let bottom = 0, top = Infinity;
          for (let i = 0; i < 3 && bottom < top; i++) {
            const k = id * 9 + i * 3, x = axes[k], y = axes[k + 1], z = axes[k + 2];
            const rise = dir[0] * x + dir[1] * y + dir[2] * z, mid = centers[id * 3] * x + centers[id * 3 + 1] * y + centers[id * 3 + 2] * z;
            const h = halves[id * 3 + i] + (Math.abs(rise) < 0.7 ? margin : 0);
            if (Math.abs(rise) < 1e-6) {
              if (Math.abs(mid) > h) top = 0;
              continue;
            }
            const a = (mid - h) / rise, b = (mid + h) / rise;
            bottom = Math.max(bottom, Math.min(a, b));
            top = Math.min(top, Math.max(a, b));
          }
          if (bottom < top) out.push({ bottom: bottom - R, top: top - R, soft: softs[id] });
        }
      }
      return out;
    },
    sight(a, b) {
      stamp++;
      const way = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], steps = Math.max(1, Math.ceil(Math.hypot(...way) / 0.8));
      let first = 1;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, list = grid.get(key(Math.floor((a[0] + way[0] * t) / C), Math.floor((a[1] + way[1] * t) / C), Math.floor((a[2] + way[2] * t) / C)));
        if (!list) continue;
        for (const id of list) {
          if (seen[id] === stamp || gone[id]) continue;
          seen[id] = stamp;
          const h = [halves[id * 3], halves[id * 3 + 1], halves[id * 3 + 2]];
          if (middle(h) < TERRAIN.slim) continue;
          // Where the line goes in and out of its box.
          let into = -Infinity, out = Infinity;
          for (let k = 0; k < 3; k++) {
            const ux = axes[id * 9 + k * 3], uy = axes[id * 9 + k * 3 + 1], uz = axes[id * 9 + k * 3 + 2];
            const from = (a[0] - centers[id * 3]) * ux + (a[1] - centers[id * 3 + 1]) * uy + (a[2] - centers[id * 3 + 2]) * uz, along = way[0] * ux + way[1] * uy + way[2] * uz;
            if (Math.abs(along) < 1e-9) {
              if (Math.abs(from) > h[k]) into = Infinity;
              continue;
            }
            const p = (-h[k] - from) / along, q = (h[k] - from) / along;
            into = Math.max(into, Math.min(p, q));
            out = Math.min(out, Math.max(p, q));
          }
          if (into <= out && into > 0 && into < first) first = into;
        }
      }
      return first;
    },
    take(p, away) {
      partMatrix(THREE, p.frame, p.part, m);
      const cy = (SHAPE_Y[p.part.shape] ?? [0.5])[0], c = [0, 1, 2].map((i) => e[12 + i] + e[4 + i] * cy);
      let found = false;
      for (const id of grid.get(key(Math.floor(c[0] / C), Math.floor(c[1] / C), Math.floor(c[2] / C))) ?? [])
        if ([0, 1, 2].every((i) => Math.abs(centers[id * 3 + i] - c[i]) < 1e-4)) (gone[id] = away ? 1 : 0), (found = true);
      return found;
    },
  };
}
