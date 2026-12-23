/*
 * How a sheet lies before anyone touches it. Left to itself in the simulation the cloth buckles into short closed
 * hollows; silk that someone has laid out has long open folds. So the lie is drawn here, as cloth of the right
 * length, and handed over to the recording during its first moments:
 *   node drape.ts in.raw out.raw key=value...
 */
import { readFileSync, writeFileSync } from 'node:fs';
const arg = Object.fromEntries(process.argv.slice(4).map((a) => a.split('=')));
const P = (k: string, d: number) => (arg[k] === undefined ? d : +arg[k]);
const file = readFileSync(process.argv[2]!), head = new Int32Array(file.buffer.slice(file.byteOffset, file.byteOffset + 16));
const [NU, NV, KEYS, cut] = head as unknown as [number, number, number, number], raw = new Float32Array(file.buffer.slice(file.byteOffset + 16));
const wide = Math.floor(cut / 65536) / 1000, tall = (cut % 65536) / 1000, h = wide / (NU - 1), X0 = -wide / 2, Y0 = P('y1', 0.95) - tall;

let seed = P('seed', 37);
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const p = new Float64Array(NU * NV * 3);

/* Folds coming down out of a corner far beyond the frame, tight up there, relaxing until they are flat. None begins
   in view, and none closes: each is steeper on its shaded side, with its crest to the light. */
const from = [P('ax', 2.6), P('ay', 3.2)] as const, COUNT = P('folds', 9);
const FOLDS = Array.from({ length: COUNT }, (_, k) => ({
  at: P('a0', 0.7) + (P('a1', 1.15) - P('a0', 0.7)) * ((k + (rnd() - 0.5) * P('stray', 0.5)) / (COUNT - 1)),
  tall: P('tall', 0.08) * (0.55 + 0.9 * rnd()), wide: P('wide', 0.045) * (0.75 + 0.6 * rnd()), f: rnd() * 6.28, sway: P('sway', 0.03) * (0.5 + rnd()), ends: P('ends', -0.45) + (rnd() - 0.5) * P('ragged', 0.8),
}));
const rise = (x: number, y: number) => {
  const X = from[0] - x, Y = from[1] - y, r = Math.hypot(X, Y), turn = Math.atan2(Y, X), down = Math.max(0, 0.7 - y); let z = 0;
  for (const e of FOLDS) {
    const wide = e.wide * (1 + P('fan', 0.9) * down), d = -(turn - e.at) * r + e.sway * Math.sin(2.6 * r + e.f), t = d / (wide * (d > 0 ? P('lit', 1.6) : P('dark', 0.7))), c = P('crest', 0.35);
    z += e.tall * smooth(e.ends, P('full', 0.75), y) * Math.exp(c - Math.sqrt(t * t + c * c));
  }
  return z;
};
/* Where the recording's sheet lies: how far the first tug has turned and moved it. The words are printed on this lie, and
   must be on the same cloth all the way. */
let mx = 0, my = 0, ox = 0, oy = 0, count = 0, dot = 0, cross = 0;
const seen = (i: number, j: number) => Math.abs(X0 + i * h) < 0.9 && Math.abs(Y0 + j * h) < 0.5;
for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) if (seen(i, j)) { const o = (j * NU + i) * 3; mx += X0 + i * h; my += Y0 + j * h; ox += raw[o]!; oy += raw[o + 1]!; count++; }
mx /= count; my /= count; ox /= count; oy /= count;
for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) if (seen(i, j)) { const o = (j * NU + i) * 3, x = X0 + i * h - mx, y = Y0 + j * h - my, a = raw[o]! - ox, b = raw[o + 1]! - oy; dot += x * a + y * b; cross += x * b - y * a; }
const angle = Math.atan2(cross, dot), co = Math.cos(angle), si = Math.sin(angle);
console.log('moved', (ox - mx).toFixed(3), (oy - my).toFixed(3), 'turned', angle.toFixed(3));
{
  // Cloth going up and over a fold takes in the cloth on either side of it. So it is laid out along lines square to the
  // folds, each step shortened to keep its length: `took` is where a point of the flat sheet ends up along its line.
  const lean = P('lean', 0.9), ex = Math.sin(lean), ey = -Math.cos(lean), W = 700, reach = 2.4, unit = (2 * reach) / (W - 1), took = new Float64Array(W * W), mid = Math.round((P('hold', 0) + reach) / unit);
  for (let r = 0; r < W; r++) {
    const l = -reach + r * unit, at = (q: number) => rise(q * ex - l * ey, q * ey + l * ex);
    for (const way of [1, -1]) { let q = -reach + mid * unit, z = at(q); for (let c = mid; c >= 0 && c < W; c += way) {
      took[r * W + c] = q;
      let low = 0, step = unit; for (let n = 0; n < 18; n++) { const m = (low + step) / 2; if (Math.hypot(m, at(q + way * m) - z) < unit) low = m; else step = m; }
      q += way * step; z = at(q);
    } }
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const fx = X0 + i * h - mx, fy = Y0 + j * h - my, x = ox + fx * co - fy * si, y = oy + fx * si + fy * co, l = -x * ey + y * ex, c = (x * ex + y * ey + reach) / unit, r = (l + reach) / unit, c0 = Math.floor(c), r0 = Math.floor(r), f = c - c0, g = r - r0, o = (j * NU + i) * 3;
    const q = (took[r0 * W + c0]! * (1 - f) + took[r0 * W + c0 + 1]! * f) * (1 - g) + (took[(r0 + 1) * W + c0]! * (1 - f) + took[(r0 + 1) * W + c0 + 1]! * f) * g;
    p[o] = q * ex - l * ey; p[o + 1] = q * ey + l * ex; p[o + 2] = 0.003 + rise(p[o]!, p[o + 1]!);
  }
}
if (p.some(Number.isNaN)) throw new Error('Folds too steep');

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
