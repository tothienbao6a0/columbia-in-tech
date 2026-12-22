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
} as const;

/** The unit shape each part scales: base on y = 0, half-width 0.5 (domes and rings are lower). */
const SHAPE_Y: Record<string, [number, number]> = { dome: [0.25, 0.25], torus: [0, 0.1] };

export type Span = { bottom: number; top: number };

export type Terrain = {
  /** Parts indexed. */
  count: number;
  /** The vertical spans (metres above the ground) of every part standing at this point, walls widened by `margin`. */
  spansAt(dir: Vec3, margin?: number): Span[];
};

export function buildTerrain(THREE: Three, placed: readonly PlacedPart[]): Terrain {
  const m = new THREE.Matrix4();
  const e = m.elements;
  const centers: number[] = [], axes: number[] = [], halves: number[] = [], spans: number[] = [];
  const grid = new Map<number, number[]>();
  const key = (x: number, y: number, z: number) => ((x + 128) * 256 + y + 128) * 256 + z + 128; // the planet is ~100 cells across
  const C = TERRAIN.cell;
  for (const p of placed) {
    const part = p.part;
    if (part.tone === 'leaf' || part.tone === 'leafDeep' || part.shape === 'torus') continue;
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
    // Vertical half-extent along the local up, and the widest horizontal half-extent.
    let halfV = 0;
    const horiz: number[] = [];
    for (let i = 0; i < 3; i++) {
      const d = Math.abs(unit[i][0] * up[0] + unit[i][1] * up[1] + unit[i][2] * up[2]);
      halfV += h[i] * d;
      horiz.push(h[i] * Math.sqrt(Math.max(0, 1 - d * d)));
    }
    const sortedH = horiz.filter((x) => x > 1e-4).sort((a, b) => b - a);
    if (sortedH.length < 2 || sortedH[1] < TERRAIN.thin) continue;
    const alt = rc - R;
    const id = spans.length / 2;
    centers.push(...c);
    for (const u of unit) axes.push(...u);
    halves.push(...h);
    spans.push(alt - halfV, alt + halfV);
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

  const n = spans.length / 2;
  const seen = new Uint32Array(n);
  let stamp = 0;
  const out: Span[] = [];
  return {
    count: n,
    spansAt(dir, margin = 0) {
      stamp++;
      out.length = 0;
      for (let a = -2; a <= TERRAIN.maxAlt; a += C * 0.5) {
        const r = R + a;
        const list = grid.get(key(Math.floor((dir[0] * r) / C), Math.floor((dir[1] * r) / C), Math.floor((dir[2] * r) / C)));
        if (!list) continue;
        for (const id of list) {
          if (seen[id] === stamp) continue;
          seen[id] = stamp;
          // The point on this radial line at the part's own height, tested against its box.
          const bottom = spans[id * 2], top = spans[id * 2 + 1];
          const r2 = R + (bottom + top) / 2;
          const dx = dir[0] * r2 - centers[id * 3], dy = dir[1] * r2 - centers[id * 3 + 1], dz = dir[2] * r2 - centers[id * 3 + 2];
          let inside = true;
          for (let i = 0; i < 3 && inside; i++) {
            const d = dx * axes[id * 9 + i * 3] + dy * axes[id * 9 + i * 3 + 1] + dz * axes[id * 9 + i * 3 + 2];
            inside = Math.abs(d) <= halves[id * 3 + i] + margin;
          }
          if (inside) out.push({ bottom, top });
        }
      }
      return out;
    },
  };
}
