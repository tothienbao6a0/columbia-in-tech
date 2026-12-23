/**
 * Lights the room (../room.ts) and writes ../room.bin: for each surface, how
 * much light arrives at each texel after every bounce, from each source on its
 * own, so the shader can give each source its colour and mix them. Sunlight's
 * first landing is left out: the shader draws that itself, sharp.
 *
 *   node src/components/demo2/bake/bake.ts [rays per texel]
 *
 * room.bin, gzipped: SOURCES float32 scales, then for each surface two RGBA
 * pictures, MAP.w × MAP.h, of bytes holding the cube root of light ÷ scale.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const { WALL, ROOM, MAP, SUNS, SOURCES, SURFACES, depthAt, floorAt, cameThrough, sunSlope } = (await import(new URL('../room.ts', import.meta.url).href)) as typeof import('../room');
const RAYS = +(process.argv[2] ?? 1500);
const ALBEDO = 0.8;

/* The mark, read from the logo so that there is one drawing of it. */
const logo = readFileSync(new URL('../../Logo.tsx', import.meta.url), 'utf8');
const num = (re: RegExp) => logo.match(re)!.slice(1).map(Number);
const [W, H] = num(/MARK = \{ width: (\d+), height: (\d+)/) as [number, number];
const [bx, by, bw, bh] = num(/BAR = \{ x: (\d+), y: (\d+), width: (\d+), height: (\d+)/) as [number, number, number, number];
const poly: [number, number][] = [];
{
  const n = logo.match(/'(M[^']+Z)'/)![1]!.match(/[MQ]|-?\d+/g)!;
  let x = 0, y = 0;
  for (let i = 0; i < n.length; ) {
    if (n[i] === 'M') { x = +n[i + 1]!; y = +n[i + 2]!; poly.push([x, y]); i += 3; continue; }
    if (n[i] === 'Q') i++;
    const [a, b, c, d] = n.slice(i, i + 4).map(Number) as [number, number, number, number];
    for (let k = 1; k <= 8; k++) {
      const t = k / 8, s = 1 - t;
      poly.push([s * s * x + 2 * s * t * a + t * t * c, s * s * y + 2 * s * t * b + t * t * d]);
    }
    x = c; y = d; i += 4;
  }
}
/** A stencil of the opening, one bit per cell, over ±0.6. */
const N = 1200, open = new Uint8Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = ((i + 0.5) / N * 1.2 - 0.6) * H + W / 2, y = ((j + 0.5) / N * 1.2 - 0.6) * H + H / 2;
  let inside = x > bx && x < bx + bw && y > by && y < by + bh;
  let odd = false;
  for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
    const p = poly[a]!, q = poly[b]!;
    if (p[1] > y !== q[1] > y && x < ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]) + p[0]) odd = !odd;
  }
  inside ||= odd;
  open[j * N + i] = inside ? 1 : 0;
}
const opening = (x: number, y: number) => {
  const i = Math.floor((x + 0.6) / 1.2 * N), j = Math.floor((y + 0.6) / 1.2 * N);
  return i >= 0 && j >= 0 && i < N && j < N ? open[j * N + i]! : 0;
};

const slopes = Array.from({ length: SUNS }, (_, k) => sunSlope(k / (SUNS - 1)));
/** Sunlight landing straight on a point, by its normal (toward the room), for sun k. */
const sun = (x: number, y: number, z: number, nx: number, ny: number, nz: number, k: number) => {
  const [a, b] = slopes[k]!;
  const c = -(nx * a + ny * b + nz) / Math.hypot(a, b, 1);
  if (c <= 0) return 0;
  const [qx, qy] = cameThrough(x, y, z, k / (SUNS - 1));
  return opening(qx, qy) && opening(qx + a * WALL, qy + b * WALL) ? c : 0;
};

let seed = 1;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const { x: X, top, floor, end, well, stair } = ROOM, lamps = top - well.up;
type Hit = { t: number; n: 0 | 1 | 2 | 3 | 4 | 5 }; // 0 floor/tread, 1 ceiling, 2 left, 3 right, 4 end/riser, 5 front
const hit: Hit = { t: 0, n: 0 };
const trace = (x: number, y: number, z: number, dx: number, dy: number, dz: number) => {
  let t = Infinity, n: Hit['n'] = 0;
  const take = (s: number, m: Hit['n']) => { if (s > 1e-6 && s < t) { t = s; n = m; } };
  if (dx < 0) take((-X - x) / dx, 2); else take((X - x) / dx, 3);
  if (dy < 0) {
    const s = (top - y) / dy;
    if (z + dz * s < well.z) take(s, 1);
    take((lamps - y) / dy, 1);
  } else take((floor - y) / dy, 0);
  if (dz < 0) {
    const s = (well.z - z) / dz;
    if (y + dy * s < top) take(s, 5);
    take((WALL - z) / dz, 5);
  } else take((end - z) / dz, 4);
  if (z + dz * t > stair.z || z > stair.z)
    for (let i = 0; i < stair.n; i++) {
      const z0 = stair.z + i * stair.run, y0 = floor - (i + 1) * stair.rise;
      if (dy > 0) { const s = (y0 - y) / dy, q = z + dz * s; if (q >= z0 && (q < z0 + stair.run || i === stair.n - 1)) take(s, 0); }
      if (dz > 0) { const s = (z0 - z) / dz, q = y + dy * s; if (q >= y0 && q <= y0 + stair.rise) take(s, 4); }
    }
  hit.t = t; hit.n = n;
};
const NORMAL = [[0, -1, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, -1], [0, 0, 1]] as const;

const { w, h } = MAP;
const maps = SURFACES.map(() => Array.from({ length: SOURCES }, () => new Float32Array(w * h)));
const sum = new Float64Array(SOURCES);
SURFACES.forEach((_, s) => {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    sum.fill(0);
    for (let r = 0; r < RAYS; r++) {
      const u = (i + rnd()) / w, v = (j + rnd()) / h, z0 = depthAt(v), across = (u * 2 - 1) * X;
      const up = Math.min(top + u * (floor - top), floorAt(z0) - 0.002);
      let [x, y, z] = s === 0 ? [across, floorAt(z0), z0] : s === 1 ? [across, top, Math.min(z0, well.z - 0.002)] : s === 4 ? [across, Math.min(lamps + v * (floor - lamps), floorAt(end) - 0.002), end] : [s === 2 ? -X : X, up, z0];
      let n = s as Hit['n'], k = 1;
      for (let bounce = 0; bounce < 12; bounce++) {
        const [nx, ny, nz] = NORMAL[n]!;
        // Cosine-weighted: a point on the sphere, pushed out along the normal.
        const c = 1 - 2 * rnd(), a = 2 * Math.PI * rnd(), q = Math.sqrt(1 - c * c);
        let dx = nx + q * Math.cos(a), dy = ny + q * Math.sin(a), dz = nz + c;
        const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
        x += nx * 1e-5; y += ny * 1e-5; z += nz * 1e-5;
        trace(x, y, z, dx, dy, dz);
        x += dx * hit.t; y += dy * hit.t; z += dz * hit.t; n = hit.n;
        if (y < lamps + 1e-4) { sum[0]! += k; break; }
        if (n === 5 && z < WALL + 1e-4 && opening(x, y)) {
          const f = WALL / -dz;
          if (opening(x + dx * f, y + dy * f)) sum[1]! += k;
          break;
        }
        const m = NORMAL[n]!;
        k *= ALBEDO;
        for (let g = 0; g < SUNS; g++) sum[2 + g]! += k * sun(x, y, z, m[0], m[1], m[2], g);
      }
    }
    for (let g = 0; g < SOURCES; g++) maps[s]![g]![j * w + i] = sum[g]! / RAYS;
  }
  console.log(SURFACES[s]);
});

/* Take the last of the noise out: neighbours within reach, each source on its own. */
const calm = (f: Float32Array) => {
  const pass = (src: Float32Array, dx: number, dy: number) => src.map((_, i) => {
    const x = i % w, y = (i - x) / w;
    let a = 0, b = 0;
    for (let k = -2; k <= 2; k++) {
      const p = x + k * dx, q = y + k * dy;
      if (p < 0 || q < 0 || p >= w || q >= h) continue;
      const g = [6, 4, 1][Math.abs(k)]!;
      a += g * src[q * w + p]!; b += g;
    }
    return a / b;
  });
  return pass(pass(f, 1, 0), 0, 1);
};
const calmed = maps.map((m) => m.map((f, g) => calm(g ? calm(f) : f)));
const scale = Float32Array.from({ length: SOURCES }, (_, g) => Math.max(...calmed.map((m) => m[g]!.reduce((a, b) => Math.max(a, b), 0))));
const bytes = new Uint8Array(SURFACES.length * SOURCES * w * h);
calmed.forEach((m, s) => m.forEach((f, g) => f.forEach((v, i) => {
  bytes[(s * 2 + (g >> 2)) * w * h * 4 + i * 4 + (g & 3)] = Math.round(255 * Math.cbrt(v / scale[g]!));
})));
const file = gzipSync(Buffer.concat([Buffer.from(scale.buffer), bytes]), { level: 9 });
writeFileSync(new URL('../room.bin', import.meta.url), file);
console.log('scales', [...scale].map((x) => x.toFixed(3)).join(' '), 'bytes', file.length);
for (const s of [0, 1, 2, 4]) console.log(SURFACES[s], calmed[s]!.map((f) => [0.1, 0.5, 0.9].map((v) => f[Math.floor(v * h) * w + (w >> 1)]!.toFixed(3)).join('/')).join('  '));
