/**
 * The soul of Morningside: the little stories that make the hero world feel
 * lived in, after Abeto's Messenger. A saxophonist busking by Low's steps
 * with a few people listening (one tosses a coin now and then); a picnic, a
 * reader and a frisbee game on South Lawn; cyclists on Broadway and
 * Morningside; a jogger on Riverside and a big dog that lunges at the
 * pigeons that keep landing ahead of it; leaves drifting from the plane
 * trees, steam from the stack on Broadway, flags rippling, banners swaying
 * on the lamp posts, birds hopping between lamp tops, cornices and trees;
 * and people glancing at the lion as it passes, a kid on the steps waving.
 *
 * Drawn the way life.ts draws its cast: a few unit shapes as instanced
 * meshes in the toon material, outlined by the ink pass, one matrix per part
 * written in a fixed order each frame (the first pass counts the parts and
 * fixes their colours). The people are person.ts's rig, each an authored
 * character over a seeded look. Everything is found in the built world (layout.ts
 * PLAN and buildWorld) rather than placed by coordinates, so it follows the
 * plan when the plan moves. How anything moves lives in soul-motion.ts.
 */
import { withRim } from './rim';
import { withNearFade } from './fade';
import type * as THREE_NS from 'three';
import { G } from './ground';
import { INK_LAYER } from './ink';
import { PLAN, buildWorld, isBlocked } from './layout';
import {
  LOW_FLIGHT,
  TAU,
  approach,
  follow,
  gait,
  idle,
  legIK,
  newPose,
  partBounds,
  rng,
  roadKeepOuts,
  sidestep,
  streetFrame,
  streetOf,
  strideLength,
  stroll,
  trackPoint,
  wrapDelta,
  type Idle,
  type Mover,
  type Route,
  type Stroll,
  type Track,
  type TrackPoint,
} from './life-motion';
import {
  BOX,
  CAPSULE,
  CYLINDER,
  SPHERE,
  TAPER,
  armTo,
  beat,
  createRig,
  gesture,
  holdArms,
  newAct,
  newBody,
  pickAppearance,
  rest,
  stance,
  taperGeometry,
  toChest,
  type Appearance,
  type PickOptions,
} from './person';
import { FLAG, steamStack } from './props/extra';
import { partMatrix, type PlacedPart } from './render';
import {
  BIRD_FLYING,
  FLUSH_GROUND,
  TOSS,
  TOSS_FLY,
  TOSS_HAND,
  arc,
  BANNER_TRIM,
  bannerAngles,
  bannerTrim,
  busk,
  chain,
  clampToLead,
  crankAngle,
  flagAngles,
  flushPoint,
  frisbee,
  glance,
  isBanner,
  isLantern,
  leafAt,
  leafLife,
  lungeCurve,
  newBird,
  newFlush,
  newFrisbee,
  nodBeat,
  pedalFoot,
  perchBird,
  pickPerch,
  puffAt,
  run,
  runStride,
  stepBird,
  stepFlush,
  toss,
  wave,
  wheelAngle,
  type Bird,
  type Busk,
  type Hop,
  type Leaf,
  type Puff,
  type Toss,
} from './soul-motion';
import { R, ZONES, groundAt, onLoop, propFrame, type Ground } from './world';

type Three = typeof THREE_NS;
type M4 = THREE_NS.Matrix4;
type Color = THREE_NS.Color;

/* ── Palette: the scene's muted stone, Columbia blue, cream, navy, terracotta, sage ── */

const C = {
  brass: '#c9a24e',
  brassDark: '#9c7a3c',
  case: '#3a3532',
  lining: '#7d3f45',
  coin: '#d6b45e',
  blanket: '#efe6d2',
  check: '#b8674f',
  basket: '#9c6b4a',
  thermos: '#34445e',
  apple: '#c9604f',
  book: '#34445e',
  page: '#f1e9d6',
  disc: '#d9714f',
  tyre: '#2e3336',
  rim: '#c4c7c2',
  iron: '#38423f',
  saddle: '#3a3532',
  bikes: ['#8fc0e0', '#b8674f'],
  dog: '#3a3532',
  dogChest: '#d8ccb4',
  dogEar: '#2a2320',
  lead: '#b5563f',
  pigeon: '#8d979c',
  pigeonHead: '#69757d',
  pigeonWing: '#a1aaae',
  pigeonTail: '#5f6970',
  leaves: ['#8fb08e', '#9aae8c', '#c9a24e', '#b98d5b', '#7a8a6a', '#a8b98a'],
  steam: ['#eef0ea', '#f1e9d6', '#e6ebe6'],
  columbia: '#8fc0e0',
  cream: '#f1e9d6',
};

const PUFF = 5;

export function createSoul(THREE: Three, ramp: THREE_NS.Texture, opts: { small: boolean }) {
  const small = opts.small;
  const colors = new Map<string, Color>();
  const col = (hex: string) => {
    let c = colors.get(hex);
    if (!c) colors.set(hex, (c = new THREE.Color(hex)));
    return c;
  };

  /* ── Instancing: six shapes, one matrix per part, written in a fixed order ── */

  const tints: Color[][] = [[], [], [], [], [], []];
  const cursor = [0, 0, 0, 0, 0, 0];
  let meshes: THREE_NS.InstancedMesh[] | null = null;
  const tq = new THREE.Quaternion(), te = new THREE.Euler(), tp = new THREE.Vector3(), ts = new THREE.Vector3(), tl = new THREE.Matrix4(), tm = new THREE.Matrix4();
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const anyColor = col('#ffffff');

  function emit(shape: number, color: Color, m: M4) {
    if (meshes) meshes[shape].setMatrixAt(cursor[shape]++, m);
    else tints[shape].push(color);
  }
  /** Keep a slot but draw nothing in it (its colour is fixed on the first pass, so pass the real one). */
  const hide = (shape: number, color = anyColor) => emit(shape, color, ZERO);
  /** out = parent · T(x, y, z) · R(rx, ry, rz): a joint. */
  function joint(parent: M4, x: number, y: number, z: number, rx: number, ry: number, rz: number, out: M4) {
    te.set(rx, ry, rz);
    tq.setFromEuler(te);
    tp.set(x, y, z);
    ts.set(1, 1, 1);
    tl.compose(tp, tq, ts);
    return out.multiplyMatrices(parent, tl);
  }
  /** One part: a unit shape centred at (x, y, z) in the parent, turned, sized (sx, sy, sz) metres (a capsule's sy is its full length). */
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

  /* ── People: person.ts's rig; each character authored over a seeded look ── */

  const rig = createRig(THREE, emit);
  const lookRand = rng(2718);
  /** A character: the spec wins over the seeded picks (which add the details nobody wrote down). */
  const look = (opts: PickOptions, spec: Partial<Appearance>) => rig.dress({ ...pickAppearance(lookRand, opts), ...spec });
  const body = newBody();
  const act = newAct();
  const J = { hip: new THREE.Matrix4(), knee: new THREE.Matrix4(), head: new THREE.Matrix4() };
  const NO_HANDS: PickOptions = { hands: false, back: false };

  /* ── Finding places in the built world ──────────────────────────── */

  const placed = buildWorld();
  const find = (prop: string) => PLAN.find((p) => p.prop === prop);
  const zone = (name: string) => ZONES.find((z) => z.name === name)!;
  const open = (s: number, o: number, r: number) => {
    for (let i = 0; i < 5; i++) {
      const a = (i * TAU) / 4;
      if (isBlocked(onLoop(s + (i ? r * Math.cos(a) : 0), o + (i ? r * Math.sin(a) : 0)).dir)) return false;
    }
    return true;
  };
  /** The nearest open ground (of kind `want`) to (s, o), clear for `r` metres round. */
  function spot(s: number, o: number, r: number, want?: Ground) {
    for (let ring = 0; ring <= 8; ring++) {
      const n = ring ? 8 : 1;
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n, ss = s + ring * 0.75 * Math.cos(a), oo = o + ring * 0.75 * Math.sin(a);
        if ((!want || groundAt(ss, oo) === want) && open(ss, oo, r)) return { s: ss, o: oo };
      }
    }
    return { s, o };
  }
  const headingTo = (s0: number, o0: number, s1: number, o1: number) => Math.atan2(o1 - o0, wrapDelta(s1 - s0));

  // Low Library's own (rigid, sunk) frame, so the kid stands on the treads it draws (as life.ts finds it).
  const lowPl = find('lowLibrary');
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
  const lowS = lowPl?.s ?? 0;
  const butlerS = find('butlerLibrary')?.s ?? lowS;

  /* ── The busker by Low's steps, on the paved crossing's edge ───── */

  const X = G.crossing;
  const busker = { s: lowS + X.half - 2.4, o: (X.from + X.to) / 2 + 0.8, heading: 0 };
  busker.heading = headingTo(busker.s, busker.o, lowS + 2, X.from + 0.5);
  const buskerLook = look(NO_HANDS, { h: 1.8, skin: '#7a4b33', hair: '#1d1a19', hairStyle: 'brim', beard: true, accent: '#3a3532', top: 'shirt', topColor: '#7a8a6a', rolled: true, bottom: 'trousers', bottomColor: '#2f3a4c', shoes: '#2e2c2b', scarf: false, headphones: false });
  // Listeners: one with a coffee, the coin tosser (hands free), one with a book under her arm.
  const crowdSpec: { along: number; across: number; turn: number; seed: number; opts: PickOptions; spec: Partial<Appearance> }[] = [
    { along: 2.4, across: -1.05, turn: 0.25, seed: 0.7, opts: {}, spec: { h: 1.66, skin: '#f6dcc8', hair: '#cdb383', hairStyle: 'long', beard: false, top: 'sweater', topColor: '#e9dfc8', bottom: 'jeans', bottomColor: '#5b7391', shoes: '#efe9dc', coffee: true, phone: false, book: false, umbrella: false } },
    { along: 2.0, across: 0.1, turn: 0, seed: 2.9, opts: { hands: false }, spec: { h: 1.78, skin: '#b8805b', hair: '#2a2320', hairStyle: 'crop', top: 'coat', topColor: '#34445e', inner: '#e9dfc8', bottom: 'trousers', bottomColor: '#c2ae8c', shoes: '#6b4a35' } },
    { along: 2.5, across: 1.15, turn: -0.3, seed: 4.6, opts: {}, spec: { h: 1.62, skin: '#e2b38e', hair: '#4b3427', hairStyle: 'bun', beard: false, top: 'sweater', topColor: '#b8674f', bottom: 'skirt', bottomColor: '#34445e', tights: '#3a3532', shoes: '#2e2c2b', book: true, coffee: false, phone: false, umbrella: false } },
  ];
  const crowd = (small ? crowdSpec.slice(0, 2) : crowdSpec).map((c) => {
    const s = busker.s + Math.cos(busker.heading) * c.along - Math.sin(busker.heading) * c.across;
    const o = busker.o + Math.sin(busker.heading) * c.along + Math.cos(busker.heading) * c.across;
    return { s, o, heading: headingTo(s, o, busker.s, busker.o) + c.turn * 0.3, seed: c.seed, look: look(c.opts, c.spec), yaw: 0 };
  });
  const tosser = crowd[1];

  /* ── South Lawn: a picnic, a reader, a frisbee game ─────────────── */

  const blanket = { ...spot(butlerS - 14, -19, 1.6, 'lawn'), heading: 0.4 };
  const picnic = [
    { x: -0.42, z: -0.3, yaw: 0.55, seed: 0.3, knees: true, look: look(NO_HANDS, { h: 1.7, skin: '#9a6545', hair: '#1d1a19', hairStyle: 'afro', beard: false, top: 'sweater', topColor: '#c9a24e', bottom: 'jeans', bottomColor: '#2f3a4c', shoes: '#efe9dc' }), yawNow: 0 },
    { x: 0.45, z: 0.32, yaw: 0.55 + Math.PI, seed: 0.3 + Math.PI, knees: false, look: look(NO_HANDS, { h: 1.82, skin: '#efc9ab', hair: '#6e4430', hairStyle: 'crop', top: 'shirt', topColor: '#6d8296', bottom: 'trousers', bottomColor: '#c2ae8c', shoes: '#2e2c2b' }), yawNow: 0 },
  ];
  const reader = { ...spot(butlerS + 13, -15.5, 1.3, 'lawn'), heading: -2.6, look: look(NO_HANDS, { h: 1.68, skin: '#f6dcc8', hair: '#cdb383', hairStyle: 'long', beard: false, top: 'sweater', topColor: '#9aae8c', bottom: 'trousers', bottomColor: '#3a3d40', shoes: '#a07850', headphones: false }), lift: 0 };
  const thrower0 = spot(butlerS + 21, -25, 0.8, 'lawn');
  const thrower1 = spot(butlerS + 32, -19.5, 0.8, 'lawn');
  const players = [
    { ...thrower0, heading: headingTo(thrower0.s, thrower0.o, thrower1.s, thrower1.o), seed: 1.1, look: look(NO_HANDS, { h: 1.76, skin: '#b8805b', hair: '#2a2320', hairStyle: 'beanie', accent: '#8fc0e0', top: 'sweatshirt', topColor: '#e9dfc8', bottom: 'shorts', bottomColor: '#3a3d40', shoes: '#efe9dc', scarf: false }), yaw: 0, hand: new THREE.Matrix4() },
    { ...thrower1, heading: headingTo(thrower1.s, thrower1.o, thrower0.s, thrower0.o), seed: 3.3, look: look(NO_HANDS, { h: 1.69, skin: '#efc9ab', hair: '#4b3427', hairStyle: 'ponytail', beard: false, accent: '#d9714f', top: 'hoodie', topColor: '#6c4a5a', bottom: 'jeans', bottomColor: '#5b7391', shoes: '#efe9dc', scarf: false }), yaw: 0, hand: new THREE.Matrix4() },
  ];
  const throwDS = wrapDelta(thrower1.s - thrower0.s), throwDO = thrower1.o - thrower0.o, throwLen = Math.hypot(throwDS, throwDO) || 1;

  /* ── A kid on Low's steps ───────────────────────────────────────── */

  const kid = { root: new THREE.Matrix4(), s: lowS, o: 14, heading: -Math.PI / 2, wave: 0, yaw: 0, look: look({ hands: false }, { h: 1.12, head: 1.3, build: 1, skin: '#e2b38e', hair: '#4b3427', hairStyle: 'crop', beard: false, top: 'hoodie', topColor: '#c9a24e', bottom: 'jeans', bottomColor: '#34445e', shoes: '#b5483c', backpack: true, tote: false, bag: '#8fc0e0', glasses: false, scarf: false, headphones: false }) };
  if (low) {
    const kL = low.scale ?? 1, step = 1, x = 4;
    const z = (LOW_FLIGHT.z0 + (step + 0.5) * LOW_FLIGHT.run) * kL;
    const top = (step + 1) * LOW_FLIGHT.rise * kL;
    const ox = new THREE.Vector3(...low.x), oy = new THREE.Vector3(...low.y), oz = new THREE.Vector3(...low.z);
    const pos = new THREE.Vector3(...low.origin).addScaledVector(ox, x * kL).addScaledVector(oz, z).addScaledVector(oy, top);
    kid.root.makeBasis(ox.clone().negate(), oy, oz.clone().negate()).setPosition(pos);
    const at = streetOf(pos.x, pos.y, pos.z, { s: 0, o: 0 });
    kid.s = at.s;
    kid.o = at.o;
    const fwd = pos.clone().add(oz.clone().negate());
    const ahead = streetOf(fwd.x, fwd.y, fwd.z, { s: 0, o: 0 });
    kid.heading = headingTo(kid.s, kid.o, ahead.s, ahead.o);
  }

  /* ── Cyclists on Broadway and Morningside, a jogger and a dog on Riverside ── */

  const lanes = (name: string, lane: number): Track => {
    const z = zone(name);
    const t: Track = { a: z.from + 8, b: z.to - 8, lane, half: 0.5 };
    return { ...t, keep: roadKeepOuts(placed, t) };
  };
  const riders = [
    { track: lanes('broadway', 4.7), speed: 4.6, phase: 40, color: col(C.bikes[0]), shift: 0, yaw: 0, grip: { arm: 0.9, out: 0, elbow: 0.5 }, look: look({ hands: false }, { h: 1.76, skin: '#b8805b', hair: '#2a2320', hairStyle: 'beanie', accent: '#c9a24e', top: 'hoodie', topColor: '#34445e', bottom: 'trousers', bottomColor: '#2f3a4c', shoes: '#efe9dc', tote: false }) },
    { track: lanes('morningside', 4.7), speed: 4.0, phase: 260, color: col(C.bikes[1]), shift: 0, yaw: 0, grip: { arm: 0.9, out: 0, elbow: 0.5 }, look: look({ hands: false }, { h: 1.7, skin: '#f6dcc8', hair: '#a8885e', hairStyle: 'long', beard: false, top: 'sweatshirt', topColor: '#8fc0e0', bottom: 'jeans', bottomColor: '#4c607a', shoes: '#2e2c2b', tote: false }) },
  ].slice(0, small ? 1 : 2);

  const rv = zone('riverside');
  const jogTrack: Track = { a: rv.from + 12, b: rv.to - 12, lane: 2.6 };
  const jogger = { speed: 3.0, phase: 60, lift: 0.6, shift: 0, yaw: 0, look: look(NO_HANDS, { h: 1.74, skin: '#9a6545', hair: '#1d1a19', hairStyle: 'beanie', beard: false, accent: '#e9dfc8', top: 'sweater', topColor: '#b8674f', stripe: false, bottom: 'shorts', bottomColor: '#34445e', shoes: '#efe9dc', headphones: true, scarf: false, glasses: false }) };
  const walkRoute: Route = { s0: rv.from + 18, s1: rv.to - 22, o: -3.5, speed: 1.1, pause: 4, phase: 0 };
  const walker = { shift: 0, yaw: 0, look: look({ hands: false, back: false }, { h: 1.84, skin: '#efc9ab', hair: '#8e8c86', hairStyle: 'crop', beard: true, top: 'coat', topColor: '#6e5b45', bottom: 'trousers', bottomColor: '#2f3a4c', shoes: '#2e2c2b', scarf: true, accent: '#b5563f', headphones: false }) };
  const dog: Mover & { k: number } = { s: 0, o: 0, heading: 0, distance: 0, k: 0 };
  const DOG = 1.5; // a big dog: life.ts's dog, half as big again

  /* ── Perches: lamp tops, cornices, tree tops; banners to pair on the lamps ── */

  const perchList: number[] = [];
  const addPerch = (p: THREE_NS.Vector3) => {
    const at = streetOf(p.x, p.y, p.z, { s: 0, o: 0 });
    perchList.push(at.s, at.o, p.length() - R);
  };
  const mat = new THREE.Matrix4(), pos = new THREE.Vector3(), up = new THREE.Vector3(), ax = new THREE.Vector3(), az = new THREE.Vector3();
  const lanterns: { c: THREE_NS.Vector3; up: THREE_NS.Vector3 }[] = [];
  for (const pp of placed) {
    if (!isLantern(pp.part)) continue;
    partMatrix(THREE, pp.frame, pp.part, mat);
    mat.decompose(pos, tq, ts);
    up.set(0, 1, 0).applyQuaternion(tq);
    lanterns.push({ c: pos.clone().addScaledVector(up, 0.24), up: up.clone() });
  }
  /** Flag panels and banner strips: how many boxes each cloth is cut into. */
  const PANELS = 6, STRIPS = 3;
  /** A second banner on the other side of each lamp's post, hung from its own arm, free to sway. */
  type Banner = { hinge: M4; arm: M4; w: number; h: number; d: number; s: number; o: number; seed: number; trim: ReturnType<typeof bannerTrim> };
  const banners: Banner[] = [];
  const lampTops = new Set<number>();
  for (const pp of placed) {
    if (!isBanner(pp.part)) continue;
    partMatrix(THREE, pp.frame, pp.part, mat);
    mat.decompose(pos, tq, ts);
    up.set(0, 1, 0).applyQuaternion(tq);
    const top = pos.clone().addScaledVector(up, pp.part.size[1]);
    let li = -1, best = 1.4;
    for (let i = 0; i < lanterns.length; i++) {
      const v = top.clone().sub(lanterns[i].c);
      const d = v.addScaledVector(up, -v.dot(up)).length();
      if (d < best) {
        best = d;
        li = i;
      }
    }
    if (li < 0) continue;
    const L = lanterns[li];
    const out = top.clone().sub(L.c);
    out.addScaledVector(up, -out.dot(up)); // post → banner, level
    const reach = out.length();
    if (reach < 0.1) continue;
    const dir = out.clone().multiplyScalar(-1 / reach); // toward the new banner
    const hingeAt = top.clone().addScaledVector(out, -2);
    ax.copy(dir);
    az.crossVectors(ax, up);
    const hinge = new THREE.Matrix4().makeBasis(ax, up, az).setPosition(hingeAt);
    const armLen = reach + pp.part.size[0] / 2 + 0.06;
    const postTop = top.clone().addScaledVector(out, -1).addScaledVector(up, 0.04);
    const arm = new THREE.Matrix4().makeBasis(ax, up, az).setPosition(postTop.addScaledVector(dir, armLen / 2));
    const at = streetOf(hingeAt.x, hingeAt.y, hingeAt.z, { s: 0, o: 0 });
    banners.push({ hinge, arm: arm.scale(ts.set(armLen, 0.045, 0.045)), w: pp.part.size[0], h: pp.part.size[1], d: pp.part.size[2] + 0.01, s: at.s, o: at.o, seed: banners.length * 1.37, trim: bannerTrim(pp.part.size[0], pp.part.size[1], STRIPS) });
    if (!lampTops.has(li)) {
      lampTops.add(li);
      addPerch(L.c.clone().addScaledVector(L.up, 0.42).addScaledVector(dir, 0.12));
    }
  }
  // Cornices and tree tops, from each rigid prop's parts.
  const byFrame = new Map<PlacedPart['frame'], { lo: number[]; hi: number[]; leafTop: number; leafX: number; leafZ: number; parts: [number[], number[]][] }>();
  for (const { frame, part: pt } of placed) {
    if (frame.bent) continue;
    const [lo, hi] = partBounds(pt, frame.scale ?? 1);
    let g = byFrame.get(frame);
    if (!g) byFrame.set(frame, (g = { lo: lo.slice(), hi: hi.slice(), leafTop: -Infinity, leafX: 0, leafZ: 0, parts: [] }));
    for (let i = 0; i < 3; i++) (g.lo[i] = Math.min(g.lo[i], lo[i])), (g.hi[i] = Math.max(g.hi[i], hi[i]));
    if ((pt.tone === 'leaf' || pt.tone === 'leafDeep') && hi[1] > g.leafTop) {
      g.leafTop = hi[1];
      g.leafX = (lo[0] + hi[0]) / 2;
      g.leafZ = (lo[2] + hi[2]) / 2;
    }
    g.parts.push([lo, hi]);
  }
  const local = (f: PlacedPart['frame'], x: number, y: number, z: number) => pos.set(f.origin[0] + f.x[0] * x + f.y[0] * y + f.z[0] * z, f.origin[1] + f.x[1] * x + f.y[1] * y + f.z[1] * z, f.origin[2] + f.x[2] * x + f.y[2] * y + f.z[2] * z);
  for (const [f, g] of byFrame) {
    if (g.leafTop > 7) {
      addPerch(local(f, g.leafX, g.leafTop - 0.15, g.leafZ));
      continue;
    }
    const w = g.hi[0] - g.lo[0];
    if (g.leafTop > -Infinity || g.hi[1] < 9 || w < 6) continue;
    let front = 0;
    for (const [lo, hi] of g.parts) if (lo[2] < g.lo[2] + 1.5) front = Math.max(front, hi[1]);
    if (front < 6) continue;
    for (const u of [0.22, 0.5, 0.78]) addPerch(local(f, g.lo[0] + u * w, front, g.lo[2] + 0.35));
  }
  const perches = Float64Array.from(perchList);
  const nPerch = perches.length / 3;

  /* ── Birds, the dog's pigeons, leaves ───────────────────────────── */

  const sim = rng(5150);
  const birds: Bird[] = Array.from({ length: small ? 4 : 6 }, () => newBird());
  for (const b of birds) {
    const i = pickPerch(perches, nPerch, lowS, 12, 30, -1, sim);
    if (i >= 0) perchBird(b, perches, i, sim() * 6);
  }
  const flush = newFlush();
  const pigeonHop: Hop & { flying: boolean } = { s: 0, o: 0, h: 0, heading: 0, flying: false };

  const trees = PLAN.filter((p) => p.prop === 'planeTree').map((p) => ({ s: p.s, o: p.offset }));
  const nLeaves = small ? 12 : 24;
  const leafS = new Float64Array(nLeaves), leafO = new Float64Array(nLeaves), leafH0 = new Float64Array(nLeaves), leafAge = new Float64Array(nLeaves), leafLen = new Float64Array(nLeaves), leafSeed = new Float64Array(nLeaves);
  const leafColor = Array.from({ length: nLeaves }, (_, i) => col(C.leaves[i % C.leaves.length]));
  /** Let leaf i go from a tree near the lion; if none is near, try again in a second. */
  function dropLeaf(i: number, lionS: number, lionO: number) {
    let pick = -1, seen = 0;
    for (let t = 0; t < trees.length; t++) if (Math.hypot(wrapDelta(trees[t].s - lionS), trees[t].o - lionO) < 28 && sim() * ++seen < 1) pick = t;
    leafSeed[i] = sim() * 10;
    if (pick < 0) {
      leafAge[i] = -1 - sim();
      leafLen[i] = 0;
      return;
    }
    const r = 2.8 * Math.sqrt(sim()), a = sim() * TAU;
    leafS[i] = trees[pick].s + r * Math.cos(a);
    leafO[i] = trees[pick].o + r * Math.sin(a);
    leafH0[i] = 5 + 2.5 * sim();
    leafAge[i] = 0;
    leafLen[i] = leafLife(leafH0[i], leafSeed[i]);
  }

  /* ── Flags, steam ───────────────────────────────────────────────── */

  // The flag as the flagpole prop flies it: its hoist, its height and its length.
  const { bottom: flagBottom, height: flagH, length: flagLen, hoistX } = FLAG;
  const frameOf = (f: { origin: number[]; x: number[]; y: number[]; z: number[] }) =>
    new THREE.Matrix4().makeBasis(new THREE.Vector3(...f.x), new THREE.Vector3(...f.y), new THREE.Vector3(...f.z)).setPosition(f.origin[0], f.origin[1], f.origin[2]);
  const flags = PLAN.filter((p) => p.prop === 'flagpole').map((p, i) => ({ frame: frameOf(propFrame(p)), seed: i * 2.1 }));
  const angles = new Float64Array(Math.max(PANELS, STRIPS)), links = new Float64Array(2 * Math.max(PANELS, STRIPS) + 2);

  const stackPl = find('steamStack');
  const stack = stackPl ? frameOf(propFrame(stackPl)) : null;
  const rim = Math.max(...steamStack().parts.filter((p) => p.tone !== 'cream').map((p) => p.at[1] + p.size[1]));
  const nPuffs = stack ? (small ? 5 : 7) : 0;
  const STEAM_SEEN = 70; // metres along the loop from the stack
  const puffColor = Array.from({ length: nPuffs }, (_, i) => col(C.steam[i % C.steam.length]));

  /* ── The frame ──────────────────────────────────────────────────── */

  const lion = { s: 0, o: 0 };
  const pose = newPose();
  const mood: Idle = { sway: 0, nod: 0, talk: 0, glance: 0 };
  const bk: Busk = { sway: 0, lean: 0, bob: 0, tilt: 0, knee: 0 };
  const tz: Toss = { phase: TOSS_HAND, u: 0, arm: 0 };
  const fz = newFrisbee();
  const st: Stroll = { s: 0, o: 0, heading: 0, distance: 0, k: 0 };
  const tp0: TrackPoint = { s: 0, o: 0, heading: 0 };
  const ik = { hip: 0, knee: 0 }, foot = { forward: 0, down: 0 }, wv = { raise: 0, waggle: 0 }, lead = { s: 0, o: 0 };
  const lf: Leaf = { ds: 0, dO: 0, h: 0, yaw: 0, rx: 0, rz: 0, scale: 0, landed: false };
  const pf: Puff = { rise: 0, drift: 0, side: 0, size: 0 };
  const root = new THREE.Matrix4(), aux = new THREE.Matrix4(), aux2 = new THREE.Matrix4(), caseM = new THREE.Matrix4(), tosserHand = new THREE.Matrix4();
  // Arm solutions, each warm-started from its own last frame.
  const keyL = { arm: 0.4, out: 0, elbow: 1.6 }, keyR = { arm: 0.4, out: 0, elbow: 1.2 }, bar = { y: 0, z: 0 }, key = new THREE.Vector3(), saxM = new THREE.Matrix4(), I = new THREE.Matrix4();
  const SAX_TURN = 0.45, BAR_TURN = 0.1;
  const coinFrom = new THREE.Vector3(), coinTo = new THREE.Vector3(), coinUp = new THREE.Vector3(), coinAt = new THREE.Vector3();
  const collar = new THREE.Vector3(), leadMid = new THREE.Vector3(), leadDir = new THREE.Vector3(), leadQ = new THREE.Quaternion(), leadS = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const dogScale = new THREE.Vector3(DOG, DOG, DOG);
  let lastToss = TOSS_HAND;
  const look2 = (s: number, o: number, heading: number, radius = 7, max = 1.1) => glance(wrapDelta(lion.s - s), lion.o - o, heading, radius, max);

  const K = {
    brass: col(C.brass), brassDark: col(C.brassDark), case: col(C.case), lining: col(C.lining), coin: col(C.coin),
    blanket: col(C.blanket), check: col(C.check), basket: col(C.basket), thermos: col(C.thermos), apple: col(C.apple),
    book: col(C.book), page: col(C.page), disc: col(C.disc), tyre: col(C.tyre), rim: col(C.rim), iron: col(C.iron), saddle: col(C.saddle),
    dog: col(C.dog), dogChest: col(C.dogChest), dogEar: col(C.dogEar), lead: col(C.lead),
    pigeon: col(C.pigeon), pigeonHead: col(C.pigeonHead), pigeonWing: col(C.pigeonWing), pigeonTail: col(C.pigeonTail),
    columbia: col(C.columbia), cream: col(C.cream),
  };

  /** Standing about: weight on one leg, then the other (person.ts), and the idle mood for the head. */
  function standing(time: number, seed: number) {
    idle(time, seed, mood);
    stance(time, seed, pose);
  }
  /** Sitting or lying: nothing turns or shifts unless the scene says so. */
  function still() {
    pose.twist = pose.shift = 0;
    pose.elbowL = pose.elbowR = 0.2;
  }

  function draw(time: number, dt: number, all: boolean) {
    cursor.fill(0);

    // ── The busker: sway, dip, lean back on the long note; the horn, the case, the coins.
    busk(time, bk);
    {
      const H = buskerLook.h, k = buskerLook.a.build;
      still();
      pose.kneeL = pose.kneeR = bk.knee;
      pose.hipL = pose.hipR = bk.knee * 0.5;
      pose.bob = bk.bob;
      pose.sway = bk.sway;
      rest(body);
      body.lean = bk.lean;
      body.headPitch = 0.12 - 0.4 * bk.tilt;
      body.headYaw = 0.4 * look2(busker.s, busker.o, busker.heading, 6, 0.6);
      // Hands on the keys, wherever the horn is: the left high on it, the right low.
      joint(I, 0.03, 0.26 * H, 0.15, 0.3 + bk.tilt, 0, 0.2, saxM);
      key.set(0.03, -0.12, 0.06).applyMatrix4(saxM);
      armTo(H, k, 1, key.x, key.y, key.z, keyL, SAX_TURN);
      (pose.armL = keyL.arm), (body.outL = keyL.out), (pose.elbowL = keyL.elbow);
      key.set(-0.03, -0.36, 0.07).applyMatrix4(saxM);
      armTo(H, k, -1, key.x, key.y, key.z, keyR, SAX_TURN);
      (pose.armR = keyR.arm), (body.outR = keyR.out), (pose.elbowR = keyR.elbow);
      body.turnL = body.turnR = SAX_TURN;
      rootAt(busker.s, busker.o, busker.heading, 0, root);
      rig.draw(buskerLook, root, pose, body);
      aux.multiplyMatrices(rig.chest, saxM);
      part(CYLINDER, K.brass, aux, 0, 0.05, -0.04, 0.026, 0.13, 0.026, -0.9);
      part(CYLINDER, K.brass, aux, 0, -0.26, 0, 0.075, 0.55, 0.075);
      part(SPHERE, K.brass, aux, 0, -0.54, 0.05, 0.12, 0.1, 0.15);
      part(CYLINDER, K.brass, aux, 0, -0.44, 0.13, 0.1, 0.24, 0.1, 0.25);
      part(TAPER, K.brass, aux, 0, -0.28, 0.18, 0.21, 0.12, 0.21, Math.PI + 0.25);
      for (let i = 0; i < 3; i++) part(SPHERE, K.brassDark, aux, 0, -0.1 - i * 0.12, 0.04, 0.035, 0.035, 0.035);
    }
    joint(root, 0.15, 0, 0.85, 0, 0.25, 0, caseM);
    part(BOX, K.case, caseM, 0, 0.05, 0, 0.82, 0.1, 0.3);
    part(BOX, K.lining, caseM, 0, 0.1, 0, 0.76, 0.012, 0.25);
    joint(caseM, 0, 0.1, -0.15, -1.9, 0, 0, aux);
    part(BOX, K.case, aux, 0, 0.015, 0.15, 0.82, 0.03, 0.3);
    part(BOX, K.lining, aux, 0, 0.032, 0.15, 0.74, 0.006, 0.25);
    for (let i = 0; i < 5; i++) part(CYLINDER, K.coin, caseM, -0.28 + i * 0.13 + 0.03 * Math.sin(i * 3), 0.11, 0.07 * Math.cos(i * 2.3), 0.035, 0.006, 0.035);

    // ── The crowd: nodding along, glancing at the lion; one tosses a coin now and then.
    toss(time, 3, tz);
    for (let i = 0; i < crowd.length; i++) {
      const c = crowd[i];
      standing(time, c.seed);
      c.yaw = approach(c.yaw, look2(c.s, c.o, c.heading), 5, dt);
      rest(body);
      body.headPitch = 0.04 + nodBeat(time, c.seed) + mood.nod * 0.3;
      body.headYaw = c.yaw;
      act.phone = act.read = act.lead = 0;
      act.sip = beat(time, c.seed, 10, 0.2);
      holdArms(c.look.a, pose, body, act);
      if (c === tosser) {
        pose.armR = 0.1 + tz.arm * 0.9;
        pose.elbowR = 0.25 - 0.1 * Math.max(0, tz.arm);
        body.outR = -0.08;
        body.lean = 0.02 + 0.06 * Math.max(0, tz.arm);
      }
      rootAt(c.s, c.o, c.heading, 0, root);
      rig.draw(c.look, root, pose, body);
      if (c === tosser) {
        if (tz.phase === TOSS_FLY && lastToss !== TOSS_FLY) coinFrom.copy(rig.hand[1]);
        lastToss = tz.phase;
        if (tz.phase === TOSS_HAND) coinFrom.copy(rig.hand[1]);
        tosserHand.copy(rig.handMat[1]);
      }
    }
    if (tosser) {
      coinTo.set(0.12, 0.112, 0.05).applyMatrix4(caseM);
      coinUp.setFromMatrixColumn(caseM, 1);
      if (tz.phase === TOSS_HAND) part(CYLINDER, K.coin, tosserHand, 0, -0.03 * tosser.look.h, 0.025 * tosser.look.h, 0.035, 0.006, 0.035, Math.PI / 2);
      else {
        coinAt.lerpVectors(coinFrom, coinTo, tz.u).addScaledVector(coinUp, arc(tz.u, TOSS.peak));
        aux.copy(caseM).setPosition(coinAt);
        part(CYLINDER, K.coin, aux, 0, 0, 0, 0.035, 0.006, 0.035, tz.phase === TOSS_FLY ? tz.u * 14 : 0);
      }
    } else hide(CYLINDER, K.coin);

    // ── The picnic: a gingham blanket, a basket, two friends talking.
    rootAt(blanket.s, blanket.o, blanket.heading, 0, root);
    part(BOX, K.blanket, root, 0, 0.01, 0, 1.9, 0.02, 1.5);
    for (let i = -1; i <= 1; i++) part(BOX, K.check, root, 0, 0.012, 0.48 * i, 1.9, 0.022, 0.13);
    for (let i = -1; i <= 1; i++) part(BOX, K.check, root, 0.6 * i, 0.013, 0, 0.13, 0.023, 1.5);
    part(BOX, K.basket, root, 0.62, 0.14, -0.5, 0.42, 0.26, 0.28, 0, 0.3, 0);
    part(BOX, K.basket, root, 0.62, 0.36, -0.5, 0.36, 0.03, 0.03, 0, 0.3, 0);
    part(CYLINDER, K.thermos, root, 0.25, 0.14, -0.58, 0.09, 0.28, 0.09);
    part(SPHERE, K.apple, root, -0.05, 0.06, 0.05, 0.08, 0.08, 0.08);
    for (let i = 0; i < picnic.length; i++) {
      const p = picnic[i], L = p.look, H = L.h;
      idle(time, p.seed, mood);
      still();
      const hipH = 0.13;
      legIK(0.245 * H, 0.225 * H, p.knees ? 0.42 : 0.74, hipH - 0.03, ik);
      pose.hipL = ik.hip + 0.03 * Math.sin(time * 0.4 + p.seed);
      pose.hipR = ik.hip - 0.03 * Math.sin(time * 0.4 + p.seed);
      pose.kneeL = pose.kneeR = ik.knee;
      pose.bob = hipH - 0.5 * H;
      pose.sway = mood.sway * 0.5;
      const heading = blanket.heading - p.yaw;
      const s = blanket.s + Math.cos(blanket.heading) * p.z - Math.sin(blanket.heading) * -p.x;
      const o = blanket.o + Math.sin(blanket.heading) * p.z + Math.cos(blanket.heading) * -p.x;
      p.yawNow = approach(p.yawNow, look2(s, o, heading, 8), 4, dt);
      body.headPitch = 0.08 + mood.nod - 0.1 * mood.talk;
      body.headYaw = p.yawNow + 0.1 * Math.sin(time * 0.3 + p.seed);
      body.headRoll = 0;
      body.sip = body.read = 0;
      if (p.knees) {
        // Arms round her knees; one comes off them to talk.
        body.lean = 0.18;
        pose.armL = 0.85;
        pose.elbowL = 0.75;
        pose.armR = 0.8;
        pose.elbowR = 0.7;
        body.outL = -0.4;
        body.outR = -0.35;
        gesture(time, p.seed, mood.talk, -1, pose, body);
      } else {
        // Leaning back on straight arms; a hand talks.
        body.lean = -0.28;
        pose.armL = pose.armR = -0.45;
        pose.elbowL = pose.elbowR = 0.05;
        body.outL = body.outR = 0.12;
        pose.armR += 0.9 * mood.talk * (0.5 + 0.5 * Math.sin(time * 2.4 + p.seed));
        pose.elbowR += 0.9 * mood.talk;
      }
      joint(root, p.x, 0.02, p.z, 0, p.yaw, 0, aux);
      rig.draw(L, aux, pose, body);
    }

    // ── The reader, lying on her front, kicking her feet; she looks up as the lion passes.
    {
      const L = reader.look, H = L.h;
      const near = look2(reader.s, reader.o, reader.heading, 8, 1.2);
      reader.lift = approach(reader.lift, near !== 0 ? 1 : 0, 3, dt);
      rootAt(reader.s, reader.o, reader.heading, 0, root);
      joint(root, 0, 0.11, 0, Math.PI / 2, 0, 0, aux);
      pose.hipL = pose.hipR = 0;
      pose.kneeL = 1.25 + 0.45 * Math.sin(time * 1.6) * (1 - reader.lift);
      pose.kneeR = 1.25 + 0.45 * Math.sin(time * 1.6 + Math.PI) * (1 - reader.lift);
      still();
      pose.armL = pose.armR = 1.95; // propped on her elbows, forearms on the grass
      pose.elbowL = pose.elbowR = 1.0;
      pose.bob = 0; // feet at the root: the body lies along it
      pose.sway = 0;
      body.sip = body.read = 0;
      body.lean = -0.35;
      body.headPitch = -0.45 - 0.5 * reader.lift + 0.04 * Math.sin(time * 0.5);
      body.headYaw = 0;
      body.headRoll = 0.8 * near;
      body.outL = body.outR = -0.25;
      rig.draw(L, aux, pose, body);
      part(BOX, K.book, aux, 0, 1.08 * H, 0.085, 0.24, 0.17, 0.02, -0.25);
      part(BOX, K.page, aux, 0, 1.08 * H, 0.072, 0.22, 0.15, 0.012, -0.25);
    }

    // ── The frisbee: thrown, floating, caught, held, thrown back.
    frisbee(time, fz);
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      standing(time, p.seed);
      const a = fz.arm[i], reach = fz.reach[i];
      pose.kneeL = pose.kneeR = 0.08 + 0.1 * reach;
      pose.hipL = pose.hipR = 0.05 + 0.05 * reach;
      pose.sway = mood.sway + 0.12 * reach;
      pose.armR = 0.15 + 0.9 * Math.abs(a) + 1.45 * reach;
      pose.elbowR = 0.2 + 0.5 * Math.max(0, -a) + 0.2 * reach;
      rest(body);
      body.outR = 0.05 + 0.9 * a + 0.3 * reach;
      body.lean = 0.04 + 0.1 * reach + 0.08 * Math.abs(a);
      p.yaw = approach(p.yaw, look2(p.s, p.o, p.heading) * (1 - reach), 5, dt);
      body.headYaw = p.yaw;
      body.headPitch = -0.15 * reach;
      rootAt(p.s, p.o, p.heading, 0, root);
      rig.draw(p.look, root, pose, body);
      p.hand.copy(rig.handMat[1]);
    }
    if (fz.flying) {
      const s = players[0].s + throwDS * fz.along + (throwDO / throwLen) * fz.side;
      const o = players[0].o + throwDO * fz.along - (throwDS / throwLen) * fz.side;
      rootAt(s, o, players[0].heading + (fz.from ? Math.PI : 0), fz.h, aux);
      part(CYLINDER, K.disc, aux, 0, 0, 0, 0.27, 0.025, 0.27, fz.bank, time * 18, 0);
    } else {
      const holder = players[1 - fz.from];
      part(CYLINDER, K.disc, holder.hand, 0, -0.025 * holder.look.h, 0.07, 0.27, 0.025, 0.27, Math.PI / 2);
    }

    // ── The kid on the steps: waves when the lion comes near.
    {
      const near = Math.hypot(wrapDelta(lion.s - kid.s), lion.o - kid.o) < 11 ? 1 : 0;
      kid.wave = approach(kid.wave, near, 4, dt);
      kid.yaw = approach(kid.yaw, look2(kid.s, kid.o, kid.heading, 12, 1.2), 5, dt);
      wave(time, kid.wave, wv);
      standing(time, 6.1);
      pose.bob = 0.03 * kid.wave * Math.abs(Math.sin(time * 6));
      pose.armR = 0.25;
      pose.elbowR = 0.2 + 0.5 * kid.wave + 0.4 * wv.waggle;
      rest(body);
      body.outR = wv.raise + wv.waggle;
      body.headYaw = kid.yaw;
      body.headPitch = -0.1;
      if (low) rig.draw(kid.look, kid.root, pose, body);
    }

    // ── Cyclists: legs on the pedals, wheels turning, a swerve round the lion.
    for (let i = 0; i < riders.length; i++) {
      const r = riders[i], L = r.look, H = L.h;
      const u = time * r.speed + r.phase;
      trackPoint(r.track, u, tp0);
      r.shift = approach(r.shift, sidestep(wrapDelta(lion.s - tp0.s), lion.o - (tp0.o + r.shift), 3.5, 1.3), 3, dt);
      const s = tp0.s, o = tp0.o + r.shift;
      const crank = crankAngle(u), wheel = wheelAngle(u);
      for (let k = 0; k < 2; k++) {
        const side = k === 0 ? 1 : -1;
        pedalFoot(crank, side, H / 1.75, foot);
        legIK(0.245 * H, 0.225 * H, foot.forward, foot.down, ik);
        if (side > 0) (pose.hipL = ik.hip), (pose.kneeL = ik.knee);
        else (pose.hipR = ik.hip), (pose.kneeR = ik.knee);
      }
      // Hands on the grips, elbows soft.
      toChest(H, 0.55, 0, 0.99, 0.56, bar);
      armTo(H, L.a.build, 1, 0.22, bar.y, bar.z, r.grip, BAR_TURN);
      pose.armL = pose.armR = r.grip.arm;
      pose.elbowL = pose.elbowR = r.grip.elbow;
      pose.bob = 0;
      pose.sway = 0.03 * Math.sin(crank);
      pose.twist = 0.04 * Math.sin(crank);
      pose.shift = 0;
      r.yaw = approach(r.yaw, look2(s, o, tp0.heading, 8, 0.8), 4, dt);
      rest(body);
      body.lean = 0.55;
      body.headPitch = -0.45;
      body.headYaw = r.yaw;
      body.outL = body.outR = r.grip.out;
      body.turnL = body.turnR = BAR_TURN;
      rootAt(s, o, tp0.heading, 0, root);
      rig.draw(L, root, pose, body);
      const bb = 0.5 * H - 0.59 * (H / 1.75), bz = 0.16 * (H / 1.75);
      for (let w = 0; w < 2; w++) {
        const z = w ? 0.63 : -0.43;
        part(CYLINDER, K.tyre, root, 0, 0.34, z, 0.68, 0.035, 0.68, 0, 0, Math.PI / 2);
        part(CYLINDER, K.rim, root, 0, 0.34, z, 0.56, 0.04, 0.56, 0, 0, Math.PI / 2);
        part(BOX, K.tyre, root, 0, 0.34, z, 0.045, 0.56, 0.016, -wheel);
      }
      part(BOX, r.color, root, 0, 0.83, 0.2, 0.04, 0.04, 0.62);
      part(BOX, r.color, root, 0, 0.55, 0.33, 0.04, 0.634, 0.04, 0.566);
      part(BOX, r.color, root, 0, 0.528, 0.04, 0.04, 0.541, 0.04, -0.46);
      part(BOX, r.color, root, 0, 0.31, -0.135, 0.035, 0.035, 0.59);
      part(BOX, r.color, root, 0, 0.57, -0.255, 0.03, 0.578, 0.03, 0.65);
      part(BOX, r.color, root, 0, 0.6, 0.565, 0.035, 0.536, 0.035, -0.245);
      part(BOX, K.saddle, root, 0, 0.79, -0.08, 0.13, 0.05, 0.25);
      part(CYLINDER, K.iron, root, 0, 0.93, 0.52, 0.035, 0.14, 0.035);
      part(BOX, K.iron, root, 0, 0.99, 0.56, 0.48, 0.035, 0.035);
      part(CYLINDER, K.iron, root, -0.05, bb, bz, 0.2, 0.012, 0.2, 0, 0, Math.PI / 2);
      for (let k = 0; k < 2; k++) {
        const a = crank + (k ? Math.PI : 0), x = k ? -0.08 : 0.08;
        part(BOX, K.iron, root, x, bb + 0.085 * Math.cos(a), bz + 0.085 * Math.sin(a), 0.025, 0.17, 0.03, a);
      }
    }

    // ── The jogger: a bouncing loop of Riverside's promenade.
    {
      const L = jogger.look, H = L.h;
      const u = time * jogger.speed + jogger.phase;
      trackPoint(jogTrack, u, tp0);
      const o0 = tp0.o + jogger.lift;
      jogger.shift = approach(jogger.shift, sidestep(wrapDelta(lion.s - tp0.s), lion.o - (o0 + jogger.shift), 3, 1.2), 4, dt);
      const o = o0 + jogger.shift;
      run((u / runStride(H)) * TAU, 1, pose);
      jogger.yaw = approach(jogger.yaw, look2(tp0.s, o, tp0.heading, 7, 0.9), 5, dt);
      rest(body);
      body.lean = 0.16;
      body.headPitch = -0.08;
      body.headYaw = jogger.yaw;
      body.outL = body.outR = -0.18;
      rootAt(tp0.s, o, tp0.heading, 0, root);
      rig.draw(L, root, pose, body);
    }

    // ── The big dog and its person; the dog lunges at the pigeons that land ahead.
    {
      const L = walker.look;
      stroll(walkRoute, time, st);
      walker.shift = approach(walker.shift, sidestep(wrapDelta(lion.s - st.s), lion.o - (st.o + walker.shift), 2.6, 0.9), 4, dt);
      const o = st.o + walker.shift;
      const lunge = lungeCurve(flush.lunge);
      const leadSide = Math.cos(st.heading) > 0 ? -1 : 1; // the river side: +o
      gait((st.distance / strideLength(L.h)) * TAU, st.k, pose);
      rest(body);
      act.phone = act.sip = act.read = 0;
      act.lead = leadSide;
      holdArms(L.a, pose, body, act);
      if (leadSide > 0) (pose.armL += 0.75 * lunge), (pose.elbowL *= 1 - lunge);
      else (pose.armR += 0.75 * lunge), (pose.elbowR *= 1 - lunge);
      walker.yaw = approach(walker.yaw, look2(st.s, o, st.heading), 5, dt);
      body.lean = 0.05 * st.k - 0.22 * lunge;
      body.headPitch = 0.04;
      body.headYaw = walker.yaw;
      rootAt(st.s, o, st.heading, 0, root);
      rig.draw(L, root, pose, body);
      const hand = rig.hand[leadSide > 0 ? 0 : 1];
      // Trot a little ahead on the river side; on a lunge, dash for the pigeons as far as the lead allows.
      let ts0 = st.s + Math.cos(st.heading) * (1.25 + (1 - st.k) * 0.4 * Math.sin(time * 0.6)), to0 = o + 0.7 + 0.12 * Math.sin(time * 0.9);
      if (lunge > 0) {
        clampToLead(st.s, o, flush.spotS, flush.spotO, 2.2, lead);
        ts0 = lead.s;
        to0 = lead.o;
      }
      const speed = follow(dog, ts0, to0, dt, 2.6 + 9 * lunge, 2.4 + 5 * lunge);
      dog.k = approach(dog.k, Math.min(1, speed / 0.8), 6, dt);
      const ph = (dog.distance / (0.62 * DOG)) * TAU, k = dog.k;
      rootAt(dog.s, dog.o, dog.heading, 0.012 * k * Math.abs(Math.cos(ph)), aux);
      aux.scale(dogScale);
      joint(aux, 0, 0.22, -0.2, -0.3 * lunge, 0, 0, aux2);
      joint(aux2, 0, -0.22, 0.2, 0, 0, 0, aux);
      part(CAPSULE, K.dog, aux, 0, 0.34, 0, 0.21, 0.56, 0.23, Math.PI / 2);
      part(SPHERE, K.dogChest, aux, 0, 0.3, 0.2, 0.16, 0.2, 0.14);
      joint(aux, 0, 0.46, 0.29, -0.1 + 0.08 * Math.sin(time * 1.3) - 0.3 * lunge, 0.25 * (1 - k) * Math.sin(time * 0.7), 0, J.head);
      part(SPHERE, K.dog, J.head, 0, 0, 0, 0.18, 0.17, 0.18);
      part(SPHERE, K.dogChest, J.head, 0, -0.03, 0.11, 0.1, 0.08, 0.13);
      part(SPHERE, K.dogEar, J.head, 0, 0.0, 0.17, 0.04, 0.035, 0.035);
      for (let s = -1; s <= 1; s += 2) part(SPHERE, K.dogEar, J.head, s * 0.075, 0.03, -0.02, 0.06, 0.11, 0.04, 0, 0, s * 0.3);
      for (let i = 0; i < 4; i++) {
        const sx = i & 1 ? 1 : -1, sz = i & 2 ? 1 : -1;
        const swing = (0.55 + 0.25 * lunge) * k * Math.sin(ph + (sx * sz > 0 ? 0 : Math.PI));
        joint(aux, sx * 0.07, 0.28, sz * 0.18, -swing, 0, 0, J.hip);
        part(CAPSULE, sz > 0 ? K.dogChest : K.dog, J.hip, 0, -0.13, 0, 0.06, 0.29, 0.065);
      }
      joint(aux, 0, 0.4, -0.28, -0.8 - 0.4 * lunge, 0, 0.5 * Math.sin(time * (9 + 6 * lunge)), J.knee);
      part(CAPSULE, K.dog, J.knee, 0, 0.1, 0, 0.05, 0.24, 0.05);
      collar.set(0, 0.43, 0.25).applyMatrix4(aux);
      leadDir.subVectors(collar, hand);
      const len = leadDir.length() || 1e-3;
      leadMid.addVectors(collar, hand).multiplyScalar(0.5);
      leadQ.setFromUnitVectors(Y, leadDir.multiplyScalar(1 / len));
      leadS.set(0.02, len, 0.02);
      emit(CYLINDER, K.lead, tm.compose(leadMid, leadQ, leadS));
    }

    // ── Pigeons ahead of the dog, then the rooftop birds.
    for (let i = 0; i < 3; i++) {
      flushPoint(flush, i, pigeonHop);
      pigeon(time, pigeonHop.s, pigeonHop.o, pigeonHop.h, pigeonHop.heading, pigeonHop.flying, flush.phase === FLUSH_GROUND, i * 1.9);
    }
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      pigeon(time, b.s, b.o, b.h, b.heading, b.mode === BIRD_FLYING, false, i * 2.3 + 1);
    }

    // ── Leaves drifting down from the plane trees.
    for (let i = 0; i < nLeaves; i++) {
      if (leafAge[i] < 0 || leafLen[i] <= 0) {
        hide(BOX, leafColor[i]);
        continue;
      }
      leafAt(leafAge[i], leafH0[i], leafSeed[i], lf);
      rootAt(leafS[i] + lf.ds, leafO[i] + lf.dO, lf.yaw, lf.h, root);
      part(BOX, leafColor[i], root, 0, 0, 0, 0.12 * lf.scale, 0.008 * lf.scale, 0.085 * lf.scale, lf.rx, 0, lf.rz);
    }

    // ── Flags: a cloth of panels hinged one after another from the hoist.
    for (let f = 0; f < flags.length; f++) {
      const { frame, seed } = flags[f];
      flagAngles(time, PANELS, seed, angles);
      const seg = flagLen / PANELS;
      chain(angles, PANELS, seg, links);
      for (let i = 0; i < PANELS; i++) {
        const th = angles[i];
        const x = hoistX + links[2 * i] + 0.5 * seg * Math.cos(th), z = links[2 * i + 1] + 0.5 * seg * Math.sin(th);
        const sag = 0.06 * ((i + 0.5) / PANELS) ** 2;
        part(BOX, K.columbia, frame, x, flagBottom + flagH / 2 - sag, z, seg + 0.04, flagH, 0.035, 0, -th, 0);
        if (i === 1) part(BOX, K.cream, frame, x, flagBottom + flagH / 2 - sag, z, 0.34, 0.36, 0.05, 0, -th, 0);
      }
    }

    // ── Banners: near the lion they sway; far off they keep their last pose.
    for (let i = 0; i < banners.length; i++) {
      const b = banners[i];
      if (!all && Math.abs(wrapDelta(b.s - lion.s)) > 45) {
        cursor[BOX] += 1 + STRIPS + BANNER_TRIM;
        continue;
      }
      bannerAngles(time, STRIPS, b.seed, angles);
      const seg = b.h / STRIPS;
      chain(angles, STRIPS, seg, links);
      emit(BOX, K.iron, b.arm);
      for (let k = 0; k < STRIPS; k++) {
        const th = angles[k];
        const y = -(links[2 * k] + 0.5 * seg * Math.cos(th)), z = links[2 * k + 1] + 0.5 * seg * Math.sin(th);
        part(BOX, K.columbia, b.hinge, 0, y, z, b.w, seg + 0.012, b.d, -th);
      }
      // Its trim rides the strips: up the strip is (0, cos θ, −sin θ) once turned by −θ about x.
      for (let j = 0; j < BANNER_TRIM; j++) {
        const t = b.trim[j], th = angles[t.k];
        const y = -(links[2 * t.k] + 0.5 * seg * Math.cos(th)) + t.dy * Math.cos(th), z = links[2 * t.k + 1] + 0.5 * seg * Math.sin(th) - t.dy * Math.sin(th);
        part(BOX, K.cream, b.hinge, t.dx, y, z, t.sw, t.sh, b.d + 0.016, -th);
      }
    }

    // ── Steam: puffs leave the stack, rise, lean downwind, swell and dissolve.
    // Only near the stack: from across the planet the puffs float loose in the sky.
    if (stack) {
      const away = Math.abs(wrapDelta(lion.s - stackPl!.s));
      const show = away < STEAM_SEEN ? 1 : 0;
      for (let i = 0; i < nPuffs; i++) {
        puffAt(time + (i * 4.6) / nPuffs, i * 1.618, pf);
        const sz = pf.size * show;
        part(PUFF, puffColor[i], stack, 0.02 + pf.drift, rim + pf.rise, pf.side, sz, sz * 0.86, sz);
      }
    }

    if (meshes) for (let i = 0; i < meshes.length; i++) meshes[i].instanceMatrix.needsUpdate = true;
  }

  /** A pigeon (life.ts's): pecking on the ground, flapping in the air. */
  function pigeon(time: number, s: number, o: number, h: number, heading: number, flying: boolean, pecking: boolean, seed: number) {
    rootAt(s, o, heading, h, root);
    const dip = pecking ? Math.max(0, Math.sin(time * 3.1 + seed)) ** 6 : 0;
    const flap = flying ? 0.25 + 0.95 * Math.sin(time * 32 + seed) : 0.04;
    part(SPHERE, K.pigeon, root, 0, 0.06, 0, 0.15, 0.15, 0.27, flying ? 0 : -0.22);
    part(SPHERE, K.pigeonHead, root, 0, 0.2 - dip * 0.12, 0.11 + dip * 0.06, 0.095, 0.095, 0.105, 0, flying ? 0 : 0.5 * Math.sin(time * 0.9 + seed * 3), 0);
    part(BOX, K.pigeonTail, root, 0, 0.12, -0.16, 0.09, 0.022, 0.13, -0.35);
    for (let k = 0; k < 2; k++) {
      const side = k ? 1 : -1;
      joint(root, side * 0.055, 0.16, 0, 0, 0, side * flap, aux);
      part(SPHERE, K.pigeonWing, aux, side * (flying ? 0.12 : 0.012), 0, -0.01, flying ? 0.24 : 0.05, 0.03, flying ? 0.13 : 0.2);
    }
  }

  /* ── Build: count once, then make the meshes ────────────────────── */

  stroll(walkRoute, 0, st);
  dog.s = st.s + Math.cos(st.heading) * 1.25;
  dog.o = st.o + 0.75;
  dog.heading = st.heading;
  for (let i = 0; i < nLeaves; i++) {
    dropLeaf(i, lowS, 0);
    if (leafLen[i] > 0) leafAge[i] = sim() * leafLen[i];
  }
  draw(0, 0, true);
  const group = new THREE.Group();
  group.name = 'soul';
  const material = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: ramp });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = withRim(withNearFade(shader.fragmentShader), 0.3);
  };
  material.customProgramCacheKey = () => 'morningside-soul';
  const segs = small ? 10 : 14;
  const geometries = [
    new THREE.SphereGeometry(0.5, segs + 2, Math.round(segs * 0.75)),
    new THREE.CapsuleGeometry(0.5, 3, 4, segs), // diameter 1, length 4: part() scales y by length / 4
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.CylinderGeometry(0.5, 0.5, 1, segs),
    taperGeometry(THREE, segs), // clothes, hats, cups; the saxophone's bell
    new THREE.SphereGeometry(0.5, 12, 8), // steam: faceted puffs
  ];
  meshes = geometries.map((g, shape) => {
    const mesh = new THREE.InstancedMesh(g, material, Math.max(1, tints[shape].length));
    mesh.count = tints[shape].length;
    tints[shape].forEach((c, i) => mesh.setColorAt(i, c));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // Steam neither casts nor takes shadow: it would stripe the road and darken itself.
    mesh.castShadow = mesh.receiveShadow = shape !== PUFF;
    mesh.frustumCulled = false; // instances span the planet
    mesh.layers.enable(INK_LAYER);
    group.add(mesh);
    return mesh;
  });
  draw(0, 0, true);

  return {
    group,
    /** What was built, for the record: counts, instances, and meshes (each is a colour, an ink and, but steam, a shadow draw). */
    info: {
      people: 1 + crowd.length + picnic.length + 1 + players.length + (low ? 1 : 0) + riders.length + 2,
      banners: banners.length,
      flags: flags.length,
      perches: nPerch,
      birds: birds.length + 3,
      leaves: nLeaves,
      puffs: nPuffs,
      instances: tints.reduce((n, t) => n + t.length, 0),
      meshes: meshes.length,
      draws: meshes.length * 3 - 1,
    },
    update(time: number, dt: number, lionDir: [number, number, number]) {
      streetOf(lionDir[0], lionDir[1], lionDir[2], lion);
      for (let i = 0; i < birds.length; i++) stepBird(birds[i], dt, perches, nPerch, lion.s, lion.o, sim);
      stepFlush(flush, dt, dog.s, dog.o, dog.heading, perches, nPerch, -4.0, -1.4, sim);
      for (let i = 0; i < nLeaves; i++) {
        leafAge[i] += dt;
        if (leafAge[i] >= leafLen[i] && (leafLen[i] > 0 || leafAge[i] >= 0)) dropLeaf(i, lion.s, lion.o);
      }
      draw(time, dt, false);
    },
    dispose() {
      for (const m of meshes!) m.dispose();
      for (const g of geometries) g.dispose();
      material.dispose();
    },
  };
}
