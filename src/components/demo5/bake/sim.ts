/*
 * A sheet of silk lying on a table, drawn away by one hand. XPBD with small steps. Lengths are in screen heights.
 *
 * silk.bin, gathered at its far edge and drawn off:
 *   node sim.ts u2.raw h=.0139 t=2.2 keys=24 x=1.55 y0=1.04 y1=.95 g=3 mu=.5 bend=2e-6 rbend=1e-7 reach=5 k0=4 k1=11 \
 *     s0=.08 s1=.34 ang=-.9 curl=.35 seed=27 slant=.8 speed=1 tight=1.95 open=0 quick=0 gather=.8 held=1.5 tug=.2 \
 *     gx=.65 half=.75 pleats=5 let=1.45
 *   node drape.ts u2.raw laid.raw
 *   node pack.ts laid.raw ../silk.bin 2 1
 *
 * throw.bin, taken by a near corner and thrown over itself:
 *   node sim.ts throw.raw h=.0139 t=2.4 keys=24 x=1.55 y0=1.04 y1=.95 g=3 mu=.4 bend=2e-6 rbend=1e-7 reach=5 s0=0 s1=0 curl=0 \
 *     settle=.3 pre=.1 calm=.1 let=9 throw=1 way=.62 rise=.42 fall=.24 rush=2 pinch=.8 grip=.42 tip=.26 pleat=.03 often=36 \
 *     sway=.1 turned=1
 *   node pack.ts throw.raw ../throw.bin 2 1
 */
import { writeFileSync } from 'node:fs';
const arg = Object.fromEntries(process.argv.slice(3).map((a) => a.split('=')));
const P = (k: string, d: number) => (arg[k] === undefined ? d : +arg[k]);
const out = process.argv[2]!;

const X0 = -P('x', 1.4), X1 = P('x', 1.4), Y0 = -P('y0', 0.78), Y1 = P('y1', 0.74);
const h = P('h', 0.0125), NU = Math.round((X1 - X0) / h) + 1, NV = Math.round((Y1 - Y0) / h) + 1, N = NU * NV;
const sub = P('sub', 24), dt = 1 / 60 / sub, G = P('g', 7), mu = P('mu', 0.35);
const kStretch = 0, kShear = P('shear', 2e-6), kBend = P('bend', 4e-5), air = P('air', 1.2), sheen = P('norm', 5);
const T = P('t', 3.6), KEYS = P('keys', 48), settle = P('settle', 2.5);
console.log({ NU, NV, N });

let seed = P('seed', 3);
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const p = new Float64Array(N * 3), q = new Float64Array(N * 3), v = new Float64Array(N * 3), w = new Float64Array(N).fill(1);
const id = (i: number, j: number) => j * NU + i;

/* The lie of it at rest: the sheet has more cloth than room, pushed together along one slanting direction, most
   of it toward the edges, so it buckles into long folds that leave the middle calm. */
const ang = P('ang', 0.42), dx = Math.cos(ang), dy = Math.sin(ang), S = 400;
const strain = (s: number) => P('s0', 0.012) + P('s1', 0.17) * (smooth(0.25, 1.15, s) + 0.75 * smooth(-0.45, -1.25, s)) ;
const shift = new Float64Array(S + 1); { let a = 0; for (let k = 0; k <= S; k++) { const s = -2 + (4 * k) / S; shift[k] = a; a += strain(s) * (4 / S); } const mid = shift[S / 2]!; for (let k = 0; k <= S; k++) shift[k]! -= mid; }
const sample = (s: number) => { const x = ((s + 2) / 4) * S, k = Math.min(S - 1, Math.max(0, Math.floor(x))); return shift[k]! + (shift[k + 1]! - shift[k]!) * (x - k); };
const waves = Array.from({ length: 26 }, () => ({ k: P('k0', 9) + rnd() * P('k1', 30), a: (rnd() - 0.5) * 0.5, f: rnd() * 6.28, b: 1.5 + rnd() * 3, g: rnd() * 6.28 }));
for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
  const x = X0 + i * h, y = Y0 + j * h, o = id(i, j) * 3;
  const bend = P('curl', 0.16) * Math.sin(y * 2.3 + 0.6) + 0.05 * Math.sin(y * 5.1 + x * 1.7);
  const s = x * dx + y * dy + bend, c = -x * dy + y * dx, d = sample(s);
  p[o] = x - d * dx; p[o + 1] = y - d * dy;
  let z = 0; for (const e of waves) z += Math.sin(e.k * s + e.f + 0.9 * Math.sin(e.b * c + e.g));
  p[o + 2] = 0.012 + 0.0018 * z * (0.25 + 5 * strain(s)) + 0.0002 * rnd();
}

/* Constraints, coloured only by their order: rows, columns, diagonals, then the two-apart ones that resist bending. */
const A: number[] = [], B: number[] = [], L: number[] = [], K: number[] = [];
const link = (a: number, b: number, l: number, k: number) => { A.push(a); B.push(b); L.push(l); K.push(k); };
for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
  if (i + 1 < NU) link(id(i, j), id(i + 1, j), h, kStretch);
  if (j + 1 < NV) link(id(i, j), id(i, j + 1), h, kStretch);
}
for (let j = 0; j + 1 < NV; j++) for (let i = 0; i + 1 < NU; i++) { link(id(i, j), id(i + 1, j + 1), h * Math.SQRT2, kShear); link(id(i + 1, j), id(i, j + 1), h * Math.SQRT2, kShear); }
const R = P('reach', 3);
for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
  if (i + R < NU) link(id(i, j), id(i + R, j), R * h, kBend);
  if (j + R < NV) link(id(i, j), id(i, j + R), R * h, kBend);
}
const M = A.length, ca = Int32Array.from(A), cb = Int32Array.from(B), cl = Float64Array.from(L), ck = Float64Array.from(K, (k) => k / (dt * dt) / 1);

/* The hand: a length of the far edge, drawn into pleats without changing length. */
const LET = P('let', 9);
const PRE = P('pre', 1.6), calm = P('calm', 1.2);
const gx = P('gx', 0.42), half = P('half', 0.5), pleats = P('pleats', 6), slant = P('slant', 0.3);
const g0 = Math.round((gx - half - X0) / h), g1 = Math.round((gx + half - X0) / h), top = NV - 1;
/* Or it takes the near corner, and throws the sheet over itself and away. */
const THROW = P('throw', 0), grip = P('grip', 0.2), held: number[] = [];
if (THROW) { for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const from = Math.hypot(i * h, j * h); if (from < grip && from >= P('tip', 0)) held.push(id(i, j)); } } else for (let i = g0; i <= g1; i++) held.push(id(i, top));
const start = new Float64Array(held.length * 3), hold = new Float64Array(held.length * 3);
const fling = (t: number) => {
  const way = P('way', 0.62), ex = Math.cos(way), ey = Math.sin(way), s = Math.max(0, t), a = P('rush', 1.6), go = (a * s * s) / (1 + P('steady', 0.25) * s);
  const turn = P('over', 2.6) * smooth(0, P('turned', 0.9), s), up = P('rise', 0.36) * smooth(0, 0.7, s) - P('fall', 0.2) * smooth(0.7, 1.7, s);
  const sway = P('sway', 0) * Math.sin(s * 2.4);
  let mx = 0, my = 0; for (let k = 0; k < held.length; k++) { mx += start[k * 3]! / held.length; my += start[k * 3 + 1]! / held.length; }
  for (let k = 0; k < held.length; k++) {
    const x = start[k * 3]! - mx, y = start[k * 3 + 1]! - my, along = x * ex + y * ey, side = -x * ey + y * ex;
    const f = along * Math.cos(turn), z = -along * Math.sin(turn), c = side * (1 - P('pinch', 0.5) * smooth(0, 0.6, s)) + sway;
    hold[k * 3] = mx + (go + f) * ex - c * ey; hold[k * 3 + 1] = my + (go + f) * ey + c * ex; hold[k * 3 + 2] = Math.max(0.002, start[k * 3 + 2]! + up + z + P('pleat', 0) * smooth(0, 0.6, s) * Math.cos(side * P('often', 60)));
  }
};
const hand = (t: number) => {
  if (THROW) return fling(t);
  // Before the recording (t < 0) it has already taken hold and drawn in a little, which is what gives the sheet its
  // folds as it lies. After, it starts slowly, like something with weight, and opens again as it goes.
  const n = g1 - g0 + 1, pinch = P('held', 1.2), run = P('speed', 1.05), took = smooth(-PRE, -PRE * 0.45, t);
  const th = pinch * took + (P('tight', 1.8) - pinch) * smooth(0, P('gather', 1), t) - P('open', 0.9) * smooth(P('o0', 1.2), P('o1', 1.9), t);
  const s = Math.max(0, t), ease = s < 1 ? (s * s) / 2 : s - 0.5 + P('quick', 0.4) * (s - 1) ** 2, up = P('tug', 0.12) * took + ease * run, lift = P('lift', 0.14) * smooth(0, 1.2, t) + P('air0', 0.03) * took;
  let x = 0, z = 0; const xs = new Float64Array(n), zs = new Float64Array(n);
  for (let k = 0; k < n; k++) { const a = th * Math.sin((k / (n - 1)) * Math.PI * 2 * pleats); xs[k] = x; zs[k] = z; x += Math.cos(a) * h; z += Math.sin(a) * h; }
  const mix = smooth(-PRE, -PRE * 0.8, t);
  for (let k = 0; k < n; k++) {
    const tx = gx + (xs[k]! - x / 2) + up * slant, ty = Y1 + up, tz = 0.02 + lift + zs[k]!;
    hold[k * 3] = start[k * 3]! + (tx - start[k * 3]!) * mix; hold[k * 3 + 1] = start[k * 3 + 1]! + (ty - start[k * 3 + 1]!) * mix; hold[k * 3 + 2] = Math.max(0.002, start[k * 3 + 2]! + (tz - start[k * 3 + 2]!) * mix);
  }
};

/* Cloth does not pass through itself. */
const thick = P('thick', 0.85) * h, cell = thick, HS = 1 << 17, head = new Int32Array(HS), next = new Int32Array(N);
const hash = (x: number, y: number, z: number) => ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0) & (HS - 1);
const pairs = new Int32Array(N * 40); let np = 0;
const near = () => {
  if (Number.isNaN(p[0]! + p[N]! + p[N * 2]!)) throw new Error('it blew up');
  const reach = thick * 1.6, c2 = reach; head.fill(-1); np = 0;
  for (let i = 0; i < N; i++) { const a = i * 3, k = hash(Math.floor(p[a]! / c2), Math.floor(p[a + 1]! / c2), Math.floor(p[a + 2]! / c2)); next[i] = head[k]!; head[k] = i; }
  for (let i = 0; i < N; i++) {
    const a = i * 3, cx = Math.floor(p[a]! / c2), cy = Math.floor(p[a + 1]! / c2), cz = Math.floor(p[a + 2]! / c2), iu = i % NU, iv = (i / NU) | 0;
    for (let X = cx - 1; X <= cx + 1; X++) for (let Y = cy - 1; Y <= cy + 1; Y++) for (let Z = cz - 1; Z <= cz + 1; Z++) for (let j = head[hash(X, Y, Z)]!; j >= 0; j = next[j]!) {
      if (j <= i) continue;
      const ju = j % NU, jv = (j / NU) | 0; if (Math.abs(ju - iu) <= 2 && Math.abs(jv - iv) <= 2) continue;
      const b = j * 3, x = p[a]! - p[b]!, y = p[a + 1]! - p[b + 1]!, z = p[a + 2]! - p[b + 2]!;
      if (x * x + y * y + z * z < reach * reach && np < pairs.length - 2) { pairs[np++] = i; pairs[np++] = j; }
    }
  }
};

const nrm = new Float64Array(N * 3);
const normals = () => { for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
  const a = id(Math.min(NU - 1, i + 1), j) * 3, b = id(Math.max(0, i - 1), j) * 3, c = id(i, Math.min(NV - 1, j + 1)) * 3, d = id(i, Math.max(0, j - 1)) * 3, o = id(i, j) * 3;
  const ax = p[a]! - p[b]!, ay = p[a + 1]! - p[b + 1]!, az = p[a + 2]! - p[b + 2]!, bx = p[c]! - p[d]!, by = p[c + 1]! - p[d + 1]!, bz = p[c + 2]! - p[d + 2]!;
  const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1; nrm[o] = x / l; nrm[o + 1] = y / l; nrm[o + 2] = z / l;
} };

const frame = (t: number, pulling: boolean, still = !pulling) => {
  if (t > LET) for (const i of held) w[i] = 1;
  near(); normals();
  for (let s = 0; s < sub; s++) {
    if (pulling) hand(t + s * dt);
    // At the end the hand lets go and the last of it flies after, loose.
    const loose = pulling && t > LET, whisk = loose ? P('whisk', 6) * dt : 0;
    const damp = Math.exp(-(still ? 5 : air) * dt), nd = 1 - Math.exp(-sheen * dt);
    for (let i = 0; i < N; i++) { const a = i * 3; q[a] = p[a]!; q[a + 1] = p[a + 1]!; q[a + 2] = p[a + 2]!; if (!w[i]) continue;
      // Air: a sheet slides through it edge on, and leans on it face on.
      const vn = (v[a]! * nrm[a]! + v[a + 1]! * nrm[a + 1]! + v[a + 2]! * nrm[a + 2]!) * nd;
      v[a] = (v[a]! - vn * nrm[a]!) * damp; v[a + 1] = (v[a + 1]! - vn * nrm[a + 1]!) * damp; v[a + 2] = (v[a + 2]! - vn * nrm[a + 2]! - G * dt) * damp;
      v[a]! += whisk * slant; v[a + 1]! += whisk;
      p[a]! += v[a]! * dt; p[a + 1]! += v[a + 1]! * dt; p[a + 2]! += v[a + 2]! * dt; }
    if (pulling && !loose) for (let k = 0; k < held.length; k++) { const a = held[k]! * 3; p[a] = hold[k * 3]!; p[a + 1] = hold[k * 3 + 1]!; p[a + 2] = hold[k * 3 + 2]!; }
    for (let c = 0; c < M; c++) {
      const i = ca[c]!, j = cb[c]!, wi = w[i]!, wj = w[j]!, ws = wi + wj; if (!ws) continue;
      const a = i * 3, b = j * 3, x = p[a]! - p[b]!, y = p[a + 1]! - p[b + 1]!, z = p[a + 2]! - p[b + 2]!, l = Math.sqrt(x * x + y * y + z * z) || 1e-9;
      const m = (l - cl[c]!) / (l * (ws + ck[c]!)), mi = m * wi, mj = m * wj;
      p[a]! -= x * mi; p[a + 1]! -= y * mi; p[a + 2]! -= z * mi; p[b]! += x * mj; p[b + 1]! += y * mj; p[b + 2]! += z * mj;
    }
    for (let k = 0; k < np; k += 2) { const i = pairs[k]!, j = pairs[k + 1]!, a = i * 3, b = j * 3, x = p[a]! - p[b]!, y = p[a + 1]! - p[b + 1]!, z = p[a + 2]! - p[b + 2]!, l2 = x * x + y * y + z * z;
      if (l2 >= thick * thick || l2 < 1e-14) continue; const l = Math.sqrt(l2), ws = w[i]! + w[j]!; if (!ws) continue; const m = ((thick - l) / l / ws) * 0.6;
      p[a]! += x * m * w[i]!; p[a + 1]! += y * m * w[i]!; p[a + 2]! += z * m * w[i]!; p[b]! -= x * m * w[j]!; p[b + 1]! -= y * m * w[j]!; p[b + 2]! -= z * m * w[j]!; }
    for (let i = 0; i < N; i++) { const a = i * 3; if (!w[i]) continue;
      if (p[a + 2]! < 0) { const push = -p[a + 2]!; p[a + 2] = 0; const x = p[a]! - q[a]!, y = p[a + 1]! - q[a + 1]!, l = Math.hypot(x, y), f = l > 1e-12 ? Math.min(1, (mu * (push + G * dt * dt)) / l) : 0; p[a]! -= x * f; p[a + 1]! -= y * f; }
      v[a] = (p[a]! - q[a]!) / dt; v[a + 1] = (p[a + 1]! - q[a + 1]!) / dt; v[a + 2] = (p[a + 2]! - q[a + 2]!) / dt; }
  }
};

const t0 = Date.now(), pull = ck.slice(), first = P('rbend', kBend) / (dt * dt); for (let c = 0; c < M; c++) if (K[c] === kBend) ck[c] = first;
for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) if (i === 0 || j === 0 || i === NU - 1 || j === NV - 1) w[id(i, j)] = 0;
for (let k = 0; k < NU * NV; k++) if (!w[k]) p[k * 3 + 2] = 0.004;
for (let f = 0; f < settle * 60; f++) frame(0, false);
w.fill(1); v.fill(0); ck.set(pull);
for (let k = 0; k < held.length; k++) { const a = held[k]!; for (let d = 0; d < 3; d++) start[k * 3 + d] = p[a * 3 + d]!; }
for (const i of held) w[i] = 0;
for (let f = 0; f < PRE * 60; f++) frame(-PRE + f / 60, true, f / 60 > PRE * 0.5);
for (let f = 0; f < calm * 60; f++) { v.fill(0); frame(-1 / 60 / sub, true, true); }
const keys: Float32Array[] = [Float32Array.from(p)];
const frames = Math.round(T * 60);
for (let f = 0, k = 1; f < frames; f++) { frame(f / 60, true); if (f + 1 >= (k * frames) / (KEYS - 1)) { keys.push(Float32Array.from(p)); k++; } }
let worst = 0; for (let c = 0; c < (NU - 1) * NV * 2 - 1000; c++) { const a = ca[c]! * 3, b = cb[c]! * 3; worst = Math.max(worst, Math.hypot(p[a]! - p[b]!, p[a + 1]! - p[b + 1]!, p[a + 2]! - p[b + 2]!) / cl[c]!); }
console.log('keys', keys.length, 'secs', (Date.now() - t0) / 1000, 'stretch', worst.toFixed(3), 'max z', Math.max(...keys.map((k) => k.reduce((m, z, i) => (i % 3 === 2 ? Math.max(m, z) : m), 0))).toFixed(2));
const head2 = Int32Array.of(NU, NV, keys.length, Math.round((X1 - X0) * 1000) * 65536 + Math.round((Y1 - Y0) * 1000)), buf = Buffer.concat([Buffer.from(head2.buffer), ...keys.map((k) => Buffer.from(k.buffer))]);
writeFileSync(out, buf);
