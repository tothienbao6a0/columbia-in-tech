/**
 * The lion's body, sculpted (sculpt.ts) round the skeleton that moves it: a
 * big male, weight in the shoulders, the back broad behind the mane and
 * tapering to the hips, haunches running down into a high, narrow hock; a
 * long flat face under a heavy brow; a mane that is hair, not scales.
 *
 * Everything is worked out once, standing (`BIND`), as plain arrays with
 * colours and bone weights, and shared by every lion on the page. `lion.ts`
 * hangs it on bones. Units and axes are the lion's (lion-motion.ts).
 */
import { LEGS, clamp, smoothstep, solveLeg } from './lion-motion';
import { sculpt, turned, type Form, type Hollow, type Skin, type V3 } from './sculpt';

const TAU = Math.PI * 2;
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const flip = ([x, y, z]: V3): V3 => [-x, y, z];

// ── The skeleton, standing ───────────────────────────────────────────

/** Height the fore and hind spine segments pivot about. */
export const PIVOT_Y = 0.47;
/** The joints the legs hang from (left side; the right mirrors). */
export const SHOULDER = { x: 0.108, y: 0.47, z: 0.25 } as const;
export const HIP = { x: 0.1, y: 0.475, z: -0.255 } as const;
/** Where the paws stand under it, z. */
export const STAND = { front: 0.265, hind: -0.285 } as const;
/** Joints from their parents: the neck in the fore segment, the head on the neck, and the pieces of the head on the head. */
export const NECK: V3 = [0, 0.075, 0.26];
export const HEAD: V3 = [0, 0.105, 0.265];
export const HEAD_SIZE = 1.08;
export const JAW: V3 = [0, -0.042, 0.045];
export const EYE: V3 = [0.054, 0.0255, 0.1085];
export const EAR: V3 = [0.084, 0.066, -0.03];
export const TAIL_ROOT: V3 = [0, 0.07, -0.395];
export const TAIL_LINKS = 7;
export const TAIL_LINK = 0.094;

/** Bones, by index. Legs in the motion's order: front left, front right, hind left, hind right, four bones each. */
export const BONE = { rump: 0, chest: 1, neck: 2, head: 3, jaw: 4, eyes: 5, ears: 7, satchel: 9, legs: 10, blades: 26, tail: 28, mantle: 35, mane: 36 } as const;
/** Stands for the trunk, shared between rump and chest along the spine. */
const SPINE = 255;
export const SPINE_SHARE = { rear: BONE.rump, front: BONE.chest, from: -0.17, to: 0.17 } as const;

/** Mane bones: three rings (round the face, the neck, the shoulders) of six ways round, two joints each. */
export const MANE_RINGS = 3, MANE_WAYS = 6;
export const BONES = BONE.mane + MANE_RINGS * MANE_WAYS * 2;

const mirrorBone = (b: number) => {
  if (b >= BONE.legs && b < BONE.blades) return b + (((b - BONE.legs) >> 2) & 1 ? -4 : 4);
  if (b === BONE.blades || b === BONE.eyes || b === BONE.ears) return b + 1;
  if (b === BONE.blades + 1 || b === BONE.eyes + 1 || b === BONE.ears + 1) return b - 1;
  return b;
};

/** The angles of a leg standing square, and where its joints are (left side): hip, knee, ankle, paw. */
function stance(front: boolean) {
  const L = front ? LEGS.front : LEGS.hind, at = front ? SHOULDER : HIP, angles = new Float64Array(5);
  solveLeg(0, L.pad - at.y, (front ? STAND.front : STAND.hind) - at.z, L, 0, 0, angles);
  const joints: V3[] = [[at.x, at.y, at.z]];
  let turn = 0;
  [L.upper, L.lower, L.foot].forEach((len, i) => {
    turn += angles[i + 1];
    joints.push(add(joints[i], [0, -Math.cos(turn), -Math.sin(turn)], len));
  });
  return { angles, joints };
}
export const BIND = { front: stance(true), hind: stance(false) } as const;

// ── Parts ────────────────────────────────────────────────────────────

/** Colours as linear r, g, b. */
export type Colors = Record<'coat' | 'mane' | 'paper', V3>;
type Tint = V3 | ((p: V3, n: V3, open: number) => V3);
/** Arrays for one draw: a skin with a colour a vertex. */
export type Drawn = Skin & { color: Float32Array };
type Part = { skin: Skin; tint: Tint };

/** Several skins as one. */
function join(parts: Part[]): Drawn {
  const n = parts.reduce((s, p) => s + p.skin.position.length / 3, 0), m = parts.reduce((s, p) => s + p.skin.index.length, 0);
  const out: Drawn = { position: new Float32Array(3 * n), normal: new Float32Array(3 * n), color: new Float32Array(3 * n), index: new Uint32Array(m), skinIndex: new Uint16Array(4 * n), skinWeight: new Float32Array(4 * n) };
  let v = 0, t = 0;
  for (const { skin, tint } of parts) {
    const count = skin.position.length / 3;
    out.position.set(skin.position, 3 * v);
    out.normal.set(skin.normal, 3 * v);
    out.skinIndex.set(skin.skinIndex, 4 * v);
    out.skinWeight.set(skin.skinWeight, 4 * v);
    for (let i = 0; i < count; i++) {
      const at = 3 * i, c = typeof tint === 'function' ? tint([skin.position[at], skin.position[at + 1], skin.position[at + 2]], [skin.normal[at], skin.normal[at + 1], skin.normal[at + 2]], skin.open?.[i] ?? 1) : tint;
      out.color.set(c, 3 * (v + i));
    }
    for (let i = 0; i < skin.index.length; i++) out.index[t + i] = skin.index[i] + v;
    v += count;
    t += skin.index.length;
  }
  return out;
}

/**
 * A tube of `rings` × `segs` round a path: `at(u, a)` gives the point at u
 * (0..1, ends drawn to a point) and a round it, `held(u)` its bones and
 * shares. Normals come from the shape itself, leaning toward `lean(u, a)`
 * when given, so a lock shades with the mass it lies on.
 */
function tube(rings: number, segs: number, at: (u: number, a: number) => V3, held: (u: number) => [number, number][], lean?: (u: number) => [V3, number]): Skin {
  const n = 2 + (rings - 1) * segs;
  const skin: Skin = { position: new Float32Array(3 * n), normal: new Float32Array(3 * n), index: new Uint32Array(6 * segs * (rings - 1)), skinIndex: new Uint16Array(4 * n), skinWeight: new Float32Array(4 * n) };
  const write = (i: number, u: number, a: number, pole: number) => {
    const p = at(u, a), e = 1e-3;
    let nrm = pole ? unit(add(p, at(clamp(u - pole * 0.02, 0, 1), 0), -1)) : unit(cross(add(at(u, a + e), at(u, a - e), -1), add(at(Math.min(1, u + e), a), at(Math.max(0, u - e), a), -1)));
    if (!pole && dot(nrm, add(p, at(u, a + Math.PI), -1)) < 0) nrm = [-nrm[0], -nrm[1], -nrm[2]];
    if (lean) {
      const [d, k] = lean(u);
      nrm = unit(mix(nrm, d, k));
    }
    skin.position.set(p, 3 * i);
    skin.normal.set(nrm, 3 * i);
    held(u).slice(0, 4).forEach(([b, w], k) => {
      skin.skinIndex[4 * i + k] = b;
      skin.skinWeight[4 * i + k] = w;
    });
  };
  write(0, 0, 0, -1);
  for (let r = 1; r < rings; r++) for (let s = 0; s < segs; s++) write(1 + (r - 1) * segs + s, r / rings, (s / segs) * TAU, 0);
  write(n - 1, 1, 0, 1);
  const ring = (r: number, s: number) => 1 + (r - 1) * segs + (s % segs), tris: number[] = [];
  for (let s = 0; s < segs; s++) tris.push(0, ring(1, s + 1), ring(1, s), n - 1, ring(rings - 1, s), ring(rings - 1, s + 1));
  for (let r = 1; r < rings - 1; r++) for (let s = 0; s < segs; s++) tris.push(ring(r, s), ring(r, s + 1), ring(r + 1, s), ring(r + 1, s), ring(r, s + 1), ring(r + 1, s + 1));
  // Wound to face out: the signed volume tells which way this tube came.
  let volume = 0;
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k): V3 => [skin.position[3 * tris[t + k]], skin.position[3 * tris[t + k] + 1], skin.position[3 * tris[t + k] + 2]]);
    volume += dot(a, cross(b, c));
  }
  if (volume < 0) for (let t = 0; t < tris.length; t += 3) [tris[t + 1], tris[t + 2]] = [tris[t + 2], tris[t + 1]];
  skin.index.set(tris);
  return skin;
}

/** A rounded lump (p = 2 an egg, higher boxier) at `c`, radii `r`, turned, on one bone. */
export function lump(c: V3, r: V3, bone: number, turn: V3 = [0, 0, 0], p = 2, rings = 10, segs = 16): Skin {
  const m = turned(turn), e = 2 / p, pow = (x: number) => Math.sign(x) * Math.pow(Math.abs(x), e);
  return tube(
    rings,
    segs,
    (u, a) => {
      const s = pow(Math.sin(Math.PI * u)), x = r[0] * s * pow(Math.cos(a)), y = r[1] * s * pow(Math.sin(a)), z = -r[2] * pow(Math.cos(Math.PI * u));
      return [c[0] + m[0] * x + m[1] * y + m[2] * z, c[1] + m[3] * x + m[4] * y + m[5] * z, c[2] + m[6] * x + m[7] * y + m[8] * z];
    },
    () => [[bone, 1]],
  );
}

/** A skin sculpted in a joint's own frame, moved to where the joint stands. */
const moved = (s: Skin, to: V3, size: number): Skin => ({ ...s, position: s.position.map((v, i) => v * size + to[i % 3]) });

// ── The body ─────────────────────────────────────────────────────────

const leg = (i: number, joint: number) => BONE.legs + 4 * i + joint;

/** Both sides of a form on the left. */
const pair = (f: Form): Form[] => [f, 'c' in f ? { ...f, c: flip(f.c), turn: f.turn && [f.turn[0], -f.turn[1], -f.turn[2]], bone: mirrorBone(f.bone) } : { ...f, a: flip(f.a), b: flip(f.b), bone: mirrorBone(f.bone) }];

const [HIPJ, KNEE, HOCK, HINDPAW] = BIND.hind.joints, [SHOULDERJ, ELBOW, WRIST, FOREPAW] = BIND.front.joints;

/** A paw: the pad, and four toes spread across the front, the middle two ahead. */
const paw = (at: V3, w: number, h: number, l: number, bone: number): Form[] => [
  { c: add(at, [0, 0.002, 0.004]), r: [w, h, l], bone },
];
/** Its four toes, spread across the front, the middle two ahead: laid on as lumps of their own, so the ink draws between them. */
const toes = (at: V3, w: number, h: number, l: number, bone: number): Skin[] =>
  [-1.5, -0.5, 0.5, 1.5].map((k) => {
    const mid = Math.abs(k) < 1;
    return lump(add(at, [k * w * 0.53, -h * 0.2, l * (mid ? 0.84 : 0.62)]), [w * 0.32, h * 0.84, l * (mid ? 0.42 : 0.44)], bone, [0.12, k * 0.12, 0], 2.2, 9, 12);
  });

export const BODY: readonly Form[] = [
  // The trunk: ribs, brisket, a tucked belly, loins, the pelvis, and the long muscles either side of the spine.
  { c: [0, 0.495, 0.13], r: [0.142, 0.172, 0.23], bone: SPINE },
  { c: [0, 0.45, 0.29], r: [0.112, 0.145, 0.12], bone: BONE.chest },
  { a: [0, 0.4, 0.14], b: [0, 0.445, -0.2], ra: 0.072, rb: 0.05, bone: SPINE },
  { c: [0, 0.505, -0.1], r: [0.1, 0.102, 0.19], bone: SPINE },
  { c: [0, 0.525, -0.27], r: [0.09, 0.078, 0.115], bone: BONE.rump },
  ...pair({ a: [0.038, 0.6, 0.17], b: [0.03, 0.562, -0.24], ra: 0.042, rb: 0.034, bone: SPINE }),
  { a: [0, 0.628, 0.25], b: [0, 0.6, 0.08], ra: 0.045, rb: 0.03, bone: BONE.chest },
  { a: [0, 0.565, -0.25], b: [0, 0.54, -0.4], ra: 0.05, rb: 0.024, bone: BONE.rump },
  // The seat: where the hamstrings start, either side of the tail.
  ...pair({ a: [0.052, 0.525, -0.335], b: [0.066, 0.47, -0.368], ra: 0.043, rb: 0.036, bone: BONE.rump }),
  ...pair({ c: [0.062, 0.562, -0.205], r: [0.036, 0.03, 0.055], bone: BONE.rump }),
  { a: [0, 0.54, 0.22], b: [0, 0.65, 0.46], ra: 0.125, rb: 0.095, bone: BONE.neck },
  // Hind leg: the big muscle over the hip, the hamstring down the back of it, a calf that runs out into the tendon, the point of the hock.
  ...pair({ c: [0.098, 0.462, -0.268], r: [0.055, 0.105, 0.088], turn: [0.25, 0, 0.1], bone: leg(2, 0) }),
  ...pair({ a: add(HIPJ, [0.004, -0.03, 0.01]), b: add(KNEE, [0.004, 0.012, 0.004]), ra: 0.07, rb: 0.046, wide: [0.82, 1, 1], bone: leg(2, 0) }),
  ...pair({ a: [0.086, 0.45, -0.35], b: add(KNEE, [-0.004, -0.05, -0.05]), ra: 0.048, rb: 0.022, wide: [0.85, 1, 1], bone: leg(2, 0) }),
  ...pair({ a: KNEE, b: mix(KNEE, HOCK, 0.94), ra: 0.043, rb: 0.022, wide: [0.86, 1, 1], bone: leg(2, 1) }),
  ...pair({ a: add(KNEE, [0, -0.03, -0.034]), b: add(HOCK, [0, 0.03, -0.004]), ra: 0.031, rb: 0.012, bone: leg(2, 1) }),
  ...pair({ a: add(HOCK, [0, 0.012, -0.014]), b: add(HOCK, [0, -0.02, 0.002]), ra: 0.018, rb: 0.023, bone: leg(2, 2) }),
  ...pair({ a: HOCK, b: add(HINDPAW, [0, 0.012, -0.004]), ra: 0.026, rb: 0.028, bone: leg(2, 2) }),
  ...paw(HINDPAW, 0.041, 0.027, 0.056, leg(2, 3)).flatMap(pair),
  // Foreleg: the blade, the point of the shoulder, triceps, a forearm thick below the elbow, the wrist, a broad paw.
  ...pair({ c: [0.1, 0.54, 0.222], r: [0.045, 0.115, 0.07], turn: [-0.28, 0, 0.2], bone: BONE.blades }),
  ...pair({ a: add(SHOULDERJ, [0.008, 0.01, 0.022]), b: ELBOW, ra: 0.066, rb: 0.044, wide: [0.84, 1, 1], bone: leg(0, 0) }),
  ...pair({ a: add(SHOULDERJ, [0.002, -0.005, -0.055]), b: add(ELBOW, [-0.004, 0.005, -0.01]), ra: 0.056, rb: 0.03, wide: [0.74, 1, 1], bone: leg(0, 0) }),
  ...pair({ a: ELBOW, b: WRIST, ra: 0.047, rb: 0.037, bone: leg(0, 1) }),
  ...pair({ c: add(mix(ELBOW, WRIST, 0.24), [0.005, 0, 0.007]), r: [0.047, 0.078, 0.053], turn: [-0.15, 0, 0], bone: leg(0, 1) }),
  ...pair({ a: add(WRIST, [0, 0.012, 0.004]), b: add(FOREPAW, [0, 0.016, -0.006]), ra: 0.038, rb: 0.037, bone: leg(0, 2) }),
  ...pair({ c: add(WRIST, [0, -0.012, -0.03]), r: [0.014, 0.016, 0.012], bone: leg(0, 2) }),
  ...paw(FOREPAW, 0.05, 0.032, 0.063, leg(0, 3)).flatMap(pair),
];

/** Shallow hollows that let the muscle stand out: the flank before the haunch, under the tail. */
export const BODY_HOLLOWS: readonly Hollow[] = [
  ...pair({ c: [0.15, 0.5, -0.13], r: [0.03, 0.09, 0.04], turn: [0.3, 0, 0], bone: 0 }).map((f) => ({ ...f, soft: 0.05 })),
  // Under the tail, between the thighs.
  { a: [0, 0.47, -0.45], b: [0, 0.36, -0.33], ra: 0.026, rb: 0.03, bone: 0, soft: 0.05 },
];

const body = () => sculpt(BODY, { melt: 0.0095, hold: 0.02, hollows: BODY_HOLLOWS, mirror: mirrorBone, shared: { bone: SPINE, ...SPINE_SHARE } });

/** Where the tail's links hold it at `u` along: a smooth blend over three, so it bends as one whip. */
export function tailHeld(u: number): [number, number][] {
  const x = clamp(u * TAIL_LINKS - 0.5, 0, TAIL_LINKS - 1), i = Math.min(TAIL_LINKS - 1, Math.round(x)), t = x - i;
  const all: [number, number][] = [[i - 1, 0.5 * (0.5 - t) ** 2], [i, 0.75 - t * t], [i + 1, 0.5 * (0.5 + t) ** 2]];
  return all.map(([b, w]) => [BONE.tail + clamp(b, 0, TAIL_LINKS - 1), w]);
}

/** The strap: a flat band round the trunk, over the right shoulder and down to the bag on the left. */
export const STRAP = { y: 0.5, z: -0.02, swing: 0.065, over: (3 * Math.PI) / 4, half: 0.018, lift: 0.009 } as const;
type Sculpted = ReturnType<typeof body>;
/** Where the strap lies at angle `a` round the trunk. */
function onTrunk(s: Sculpted, a: number): V3 {
  const z = STRAP.z + STRAP.swing * Math.cos(a - STRAP.over), at = (r: number): V3 => [r * Math.cos(a), STRAP.y + r * Math.sin(a), z];
  let lo = 0.05, hi = 0.3;
  for (let i = 0; i < 22; i++) {
    const m = (lo + hi) / 2, [x, y] = at(m);
    if (s.field(x, y, z) < 0) lo = m;
    else hi = m;
  }
  return at(lo);
}
function strap(s: Sculpted): Skin {
  const N = 72, n = N * 8, n4 = new Float64Array(4);
  const skin: Skin = { position: new Float32Array(3 * n), normal: new Float32Array(3 * n), index: new Uint32Array(N * 24), skinIndex: new Uint16Array(4 * n), skinWeight: new Float32Array(4 * n) };
  const tris: number[] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU, p = onTrunk(s, a), along = unit(add(onTrunk(s, a + 0.02), onTrunk(s, a - 0.02), -1));
    s.facing(p[0], p[1], p[2], n4);
    const up: V3 = [n4[0], n4[1], n4[2]], side = unit(cross(up, along));
    const faces: [V3, V3, V3][] = [
      [add(add(p, side, -STRAP.half), up, -0.006), add(add(p, side, -STRAP.half), up, STRAP.lift), [-side[0], -side[1], -side[2]]],
      [add(add(p, side, -STRAP.half), up, STRAP.lift), add(add(p, side, STRAP.half), up, STRAP.lift), up],
      [add(add(p, side, STRAP.half), up, STRAP.lift), add(add(p, side, STRAP.half), up, -0.006), side],
      [add(add(p, side, STRAP.half), up, -0.006), add(add(p, side, -STRAP.half), up, -0.006), [-up[0], -up[1], -up[2]]],
    ];
    faces.forEach(([q, r, nrm], f) => {
      [q, r].forEach((v, k) => {
        const o = i * 8 + f * 2 + k;
        skin.position.set(v, 3 * o);
        skin.normal.set(nrm, 3 * o);
        s.held(p[0], p[1], p[2], skin.skinIndex, skin.skinWeight, 4 * o);
      });
      const b = i * 8 + f * 2, c = ((i + 1) % N) * 8 + f * 2;
      tris.push(b, c, b + 1, b + 1, c, c + 1);
    });
  }
  // Faces out: judged on the top face.
  const [a, b, c] = tris.slice(6, 9).map((k): V3 => [skin.position[3 * k], skin.position[3 * k + 1], skin.position[3 * k + 2]]);
  const top: V3 = [skin.normal[6], skin.normal[7], skin.normal[8]];
  if (dot(cross(add(b, a, -1), add(c, a, -1)), top) < 0) for (let t = 0; t < tris.length; t += 3) [tris[t + 1], tris[t + 2]] = [tris[t + 2], tris[t + 1]];
  skin.index.set(tris);
  return skin;
}

// ── The head (its own frame: origin mid-skull, z to the nose) ────────

export const SKULL: readonly Form[] = [
  { c: [0, 0.012, -0.03], r: [0.092, 0.086, 0.098], bone: BONE.head },
  // The long flat bridge: two rails side by side make it a plane, straight from brow to nose.
  ...pair({ a: [0.024, 0.052, 0.05], b: [0.0205, 0.003, 0.203], ra: 0.036, rb: 0.024, bone: BONE.head }),
  ...pair({ a: [0.03, 0.01, 0.06], b: [0.026, -0.018, 0.195], ra: 0.045, rb: 0.03, bone: BONE.head }),
  // Cheekbones and the jaw muscle behind them.
  ...pair({ a: [0.073, 0.004, 0.03], b: [0.045, -0.016, 0.135], ra: 0.033, rb: 0.024, bone: BONE.head }),
  ...pair({ c: [0.058, -0.03, 0.01], r: [0.042, 0.058, 0.06], bone: BONE.head }),
  // The brow: one heavy ridge over each eye, low toward the nose.
  ...pair({ a: [0.024, 0.0535, 0.115], b: [0.08, 0.053, 0.062], ra: 0.015, rb: 0.016, bone: BONE.head }),
  // The lips: broad and square, not balls.
  ...pair({ a: [0.03, -0.034, 0.135], b: [0.0255, -0.034, 0.2], ra: 0.03, rb: 0.029, wide: [1.08, 1, 1], bone: BONE.head }),
];
export const SKULL_HOLLOWS: readonly Hollow[] = [
  ...pair({ c: [0.063, 0.024, 0.116], r: [0.026, 0.017, 0.018], turn: [0, 0.5, 0.12], bone: 0 }).map((f) => ({ ...f, soft: 0.012 })),
  { a: [0, -0.03, 0.236], b: [0, -0.07, 0.226], ra: 0.005, rb: 0.008, bone: 0, soft: 0.01 },
  // The roof of the mouth.
  { a: [0, -0.075, 0.06], b: [0, -0.072, 0.18], ra: 0.026, rb: 0.024, wide: [1.15, 0.7, 1], bone: 0, soft: 0.012 },
];
/** The lower jaw, from its hinge (JAW): a square chin, a short beard under it. */
export const CHIN: readonly Form[] = [
  ...pair({ a: [0.026, -0.024, 0.0], b: [0.021, -0.024, 0.138], ra: 0.02, rb: 0.021, bone: BONE.jaw }),
  { a: [0, -0.034, 0.03], b: [0, -0.034, 0.138], ra: 0.026, rb: 0.024, bone: BONE.jaw },
  { a: [0, -0.045, 0.115], b: [0, -0.064, 0.1], ra: 0.022, rb: 0.01, bone: BONE.jaw },
];
const CHIN_HOLLOWS: readonly Hollow[] = [{ a: [0, 0.006, 0.02], b: [0, 0.004, 0.135], ra: 0.024, rb: 0.018, wide: [1.1, 0.8, 1], bone: 0, soft: 0.01 }];
/** The nose: a wide leather T, broad on top and drawn to a point over the lip. */
export const NOSE: readonly Form[] = [
  ...pair({ a: [0.0, 0.004, 0.224], b: [0.023, 0.005, 0.214], ra: 0.0145, rb: 0.0115, bone: BONE.head }),
  { a: [0, 0, 0.226], b: [0, -0.021, 0.228], ra: 0.014, rb: 0.006, bone: BONE.head },
];

// ── The mane ─────────────────────────────────────────────────────────

/**
 * A ring of the mane: `c` its middle, `rx, ry` the ellipse its roots stand
 * on; `n` locks in it, `len` long at the top, side and bottom, `wide` across;
 * `lift` how far they rise before they fall; `flow` the way they lie at the
 * top, side and bottom (out from the neck, up, forward).
 */
type Ring = { c: V3; rx: number; ry: number; n: number; len: V3; wide: number; lift: number; flow: readonly [V3, V3, V3]; bone: number; tone: number };
export const RINGS: readonly Ring[] = [
  { c: [0, 0.655, 0.535], rx: 0.098, ry: 0.1, n: 14, len: [0.22, 0.24, 0.26], wide: 0.1, lift: 0.9, flow: [[0.2, 0, -1], [0.4, -0.6, -0.75], [0.25, -1, -0.2]], bone: BONE.head, tone: 0 },
  { c: [0, 0.605, 0.425], rx: 0.138, ry: 0.145, n: 14, len: [0.28, 0.3, 0.29], wide: 0.125, lift: 0.6, flow: [[0.02, -0.04, -1], [0.3, -0.85, -0.6], [0.12, -1, 0.05]], bone: BONE.neck, tone: 0.5 },
  { c: [0, 0.57, 0.3], rx: 0.178, ry: 0.168, n: 15, len: [0.36, 0.32, 0.25], wide: 0.15, lift: 0.3, flow: [[0.05, 0, -1], [0.14, -0.8, -0.66], [0, -1, -0.1]], bone: BONE.mantle, tone: 1 },
];

/** Three values round a ring (top, side, bottom), eased between by the height `s` of the angle (1 top, −1 bottom). */
const round3 = <T extends number | V3>(v: readonly [T, T, T], s: number): T => {
  const [a, b, k] = s >= 0 ? [v[1], v[0], smoothstep(0.1, 0.95, s)] : [v[1], v[2], smoothstep(0.1, 0.9, -s)];
  return (typeof a === 'number' ? a + ((b as number) - a) * k : mix(a as V3, b as V3, k)) as T;
};
const jitter = (n: number) => (((Math.sin(n * 78.233 + 1.7) * 43758.5453) % 1) + 1) % 1;

/** The way hair lies on ring `r` at angle `a`: where it is rooted, straight out of the neck there, the way it falls, how long. */
export function lie(r: Ring, a: number) {
  const c = Math.cos(a), s = Math.sin(a), out: V3 = [c, s, 0], f = round3<V3>(r.flow, s);
  return { root: [r.c[0] + c * r.rx, r.c[1] + s * r.ry, r.c[2]] as V3, out, fall: unit([c * f[0], s * f[0] + f[1], f[2]]), len: round3(r.len, s) };
}

/** The angle of way `w` of the mane's bones (0 at the top, going round by the left). */
const wayAngle = (w: number) => Math.PI / 2 - (w / MANE_WAYS) * TAU;
/** Where the mane's bones stand and the way each points, by [ring][way][joint]. */
export const MANE_BIND = RINGS.map((r) =>
  Array.from({ length: MANE_WAYS }, (_, w) => {
    const l = lie(r, wayAngle(w)), mid = unit(add(l.fall, l.out, 0.5 * r.lift));
    return { out: l.out, joints: [{ at: add(l.root, mid, 0.12 * l.len), way: mid }, { at: add(l.root, mid, 0.55 * l.len), way: l.fall }] };
  }),
);

/** What holds a lock on ring `ring` at angle `a`, `u` of the way along it: rooted in the neck, then handed to the two bones it lies between, and on to their tips. */
export function maneHeld(ring: number, a: number, u: number): [number, number][] {
  const x = ((((Math.PI / 2 - a) / TAU) * MANE_WAYS) % MANE_WAYS + MANE_WAYS) % MANE_WAYS, w = Math.floor(x), t = smoothstep(0, 1, x - w);
  const at = (way: number, joint: number) => BONE.mane + (ring * MANE_WAYS + (way % MANE_WAYS)) * 2 + joint;
  const loose = smoothstep(0.02, 0.45, u), tip = smoothstep(0.45, 1, u);
  if (u < 0.45) return [[RINGS[ring].bone, 1 - loose], [at(w, 0), loose * (1 - t)], [at(w + 1, 0), loose * t]];
  return [[at(w, 0), (1 - tip) * (1 - t)], [at(w + 1, 0), (1 - tip) * t], [at(w, 1), tip * (1 - t)], [at(w + 1, 1), tip * t]];
}

/** One lock: three strands of different lengths from one root, rising, falling and curling over at the tips the way the hair blows. */
function lock(ring: number, i: number): { skin: Skin; tone: number }[] {
  const r = RINGS[ring], j = jitter(ring * 31 + i), a = Math.PI / 2 + ((i + (ring % 2) * 0.5) / r.n) * TAU + (j - 0.5) * 0.16;
  const { root, out, fall, len } = lie(r, a), size = len * (0.78 + 0.42 * j), wide = r.wide * (0.9 + 0.25 * jitter(ring * 17 + i + 5));
  const start = unit(add(fall, out, r.lift)), side = unit(cross(fall, out)), hand = clamp(Math.cos(a) * 2.5, -1, 1);
  // The middle line, drawn step by step: it sets off up and out, settles to the fall, and the tip curls back over (an S).
  const N = 14, line: V3[] = [add(root, out, -0.02)], ways: V3[] = [];
  for (let k = 0; k < N; k++) {
    const u = (k + 0.5) / N, bend = 0.5 * Math.sin(TAU * (u * 0.95 - 0.12)) * (0.35 + u);
    const way = unit(add(add(mix(start, fall, smoothstep(0, 0.6, u)), side, bend * hand * (0.45 + 0.3 * j)), out, 0.42 * Math.pow(u, 3)));
    ways.push(way);
    line.push(add(line[k], way, size / N));
  }
  const at = (u: number): [V3, V3] => {
    const x = clamp(u, 0, 1) * N, k = Math.min(N - 1, Math.floor(x));
    return [mix(line[k], line[k + 1], x - k), ways[k]];
  };
  return [-1, 0, 1].map((s) => {
    const short = s === 0 ? 1 : 0.84 + 0.18 * jitter(ring * 7 + i * 3 + s), w = wide * (s === 0 ? 0.36 : 0.3);
    const skin = tube(
      9,
      8,
      (u, b) => {
        const [p, way] = at(u * short), across = unit(cross(way, out)), up = cross(across, way);
        const body = Math.pow(Math.min(1, u / 0.22), 0.5) * Math.pow(Math.max(0, 1 - Math.pow(u, 2.6)), 0.8);
        const mid = add(add(p, across, s * wide * (0.27 + 0.2 * u * u)), up, -0.1 * wide * s * s);
        return add(add(mid, across, w * body * Math.cos(b)), up, 0.46 * w * body * Math.sin(b));
      },
      (u) => maneHeld(ring, a, u * short),
      (u) => [unit(add(out, at(u)[1], -0.25)), 0.74],
    );
    return { skin, tone: clamp(r.tone + (j - 0.5) * 0.3 + 0.1 * s, 0, 1) };
  });
}

/** The mass under the locks, so no light shows through: it rides the head, the neck and the shoulders. */
export const MASS: readonly Form[] = [
  { c: [0, 0.655, 0.465], r: [0.112, 0.115, 0.06], bone: BONE.head },
  { a: [0, 0.62, 0.38], b: [0, 0.565, 0.24], ra: 0.13, rb: 0.14, bone: BONE.neck },
  { c: [0, 0.565, 0.28], r: [0.166, 0.15, 0.1], bone: BONE.mantle },
  { a: [0, 0.5, 0.34], b: [0, 0.39, 0.3], ra: 0.1, rb: 0.07, bone: BONE.mantle },
];

// ── Put together ─────────────────────────────────────────────────────

/** Everything the lion is drawn with, worked out one part at a time: call `next()` until done to spread it over a load. */
export function* form(c: Colors): Generator<void, { coat: Drawn; hair: Drawn; satchel: V3 }> {
  const grey = (v: number): V3 => [v, v, v];
  const dark: V3 = [0.075, 0.03, 0.02], cream = mix(c.coat, c.paper, 0.6), back = mix(c.coat, c.mane, 0.22), mouth: V3 = [0.2, 0.028, 0.024], tongue: V3 = [0.56, 0.14, 0.11], white = grey(0.9);
  const amber: V3 = [0.86, 0.42, 0.03], blue: V3 = [0.27, 0.52, 0.74], mustard: V3 = [0.74, 0.39, 0.04];
  const trunk = body();
  const headAt: V3 = [0, PIVOT_Y + NECK[1] + HEAD[1], NECK[2] + HEAD[2]];
  const inHead = (s: Skin) => moved(s, headAt, HEAD_SIZE), onHead = (p: V3): V3 => add(headAt, p, HEAD_SIZE);
  /** Back in the head's own units, to colour it by. */
  const local = (p: V3): V3 => [(p[0] - headAt[0]) / HEAD_SIZE, (p[1] - headAt[1]) / HEAD_SIZE, (p[2] - headAt[2]) / HEAD_SIZE];
  const fold = mix(back, dark, 0.35);
  const hide: Tint = ([x, y, z], n, open) => {
    // Pale under the belly, inside the legs and at the paws; darker down the spine.
    const legs = y < 0.36, inner = legs ? 0.6 * smoothstep(0.2, 0.9, -n[0] * Math.sign(x)) : smoothstep(-0.25, -0.85, n[1]);
    const seat = 0.75 * smoothstep(0.52, 0.45, y) * smoothstep(-0.3, -0.36, z) * smoothstep(0.115, 0.06, Math.abs(x));
    const pale = Math.max(inner, seat, 0.85 * smoothstep(0.17, 0.05, y)), spine = smoothstep(0.52, 0.58, y) * smoothstep(0.06, 0.012, Math.abs(x)) * smoothstep(0.35, 0.1, z);
    // Folds between muscles go darker: that is what draws a haunch.
    return mix(mix(mix(c.coat, fold, 0.5 * spine), cream, pale), fold, 0.8 * smoothstep(0.95, 0.5, open));
  };
  const parts: Part[] = [{ skin: yield* trunk.meshing(0.21, [-0.012, 0.8], [-0.48, 0.6], 0.0108), tint: hide }];
  for (const [i, at, w, h, l] of [[0, FOREPAW, 0.05, 0.032, 0.063], [2, HINDPAW, 0.041, 0.027, 0.056]] as const)
    for (const s of [0, 1]) for (const skin of toes(s ? flip(at) : at, w, h, l, leg(i + s, 3))) parts.push({ skin, tint: mix(c.coat, cream, 0.85) });
  yield;
  parts.push({ skin: strap(trunk), tint: mustard });
  // The tail: a whip, finer to the tip.
  const tail0 = add([0, PIVOT_Y, 0], TAIL_ROOT);
  const tailAt = (u: number, r: number, a: number): V3 => [tail0[0] + r * Math.cos(a), tail0[1] + r * Math.sin(a), tail0[2] - u * TAIL_LINK * TAIL_LINKS];
  parts.push({ skin: tube(30, 10, (u, a) => tailAt(u, (0.0215 - 0.0115 * u) * Math.min(1, u * 30, (1 - u) * 30), a), tailHeld), tint: (p) => mix(c.coat, back, smoothstep(-0.5, -1, p[2])) });

  // The head: fur by where it is, eyes and leather laid in.
  const skull = sculpt(SKULL, { melt: 0.0085, hollows: SKULL_HOLLOWS, mirror: mirrorBone });
  parts.push({
    skin: inHead(yield* skull.meshing(0.13, [-0.11, 0.13], [-0.15, 0.26], 0.0078)),
    tint: (w, n, open) => {
      const [x, y, z] = local(w), ax = Math.abs(x);
      if (n[1] < -0.35 && y < -0.045 && ax < 0.034 && z > 0.02 && z < 0.215) return mouth;
      const lips = smoothstep(0.1, 0.15, z) * smoothstep(-0.004, -0.026, y), under = smoothstep(0.03, 0.045, ax) * smoothstep(0.018, 0.004, y) * smoothstep(0.05, 0.09, z) * smoothstep(0.17, 0.12, z);
      const brow = smoothstep(0.045, 0.062, y) * smoothstep(0.12, 0.07, z);
      return mix(mix(mix(c.coat, back, 0.9 * brow + 0.35 * smoothstep(0.03, 0.015, ax) * smoothstep(0.06, 0.12, z)), cream, Math.max(0.95 * lips, 0.7 * under)), fold, 0.6 * smoothstep(0.85, 0.35, open));
    },
  });
  yield;
  const chin = sculpt(CHIN, { melt: 0.007, hollows: CHIN_HOLLOWS, mirror: mirrorBone });
  parts.push({ skin: moved(chin.mesh(0.08, [-0.09, 0.03], [-0.04, 0.18], 0.0068), onHead(JAW), HEAD_SIZE), tint: ([x, y], n) => (n[1] > 0.25 && y > onHead(JAW)[1] - 0.034 && Math.abs(x) < 0.032 ? mouth : cream) });
  parts.push({ skin: inHead(sculpt(NOSE, { melt: 0.005, mirror: mirrorBone }).mesh(0.045, [-0.04, 0.03], [0.19, 0.25], 0.005)), tint: dark });
  const jawAt = (p: V3) => onHead(add(JAW, p));
  const k = HEAD_SIZE;
  parts.push({ skin: lump(jawAt([0, -0.012, 0.075]), [0.019 * k, 0.008 * k, 0.056 * k], BONE.jaw, [0.05, 0, 0]), tint: tongue });
  for (const s of [1, -1]) {
    // Fangs, upper and lower.
    parts.push({ skin: lump(onHead([s * 0.025, -0.056, 0.196]), [0.0068 * k, 0.026 * k, 0.0072 * k], BONE.head, [0.12, 0, 0], 2, 8, 8), tint: white });
    parts.push({ skin: lump(jawAt([s * 0.019, 0.0, 0.142]), [0.0055 * k, 0.018 * k, 0.0055 * k], BONE.jaw, [-0.1, 0, 0], 2, 8, 8), tint: white });
    // Eyes: a dark rim drawn to a corner by the nose, the amber, the pupil; and the tear line running down from it.
    const e: V3 = [s * EYE[0], EYE[1], EYE[2]], bone = BONE.eyes + (s > 0 ? 0 : 1), turn: V3 = [-0.12, s * 0.56, s * 0.2], m = turned(turn);
    const inEye = (p: V3): V3 => onHead(add(e, [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]]));
    parts.push({ skin: lump(inEye([0, 0, 0]), [0.0275 * k, 0.0178 * k, 0.012 * k], bone, turn, 2.3), tint: dark });
    parts.push({ skin: lump(inEye([0, -0.001, 0.0042]), [0.0205 * k, 0.0132 * k, 0.0102 * k], bone, turn, 2.2), tint: amber });
    parts.push({ skin: lump(inEye([-s * 0.001, 0, 0.0115]), [0.0068 * k, 0.0088 * k, 0.0042 * k], bone, turn, 2, 8, 12), tint: dark });
    // The upper lid: a heavy fold, low by the nose. It takes the stare from round to level.
    const lid = inEye([-s * 0.001, 0.0125, 0.003]);
    parts.push({ skin: lump(lid, [0.0305 * k, 0.0082 * k, 0.0142 * k], BONE.head, [turn[0] + 0.2, turn[1], turn[2] + s * 0.12], 2.2), tint: mix(back, dark, 0.12) });
    const n4 = new Float64Array(4), skinned = (p: V3): V3 => {
      let q = p;
      for (let i = 0; i < 4; i++) {
        const d = skull.facing(q[0], q[1], q[2], n4);
        q = add(q, [n4[0], n4[1], n4[2]], -d);
      }
      return q;
    };
    const tear = (u: number) => skinned(mix([s * 0.027, 0.019, 0.13], [s * 0.036, -0.018, 0.158], u));
    parts.push({ skin: inHead(tube(8, 6, (u, b) => add(tear(u), [Math.cos(b), Math.sin(b), 0], 0.0062 * Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.6)) + 1e-5), () => [[BONE.head, 1]])), tint: dark });
    // Ears: small, round, set low and wide, the mane up to their edges.
    const ear: V3 = [s * EAR[0], EAR[1], EAR[2]], eb = BONE.ears + (s > 0 ? 0 : 1);
    parts.push({ skin: lump(onHead(add(ear, [s * 0.01, 0.016, 0])), [0.027 * k, 0.029 * k, 0.012 * k], eb, [-0.1, s * 0.5, -s * 0.5], 2.4), tint: back });
    parts.push({ skin: lump(onHead(add(ear, [s * 0.012, 0.015, 0.0085])), [0.017 * k, 0.018 * k, 0.006 * k], eb, [-0.1, s * 0.5, -s * 0.5], 2.2), tint: mix(back, dark, 0.4) });
  }
  // The satchel, hung from the strap on the left flank: Columbia blue, a cream flap.
  const hang = add(onTrunk(trunk, -0.12), [0.012, 0.012, -0.045]);
  const bag = (at: V3, r: V3, tint: Tint) => parts.push({ skin: lump(add(hang, at), r, BONE.satchel, [0, 0, 0], 5, 12, 20), tint });
  bag([0.026, -0.072, 0], [0.027, 0.06, 0.08], blue);
  bag([0.051, -0.038, 0], [0.007, 0.027, 0.078], c.paper);
  bag([0.057, -0.058, 0], [0.004, 0.011, 0.015], mustard);
  yield;

  // Hair: warm and light round the face, deeper to the shoulders, every lock paler toward its tip.
  const gold = mix(c.mane, c.coat, 0.45), deep = mix(c.mane, dark, 0.5), hue = (t: number) => (t < 0.5 ? mix(gold, c.mane, t * 2) : mix(c.mane, deep, t * 2 - 1));
  const hair: Part[] = [{ skin: sculpt(MASS, { melt: 0.03, hold: 0.04 }).mesh(0.2, [0.28, 0.82], [0.04, 0.58], 0.02), tint: mix(deep, c.mane, 0.35) }];
  for (let ring = 0; ring < MANE_RINGS; ring++)
    for (let i = 0; i < RINGS[ring].n; i++)
      for (const { skin, tone } of lock(ring, i)) {
        const base = hue(tone), start: V3 = [skin.position[0], skin.position[1], skin.position[2]], reach = RINGS[ring].len[1];
        hair.push({ skin, tint: (p) => mix(mix(base, deep, 0.35), mix(base, c.coat, 0.22), smoothstep(0.1, 1, Math.hypot(...add(p, start, -1)) / reach)) });
      }
  // The tuft: three short curved strands at the tail's tip.
  for (const s of [-1, 0, 1]) {
    const len = s ? 0.115 : 0.145, z0 = tail0[2] - TAIL_LINK * TAIL_LINKS + 0.035;
    hair.push({
      skin: tube(10, 8, (u, b) => {
        const w = 0.0195 * Math.pow(Math.min(1, u / 0.3), 0.7) * Math.pow(1 - Math.pow(u, 2.2), 0.8);
        return [s * 0.011 * (1 + 0.6 * u * u) + w * Math.cos(b), tail0[1] + 0.018 * Math.sin(u * 4 + s) * u + w * Math.sin(b), z0 - len * u];
      }, () => [[BONE.tail + TAIL_LINKS - 1, 1]]),
      tint: mix(deep, c.mane, 0.3 + 0.2 * s),
    });
  }
  return { coat: join(parts), hair: join(hair), satchel: hang };
}
