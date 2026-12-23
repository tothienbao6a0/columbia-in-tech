/*
 * Lays the sheet flat before anyone touches it. Left to itself in the simulation the cloth buckles into short closed
 * hollows, and the folds it rests in are drawn by the page (../lie.ts); so here it lies smooth, and is handed over to the
 * recording during its first moments:
 *   node drape.ts in.raw out.raw key=value...
 */
import { readFileSync, writeFileSync } from 'node:fs';
const arg = Object.fromEntries(process.argv.slice(4).map((a) => a.split('=')));
const P = (k: string, d: number) => (arg[k] === undefined ? d : +arg[k]);
const file = readFileSync(process.argv[2]!), head = new Int32Array(file.buffer.slice(file.byteOffset, file.byteOffset + 16));
const [NU, NV, KEYS, cut] = head as unknown as [number, number, number, number], raw = new Float32Array(file.buffer.slice(file.byteOffset + 16));
const wide = Math.floor(cut / 65536) / 1000, tall = (cut % 65536) / 1000, h = wide / (NU - 1), X0 = -wide / 2, Y0 = P('y1', 0.95) - tall;

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const p = new Float64Array(NU * NV * 3);

/* Where the recording's sheet lies: how far the first tug has turned and moved it. The words are printed on this lie, and
   must be on the same cloth all the way. */
let mx = 0, my = 0, ox = 0, oy = 0, count = 0, dot = 0, cross = 0;
const seen = (i: number, j: number) => Math.abs(X0 + i * h) < 0.9 && Math.abs(Y0 + j * h) < 0.5;
for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) if (seen(i, j)) { const o = (j * NU + i) * 3; mx += X0 + i * h; my += Y0 + j * h; ox += raw[o]!; oy += raw[o + 1]!; count++; }
mx /= count; my /= count; ox /= count; oy /= count;
for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) if (seen(i, j)) { const o = (j * NU + i) * 3, x = X0 + i * h - mx, y = Y0 + j * h - my, a = raw[o]! - ox, b = raw[o + 1]! - oy; dot += x * a + y * b; cross += x * b - y * a; }
const angle = Math.atan2(cross, dot), co = Math.cos(angle), si = Math.sin(angle);
console.log('moved', (ox - mx).toFixed(3), (oy - my).toFixed(3), 'turned', angle.toFixed(3));
for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
  const x = X0 + i * h - mx, y = Y0 + j * h - my, o = (j * NU + i) * 3;
  p[o] = ox + x * co - y * si; p[o + 1] = oy + x * si + y * co; p[o + 2] = 0.003;
}

/* The recording's first moments still hold its short hollows. Averaged along the folds they become folds too, less and
   less so until the cloth is well under way; from `clear` on it is the recording, untouched. */
const n = NU * NV * 3, own = raw.slice(0, n), until = P('until', 7), clear = P('clear', 8.5), long = P('long', 0.4), way = P('way', 1.2);
const sampled = (from: Float32Array, i: number, j: number, d: number) => { const a = Math.max(0, Math.min(NU - 2, Math.floor(i))), b = Math.max(0, Math.min(NV - 2, Math.floor(j))), f = i - a, g = j - b, o = (b * NU + a) * 3 + d; return (from[o]! * (1 - f) + from[o + 3]! * f) * (1 - g) + (from[o + NU * 3]! * (1 - f) + from[o + NU * 3 + 3]! * f) * g; };
for (let k = 0; k < clear && k < KEYS; k++) {
  const was = raw.slice(k * n, (k + 1) * n), spread = (long / h) * (1 - smooth(P('hollow', 2.5), clear, k)), di = Math.cos(way), dj = Math.sin(way);
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    // As far one way as the other, so that nothing is pulled in from an edge.
    const room = Math.min(i / di, (NU - 1 - i) / di, j / dj, (NV - 1 - j) / dj), wide = Math.min(spread, room / 2.2), o = (j * NU + i) * 3;
    if (wide < 0.3) continue;
    for (let d = 0; d < 3; d++) { let sum = 0, all = 0; for (let q = -12; q <= 12; q++) { const e = (q / 12) * 2.2, w = Math.exp(-e * e / 2); sum += w * sampled(was, i + di * e * wide, j + dj * e * wide, d); all += w; } raw[k * n + o + d] = sum / all; }
  }
}
own.set(raw.subarray(0, n));
/* Handed over: what the lie differs from the recording's own fades as the hand takes hold. */
for (let k = 0; k < KEYS && k < until; k++) { const left = 1 - smooth(0, until, k); for (let i = 0; i < n; i++) { const to = raw[k * n + i]! + left * (p[i]! - own[i]!); raw[k * n + i] = i % 3 === 2 ? Math.max(0, to) : to; } }
writeFileSync(process.argv[3]!, Buffer.concat([Buffer.from(head.buffer), Buffer.from(raw.buffer)]));
