/**
 * The soul of the two cities: the little stories that make the hero world
 * feel lived in, after Abeto's Messenger. A saxophonist busking by the
 * Flatiron with a few people listening (one tosses a coin now and then); a
 * mother and her kid, who waves at the lion; cyclists on both streets; a
 * jogger on the Embarcadero and a big dog that lunges at the pigeons that
 * keep landing ahead of it; leaves drifting from the plane trees, steam from
 * the stack on Broadway, flags rippling, banners swaying on the lamp posts,
 * birds hopping between lamp tops, cornices and trees; and people glancing
 * at the lion as it passes.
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
import { HUB, PLAN, buildWorld } from './layout';
import {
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
  faceFor,
  crankAngle,
  flagAngles,
  flushPoint,
  glance,
  isBanner,
  isLantern,
  leafAt,
  leafLife,
  lungeCurve,
  newBird,
  newFlush,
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
import { QUIET, passed, whirl, type Shock } from './roar';
import { R, ZONES, propFrame } from './world';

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
  const headingTo = (s0: number, o0: number, s1: number, o1: number) => Math.atan2(o1 - o0, wrapDelta(s1 - s0));

  /** The square's axis, where the walk crosses toward the Flatiron. */
  const axisS = HUB.s;

  /* ── The busker by the Flatiron, on the paved crossing's edge ───── */

  const X = G.crossing;
  const busker = { s: axisS + X.half - 2.4, o: (X.from + X.to) / 2 + 0.8, heading: 0 };
  busker.heading = headingTo(busker.s, busker.o, axisS + 2, X.from + 0.5);
  const buskerLook = look(NO_HANDS, { h: 1.8, skin: '#7a4b33', hair: '#1d1a19', hairStyle: 'brim', beard: true, accent: '#3a3532', top: 'shirt', topColor: '#7a8a6a', rolled: true, bottom: 'trousers', bottomColor: '#2f3a4c', shoes: '#2e2c2b', scarf: false, headphones: false });
  // Listeners: one with a coffee, the coin tosser (hands free), one with a tote on her shoulder.
  const crowdSpec: { along: number; across: number; turn: number; seed: number; opts: PickOptions; spec: Partial<Appearance> }[] = [
    { along: 2.4, across: -1.05, turn: 0.25, seed: 0.7, opts: {}, spec: { h: 1.66, skin: '#f6dcc8', hair: '#cdb383', hairStyle: 'long', beard: false, top: 'sweater', topColor: '#e9dfc8', bottom: 'jeans', bottomColor: '#5b7391', shoes: '#efe9dc', coffee: true, phone: false, book: false, umbrella: false } },
    { along: 2.0, across: 0.1, turn: 0, seed: 2.9, opts: { hands: false }, spec: { h: 1.78, skin: '#b8805b', hair: '#2a2320', hairStyle: 'crop', top: 'coat', topColor: '#34445e', inner: '#e9dfc8', bottom: 'trousers', bottomColor: '#c2ae8c', shoes: '#6b4a35' } },
    { along: 2.5, across: 1.15, turn: -0.3, seed: 4.6, opts: {}, spec: { h: 1.62, skin: '#e2b38e', hair: '#4b3427', hairStyle: 'bun', beard: false, top: 'sweater', topColor: '#b8674f', bottom: 'skirt', bottomColor: '#34445e', tights: '#3a3532', shoes: '#2e2c2b', book: false, tote: true, coffee: false, phone: false, umbrella: false } },
  ];
  const crowd = (small ? crowdSpec.slice(0, 2) : crowdSpec).map((c) => {
    const s = busker.s + Math.cos(busker.heading) * c.along - Math.sin(busker.heading) * c.across;
    const o = busker.o + Math.sin(busker.heading) * c.along + Math.cos(busker.heading) * c.across;
    return { s, o, heading: headingTo(s, o, busker.s, busker.o) + c.turn * 0.3, seed: c.seed, look: look(c.opts, c.spec), yaw: 0 };
  });
  const tosser = crowd[1];

  /* ── A mother and her kid, stopped on the crossing to look up at the Flatiron ── */

  const kid = { s: axisS - 5.2, o: 13.2, heading: -Math.PI / 2 - 0.25, wave: 0, yaw: 0, look: look(NO_HANDS, { h: 1.12, head: 1.3, build: 1, skin: '#b8805b', hair: '#2a2320', hairStyle: 'crop', beard: false, top: 'hoodie', topColor: '#c9a24e', bottom: 'jeans', bottomColor: '#34445e', shoes: '#b5483c', glasses: false, scarf: false, headphones: false }) };
  const mother = { s: axisS - 5.9, o: 13.35, heading: -Math.PI / 2 + 0.2, yaw: 0, look: look(NO_HANDS, { h: 1.7, skin: '#b8805b', hair: '#2a2320', hairStyle: 'bun', beard: false, top: 'coat', topColor: '#8a4f3c', inner: '#e9dfc8', bottom: 'trousers', bottomColor: '#2f3a4c', shoes: '#2e2c2b', headphones: false }) };

  /* ── Cyclists on both streets, a jogger and a dog on the Embarcadero ── */

  const lanes = (name: string, lane: number): Track => {
    const z = zone(name);
    const t: Track = { a: z.from + 8, b: z.to - 8, lane, half: 0.5 };
    return { ...t, keep: roadKeepOuts(placed, t) };
  };
  const riders = [
    { track: lanes('broadway', 4.7), speed: 4.6, phase: 40, color: col(C.bikes[0]), shift: 0, yaw: 0, grip: { arm: 0.9, out: 0, elbow: 0.5 }, look: look({ hands: false }, { h: 1.76, skin: '#b8805b', hair: '#2a2320', hairStyle: 'beanie', accent: '#c9a24e', top: 'blazer', topColor: '#34445e', bottom: 'trousers', bottomColor: '#2f3a4c', shoes: '#efe9dc', tote: false, satchel: true, backpack: false }) },
    { track: lanes('hillside', 4.7), speed: 4.0, phase: 260, color: col(C.bikes[1]), shift: 0, yaw: 0, grip: { arm: 0.9, out: 0, elbow: 0.5 }, look: look({ hands: false }, { h: 1.7, skin: '#f6dcc8', hair: '#a8885e', hairStyle: 'long', beard: false, top: 'coat', long: false, topColor: '#6f7458', bottom: 'jeans', bottomColor: '#4c607a', shoes: '#2e2c2b', tote: false, satchel: true, backpack: false }) },
  ].slice(0, small ? 1 : 2);

  const rv = zone('embarcadero');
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
  let reader: THREE_NS.Vector3 | null = null;
  /** Flag panels and banner strips: how many boxes each cloth is cut into. */
  const PANELS = 6, STRIPS = 3;
  /** A second banner on the other side of each lamp's post, hung from its own arm, free to sway. */
  type Banner = { hinge: M4; arm: M4; w: number; h: number; d: number; s: number; o: number; seed: number; trim: ReturnType<typeof bannerTrim>; /** Where it hangs and the way its front faces; and 1 lettered for the front, −1 for whoever plays behind it. */ at: THREE_NS.Vector3; front: THREE_NS.Vector3; side: 1 | -1 };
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
    banners.push({ hinge, arm: arm.scale(ts.set(armLen, 0.045, 0.045)), w: pp.part.size[0], h: pp.part.size[1], d: pp.part.size[2] + 0.01, s: at.s, o: at.o, seed: banners.length * 1.37, trim: bannerTrim(pp.part.size[0], pp.part.size[1], STRIPS), at: hingeAt.clone(), front: az.clone(), side: 1 });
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
    const i = pickPerch(perches, nPerch, axisS, 12, 30, -1, sim);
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
  /** The roar the leaves are flying from. */
  const shock: Shock = { ...QUIET };
  const blown = { out: 0, up: 0, turn: 0, ds: 0, dO: 0 };
  /** How far the roar has thrown leaf i, which would be at (s, o). */
  function blow(i: number, s: number, o: number) {
    const ds = wrapDelta(s - shock.s), dO = o - shock.o, d = Math.hypot(ds, dO) || 1;
    whirl(passed(shock.age, d, shock.reach), d, (leafSeed[i] * 3.7) % 1, blown, shock.reach);
    blown.ds = (ds / d) * blown.out;
    blown.dO = (dO / d) * blown.out;
  }
  /** The roar is over: where each leaf was thrown is where it falls from now on. */
  function settleLeaves() {
    for (let i = 0; i < nLeaves; i++) {
      if (leafAge[i] < 0 || leafLen[i] <= 0) continue;
      leafAt(leafAge[i], leafH0[i], leafSeed[i], lf);
      blow(i, leafS[i] + lf.ds, leafO[i] + lf.dO);
      leafS[i] += blown.ds;
      leafO[i] += blown.dO;
    }
  }
  const pose = newPose();
  const mood: Idle = { sway: 0, nod: 0, talk: 0, glance: 0 };
  const bk: Busk = { sway: 0, lean: 0, bob: 0, tilt: 0, knee: 0 };
  const tz: Toss = { phase: TOSS_HAND, u: 0, arm: 0 };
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
    tyre: col(C.tyre), rim: col(C.rim), iron: col(C.iron), saddle: col(C.saddle),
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

    // ── The mother, and the kid, who waves when the lion comes near.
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
      rootAt(kid.s, kid.o, kid.heading, 0, root);
      rig.draw(kid.look, root, pose, body);
      mother.yaw = approach(mother.yaw, look2(mother.s, mother.o, mother.heading, 10, 1), 4, dt);
      standing(time, 2.2);
      rest(body);
      act.phone = act.sip = act.read = act.lead = 0;
      holdArms(mother.look.a, pose, body, act);
      body.headYaw = mother.yaw;
      rootAt(mother.s, mother.o, mother.heading, 0, root);
      rig.draw(mother.look, root, pose, body);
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

    // ── The jogger: a bouncing loop of the Embarcadero's promenade.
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
      let ls = leafS[i] + lf.ds, lo = leafO[i] + lf.dO;
      if (shock.age >= 0) {
        blow(i, ls, lo);
        ls += blown.ds;
        lo += blown.dO;
        lf.h += blown.up;
        lf.yaw += blown.turn;
      }
      rootAt(ls, lo, lf.yaw, lf.h, root);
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
      // One box is the mark on both faces, so from behind it reads backwards: a player gets the face he sees.
      const side = faceFor(reader, b.at, b.front), turned = side !== b.side;
      b.side = side;
      if (!all && !turned && Math.abs(wrapDelta(b.s - lion.s)) > 45) {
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
        part(BOX, K.cream, b.hinge, t.dx * b.side, y, z, t.sw, t.sh, b.d + 0.016, -th);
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
    dropLeaf(i, axisS, 0);
    if (leafLen[i] > 0) leafAge[i] = sim() * leafLen[i];
  }
  draw(0, 0, true);
  const group = new THREE.Group();
  group.name = 'soul';
  const material = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: ramp });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = withRim(withNearFade(shader.fragmentShader), 0.3);
  };
  material.customProgramCacheKey = () => 'walk-soul';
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
      people: 1 + crowd.length + 2 + riders.length + 2,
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
    /** One frame. `roar` is the lion's voice, if it has just used it (roar.ts); `eye` where a player looks from, null when nobody plays. */
    update(time: number, dt: number, lionDir: [number, number, number], roar: Shock = QUIET, eye: THREE_NS.Vector3 | null = null) {
      reader = eye;
      streetOf(lionDir[0], lionDir[1], lionDir[2], lion);
      if (shock.age >= 0 && roar.age < shock.age) settleLeaves();
      shock.age = roar.age;
      shock.s = roar.s;
      shock.o = roar.o;
      shock.reach = roar.reach;
      for (let i = 0; i < birds.length; i++) stepBird(birds[i], dt, perches, nPerch, lion.s, lion.o, sim, roar.age >= 0 && roar.age < 0.5);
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
