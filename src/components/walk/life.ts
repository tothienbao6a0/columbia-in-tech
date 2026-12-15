/**
 * Life on Morningside: the people, pigeons, squirrels and traffic of the
 * hero world, drawn the way the props are: a few clean rounded primitives in
 * the toon material, outlined by the ink pass.
 *
 * All of them are instances of five shapes (sphere, capsule, box, cylinder,
 * taper), so the whole cast is five draws (×3 with the ink and shadow
 * passes). People are person.ts's rig, each with a seeded look; animals and
 * vehicles are little rigs of their own. Each frame walks them in a fixed
 * order and writes one matrix per part. The order never depends on state,
 * so the first pass (with nothing to write to) counts the parts and fixes
 * their colours. How anything moves lives in life-motion.ts (and the
 * people's hands and stance in person.ts); this file only poses and places.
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
  LION_BODY,
  VEHICLE_WIDTH,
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
  streetHeading,
  streetFrame,
  streetOf,
  strideLength,
  stroll,
  trackPoint,
  wrapDelta,
  type Car,
  type Obstacle,
  type Idle,
  type Lawn,
  type Mover,
  type Pigeon,
  type Squirrel,
  type Stroll,
  type Track,
  type TrackPoint,
  type Vehicle,
} from './life-motion';
import { BOX, CAPSULE, CYLINDER, SPHERE, beat, createRig, gesture, holdArms, newAct, newBody, pickAppearance, rest, stance, taperGeometry, type PickOptions } from './person';
import { R, onLoop, propFrame } from './world';

type Three = typeof THREE_NS;
type M4 = THREE_NS.Matrix4;
type Color = THREE_NS.Color;

/* ── Palette: the scene's muted warm stone, Columbia blue, cream, navy, terracotta, sage (people's: person.ts) ── */

const CARS = ['#d0a54c', '#3a4a63', '#b5694f', '#8fa58a', '#6d8296'];
const MISC = {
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

export function createLife(THREE: Three, ramp: THREE_NS.Texture, opts: { small: boolean }) {
  const small = opts.small;
  const keep = <T extends { small?: boolean }>(list: readonly T[]) => (small ? list.filter((x) => x.small) : list.slice());
  const colors = new Map<string, Color>();
  const col = (hex: string) => {
    let c = colors.get(hex);
    if (!c) colors.set(hex, (c = new THREE.Color(hex)));
    return c;
  };

  /* ── Instancing: five shapes, one matrix per part, written in a fixed order ── */

  const tints: Color[][] = [[], [], [], [], []];
  const cursor = [0, 0, 0, 0, 0];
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

  /* ── People: person.ts's rig, each with a seeded look ────────────── */

  const rig = createRig(THREE, emit);
  const lookRand = rng(1907);
  const look = (opts: PickOptions) => rig.dress(pickAppearance(lookRand, opts));
  const body = newBody();
  const act = newAct();
  const J = { hip: new THREE.Matrix4(), knee: new THREE.Matrix4(), head: new THREE.Matrix4() };
  const hand = new THREE.Vector3();

  // Walkers (the one with a dog keeps a hand free for the lead), standers, students reading on the steps.
  // Looks are dealt over the whole cast before the small screen's cut, so everyone keeps theirs.
  const walkers = keep(WALKERS.map((w, i) => ({ ...w, look: look({ hands: !w.dog, student: i < 6 }), seed: i * 1.37, shift: 0 })));
  const standers = keep(STANDERS.map((s) => ({ ...s, look: look({ student: s.s < 100 }) })));
  const sitters = keep(
    SITTERS.map((s) => ({ ...s, look: rig.dress({ ...pickAppearance(lookRand, { student: true, hands: false }), book: true }), root: new THREE.Matrix4(), hip: 0, knee: 0 })),
  );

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
    const sims: Car[] = list.map((c, i) => ({ u: (len * (i + 0.15)) / list.length, v: c.cruise * 0.6, a: 0, cruise: c.cruise, length: c.length, width: VEHICLE_WIDTH[c.kind], distance: 0 }));
    return { t, specs: list, sims };
  });
  const tp0: TrackPoint = { s: 0, o: 0, heading: 0 };

  /** A vehicle from its root (ground under its centre, facing +z). */
  function vehicle(v: Vehicle, root: M4) {
    const glass = col(MISC.glass), wheel = col(MISC.wheel), light = col(MISC.light), brake = col(MISC.brake);
    if (v.kind === 'bus') {
      const L = v.length, W = VEHICLE_WIDTH.bus;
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
    const L = v.length, W = VEHICLE_WIDTH[v.kind], paint = col(CARS[v.kind === 'taxi' ? 0 : v.color]);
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
  /** The lion as traffic yields to it. */
  const lionBody: Obstacle = { s: 0, o: 0, heading: 0, ...LION_BODY };
  const st: Stroll = { s: 0, o: 0, heading: 0, distance: 0, k: 0 };
  const pose = newPose();
  const still = newPose();
  const mood: Idle = { sway: 0, nod: 0, talk: 0, glance: 0 };
  const root = new THREE.Matrix4(), aux = new THREE.Matrix4();
  const pigeonColor = { body: col(MISC.pigeon), head: col(MISC.pigeonHead), wing: col(MISC.pigeonWing), tail: col(MISC.pigeonTail) };
  const squirrelColor = { fur: col(MISC.squirrel), tail: col(MISC.squirrelTail) };
  const dogColor = { coat: col(MISC.dog), ear: col(MISC.dogEar), snout: col(MISC.dogSnout), lead: col(MISC.lead) };

  function draw(time: number, dt: number) {
    cursor.fill(0);

    // Walkers: a phone checked now and then, a coffee sipped, the dog's lead.
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      stroll(w.route, time, st);
      w.shift = approach(w.shift, sidestep(wrapDelta(lion.s - st.s), lion.o - (st.o + w.shift)), 4, dt);
      const o = Math.min(w.hi, Math.max(w.lo, st.o + w.shift));
      gait((st.distance / strideLength(w.look.h)) * TAU, st.k, pose);
      rest(body);
      body.lean = 0.05 * st.k;
      body.headPitch = 0.04;
      act.phone = beat(time, w.seed, 13, 0.45);
      act.sip = beat(time, w.seed + 0.4, 9, 0.2);
      act.read = 0;
      act.lead = w.dog ? (Math.cos(st.heading) > 0 ? 1 : -1) : 0;
      holdArms(w.look.a, pose, body, act);
      rootAt(st.s, o, st.heading, 0, root);
      rig.draw(w.look, root, pose, body);
      if (w === dogWalker) {
        hand.copy(rig.hand[act.lead > 0 ? 0 : 1]);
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

    // Standing about, talking: weight on one leg then the other, a hand that talks; the phone, the coffee when quiet.
    for (let i = 0; i < standers.length; i++) {
      const s = standers[i], a = s.look.a;
      idle(time, s.seed, mood);
      stance(time, s.seed, still);
      rest(body);
      body.headPitch = mood.nod - 0.05 * mood.talk;
      body.headYaw = 0.12 * Math.sin(time * 0.37 + s.seed * 2);
      gesture(time, s.seed, mood.talk, a.coffee ? 1 : -1, still, body);
      act.phone = (1 - mood.talk) * beat(time, s.seed, 12, 0.5);
      act.sip = (1 - mood.talk) * beat(time, s.seed + 0.5, 8, 0.2);
      act.read = 0;
      act.lead = 0;
      holdArms(a, still, body, act);
      rootAt(s.s, s.o, s.heading, 0, root);
      rig.draw(s.look, root, still, body);
    }

    // Reading on the steps; looking up now and then, sitting back with a gesture.
    for (let i = 0; i < sitters.length; i++) {
      const s = sitters[i];
      idle(time, s.seed, mood);
      still.hipL = s.hip + 0.03 * Math.sin(time * 0.4 + s.seed);
      still.hipR = s.hip - 0.03 * Math.sin(time * 0.4 + s.seed);
      still.kneeL = s.knee;
      still.kneeR = s.knee;
      still.armL = 0.25;
      still.armR = 0.55; // a forearm resting on the knee
      still.elbowL = 1.75;
      still.elbowR = 0.55;
      still.bob = 0;
      still.sway = mood.sway * 0.4;
      still.twist = 0.05 * Math.sin(time * 0.23 + s.seed);
      still.shift = 0;
      rest(body);
      body.lean = 0.26 - 0.2 * mood.glance;
      body.headPitch = -0.5 * mood.glance + mood.nod * 0.5;
      body.headYaw = mood.glance * 0.35 * Math.sin(s.seed * 3);
      gesture(time, s.seed, mood.glance, -1, still, body);
      act.phone = act.sip = 0;
      act.read = 1 - mood.glance;
      act.lead = 0;
      holdArms(s.look.a, still, body, act);
      rig.draw(s.look, s.root, still, body);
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

  /* ── Build: count once, then make the five instanced meshes ─────── */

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
    taperGeometry(THREE, segs),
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
    /** One frame: the lion's planet direction, and the way it faces (a tangent there) so traffic knows how much road it fills. */
    update(time: number, dt: number, lionDir: [number, number, number], lionHeading?: readonly number[]) {
      streetOf(lionDir[0], lionDir[1], lionDir[2], lion);
      lionBody.s = lion.s;
      lionBody.o = lion.o;
      if (lionHeading) lionBody.heading = streetHeading(lionDir, lionHeading);
      for (let i = 0; i < pigeons.length; i++) stepPigeon(pigeons[i], dt, lion.s, lion.o, sim);
      for (let i = 0; i < squirrels.length; i++) stepSquirrel(squirrels[i].q, dt, lion.s, lion.o, sim, squirrels[i].free);
      for (let f = 0; f < fleets.length; f++) {
        const fl = fleets[f];
        stepTraffic(fl.sims, fl.t, dt, lionBody);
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
