/**
 * Life on Morningside: the people, pigeons, squirrels and traffic of the
 * hero world, drawn the way the props are: a few clean rounded primitives in
 * the toon material, outlined by the ink pass.
 *
 * All of them are instances of four shapes (sphere, capsule, box, cylinder),
 * so the whole cast is four draws (×3 with the ink and shadow passes). Every
 * body is a little rig (root → hips → knees, shoulders, head); each frame
 * walks the rigs in a fixed order and writes one matrix per part. The order
 * never depends on state, so the first pass (with nothing to write to)
 * counts the parts and fixes their colours. How anything moves lives in
 * life-motion.ts; this file only poses and places.
 */
import { withRim } from './rim';
import { withNearFade } from './fade';
import type * as THREE_NS from 'three';
import { INK_LAYER } from './ink';
import { PLAN, buildWorld, isBlocked } from './layout';
import {
  FLOCKS,
  LAWNS,
  LOW_FLIGHT,
  PIGEON_FLY,
  SITTERS,
  STANDERS,
  TAU,
  TRAFFIC,
  WALKERS,
  approach,
  createPigeon,
  createSquirrel,
  follow,
  gait,
  idle,
  laneObstacle,
  legIK,
  newPose,
  peck,
  pigeonHeight,
  rng,
  roadKeepOuts,
  sidestep,
  squirrelHop,
  stairTop,
  stepPigeon,
  stepSquirrel,
  stepTraffic,
  streetFrame,
  streetOf,
  strideLength,
  stroll,
  trackPoint,
  wrapDelta,
  type Car,
  type Idle,
  type Lawn,
  type Mover,
  type Pigeon,
  type Pose,
  type Squirrel,
  type Stroll,
  type Track,
  type TrackPoint,
  type Vehicle,
} from './life-motion';
import { R, onLoop, propFrame } from './world';

type Three = typeof THREE_NS;
type M4 = THREE_NS.Matrix4;
type Color = THREE_NS.Color;

/* ── Palette: the scene's muted warm stone, Columbia blue, cream, navy, terracotta, sage ── */

const SKIN = ['#f3d6c1', '#e6b994', '#c8916c', '#a46c4b', '#7a4e36', '#efc9ab'];
const HAIR = ['#2a2320', '#4b3427', '#7b5335', '#b98d5b', '#d6c09a', '#1d1a19', '#8e8c86', '#5c3a2b'];
const TOPS = ['#34445e', '#8fc0e0', '#b8674f', '#9aae8c', '#e9dfc8', '#c9a24e', '#6d8296', '#7d3f45', '#d8ccb4', '#4a4f55', '#a9654f', '#7a8a6a'];
const BOTTOMS = ['#2f3a4c', '#4a4f55', '#5b7391', '#c9b79c', '#3a3532', '#6e5b45'];
const SHOES = ['#f1e9d6', '#3a3836', '#6e5b45', '#8a3f35', '#f1e9d6'];
const BAGS = ['#6e5b45', '#34445e', '#b8674f', '#7a8a6a', '#e9dfc8', '#8fc0e0', '#c9a24e'];
const BOOKS = ['#b8674f', '#34445e', '#9aae8c', '#c9a24e', '#7d3f45'];
const CARS = ['#d0a54c', '#3a4a63', '#b5694f', '#8fa58a', '#6d8296'];
const MISC = {
  cup: '#efe6d2',
  sleeve: '#9c6b4a',
  pigeon: '#8d979c',
  pigeonHead: '#69757d',
  pigeonWing: '#a1aaae',
  pigeonTail: '#5f6970',
  squirrel: '#8b6f58',
  squirrelTail: '#a2866d',
  dog: '#c49a6c',
  dogEar: '#8e6a48',
  dogSnout: '#efe3cc',
  lead: '#b5563f',
  glass: '#5c707c',
  wheel: '#2e3336',
  light: '#f3ead2',
  brake: '#b5483c',
  bus: '#ece3cf',
  busStripe: '#8fc0e0',
  busRoof: '#c4c7c2',
  taxiSign: '#f1e9d6',
};

/** A person's look: height, build and clothes. acc: 0 none, 1 backpack, 2 tote, 3 books, 4 coffee. */
type Look = {
  h: number;
  build: number;
  skin: Color;
  hair: Color;
  style: number; // 0 short, 1 long, 2 bun, 3 beanie
  hat: Color;
  top: Color;
  legs: Color;
  shins: Color;
  skirt: Color | null;
  shoes: Color;
  acc: number;
  accColor: Color;
};

const SPHERE = 0, CAPSULE = 1, BOX = 2, CYLINDER = 3;

export function createLife(THREE: Three, ramp: THREE_NS.Texture, opts: { small: boolean }) {
  const small = opts.small;
  const keep = <T extends { small?: boolean }>(list: readonly T[]) => (small ? list.filter((x) => x.small) : list.slice());
  const colors = new Map<string, Color>();
  const col = (hex: string) => {
    let c = colors.get(hex);
    if (!c) colors.set(hex, (c = new THREE.Color(hex)));
    return c;
  };
  const pick = <T,>(list: readonly T[], r: () => number) => list[Math.floor(r() * list.length) % list.length];

  /* ── Instancing: four shapes, one matrix per part, written in a fixed order ── */

  const tints: Color[][] = [[], [], [], []];
  const cursor = [0, 0, 0, 0];
  let meshes: THREE_NS.InstancedMesh[] | null = null;
  const tq = new THREE.Quaternion(), te = new THREE.Euler(), tp = new THREE.Vector3(), ts = new THREE.Vector3(), tl = new THREE.Matrix4(), tm = new THREE.Matrix4();

  function emit(shape: number, color: Color, m: M4) {
    if (meshes) meshes[shape].setMatrixAt(cursor[shape]++, m);
    else tints[shape].push(color);
  }
  /** out = parent · T(x, y, z) · R(rx, ry, rz): a joint. */
  function joint(parent: M4, x: number, y: number, z: number, rx: number, ry: number, rz: number, out: M4) {
    te.set(rx, ry, rz);
    tq.setFromEuler(te);
    tp.set(x, y, z);
    ts.set(1, 1, 1);
    tl.compose(tp, tq, ts);
    return out.multiplyMatrices(parent, tl);
  }
  /** One part: a unit shape at (x, y, z) in the parent, turned, sized (sx, sy, sz) metres (a capsule's sy is its full length). */
  function part(shape: number, color: Color, parent: M4, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) {
    te.set(rx, ry, rz);
    tq.setFromEuler(te);
    tp.set(x, y, z);
    ts.set(sx, shape === CAPSULE ? sy / 4 : sy, sz);
    tl.compose(tp, tq, ts);
    emit(shape, color, tm.multiplyMatrices(parent, tl));
  }

  /** The root of something standing at (s, o) facing `heading`, `h` metres up: x its left, y up, z forward. */
  const fr = new Float64Array(9);
  const vU = new THREE.Vector3(), vF = new THREE.Vector3(), vX = new THREE.Vector3();
  function rootAt(s: number, o: number, heading: number, h: number, out: M4) {
    streetFrame(s, o, heading, fr);
    vU.set(fr[0], fr[1], fr[2]);
    vF.set(fr[3], fr[4], fr[5]);
    vX.set(fr[6], fr[7], fr[8]);
    return out.makeBasis(vX, vU, vF).setPosition(fr[0] * (R + h), fr[1] * (R + h), fr[2] * (R + h));
  }

  /* ── People ─────────────────────────────────────────────────────── */

  const lookRand = rng(1907);
  function makeLook(i: number, acc: number): Look {
    const r = lookRand;
    const h = 1.6 + r() * 0.25;
    const skirt = r() < 0.22;
    const shorts = !skirt && r() < 0.12;
    const legs = col(pick(BOTTOMS, r));
    const skin = col(pick(SKIN, r));
    const style = Math.floor(r() * 4) % 4;
    return {
      h,
      build: 0.92 + r() * 0.18,
      skin,
      hair: col(pick(HAIR, r)),
      style,
      hat: col(pick(['#34445e', '#b8674f', '#8fc0e0', '#c9a24e', '#9aae8c'], r)),
      top: col(TOPS[(i * 5 + Math.floor(r() * 3)) % TOPS.length]),
      legs: skirt ? col(pick(['#3a3532', '#4a4f55', '#34445e'], r)) : legs,
      shins: shorts ? skin : skirt ? col(pick(['#3a3532', '#4a4f55', '#34445e'], r)) : legs,
      skirt: skirt ? col(pick(['#b8674f', '#34445e', '#7a8a6a', '#c9b79c', '#7d3f45'], r)) : null,
      shoes: col(pick(SHOES, r)),
      acc,
      accColor: col(acc === 3 ? pick(BOOKS, r) : acc === 4 ? MISC.cup : pick(BAGS, r)),
    };
  }

  /** Per-frame body controls, beyond the walk cycle. */
  type Body = { lean: number; headPitch: number; headYaw: number; armIn: number; sitBook: boolean; leadSide: number };
  const body: Body = { lean: 0, headPitch: 0, headYaw: 0, armIn: 0, sitBook: false, leadSide: 0 };
  const J = { hip: new THREE.Matrix4(), knee: new THREE.Matrix4(), b: new THREE.Matrix4(), head: new THREE.Matrix4(), sh: new THREE.Matrix4() };
  const hand = new THREE.Vector3();

  /**
   * One person from their root (feet on the ground at y = 0, facing +z):
   * legs from the hips, then the body (lean, sway) carrying torso, arms,
   * head and whatever they carry. Writes the lead hand into `hand`.
   */
  function person(L: Look, root: M4, p: Pose, b: Body) {
    const H = L.h, k = L.build;
    const hipY = 0.5 * H, thigh = 0.245 * H, shin = 0.225 * H, shY = 0.805 * H, arm = 0.31 * H, headD = 0.15 * H;
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1; // +x is the left
      const hip = side > 0 ? p.hipL : p.hipR, knee = side > 0 ? p.kneeL : p.kneeR;
      joint(root, side * 0.056 * H, hipY + p.bob, 0, -hip, 0, 0, J.hip);
      part(CAPSULE, L.legs, J.hip, 0, -thigh / 2, 0, 0.08 * H, thigh + 0.05, 0.086 * H);
      joint(J.hip, 0, -thigh, 0, knee, 0, 0, J.knee);
      part(CAPSULE, L.shins, J.knee, 0, -shin / 2, 0, 0.066 * H, shin + 0.04, 0.07 * H);
      part(SPHERE, L.shoes, J.knee, 0, -shin - 0.012 * H, 0.024 * H, 0.068 * H, 0.05 * H, 0.15 * H, hip - knee);
    }
    joint(root, 0, hipY + p.bob, 0, b.lean, 0, p.sway, J.b);
    part(SPHERE, L.legs, J.b, 0, 0, 0, 0.2 * H * k, 0.11 * H, 0.13 * H);
    part(CAPSULE, L.top, J.b, 0, (shY - hipY) / 2 + 0.012 * H, 0, 0.215 * H * k, shY - hipY + 0.075 * H, 0.13 * H);
    if (L.skirt) part(CAPSULE, L.skirt, J.b, 0, -0.045 * H, 0.004 * H, 0.235 * H * k, 0.2 * H, 0.165 * H);

    // Head and hair.
    joint(J.b, 0, shY - hipY + 0.028 * H, 0, b.headPitch, b.headYaw, 0, J.head);
    const yc = headD / 2 + 0.006 * H;
    part(SPHERE, L.skin, J.head, 0, yc, 0.004 * H, headD * 0.92, headD, headD * 0.95);
    if (L.style === 3) {
      part(SPHERE, L.hat, J.head, 0, yc + 0.03 * H, -0.004 * H, headD * 1.06, headD * 0.74, headD * 1.06);
    } else {
      part(SPHERE, L.hair, J.head, 0, yc + 0.018 * H, -0.012 * H, headD * 1.02, headD * 0.84, headD * 1.03);
      if (L.style === 1) part(CAPSULE, L.hair, J.head, 0, yc - 0.045 * H, -0.03 * H, headD * 0.96, headD * 1.15, headD * 0.55);
      if (L.style === 2) part(SPHERE, L.hair, J.head, 0, yc + 0.07 * H, -0.055 * H, 0.068 * H, 0.068 * H, 0.068 * H);
    }

    // Arms: what they carry decides which one swings.
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      let swing = side > 0 ? p.armL : p.armR, inward = b.armIn;
      if (b.sitBook) {
        swing = 0.85;
      } else if (side === b.leadSide) {
        swing = 0.32; // holding the lead
        inward = 0.05;
      } else if (side < 0 && L.acc === 4) {
        swing = 0.75; // coffee
        inward = 0.15;
      } else if (side < 0 && L.acc === 2) {
        swing = 0.04; // a tote on the shoulder
        inward = -0.06;
      } else if (side > 0 && L.acc === 3) {
        swing = 0.45; // books against the chest
        inward = 0.55;
      }
      joint(J.b, side * (0.112 * H * k + 0.012), shY - hipY - 0.012 * H, 0, -swing, 0, side * (0.07 - inward), J.sh);
      part(CAPSULE, L.top, J.sh, 0, -arm / 2, 0, 0.058 * H, arm, 0.062 * H);
      part(SPHERE, L.skin, J.sh, 0, -arm - 0.01 * H, 0, 0.05 * H, 0.056 * H, 0.05 * H);
      if (side < 0 && L.acc === 4) {
        part(CYLINDER, L.accColor, J.sh, 0, -arm - 0.035 * H, 0.016 * H, 0.046 * H, 0.074 * H, 0.046 * H, swing);
        part(CYLINDER, col(MISC.sleeve), J.sh, 0, -arm - 0.035 * H, 0.016 * H, 0.049 * H, 0.028 * H, 0.049 * H, swing);
      }
      if (side === b.leadSide) hand.set(0, -arm - 0.01 * H, 0).applyMatrix4(J.sh);
    }

    if (L.acc === 1) part(CAPSULE, L.accColor, J.b, 0, shY - hipY - 0.14 * H, -0.11 * H, 0.19 * H * k, 0.25 * H, 0.1 * H);
    if (L.acc === 2) part(BOX, L.accColor, J.b, -0.145 * H * k, 0.025 * H, 0.01 * H, 0.035 * H, 0.2 * H, 0.18 * H, 0, 0, 0.06);
    if (L.acc === 3) part(BOX, L.accColor, J.b, 0.045 * H, 0.17 * H, 0.085 * H, 0.12 * H, 0.16 * H, 0.035 * H, 0.1, -0.3, 0);
    if (b.sitBook) part(BOX, L.accColor, J.b, 0, 0.115 * H, 0.2 * H, 0.15 * H, 0.016 * H, 0.105 * H, -0.95, 0, 0);
  }

  // Walkers (one may have a dog), standers, students on the steps.
  const walkers = keep(WALKERS).map((w, i) => ({ ...w, look: makeLook(i, w.dog ? 0 : [1, 0, 2, 4, 1, 3, 0, 1, 2, 0, 4, 1, 0, 2][i % 14]), shift: 0 }));
  const standers = keep(STANDERS).map((s, i) => ({ ...s, look: makeLook(20 + i, [4, 0, 1, 0, 0, 2][i % 6]) }));
  const sitters = keep(SITTERS).map((s, i) => ({ ...s, look: { ...makeLook(40 + i, 0), accColor: col(BOOKS[i % BOOKS.length]) }, root: new THREE.Matrix4(), hip: 0, knee: 0 }));

  // The students sit in Low Library's own (rigid, sunk) frame, so they stay on the treads it draws.
  const placed = buildWorld();
  const lowPl = PLAN.find((p) => p.prop === 'lowLibrary');
  let low: (typeof placed)[number]['frame'] | null = null;
  if (lowPl) {
    const guess = propFrame(lowPl).origin;
    let best = 6;
    for (const { frame } of placed) {
      if (frame.bent || frame.scale !== lowPl.scale) continue;
      const d = Math.hypot(frame.origin[0] - guess[0], frame.origin[1] - guess[1], frame.origin[2] - guess[2]);
      if (d < best) {
        best = d;
        low = frame;
      }
    }
  }
  const ik = { hip: 0, knee: 0 };
  const sitAt = (frame: NonNullable<typeof low>) => {
    const kL = frame.scale ?? 1;
    const ox = new THREE.Vector3(...frame.x), oy = new THREE.Vector3(...frame.y), oz = new THREE.Vector3(...frame.z);
    const o = new THREE.Vector3(...frame.origin);
    for (const st of sitters) {
      const H = st.look.h;
      const zSeat = (LOW_FLIGHT.z0 + (st.step + 0.32) * LOW_FLIGHT.run) * kL;
      const top = (st.step + 1) * LOW_FLIGHT.rise * kL;
      const f = 0.3 * H; // feet this far ahead, toward the road
      const footTop = stairTop((zSeat - f) / kL, LOW_FLIGHT) * kL;
      legIK(0.245 * H, 0.225 * H, f, top + 0.04 * H - (footTop + 0.036 * H), ik);
      st.hip = ik.hip;
      st.knee = ik.knee;
      // Facing the road: x = −Low's x, z = −Low's z, up its up.
      const pos = o.clone().addScaledVector(ox, st.x * kL).addScaledVector(oz, zSeat).addScaledVector(oy, top + 0.04 * H - 0.5 * H);
      st.root.makeBasis(ox.clone().negate(), oy, oz.clone().negate()).setPosition(pos);
    }
  };
  if (low) sitAt(low);
  else sitters.length = 0;

  // A dog on a lead.
  const dogWalker = walkers.find((w) => w.dog);
  const dog: Mover & { k: number } = { s: 0, o: 0, heading: 0, distance: 0, k: 0 };
  const collar = new THREE.Vector3(), leadMid = new THREE.Vector3(), leadDir = new THREE.Vector3(), leadQ = new THREE.Quaternion(), leadS = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);

  /* ── Pigeons, squirrels ─────────────────────────────────────────── */

  const sim = rng(4242);
  const pigeons: (Pigeon & { seed: number })[] = [];
  for (const f of FLOCKS)
    for (let i = 0; i < (small ? f.nSmall : f.n); i++)
      pigeons.push({ ...createPigeon(f.s + (sim() - 0.5) * 2 * f.spreadS, f.o + (sim() - 0.5) * 2 * f.spreadO, f.oMin, f.oMax, sim), seed: sim() * 10 });

  /** A lawn's free ground, sampled once on a 0.75 m grid (isBlocked: trunks, walls, plinths). */
  function freeOn(l: Lawn) {
    const step = 0.75, nS = Math.ceil((l.s1 - l.s0) / step) + 1, nO = Math.ceil((l.o1 - l.o0) / step) + 1;
    const grid = new Uint8Array(nS * nO);
    for (let i = 0; i < nS; i++) for (let j = 0; j < nO; j++) grid[i * nO + j] = isBlocked(onLoop(l.s0 + i * step, l.o0 + j * step).dir) ? 0 : 1;
    return (s: number, o: number) => {
      const i = Math.round((s - l.s0) / step), j = Math.round((o - l.o0) / step);
      return i >= 0 && j >= 0 && i < nS && j < nO && grid[i * nO + j] === 1;
    };
  }
  const squirrels: { q: Squirrel; free: (s: number, o: number) => boolean; up: number }[] = keep(LAWNS).map((l) => {
    const free = freeOn(l);
    const q = createSquirrel(l, sim);
    for (let tries = 0; tries < 20 && !free(q.s, q.o); tries++) Object.assign(q, createSquirrel(l, sim));
    return { q, free, up: 1 };
  });

  /* ── Traffic ────────────────────────────────────────────────────── */

  const fleets = TRAFFIC.map(({ track, cars }) => {
    const t: Track = { ...track, keep: roadKeepOuts(placed, track), half: 1.5 };
    const list = keep(cars);
    const len = 2 * (t.b - t.a) + TAU * t.lane;
    const sims: Car[] = list.map((c, i) => ({ u: (len * (i + 0.15)) / list.length, v: c.cruise * 0.6, cruise: c.cruise, length: c.length, distance: 0 }));
    return { t, specs: list, sims };
  });
  const tp0: TrackPoint = { s: 0, o: 0, heading: 0 };

  /** A vehicle from its root (ground under its centre, facing +z). */
  function vehicle(v: Vehicle, root: M4) {
    const glass = col(MISC.glass), wheel = col(MISC.wheel), light = col(MISC.light), brake = col(MISC.brake);
    if (v.kind === 'bus') {
      const L = v.length, W = 2.45;
      part(BOX, col(MISC.bus), root, 0, 1.6, 0, W, 2.5, L);
      part(BOX, glass, root, 0, 2.0, -0.35, W + 0.04, 0.8, L - 1.9);
      part(BOX, glass, root, 0, 1.95, 0, W - 0.34, 0.9, L + 0.04);
      part(BOX, col(MISC.busStripe), root, 0, 1.3, 0, W + 0.03, 0.2, L + 0.02);
      part(BOX, col(MISC.busRoof), root, 0, 2.9, -0.2, W - 0.3, 0.16, L - 1.2);
      part(BOX, col(MISC.light), root, 0, 2.62, L / 2 + 0.01, 1.2, 0.2, 0.04);
      for (let i = 0; i < 4; i++) part(CYLINDER, wheel, root, (i & 1 ? 1 : -1) * (W / 2 - 0.16), 0.46, (i & 2 ? 1 : -1) * L * 0.3, 0.92, 0.3, 0.92, 0, 0, Math.PI / 2);
      for (let i = 0; i < 2; i++) part(BOX, light, root, (i ? 1 : -1) * 0.85, 0.75, L / 2 + 0.01, 0.34, 0.16, 0.05);
      for (let i = 0; i < 2; i++) part(BOX, brake, root, (i ? 1 : -1) * 0.95, 0.8, -L / 2 - 0.01, 0.26, 0.2, 0.05);
      return;
    }
    const L = v.length, W = 1.76, paint = col(CARS[v.kind === 'taxi' ? 0 : v.color]);
    part(BOX, paint, root, 0, 0.6, 0, W, 0.62, L);
    part(BOX, paint, root, 0, 1.18, -0.12, W - 0.16, 0.56, L * 0.5);
    part(BOX, glass, root, 0, 1.13, -0.12, W - 0.12, 0.34, L * 0.44);
    part(BOX, glass, root, 0, 1.13, -0.12, W - 0.32, 0.34, L * 0.5 + 0.05);
    if (v.kind === 'taxi') part(BOX, col(MISC.taxiSign), root, 0, 1.54, -0.2, 0.62, 0.17, 0.26);
    for (let i = 0; i < 4; i++) part(CYLINDER, wheel, root, (i & 1 ? 1 : -1) * (W / 2 - 0.1), 0.32, (i & 2 ? 1 : -1) * L * 0.31, 0.64, 0.24, 0.64, 0, 0, Math.PI / 2);
    for (let i = 0; i < 2; i++) part(BOX, light, root, (i ? 1 : -1) * 0.56, 0.74, L / 2 + 0.005, 0.34, 0.13, 0.05);
    for (let i = 0; i < 2; i++) part(BOX, brake, root, (i ? 1 : -1) * 0.6, 0.76, -L / 2 - 0.005, 0.3, 0.12, 0.05);
  }

  /* ── The frame ──────────────────────────────────────────────────── */

  const lion = { s: 0, o: 0 };
  const st: Stroll = { s: 0, o: 0, heading: 0, distance: 0, k: 0 };
  const pose = newPose();
  const still = newPose();
  const mood: Idle = { sway: 0, nod: 0, talk: 0, glance: 0 };
  const root = new THREE.Matrix4(), aux = new THREE.Matrix4();
  const pigeonColor = { body: col(MISC.pigeon), head: col(MISC.pigeonHead), wing: col(MISC.pigeonWing), tail: col(MISC.pigeonTail) };
  const squirrelColor = { fur: col(MISC.squirrel), tail: col(MISC.squirrelTail) };
  const dogColor = { coat: col(MISC.dog), ear: col(MISC.dogEar), snout: col(MISC.dogSnout), lead: col(MISC.lead) };

  function draw(time: number, dt: number) {
    cursor[0] = cursor[1] = cursor[2] = cursor[3] = 0;

    // Walkers.
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      stroll(w.route, time, st);
      w.shift = approach(w.shift, sidestep(wrapDelta(lion.s - st.s), lion.o - (st.o + w.shift)), 4, dt);
      const o = Math.min(w.hi, Math.max(w.lo, st.o + w.shift));
      gait((st.distance / strideLength(w.look.h)) * TAU, st.k, pose);
      body.lean = 0.05 * st.k;
      body.headPitch = 0.04;
      body.headYaw = 0;
      body.armIn = 0;
      body.sitBook = false;
      body.leadSide = w.dog ? (Math.cos(st.heading) > 0 ? 1 : -1) : 0;
      rootAt(st.s, o, st.heading, 0, root);
      person(w.look, root, pose, body);
      if (w === dogWalker) {
        // The dog trots a little ahead on the outside, sniffing about when its person stops.
        const ahead = 1.15 + (1 - st.k) * 0.4 * Math.sin(time * 0.6);
        const speed = follow(dog, st.s + Math.cos(st.heading) * ahead, o - 0.75 + 0.15 * Math.sin(time * 0.9), dt, 2.6, 2.6);
        dog.k = approach(dog.k, Math.min(1, speed / 0.7), 6, dt);
        drawDog(time);
        collar.set(0, 0.42, 0.24).applyMatrix4(aux);
        leadDir.subVectors(collar, hand);
        const len = leadDir.length() || 1e-3;
        leadMid.addVectors(collar, hand).multiplyScalar(0.5);
        leadQ.setFromUnitVectors(Y, leadDir.multiplyScalar(1 / len));
        leadS.set(0.018, len, 0.018);
        emit(CYLINDER, dogColor.lead, tm.compose(leadMid, leadQ, leadS));
      }
    }

    // Standing about, talking.
    for (let i = 0; i < standers.length; i++) {
      const s = standers[i];
      idle(time, s.seed, mood);
      still.hipL = 0.03 * Math.sin(time * 0.5 + s.seed);
      still.hipR = -still.hipL;
      still.kneeL = still.kneeR = 0.04;
      still.armL = 0.06 + 0.04 * Math.sin(time * 0.8 + s.seed);
      still.armR = 0.1 + 0.55 * mood.talk * (0.55 + 0.45 * Math.sin(time * 2.4 + s.seed));
      still.bob = 0;
      still.sway = mood.sway;
      body.lean = 0.02;
      body.headPitch = mood.nod - 0.05 * mood.talk;
      body.headYaw = 0.12 * Math.sin(time * 0.37 + s.seed * 2);
      body.armIn = 0.12 * mood.talk;
      body.sitBook = false;
      body.leadSide = 0;
      rootAt(s.s, s.o, s.heading, 0, root);
      person(s.look, root, still, body);
    }

    // Reading on the steps.
    for (let i = 0; i < sitters.length; i++) {
      const s = sitters[i];
      idle(time, s.seed, mood);
      still.hipL = s.hip + 0.03 * Math.sin(time * 0.4 + s.seed);
      still.hipR = s.hip - 0.03 * Math.sin(time * 0.4 + s.seed);
      still.kneeL = s.knee;
      still.kneeR = s.knee;
      still.armL = still.armR = 0.85;
      still.bob = 0;
      still.sway = mood.sway * 0.4;
      body.lean = 0.24 - 0.12 * mood.glance;
      body.headPitch = 0.45 - 0.5 * mood.glance + mood.nod * 0.5;
      body.headYaw = mood.glance * 0.35 * Math.sin(s.seed * 3);
      body.armIn = 0.36;
      body.sitBook = true;
      body.leadSide = 0;
      person(s.look, s.root, still, body);
    }

    // Pigeons.
    for (let i = 0; i < pigeons.length; i++) {
      const p = pigeons[i];
      const flying = p.mode === PIGEON_FLY;
      rootAt(p.s, p.o, p.heading, pigeonHeight(p), root);
      const dip = flying ? 0 : peck(time, p.seed);
      const flap = flying ? 0.25 + 0.95 * Math.sin(time * 32 + p.seed) : 0.04;
      part(SPHERE, pigeonColor.body, root, 0, 0.06, 0, 0.15, 0.15, 0.27, flying ? 0 : -0.22);
      part(SPHERE, pigeonColor.head, root, 0, 0.2 - dip * 0.12, 0.11 + dip * 0.06, 0.095, 0.095, 0.105);
      part(BOX, pigeonColor.tail, root, 0, 0.12, -0.16, 0.09, 0.022, 0.13, -0.35);
      for (let k = 0; k < 2; k++) {
        const side = k ? 1 : -1;
        joint(root, side * 0.055, 0.16, 0, 0, 0, side * flap, aux);
        part(SPHERE, pigeonColor.wing, aux, side * (flying ? 0.12 : 0.012), 0, -0.01, flying ? 0.24 : 0.05, 0.03, flying ? 0.13 : 0.2);
      }
    }

    // Squirrels.
    for (let i = 0; i < squirrels.length; i++) {
      const sq = squirrels[i], q = sq.q;
      sq.up = approach(sq.up, q.dashing ? 0 : 1, 10, dt);
      const up = sq.up;
      rootAt(q.s, q.o, q.heading, squirrelHop(q), root);
      part(SPHERE, squirrelColor.fur, root, 0, 0.0 + up * 0.04, 0, 0.12, 0.13, 0.23, -up * 1.0);
      part(SPHERE, squirrelColor.fur, root, 0, 0.09 + up * 0.14, 0.12 - up * 0.07, 0.095, 0.09, 0.11);
      joint(root, 0, 0.08, -0.1, -(0.7 + up * 0.5), 0, 0.15 * Math.sin(time * 5 + i), aux);
      part(CAPSULE, squirrelColor.tail, aux, 0, 0.09, 0, 0.075, 0.2, 0.09);
      joint(aux, 0, 0.17, 0, 0.3 + up * 0.9 + 0.15 * up * Math.sin(time * 6 + i * 2), 0, 0, root);
      part(CAPSULE, squirrelColor.tail, root, 0, 0.07, 0, 0.09, 0.17, 0.1);
    }

    // Traffic.
    for (let f = 0; f < fleets.length; f++) {
      const { t, specs, sims } = fleets[f];
      for (let i = 0; i < sims.length; i++) {
        trackPoint(t, sims[i].u, tp0);
        rootAt(tp0.s, tp0.o, tp0.heading, 0.004 * Math.sin(sims[i].distance * 2.1 + i), root);
        vehicle(specs[i], root);
      }
    }

    if (meshes) for (let i = 0; i < meshes.length; i++) meshes[i].instanceMatrix.needsUpdate = true;
  }

  /** The dog, from its own state; leaves its root in `aux` for the lead. */
  function drawDog(time: number) {
    const ph = (dog.distance / 0.62) * TAU, k = dog.k;
    rootAt(dog.s, dog.o, dog.heading, 0.012 * k * Math.abs(Math.cos(ph)), aux);
    part(CAPSULE, dogColor.coat, aux, 0, 0.33, 0, 0.2, 0.52, 0.22, Math.PI / 2);
    joint(aux, 0, 0.44, 0.27, -0.1 + 0.08 * Math.sin(time * 1.3), 0.25 * (1 - k) * Math.sin(time * 0.7), 0, J.head);
    part(SPHERE, dogColor.coat, J.head, 0, 0, 0, 0.17, 0.16, 0.17);
    part(SPHERE, dogColor.snout, J.head, 0, -0.025, 0.1, 0.09, 0.075, 0.12);
    for (let s = -1; s <= 1; s += 2) part(SPHERE, dogColor.ear, J.head, s * 0.065, 0.045, -0.02, 0.05, 0.09, 0.035, 0, 0, s * 0.35);
    for (let i = 0; i < 4; i++) {
      const sx = i & 1 ? 1 : -1, sz = i & 2 ? 1 : -1;
      const swing = 0.55 * k * Math.sin(ph + (sx * sz > 0 ? 0 : Math.PI));
      joint(aux, sx * 0.065, 0.27, sz * 0.17, -swing, 0, 0, J.hip);
      part(CAPSULE, dogColor.coat, J.hip, 0, -0.12, 0, 0.055, 0.27, 0.06);
    }
    joint(aux, 0, 0.38, -0.27, -0.9, 0, 0.45 * Math.sin(time * 9), J.knee);
    part(CAPSULE, dogColor.coat, J.knee, 0, 0.09, 0, 0.042, 0.2, 0.042);
  }

  /* ── Build: count once, then make the four instanced meshes ─────── */

  if (dogWalker) {
    stroll(dogWalker.route, 0, st);
    dog.s = st.s + Math.cos(st.heading) * 1.15;
    dog.o = st.o - 0.75;
    dog.heading = st.heading;
  }
  draw(0, 0);
  const group = new THREE.Group();
  group.name = 'life';
  const material = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: ramp });
  // People and traffic that pass between the camera and the lion dissolve rather than fill the frame.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = withRim(withNearFade(shader.fragmentShader), 0.3);
  };
  material.customProgramCacheKey = () => 'morningside-life';
  const segs = small ? 10 : 14;
  const geometries = [
    new THREE.SphereGeometry(0.5, segs + 2, Math.round(segs * 0.75)),
    new THREE.CapsuleGeometry(0.5, 3, 4, segs), // diameter 1, length 4: part() scales y by length / 4
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.CylinderGeometry(0.5, 0.5, 1, segs),
  ];
  meshes = geometries.map((g, shape) => {
    const mesh = new THREE.InstancedMesh(g, material, Math.max(1, tints[shape].length));
    mesh.count = tints[shape].length;
    tints[shape].forEach((c, i) => mesh.setColorAt(i, c));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false; // instances span the planet
    mesh.layers.enable(INK_LAYER);
    group.add(mesh);
    return mesh;
  });
  draw(0, 0);

  return {
    group,
    /** What was built, for the record: cast sizes, instances, and draws per pass. */
    info: {
      people: walkers.length + standers.length + sitters.length,
      walkers: walkers.length,
      standers: standers.length,
      sitters: sitters.length,
      dogs: dogWalker ? 1 : 0,
      pigeons: pigeons.length,
      squirrels: squirrels.length,
      vehicles: fleets.reduce((n, f) => n + f.sims.length, 0),
      instances: tints.reduce((n, t) => n + t.length, 0),
      meshes: meshes.length,
    },
    update(time: number, dt: number, lionDir: [number, number, number]) {
      streetOf(lionDir[0], lionDir[1], lionDir[2], lion);
      for (let i = 0; i < pigeons.length; i++) stepPigeon(pigeons[i], dt, lion.s, lion.o, sim);
      for (let i = 0; i < squirrels.length; i++) stepSquirrel(squirrels[i].q, dt, lion.s, lion.o, sim, squirrels[i].free);
      for (let f = 0; f < fleets.length; f++) {
        const fl = fleets[f];
        stepTraffic(fl.sims, fl.t, dt, laneObstacle(fl.t, lion.s, lion.o));
      }
      draw(time, dt);
    },
    dispose() {
      for (const m of meshes!) m.dispose();
      for (const g of geometries) g.dispose();
      material.dispose();
    },
  };
}
