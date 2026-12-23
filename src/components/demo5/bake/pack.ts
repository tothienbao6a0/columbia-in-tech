/* From the simulation to silk.bin: every other point, how much light each gets, whole numbers, differences, gzip.
   node pack.ts in.raw out.bin [step] */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
// @ts-expect-error Node runs this file as it is, and wants the extension.
import { FLOOR, STEP, decode, guess } from '../cloth.ts';
const file = readFileSync(process.argv[2]!), skip = +(process.argv[4] ?? 2);
const [NU, NV, keys, cut] = new Int32Array(file.buffer.slice(file.byteOffset, file.byteOffset + 16)) as unknown as [number, number, number, number];
const raw = new Float32Array(file.buffer.slice(file.byteOffset + 16));
/* The simulation's own grid shows as a fine zigzag along slanting folds: a little smoothing, along the surface, takes it out. */
for (let pass = 0; pass < +(process.argv[5] ?? 2); pass++) for (const step of [3, NU! * 3]) for (let k = 0; k < keys!; k++) {
  const base = k * NU! * NV! * 3, was = raw.slice(base, base + NU! * NV! * 3);
  for (let j = 0; j < NV!; j++) for (let i = 0; i < NU!; i++) { const q = step === 3 ? i : j, end = step === 3 ? NU! : NV!; if (q === 0 || q === end - 1) continue; const o = (j * NU! + i) * 3; for (let d = 0; d < 3; d++) raw[base + o + d] = was[o + d]! * 0.5 + (was[o + d - step]! + was[o + d + step]!) * 0.25; }
}
const nu = Math.floor((NU! - 1) / skip) + 1, nv = Math.floor((NV! - 1) / skip) + 1, n = nu * nv, GU = 84, GV = 48;
const pts = new Float64Array(n * 3 * keys!), dark = new Uint8Array(n * keys!), floor = new Uint8Array(GU * GV * keys!);
for (let k = 0; k < keys!; k++) for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (let d = 0; d < 3; d++) pts[(k * n + j * nu + i) * 3 + d] = raw[(k * NU! * NV! + j * skip * NU! + i * skip) * 3 + d]!;
/* Light: each point sees the others as small discs in its sky. Seen from the side that faces up. */
const nx = new Float64Array(n), ny = new Float64Array(n), nz = new Float64Array(n), ar = new Float64Array(n), px = new Float64Array(n), py = new Float64Array(n), pz = new Float64Array(n);
const occl = (x: number, y: number, z: number, a: number, b: number, c: number, self: number) => {
  let sum = 0; const R = 0.42;
  for (let j = 0; j < n; j++) {
    const X = px[j]! - x, Y = py[j]! - y, Z = pz[j]! - z; if (Z < 0.002 || X > R || X < -R || Y > R || Y < -R) continue;
    if (self >= 0 && Math.abs((j % nu) - (self % nu)) < 2 && Math.abs(((j / nu) | 0) - ((self / nu) | 0)) < 2) continue;
    const r2 = X * X + Y * Y + Z * Z, r = Math.sqrt(r2), up = (X * a + Y * b + Z * c) / r; if (up <= 0) continue;
    const face = Math.abs(X * nx[j]! + Y * ny[j]! + Z * nz[j]!) / r;
    sum += (up * face * ar[j]!) / (Math.PI * r2 + ar[j]!) * Math.max(0, 1 - r / R);
  }
  return Math.exp(-sum * 1.5);
};
for (let k = 0; k < keys!; k++) {
  for (let i = 0; i < n; i++) { const o = (k * n + i) * 3; px[i] = pts[o]!; py[i] = pts[o + 1]!; pz[i] = pts[o + 2]!; }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * nu + Math.min(nu - 1, i + 1), b = j * nu + Math.max(0, i - 1), c = Math.min(nv - 1, j + 1) * nu + i, d = Math.max(0, j - 1) * nu + i, o = j * nu + i;
    const ax = px[a]! - px[b]!, ay = py[a]! - py[b]!, az = pz[a]! - pz[b]!, bx = px[c]! - px[d]!, by = py[c]! - py[d]!, bz = pz[c]! - pz[d]!;
    let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = Math.hypot(x, y, z) || 1; ar[o] = l / 4; if (z < 0) { x = -x; y = -y; z = -z; } nx[o] = x / l; ny[o] = y / l; nz[o] = z / l;
  }
  for (let i = 0; i < n; i++) dark[k * n + i] = Math.round(255 * occl(px[i]!, py[i]!, pz[i]!, nx[i]!, ny[i]!, nz[i]!, i));
  for (let j = 0; j < GV; j++) for (let i = 0; i < GU; i++) floor[k * GU * GV + j * GU + i] = Math.round(255 * occl(FLOOR.x0 + ((i + 0.5) / GU) * (FLOOR.x1 - FLOOR.x0), FLOOR.y0 + ((j + 0.5) / GV) * (FLOOR.y1 - FLOOR.y0), -0.01, 0, 0, 1, -1));
}
const all = n * 3 * keys!, whole = new Int32Array(all), low = new Uint8Array(all), high = new Uint8Array(all);
let at = 0; for (let a = 0; a < 3; a++) for (let k = 0; k < keys!; k++) for (let i = 0; i < n; i++, at++) {
  const o = a * n * keys! + k * n + i; whole[o] = Math.round(pts[(k * n + i) * 3 + a]! / STEP[a]!);
  const d = whole[o]! - guess(whole, o, n, k, i, nu), zig = (d << 1) ^ (d >> 31); if (zig > 65535 || zig < 0) throw new Error('too far'); low[at] = zig & 255; high[at] = zig >>> 8;
}
const head = Buffer.alloc(16); head.writeUInt16LE(nu, 0); head.writeUInt16LE(nv, 2); head.writeUInt16LE(keys!, 4); head.writeUInt16LE(GU, 6); head.writeUInt16LE(GV, 8); head.writeUInt16LE(cut >>> 16, 10); head.writeUInt16LE(cut & 65535, 12);
const steps = (light: Uint8Array) => { let was = 0; return Uint8Array.from(light, (x) => { const now = Math.round((x / 255) * 63), d = (now - was) & 63; was = now; return d; }); };
const bin = Buffer.concat([head, low, high, steps(dark), steps(floor)]), gz = gzipSync(bin, { level: 9 });
const back = decode(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer); let err = 0; for (let i = 0; i < n * keys!; i++) for (let d = 0; d < 3; d++) err = Math.max(err, Math.abs(back.points[i * 4 + d]! - pts[i * 3 + d]!));
writeFileSync(process.argv[3]!, gz); console.log({ nu, nv, keys, raw: bin.length, gz: gz.length, err });
