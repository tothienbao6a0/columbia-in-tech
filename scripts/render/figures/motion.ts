/* How the people move. Pure arithmetic: a body's measurements in, one 3x4 matrix a bone a frame out.
   Metres and degrees; y is up, the person faces +z, so +x is their left. The clips are worked out when the page loads. */

export type V = [number, number, number];
export type Hold = 'free' | 'phone' | 'cup' | 'strap' | 'carry' | 'pocket' | 'cane' | 'wheel';
/** What bake/build.py measured. Joints are in the pose the mesh was made in: legs straight down, arms a little out. */
export interface Rig {
  name: string; height: number;
  hip: V; kneeY: number; ankleY: number; heelZ: number; ballZ: number;
  spineY: number; chestY: number; neckY: number; headY: number;
  arm: V; upper: number; fore: number; out: number;
  /** The waist a coat or skirt swings from, 0 without one, and how closely its cloth follows the legs. */
  hem: number; loose: number;
  hair: V; bag: V;
  /** One whole cycle, two steps, in metres; and how fast they like to go, in metres a second. */
  stride: number; pace: number;
  /** Half the width between the feet; how far the hips sway. */
  track: number; sway: number;
  left: Hold; right: Hold;
  /** How many of them to have in a crowd, beside the others' 1. */
  share: number;
  extra?: 'chair' | 'cane';
}
type M = [number, number, number, number, number, number, number, number, number];

export const CLIP = { walk: 0, stand: 1, talk: 2, wave: 3, sit: 4 } as const;
export type Clip = keyof typeof CLIP;
export const FRAMES = 48, CLIPS = 5, BONES = 32;
/** How long the clips that go by time take to come round. Walking goes by distance: see `stride`. */
export const CLIP_SECONDS = { stand: 9, talk: 7, wave: 3.2, sit: 11 } as const;
export const BONE = { pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4, armL: 5, foreL: 6, handL: 7, armR: 8, foreR: 9, handR: 10, thighL: 11, shinL: 12, footL: 13, toeL: 14, thighR: 15, shinR: 16, footR: 17, toeR: 18, coatFL: 19, coatFR: 20, coatBL: 21, coatBR: 22, hair: 23, bag: 24, extra: 25 } as const;

const TAU = Math.PI * 2, RAD = Math.PI / 180;
const cos = (turns: number) => Math.cos(turns * TAU), sin = (turns: number) => Math.sin(turns * TAU);
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const wrap = (x: number) => x - Math.floor(x);

const mul = (a: M, b: M): M => [
  a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
  a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
  a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8]];
const all = (...m: M[]) => m.reduce(mul);
const at = (m: M, v: V): V => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => times(a, 1 / (Math.hypot(...a) || 1));
/** Nod: the top goes forward. Turn: to their left. Lean: the top goes to their right, so the left side comes up. */
const nod = (d: number): M => { const c = Math.cos(d * RAD), s = Math.sin(d * RAD); return [1, 0, 0, 0, c, -s, 0, s, c]; };
const turn = (d: number): M => { const c = Math.cos(d * RAD), s = Math.sin(d * RAD); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const lean = (d: number): M => { const c = Math.cos(d * RAD), s = Math.sin(d * RAD); return [c, -s, 0, s, c, 0, 0, 0, 1]; };

/** A closed curve through evenly spaced points. */
const loop = (keys: readonly number[], phase: number) => {
  const n = keys.length, x = wrap(phase) * n, i = Math.floor(x), t = x - i, k = (j: number) => keys[(i + j + n) % n]!;
  const a = k(-1), b = k(0), c = k(1), d = k(2);
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
};
/* Hip and knee bend through one cycle from heel strike, every 5%, close to the curves gait laboratories publish. */
const HIP = [30, 29, 25, 20, 15, 9, 4, -1, -5, -9, -11, -10, -4, 5, 14, 22, 28, 32, 33, 32], KNEE = [5, 12, 17, 18, 15, 11, 8, 6, 6, 8, 13, 24, 38, 51, 59, 60, 52, 37, 19, 6];

/** When the foot rolls: down flat from the heel, up onto the ball, off the ground. */
export const FLAT = 0.075, RISE = 0.405, OFF = 0.62;
const STRIKE = 22, PUSH = 50, ROLL = 2.2, TOE_OUT = 6;
/** The foot's tilt, toes down positive, through the cycle. */
export const footTilt = (p: number) => {
  if (p < FLAT) return -STRIKE * (1 - ease(p / FLAT));
  if (p < RISE) return 0;
  if (p < OFF) return PUSH * ((p - RISE) / (OFF - RISE)) ** ROLL;
  const u = (p - OFF) / (1 - OFF), a = u * u, b = a * u, still = (PUSH * ROLL * (1 - OFF)) / (OFF - RISE);
  return PUSH * (2 * b - 3 * a + 1) + 0.4 * still * (b - 2 * a + u) - STRIKE * (3 * a - 2 * b);
};

/** How far the toes stay behind as the heel comes up: flat on the ground until they leave it. */
const toeBend = (p: number) => Math.min(Math.max(footTilt(p), 0), p < RISE ? 0 : p < OFF ? 90 : PUSH * (1 - ease((p - OFF) / 0.16)));

export interface Pose { r: M[]; p: V[] }

/** Where the planted foot's ankle is, with the ground sliding back exactly one stride a cycle. */
const AHEAD = 0.2655;
const planted = (g: Rig, p: number): V => {
  const tilt = footTilt(p), pivot = p < FLAT ? g.heelZ : g.ballZ, z = (AHEAD - p) * g.stride;
  const arm = at(nod(tilt), [0, g.ankleY, -pivot]);
  return [0, arm[1], z + pivot + arm[2]];
};
/** How far the ankle is carried ahead of the flat foot's place as it rolls: what a turned-out foot has to turn with it. */
const rolled = (g: Rig, p: number): number => {
  if (p <= OFF) return planted(g, p)[2] - (AHEAD - p) * g.stride;
  return rolled(g, OFF) + (rolled(g, 0) - rolled(g, OFF)) * ease((p - OFF) / (1 - OFF));
};
/** The hips rise and fall twice a cycle, lowest just after each heel lands. */
const bob = (g: Rig, p: number) => -0.0115 * g.height * cos(2 * (p - 0.037));
const heights = new WeakMap<Rig, number>();
/** As tall as they can walk without either leg being pulled past straight. */
export const hipHeight = (g: Rig) => {
  let low = heights.get(g); if (low !== undefined) return low; low = g.hip[1] - 0.012;
  const long = (g.hip[1] - g.ankleY) * 0.9925, wide = g.hip[0] - g.track + g.sway * 0.55;
  /* The hips turn with the reaching leg, which lends it a little length. */
  for (let i = 0; i <= 62; i++) { const p = i / 100, a = planted(g, p), z = a[2] - g.hip[0] * Math.sin(5.5 * RAD) * cos(p); low = Math.min(low, a[1] + Math.sqrt(long * long - z * z - wide * wide) - bob(g, p)); }
  heights.set(g, low); return low;
};
/** The ankle through the whole cycle. In the air it follows the published angles, bent to leave and meet the ground without a jolt. */
export const ankle = (g: Rig, p: number): V => {
  if (p <= OFF) return planted(g, p);
  const T = 1 - OFF, u = (p - OFF) / T, e = 1e-3, thigh = g.hip[1] - g.kneeY, shin = g.kneeY - g.ankleY;
  const lab = (q: number): V => { const h = loop(HIP, q) * RAD, k = h - loop(KNEE, q) * RAD; return [0, hipHeight(g) + bob(g, q) - thigh * Math.cos(h) - shin * Math.cos(k), thigh * Math.sin(h) + shin * Math.sin(k)]; };
  const out = lab(p), a = u * u, b = a * u, base = [2 * b - 3 * a + 1, b - 2 * a + u, 3 * a - 2 * b, b - a];
  const from = planted(g, OFF), to = planted(g, 0), goA = times(sub(from, planted(g, OFF - e)), 1 / e), goB = times(sub(planted(g, e), to), 1 / e);
  const l0 = lab(OFF), l1 = lab(1), labA = times(sub(lab(OFF + e), l0), 1 / e), labB = times(sub(l1, lab(1 - e)), 1 / e);
  for (let d = 1; d < 3; d++) out[d]! += (from[d]! - l0[d]!) * base[0]! + (goA[d]! - labA[d]!) * T * base[1]! + (to[d]! - l1[d]!) * base[2]! + (goB[d]! - labB[d]!) * T * base[3]!;
  /* A leg stops just short of straight. */
  const hip = hipHeight(g) + bob(g, p), long = thigh + shin, far = Math.hypot(out[1] - hip, out[2]) / long;
  if (far > 0.99) { const k = (0.99 + 0.0085 * (1 - Math.exp((0.99 - far) / 0.0085))) / far; out[1] = hip + (out[1] - hip) * k; out[2] *= k; }
  /* The toe never scuffs. */
  const tilt = footTilt(p), ball = out[1] + at(nod(tilt), [0, -g.ankleY, g.ballZ])[1], toe = Math.min(ball, ball - 0.06 * Math.sin((tilt - toeBend(p)) * RAD)), room = 0.02 * Math.sin(Math.PI * u);
  if (toe < room) out[1] += room - toe;
  return out;
};

/** Two bones from hip to ankle, the knee ahead. */
const leg = (g: Rig, hip: V, foot: V, ahead: V): { thigh: M; shin: M; knee: V } => {
  const a = g.hip[1] - g.kneeY, b = g.kneeY - g.ankleY, way = sub(foot, hip), far = Math.min(Math.hypot(...way), (a + b) * 0.9995), down = unit(way);
  const front = cross(down, unit(cross(ahead, down))), c = (a * a + far * far - b * b) / (2 * a * far), s = Math.sqrt(Math.max(0, 1 - c * c));
  const knee = add(hip, add(times(down, a * c), times(front, a * s)));
  const bone = (from: V, to: V): M => { const y = unit(sub(from, to)), x = unit(cross(y, ahead)), z = cross(x, y); return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]; };
  return { thigh: bone(hip, knee), shin: bone(knee, foot), knee };
};

/** An arm that has to end somewhere: a handle, a wheel. `out` is where the elbow points. */
const armTo = (g: Rig, shoulder: V, hand: V, out: V) => {
  const a = g.upper, b = g.fore, way = sub(hand, shoulder), far = Math.min(Math.hypot(...way), (a + b) * 0.998), along = unit(way), side = unit(sub(out, times(along, out[0] * along[0] + out[1] * along[1] + out[2] * along[2])));
  const c = (a * a + far * far - b * b) / (2 * a * far), s = Math.sqrt(Math.max(0, 1 - c * c)), elbow = add(shoulder, add(times(along, a * c), times(side, a * s))), ahead = times(side, -1);
  const bone = (from: V, to: V): M => { const y = unit(sub(from, to)), x = unit(cross(y, ahead)), z = cross(x, y); return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]; };
  const wrist = add(shoulder, times(along, far)); return { upper: bone(shoulder, elbow), fore: bone(elbow, wrist), elbow, wrist };
};
/** The cane's tip: down with the far foot, still on the ground for half the cycle, then lifted ahead. */
export const CANE = 0.8, PLANT = 0.5;
export const caneTip = (g: Rig, clip: Clip, p: number): V => {
  const x = -g.hip[0] - 0.17; if (clip !== 'walk') return [x, 0, 0.16];
  const ground = (q: number) => (0.24 - q) * g.stride, u = (p - PLANT) / (1 - PLANT); if (u <= 0) return [x, 0, ground(p)];
  const a = u * u, b = a * u, T = -(1 - PLANT) * g.stride;
  return [x, 0.055 * Math.sin(Math.PI * u) ** 2, ground(PLANT) * (2 * b - 3 * a + 1) + T * (b - 2 * a + u) + ground(0) * (3 * a - 2 * b) + T * (b - a)];
};
const caneTop = (g: Rig, clip: Clip, p: number): V => {
  const tip = caneTip(g, clip, p), to: V = [-g.hip[0] - 0.15, 1, clip === 'walk' ? 0.13 + 0.05 * cos(p) : 0.1]; return add(tip, times(unit(sub(to, tip)), CANE));
};
/** The wheels: hands take the rims just behind the top, go round with them, let go, and swing back. Degrees from the top. */
const GRAB = -14, FREE = 62;
const rim = (clip: Clip, p: number): { turn: number; off: number } => {
  if (clip !== 'walk') return { turn: 12, off: 0 };
  const held = (FREE - GRAB) / 360; if (p < held) return { turn: GRAB + 360 * p, off: 0 };
  const u = (p - held) / (1 - held), a = u * u, b = a * u, T = 360 * (1 - held);
  return { turn: FREE * (2 * b - 3 * a + 1) + T * 0.3 * (b - 2 * a + u) + GRAB * (3 * a - 2 * b) + T * 0.3 * (b - a), off: Math.sin(Math.PI * u) ** 2 };
};

/** Shoulder forward, shoulder out, upper arm turned in, elbow, palm turned up. Degrees. */
type Arm = [number, number, number, number, number];
const HELD: Record<Exclude<Hold, 'free'>, Arm> = {
  phone: [11, 6, 42, 124, 66], cup: [14, 7, 20, 84, 4], strap: [16, 14, 10, 138, -30], carry: [-2, 8, 0, 8, 0],
  pocket: [-14, 13, 12, 38, 0], cane: [10, 9, 0, 22, 0], wheel: [-8, 20, 0, 52, 0],
};
const MOVES: Record<Exclude<Hold, 'free'>, number> = { phone: 1.5, cup: 3, strap: 2.5, carry: 11, pocket: 5, cane: 0, wheel: 0 };
/** They wave with an empty hand, the right one if they can. */
const waver = (g: Rig): 1 | -1 => (g.right !== 'free' && g.left === 'free' ? 1 : -1);
const armOf = (g: Rig, side: 1 | -1, clip: Clip, p: number): Arm => {
  const hold = side > 0 ? g.left : g.right, half = side > 0 ? 0 : 0.5;
  if (clip === 'wave' && side === waver(g)) return [16, 122 + 3 * sin(p), -22, 76 + 15 * sin(p * 4), 80];
  /* Hands in the lap. */
  if (clip === 'sit' && hold !== 'phone' && hold !== 'cup' && g.extra !== 'chair') return [24 + sin(p + half), 9, 26, 62 + 2 * sin(p), -40];
  if (hold !== 'free') {
    const base = [...HELD[hold]] as Arm, swing = clip === 'walk' ? -cos(p + half - 0.03) : 0.3 * sin(p + half);
    base[0] += MOVES[hold] * swing;
    return base;
  }
  if (clip === 'walk') { const s = -cos(p + half - 0.03); const k = g.extra === 'cane' ? 0.6 : 1; return [-2 + 18 * k * s, 5 - s, 10, 20 + 12 * k * s + 4 * sin(p + half), -22]; }
  const rest: Arm = [1 + 1.5 * sin(p + half), 7 + sin(p + half), 14, 17 + 2 * sin(p), -20];
  if (clip !== 'talk' || side !== (g.right === 'free' ? -1 : 1)) return rest;
  /* One gesture a loop, from one hand, kept near the body; the rest is listening. */
  const up = ease((p - 0.06) / 0.12) * (1 - ease((p - 0.4) / 0.16)), say: Arm = [9 + 4 * sin(p * 6), 9 + 3 * sin(p * 6 + 0.2), 30, 78 + 11 * sin(p * 6 + 0.1), 48];
  return rest.map((x, i) => x + (say[i]! - x) * up) as Arm;
};

/** One frame: every bone's turn, and where its joint has gone. */
export const pose = (g: Rig, clip: Clip, p: number): Pose => {
  const r: M[] = Array.from({ length: BONES }, () => [1, 0, 0, 0, 1, 0, 0, 0, 1] as M), j: V[] = Array.from({ length: BONES }, () => [0, 0, 0] as V);
  const walk = clip === 'walk', wave = clip === 'wave', sits = clip === 'sit' && g.extra !== 'chair', seated = sits || g.extra === 'chair', B = BONE;
  /* The hips: over the standing foot, turning with the leg that reaches, dropping on the side that swings. */
  const shift = sits ? 0 : walk ? g.sway * 0.55 * sin(p - 0.05) : 0.024 * g.height * Math.tanh(1.6 * sin(p)) * (clip === 'stand' ? 1 : 0.6);
  const hipTurn = walk ? -5.5 * cos(p - 0.02) : 2.5 * sin(p + 0.1), hipLean = walk ? 100 * g.sway * sin(p - 0.04) : shift * 95;
  j[B.pelvis] = sits ? [0, 0.555, -0.06] : seated ? [0, SEAT, -0.02] : [shift, walk ? hipHeight(g) + bob(g, p) : g.hip[1] - 0.014 - Math.abs(shift) * 0.16, walk ? 0.012 * sin(2 * p + 0.1) : 0];
  if (!seated) r[B.pelvis] = all(turn(hipTurn), lean(hipLean), nod(walk ? 4 : 0));
  const from = (joint: V, parent: number, bind: V): V => add(j[parent]!, at(r[parent]!, sub(joint, bind)));
  const hipBind: V = [0, g.hip[1], 0], spineAt: V = [0, g.spineY, 0], chestAt: V = [0, g.chestY, 0], neckAt: V = [0, g.neckY, 0], headAt: V = [0, g.headY, 0];

  /* The trunk turns the other way, and the head stays quiet above it. */
  const breath = walk ? 0 : 0.8 * sin(p * 2), look = sits ? 12 * Math.tanh(1.8 * sin(p + 0.35)) : clip === 'stand' ? 24 * Math.tanh(1.8 * sin(p + 0.35)) + 9 * sin(2 * p) : clip === 'talk' ? 8 * sin(p + 0.2) + 4 * sin(3 * p) : 0;
  const chestTurn = walk ? 6.5 * cos(p - 0.05) : clip === 'talk' ? 6 * sin(p + 0.4) : wave ? -7 * waver(g) : look * 0.18;
  const stoop = (walk ? 3.2 : 1) + (g.extra === 'cane' ? 7 : 0) - (wave ? 9 : 0) + (seated ? 4 : 0);
  j[B.spine] = from(spineAt, B.pelvis, hipBind); r[B.spine] = all(turn((hipTurn + chestTurn) * 0.5), lean(-hipLean * 0.35), nod(stoop * 0.6));
  j[B.chest] = from(chestAt, B.spine, spineAt); r[B.chest] = all(turn(chestTurn), lean(-hipLean * 0.3 + (wave ? -4 * waver(g) : 0)), nod(stoop + breath));
  const phone = !wave && (g.left === 'phone' || g.right === 'phone'), chin = wave ? -36 : phone ? 24 : walk ? -3 + 1.2 * cos(2 * p) : clip === 'talk' ? 3 + 4 * sin(4 * p) * sin(p) : 1 + 4 * sin(p + 0.6);
  j[B.neck] = from(neckAt, B.chest, chestAt); r[B.neck] = all(turn(look * 0.45 + chestTurn * 0.35), lean(wave ? -3 * waver(g) : 0), nod((stoop + chin) * 0.5));
  j[B.head] = from(headAt, B.neck, neckAt); r[B.head] = all(turn(look), lean(wave ? -5 * waver(g) : -hipLean * 0.1), nod(chin));

  /* Legs. The planted foot leads and everything above follows it. */
  const reach: { front: number; back: number }[] = [], deg = (v: V) => Math.atan2(v[2], -v[1]) / RAD;
  for (const side of [1, -1] as const) {
    const q = wrap(p + (side > 0 ? 0 : 0.5)), o = side > 0 ? 0 : 4, hip = from([g.hip[0] * side, g.hip[1], g.hip[2]], B.pelvis, hipBind);
    let foot: V, tilt = 0, flex = 0;
    if (sits) foot = [g.hip[0] * side * 1.15, g.ankleY, g.hip[1] - g.kneeY - 0.02 - side * 0.03];
    else if (seated) foot = [g.hip[0] * side * 0.9, g.ankleY + 0.12, g.hip[1] - g.kneeY + 0.04];
    else if (walk) {
      foot = ankle(g, q); foot[0] = g.track * side + (q > OFF ? 0.014 * side * Math.sin(Math.PI * (q - OFF) / (1 - OFF)) : 0); tilt = footTilt(q);
      const roll = rolled(g, q); foot[0] += Math.sin(TOE_OUT * side * RAD) * roll; foot[2] += (Math.cos(TOE_OUT * RAD) - 1) * roll;
      flex = toeBend(q);
    } else foot = [side * (g.track + 0.045), g.ankleY, side * 0.03];
    const facing = turn((walk || seated ? TOE_OUT : 11) * side), knees = leg(g, hip, foot, unit(seated ? [side * 0.06, 0.3, 1] : at(facing, [side * 0.05, 0, 1])));
    j[B.thighL + o] = hip; r[B.thighL + o] = knees.thigh; j[B.shinL + o] = knees.knee; r[B.shinL + o] = knees.shin; j[B.footL + o] = foot;
    r[B.footL + o] = mul(facing, nod(tilt)); r[B.toeL + o] = mul(facing, nod(tilt - flex));
    j[B.toeL + o] = add(foot, at(r[B.footL + o]!, [0, 0.012 - g.ankleY, g.ballZ]));
    const k = deg(sub(knees.knee, hip)), f = deg(sub(foot, hip)); reach.push({ front: Math.max(k, f * 0.9), back: Math.min(k, f) });
  }

  /* Arms hang from the chest. */
  for (const side of [1, -1] as const) {
    const o = side > 0 ? 0 : 3, a = armOf(g, side, clip, p), unbend = lean(-g.out * side), up = wave && side === waver(g);
    const upper = all(r[B.chest]!, lean(a[1] * side), nod(-a[0]), turn(-a[2] * side)), fore = mul(upper, up ? all(lean(a[3] * side), nod(-14)) : nod(-a[3]));
    j[B.armL + o] = from([g.arm[0] * side, g.arm[1] + (up ? 0.035 : 0), g.arm[2]], B.chest, chestAt); r[B.armL + o] = mul(upper, unbend);
    j[B.foreL + o] = add(j[B.armL + o]!, at(upper, [0, -g.upper, 0])); r[B.foreL + o] = mul(fore, unbend);
    j[B.handL + o] = add(j[B.foreL + o]!, at(fore, [0, -g.fore, 0])); r[B.handL + o] = all(fore, turn(a[4] * side), unbend);
    const hold = side > 0 ? g.left : g.right; if (up || sits || (hold !== 'cane' && hold !== 'wheel')) continue;
    /* A hand holds the cane, or the wheel's rim, a palm's length past the wrist. */
    let grip: V, out: V;
    if (hold === 'cane') { grip = caneTop(g, clip, p); grip = add(grip, [0, 0.045, -0.055]); out = [side * 0.12, 0, -1]; }
    else { const { turn: t, off } = rim(clip, p), R = WHEEL + 0.015 + 0.06 * off; grip = [side * (WIDE + 0.015 + 0.03 * off), WHEEL + R * Math.cos(t * RAD) + 0.06, R * Math.sin(t * RAD) - 0.045]; out = [side * 0.75, -0.45, -0.6]; }
    const solved = armTo(g, j[B.armL + o]!, grip, out);
    r[B.armL + o] = mul(solved.upper, unbend); j[B.foreL + o] = solved.elbow; r[B.foreL + o] = mul(solved.fore, unbend); j[B.handL + o] = solved.wrist;
    r[B.handL + o] = all(solved.fore, nod(hold === 'cane' ? -48 : 0), turn((hold === 'cane' ? -70 : -10) * side), unbend);
  }

  /* Cloth: the front is pushed by whichever leg reaches, the back trails the one behind. The lag comes in `bake`. */
  const L = reach[0]!, R = reach[1]!, soft = (x: number) => 5 * Math.log1p(Math.exp(x / 5));
  for (const [bone, own, other, front, side] of [[B.coatFL, L, R, 1, 1], [B.coatFR, R, L, 1, -1], [B.coatBL, L, R, -1, 1], [B.coatBR, R, L, -1, -1]] as const) {
    const push = front > 0 ? soft(Math.max(own.front, other.front * 0.35)) : -soft(-Math.min(own.back, other.back * 0.6)) * 0.8;
    j[bone] = from([side * 0.05, g.hem || g.hip[1], 0], B.pelvis, hipBind);
    if (!seated) r[bone] = all(turn(hipTurn * 0.8), lean(-hipLean * 0.2), nod(-push * g.loose * (front > 0 ? 1.55 : 1)));
    /* Sitting, a skirt lies along the thighs. */
    if (sits) r[bone] = nod(front > 0 ? -Math.min(84, own.front) : -8);
  }
  j[B.hair] = from(g.hair, B.head, headAt); r[B.hair] = all(turn(look * 0.7), lean(walk ? 5 * sin(p + 0.1) : 0), nod(walk ? 4 + 3 * cos(2 * p + 0.2) : chin * 0.4));
  const hand = g.left === 'carry' ? 1 : g.right === 'carry' ? -1 : 0;
  j[B.bag] = hand ? from(g.bag, hand > 0 ? B.handL : B.handR, bindJoints(g)[hand > 0 ? B.handL : B.handR]!) : from(g.bag, B.chest, chestAt);
  r[B.bag] = hand ? all(turn(chestTurn * 0.6), nod(walk ? 7 * cos(p + (hand > 0 ? 0 : 0.5) - 0.12) : 0)) : all(turn(chestTurn * 0.8), nod(walk ? 2 + 2.5 * cos(2 * p + 0.15) : 1));
  if (g.extra === 'chair') { j[B.extra] = [0, WHEEL, 0]; r[B.extra] = nod(walk ? 360 * p : 0); }
  if (g.extra === 'cane') { const top = caneTop(g, clip, p), y = unit(sub(top, caneTip(g, clip, p))), x = unit(cross(y, [0, 0, 1])), z = cross(x, y); j[B.extra] = top; r[B.extra] = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]; }
  return { r, p: j };
};
/** The wheelchair: how high it seats them, and its wheel, which goes round once a cycle: its stride is TAU * WHEEL. */
export const SEAT = 0.53, WHEEL = 0.3, WIDE = 0.29;

/** Each bone's joint in the pose the mesh was made in. */
export const bindJoints = (g: Rig): V[] => {
  const out: V[] = Array.from({ length: BONES }, () => [0, 0, 0] as V), B = BONE, s = Math.sin(g.out * RAD), c = Math.cos(g.out * RAD), waist = g.hem || g.hip[1];
  out[B.pelvis] = [0, g.hip[1], 0]; out[B.spine] = [0, g.spineY, 0]; out[B.chest] = [0, g.chestY, 0]; out[B.neck] = [0, g.neckY, 0]; out[B.head] = [0, g.headY, 0];
  for (const side of [1, -1]) {
    const a = side > 0 ? 0 : 3, l = side > 0 ? 0 : 4, x = g.hip[0] * side, along = (d: number): V => [(g.arm[0] + s * d) * side, g.arm[1] - c * d, g.arm[2]];
    out[B.armL + a] = along(0); out[B.foreL + a] = along(g.upper); out[B.handL + a] = along(g.upper + g.fore);
    out[B.thighL + l] = [x, g.hip[1], g.hip[2]]; out[B.shinL + l] = [x, g.kneeY, 0]; out[B.footL + l] = [x, g.ankleY, 0]; out[B.toeL + l] = [x, 0.012, g.ballZ];
  }
  out[B.coatFL] = out[B.coatBL] = [0.05, waist, 0]; out[B.coatFR] = out[B.coatBR] = [-0.05, waist, 0];
  out[B.hair] = g.hair; out[B.bag] = g.bag; if (g.extra === 'chair') out[B.extra] = [0, WHEEL, 0]; if (g.extra === 'cane') out[B.extra] = [-0.5, CANE, 0];
  return out;
};

export const ROWS = CLIPS * FRAMES, ROW = BONES * 12;
/** Every clip of one body: ROWS rows of BONES x 3 RGBA texels, each bone the top three rows of its matrix. */
export const bake = (g: Rig, into: Float32Array, start = 0) => {
  const bind = bindJoints(g), B = BONE;
  for (const clip of Object.keys(CLIP) as Clip[]) {
    const frames = Array.from({ length: FRAMES }, (_, f) => pose(g, clip, f / FRAMES));
    /* Cloth arrives late: each panel follows its leg through a short memory that has already gone round. */
    if (clip === 'walk') for (const b of [B.coatFL, B.coatFR, B.coatBL, B.coatBR]) {
      let m = frames[FRAMES - 1]!.r[b]!; const late: M[] = [];
      for (let i = 0; i < FRAMES * 3; i++) { const t = frames[i % FRAMES]!.r[b]!; m = m.map((x, k) => x + (t[k]! - x) * 0.3) as M; if (i >= FRAMES * 2) late.push(m); }
      late.forEach((x, i) => { frames[i]!.r[b] = x; });
    }
    frames.forEach(({ r, p }, f) => { for (let b = 0; b < BONES; b++) {
      const m = r[b]!, t = sub(p[b]!, at(m, bind[b]!)), o = start + (CLIP[clip] * FRAMES + f) * ROW + b * 12;
      for (let k = 0; k < 3; k++) into.set([m[k * 3]!, m[k * 3 + 1]!, m[k * 3 + 2]!, t[k]!], o + k * 4);
    } });
  }
};
