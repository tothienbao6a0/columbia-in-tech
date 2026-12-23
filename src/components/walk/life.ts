/**
 * Street life: the people, pigeons, squirrels and traffic of the
 * hero world, drawn the way the props are: a few clean rounded primitives in
 * the toon material, outlined by the ink pass.
 *
 * All of them are instances of five shapes (sphere, capsule, box, cylinder,
 * taper), so the whole cast is five draws (×3 with the ink and shadow
 * passes). People are person.ts's rig, each with a seeded look; animals are
 * little rigs of their own; the traffic is traffic.ts's. Each frame walks them in a fixed
 * order and writes one matrix per part. The order never depends on state,
 * so the first pass (with nothing to write to) counts the parts and fixes
 * their colours. How anything moves lives in life-motion.ts (and the
 * people's hands and stance in person.ts); this file only poses and places.
 */
import { withRim } from './rim';
import { withNearFade } from './fade';
import type * as THREE_NS from 'three';
import { INK_LAYER } from './ink';
import { buildWorld, isBlocked, placedProps } from './layout';
import {
  FLOCKS,
  LAWNS,
  PIGEON,
  PIGEON_FLY,
  STANDERS,
  TABLES,
  TAU,
  TRAFFIC,
  WALKERS,
  approach,
  cafeSeats,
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
  type Pose,
  type Idle,
  type Lawn,
  type Mover,
  type Pigeon,
  type Squirrel,
  type Stroll,
  type Track,
  type TrackPoint,
} from './life-motion';
import { BODY, BOX, CAPSULE, CYLINDER, PUSH, SPHERE, WHO, beat, createRig, gesture, holdArms, newAct, newBody, pickAppearance, rest, stance, taperGeometry, type Appearance, type Body, type Look, type PickOptions, type Who } from './person';
import { createTraffic } from './traffic';
import { QUIET, clearView, flinch, force, makeWay, passed, stepHop, stepSprings, type Hop, type Flinch, type Shock, type Springs } from './roar';
import { R, onLoop } from './world';

type Three = typeof THREE_NS;
type M4 = THREE_NS.Matrix4;
type Color = THREE_NS.Color;

/* ── Palette: the scene's muted warm stone, Columbia blue, cream, navy, terracotta, sage (people's: person.ts) ── */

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
  stroller: '#3f4e5c',
  strollerFrame: '#8a8f92',
  blanket: '#e9dfc8',
  child: '#cf9e78',
  wheel: '#2e3336',
};

/**
 * Someone about to be drawn: `who` numbers them (the same every frame), `root` stands them, `pose` and `body` are what
 * they were going to do. While he is played, play/crowd-view.ts writes over all three; at rest nobody asks.
 */
export type Cast = (who: number, look: Look, root: THREE_NS.Matrix4, pose: Pose, body: Body, sitting: boolean) => void;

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
  /** One of person.ts's regulars, or someone dealt from the seed; `over` is what the moment puts in their hands. */
  const look = (who?: Who, opts: PickOptions = {}, over: Partial<Appearance> = {}) =>
    rig.dress({ ...pickAppearance(lookRand, who ? { hands: false, back: false } : opts), ...(who ? WHO[who] : {}), ...over });
  const body = newBody();
  const act = newAct();
  const J = { hip: new THREE.Matrix4(), knee: new THREE.Matrix4(), head: new THREE.Matrix4() };
  const hand = new THREE.Vector3();

  // Looks are dealt over the whole cast before the small screen's cut, so everyone keeps theirs.
  // A dog or a stroller wants the hands free; a call wants a phone.
  const EMPTY: Partial<Appearance> = { coffee: false, glass: false, phone: false, umbrella: false };
  const walkers = keep(
    WALKERS.map((w, i) => ({
      ...w,
      look: look(w.who, {}, w.dog || w.stroller ? EMPTY : w.call ? { phone: true, umbrella: false } : {}),
      friend: w.beside ? { ...w.beside, look: look(w.beside.who) } : null,
      seed: i * 1.37,
      shift: 0,
    })),
  );
  const standers = keep(STANDERS.map((s) => ({ ...s, ds: 0, dO: 0, look: look(s.who, {}, s.glass ? { glass: true, coffee: false, phone: false } : s.call ? { phone: true } : {}) })));

  // At café tables, on the chairs the world draws.
  const placed = buildWorld();
  const cafes = placedProps().filter((p) => p.pl.prop === 'cafeTables');
  const ik = { hip: 0, knee: 0 };
  const sitters = keep(TABLES.map((t) => ({ ...t, looks: t.who.map((who) => look(who, {}, { coffee: true, phone: false, tote: false, satchel: false })) }))).flatMap((t) => {
    const cafe = cafes[t.cafe];
    if (!cafe) return [];
    const { frame, prop } = cafe, k = frame.scale ?? 1;
    const ox = new THREE.Vector3(...frame.x), oy = new THREE.Vector3(...frame.y), oz = new THREE.Vector3(...frame.z);
    return cafeSeats(prop.parts)
      .filter((c) => c.table === t.table)
      .slice(0, 2)
      .map((c, i) => {
        const L = t.looks[i], H = L.h, up = c.y * k + 0.045 * H; // the hip pivot above the seat
        legIK(BODY.thigh * H, BODY.shin * H, 0.19 * H, up - 0.05 - 0.036 * H, ik);
        const root = new THREE.Matrix4()
          .makeBasis(ox.clone().multiplyScalar(c.fz).addScaledVector(oz, -c.fx), oy, ox.clone().multiplyScalar(c.fx).addScaledVector(oz, c.fz))
          .setPosition(new THREE.Vector3(...frame.origin).addScaledVector(ox, c.x * k).addScaledVector(oz, c.z * k).addScaledVector(oy, up - BODY.hip * H));
        return { look: L, root, hip: ik.hip, knee: ik.knee, seed: t.seed + i * Math.PI };
      });
  });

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

  /** The bodies and wheels (traffic.ts), numbered fleet by fleet. */
  const traffic = createTraffic(THREE, ramp, fleets.flatMap((f) => f.specs));
  /** Each car on the street this frame, for the lion to vault, land on and set off. */
  const driven = fleets.flatMap((f, fi) => f.sims.map((_, i) => ({ fleet: fi, i, s: 0, o: 0, heading: 0, springs: { dip: 0, v: 0 } as Springs, hop: { y: 0, v: 0 } as Hop, honked: -1, by: null as M4 | null })));
  const honks: { s: number; o: number }[] = [];

  /* ── The frame ──────────────────────────────────────────────────── */

  const lion = { s: 0, o: 0 };
  const eye = { s: 0, o: 0 }; // where the camera stands from him, while he is played: people keep out of that line
  let seen = false;
  /** The lion as traffic yields to it. */
  let aboard = false; // he is on a roof: nobody brakes for him
  const lionBody: Obstacle = { s: 0, o: 0, heading: 0, ...LION_BODY };
  const st: Stroll = { s: 0, o: 0, heading: 0, distance: 0, k: 0 };
  const pose = newPose();
  const still = newPose();
  const mood: Idle = { sway: 0, nod: 0, talk: 0, glance: 0 };
  const other: Idle = { sway: 0, nod: 0, talk: 0, glance: 0 };
  const root = new THREE.Matrix4(), aux = new THREE.Matrix4();
  const pigeonColor = { body: col(MISC.pigeon), head: col(MISC.pigeonHead), wing: col(MISC.pigeonWing), tail: col(MISC.pigeonTail) };
  const squirrelColor = { fur: col(MISC.squirrel), tail: col(MISC.squirrelTail) };
  const dogColor = { coat: col(MISC.dog), ear: col(MISC.dogEar), snout: col(MISC.dogSnout), lead: col(MISC.lead) };

  /** Talking with someone alongside: `side` +1 has them on the left. Whoever talks gestures; both keep glancing over. */
  function chat(seed: number, side: number, m: Idle, p: typeof pose) {
    body.headYaw = side * (0.45 + 0.25 * (1 - m.talk));
    body.headPitch += m.nod;
    gesture(clock, seed, 0.7 * m.talk, side > 0 ? 1 : -1, p, body);
  }
  let cast: Cast | null = null;
  let clock = 0;
  let shock: Shock = QUIET, charge = 0;
  const fl: Flinch = { hop: 0, brace: 0 }, gave = { s: 0, o: 0 };
  /** Someone at (s, o), as the roar or a charging lion takes them: off their feet a moment, arms up, leaning off. Returns how high they are. */
  function startle(s: number, o: number, p: typeof pose): number {
    const d = shock.age >= 0 ? Math.hypot(wrapDelta(s - shock.s), o - shock.o) : Infinity, near = Math.hypot(wrapDelta(s - lion.s), o - lion.o);
    flinch(shock.age, Math.min(d, 99), near < 4.5 ? charge : 0, fl, shock.reach, shock.k);
    if (d === Infinity && fl.brace > 0) flinch(-1, near, charge, fl);
    if (fl.brace > 0.01) {
      const k = fl.brace;
      body.lean -= 0.24 * k;
      body.headPitch -= 0.1 * k;
      body.outL += 0.55 * k;
      body.outR += 0.55 * k;
      p.armL += (0.9 - p.armL) * k;
      p.armR += (0.9 - p.armR) * k;
      p.elbowL += (1.7 - p.elbowL) * k;
      p.elbowR += (1.7 - p.elbowR) * k;
    }
    return fl.hop;
  }

  function draw(time: number, dt: number) {
    cursor.fill(0);
    clock = time;
    let who = 0;

    // Walkers: a phone checked now and then or held to the ear, a coffee sipped, a stroller, the dog's lead, a friend alongside.
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      stroll(w.route, time, st);
      let aside = sidestep(wrapDelta(lion.s - st.s), lion.o - (st.o + w.shift), 2.6 + 0.15 * charge);
      if (seen && !aside) aside = clearView(wrapDelta(st.s - lion.s), st.o - lion.o, eye.s, eye.o, 1.1, gave).o;
      w.shift = approach(w.shift, aside, 4 + 0.4 * charge, dt);
      const o = Math.min(w.hi, Math.max(w.lo, st.o + w.shift));
      gait((st.distance / strideLength(w.look.h)) * TAU, st.k, pose);
      rest(body);
      body.lean = 0.05 * st.k;
      body.headPitch = 0.04;
      act.phone = w.call ? 0 : beat(time, w.seed, 13, 0.45);
      act.call = w.call ? 1 : 0;
      act.push = w.stroller ? 1 : 0;
      act.sip = beat(time, w.seed + 0.4, 9, 0.2);
      act.read = act.table = 0;
      // On a call the free hand talks too.
      if (w.call && !w.look.a.coffee) {
        idle(time, w.seed, mood);
        gesture(time, w.seed, 0.6 * mood.talk, -1, pose, body);
      }
      // The friend is on the +o side: to the right walking +s, to the left coming back.
      const side = w.friend ? -Math.cos(st.heading) * Math.sign(w.friend.o) : 0;
      if (w.friend) {
        idle(time, w.seed, mood);
        chat(w.seed, side, mood, pose);
        act.phone = 0;
      }
      act.lead = w.dog ? (Math.cos(st.heading) > 0 ? 1 : -1) : 0;
      holdArms(w.look.a, pose, body, act);
      rootAt(st.s, o, st.heading, startle(st.s, o, pose), root);
      cast?.(who++, w.look, root, pose, body, false);
      rig.draw(w.look, root, pose, body);
      if (w.stroller) stroller(w.look.h, root);
      if (w.friend) {
        const f = w.friend, seed = w.seed + Math.PI;
        gait((st.distance / strideLength(f.look.h)) * TAU + 1.1, st.k, pose);
        rest(body);
        body.lean = 0.05 * st.k;
        body.headPitch = 0.04;
        idle(time, seed, mood);
        chat(seed, -side, mood, pose);
        act.sip = (1 - mood.talk) * beat(time, seed + 0.4, 9, 0.2);
        holdArms(f.look.a, pose, body, act);
        rootAt(st.s, o + f.o, st.heading, startle(st.s, o + f.o, pose), root);
        cast?.(who++, f.look, root, pose, body, false);
        rig.draw(f.look, root, pose, body);
      }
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

    // Standing about, talking: weight on one leg then the other, a hand that talks, eyes on whoever is speaking; the phone, the drink when quiet.
    for (let i = 0; i < standers.length; i++) {
      const s = standers[i], a = s.look.a;
      idle(time, s.seed, mood);
      stance(time, s.seed, still);
      rest(body);
      body.headPitch = mood.nod - 0.05 * mood.talk;
      body.headYaw = 0.1 * Math.sin(time * 0.37 + s.seed * 2);
      for (let j = 0; j < standers.length; j++) {
        const q = standers[j];
        if (j === i || q.group !== s.group) continue;
        idle(time, q.seed, other);
        // How far to their left the speaker stands (heading grows to the right).
        const to = Math.atan2(q.o - s.o, q.s - s.s) - s.heading;
        body.headYaw -= 0.8 * other.talk * (1 - mood.talk) * Math.atan2(Math.sin(to), Math.cos(to));
      }
      body.headYaw = Math.max(-0.9, Math.min(0.9, body.headYaw));
      gesture(time, s.seed, mood.talk, a.coffee || a.glass ? 1 : -1, still, body);
      act.phone = s.call ? 0 : (1 - mood.talk) * beat(time, s.seed, 12, 0.35);
      act.call = s.call ? 1 : 0;
      act.sip = (1 - mood.talk) * beat(time, s.seed + 0.5, 8, 0.2);
      act.read = act.push = act.table = 0;
      act.lead = 0;
      holdArms(a, still, body, act);
      // The lion comes through: they part round it, and close up again after.
      makeWay(wrapDelta(s.s - lion.s), s.o - lion.o, 1.9 + 0.05 * charge, gave);
      if (seen && !gave.s && !gave.o) clearView(wrapDelta(s.s - lion.s), s.o - lion.o, eye.s, eye.o, 1.1, gave);
      const hurry = (gave.s || gave.o ? 7 : 1.6);
      s.ds = approach(s.ds, gave.s, hurry, dt);
      s.dO = approach(s.dO, gave.o, hurry, dt);
      rootAt(s.s + s.ds, s.o + s.dO, s.heading, startle(s.s, s.o, still), root);
      cast?.(who++, s.look, root, still, body, false);
      rig.draw(s.look, root, still, body);
    }

    // At a café table across from each other: one talks, the other listens over a coffee, a forearm along the table.
    for (let i = 0; i < sitters.length; i++) {
      const s = sitters[i];
      idle(time, s.seed, mood);
      still.hipL = s.hip + 0.02 * Math.sin(time * 0.4 + s.seed);
      still.hipR = s.hip - 0.02 * Math.sin(time * 0.4 + s.seed);
      still.kneeL = still.kneeR = s.knee;
      still.armL = still.armR = 0.4;
      still.elbowL = still.elbowR = 1.3;
      still.bob = still.shift = 0;
      still.sway = mood.sway * 0.4;
      still.twist = 0.04 * Math.sin(time * 0.23 + s.seed);
      rest(body);
      body.lean = 0.06 + 0.08 * mood.talk;
      body.headPitch = mood.nod;
      body.headYaw = 0.5 * mood.glance * Math.sin(s.seed * 3);
      act.phone = act.call = act.read = act.push = act.lead = 0;
      act.table = 1 - 0.8 * mood.talk;
      act.sip = (1 - mood.talk) * beat(time, s.seed + 0.5, 11, 0.2);
      holdArms(s.look.a, still, body, act);
      cast?.(who++, s.look, s.root, still, body, true);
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
    for (let f = 0, n = 0; f < fleets.length; f++) {
      const { t, sims } = fleets[f];
      for (let i = 0; i < sims.length; i++) {
        trackPoint(t, sims[i].u, tp0);
        rootAt(tp0.s, tp0.o, tp0.heading, 0.004 * Math.sin(sims[i].distance * 2.1 + i) + driven[n].hop.y, root);
        Object.assign(driven[n], { s: tp0.s, o: tp0.o, heading: tp0.heading });
        traffic.place(n, driven[n].by ?? root, sims[i].distance, driven[n].springs.dip);
        n++;
      }
    }

    if (meshes) for (let i = 0; i < meshes.length; i++) meshes[i].instanceMatrix.needsUpdate = true;
  }

  /** A bar from (x, y0, z0) to (x, y1, z1) in the parent. */
  const rod = (color: Color, parent: M4, x: number, y0: number, z0: number, y1: number, z1: number, d: number) =>
    part(CYLINDER, color, parent, x, (y0 + y1) / 2, (z0 + z1) / 2, d, Math.hypot(y1 - y0, z1 - z0), d, Math.atan2(z1 - z0, y1 - y0));

  /** A stroller at the hands (person.ts PUSH) of someone h metres tall, the child in it facing them. */
  function stroller(h: number, at: M4) {
    const y = (BODY.hip + BODY.waist + PUSH.y) * h, z = (PUSH.z + 0.025) * h, w = 0.22;
    const frame = col(MISC.strollerFrame), cloth = col(MISC.stroller), wheel = col(MISC.wheel);
    part(CYLINDER, wheel, at, 0, y, z, 0.035, 2 * w + 0.05, 0.035, 0, 0, Math.PI / 2);
    for (let s = -1; s <= 1; s += 2) {
      rod(frame, at, s * w, y, z, 0.13, z + 0.72, 0.028);
      rod(frame, at, s * w, 0.62, z + 0.3, 0.13, z + 0.16, 0.028);
      part(CYLINDER, wheel, at, s * (w + 0.03), 0.13, z + 0.16, 0.26, 0.05, 0.26, 0, 0, Math.PI / 2);
      part(CYLINDER, wheel, at, s * (w + 0.03), 0.1, z + 0.72, 0.2, 0.05, 0.2, 0, 0, Math.PI / 2);
    }
    // The carrycot, a blanket, the child's head at its far end, and the hood over it.
    part(CAPSULE, cloth, at, 0, 0.64, z + 0.42, 0.4, 0.84, 0.32, Math.PI / 2);
    part(SPHERE, col(MISC.blanket), at, 0, 0.74, z + 0.32, 0.33, 0.2, 0.48);
    part(SPHERE, col(MISC.child), at, 0, 0.84, z + 0.55, 0.17, 0.17, 0.17);
    part(SPHERE, cloth, at, 0, 0.86, z + 0.68, 0.42, 0.46, 0.34, -0.25);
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
  group.add(traffic.group);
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
  const spot = { s: 0, o: 0 };
  function carOver(s: number, o: number, margin: number): number {
    for (let i = 0; i < driven.length; i++) {
      const c = driven[i], ds = wrapDelta(s - c.s), dO = o - c.o;
      if (c.by) continue; // it is off somewhere being thrown about
      if (Math.abs(ds) > 7 || Math.abs(dO) > 7) continue;
      const ch = Math.cos(c.heading), sh = Math.sin(c.heading), size = traffic.sizes[i];
      if (Math.abs(ch * ds + sh * dO) < size.L / 2 + margin && Math.abs(ch * dO - sh * ds) < size.W / 2 + margin) return i;
    }
    return -1;
  }
  function honk(c: (typeof driven)[number]) {
    if (clock - c.honked < 1.2 && c.honked >= 0) return;
    c.honked = clock;
    honks.push({ s: c.s, o: c.o });
  }

  return {
    group,
    /** Hand the people to whoever directs them (null: back to their own mornings). They keep the material and shapes to draw more like them. */
    direct(to: Cast | null) {
      cast = to;
    },
    stock: { material, geometries },
    /** Is he riding on one of them? Then they drive on. */
    aboard: (on: boolean) => void (aboard = on),
    /**
     * The cars that drive, for him to ride, shove and send flying: where each stands on the street this frame, how big it
     * is drawn, and `by`: set, it is drawn there and waits (the ones behind it wait too), until it is null again.
     */
    cars: driven.map((c, i) => Object.assign(c, { size: traffic.sizes[i], speed: () => fleets[c.fleet].sims[c.i].v, brake: (k: number) => void (fleets[c.fleet].sims[c.i].v *= k) })),
    honk: (i: number) => honk(driven[i]),
    /** Which car's roof is under a point on the planet, or −1. */
    carUnder(dir: readonly number[], margin = 0): number {
      streetOf(dir[0], dir[1], dir[2], spot);
      return carOver(spot.s, spot.o, margin);
    },
    /** What was built, for the record: cast sizes, instances, and draws per pass. */
    info: {
      people: walkers.length + walkers.filter((w) => w.friend).length + standers.length + sitters.length,
      walkers: walkers.length,
      standers: standers.length,
      sitters: sitters.length,
      dogs: dogWalker ? 1 : 0,
      pigeons: pigeons.length,
      squirrels: squirrels.length,
      vehicles: fleets.reduce((n, f) => n + f.sims.length, 0),
      instances: tints.reduce((n, t) => n + t.length, 0),
      meshes: meshes.length,
      /** Drawn beside the cast's five meshes: a mesh a vehicle, and one of all their wheels. */
      traffic: traffic.draws,
    },
    /** The roof of the car driving over a point on the planet, metres up, or 0; widened by `margin`. */
    carAt(dir: readonly number[], margin = 0): number {
      streetOf(dir[0], dir[1], dir[2], spot);
      const i = carOver(spot.s, spot.o, margin);
      return i < 0 ? 0 : traffic.sizes[i].H;
    },
    /** The lion has come down on the car here: it sinks on its springs and says so. */
    landOn(dir: readonly number[], hard: number) {
      streetOf(dir[0], dir[1], dir[2], spot);
      const i = carOver(spot.s, spot.o, 0.6);
      if (i < 0) return;
      driven[i].springs.v += 1.2 + 1.4 * hard;
      honk(driven[i]);
    },
    /** Cars that sounded their horns this frame, and where. */
    honks: honks as readonly { s: number; o: number }[],
    /**
     * One frame: the lion's planet direction, and the way it faces (a tangent there) so traffic knows how much road it
     * fills. `speed` (m/s, 0 on its rounds) is how hard it is charging; `roar` its voice, if it has just used it;
     * `from` the planet direction he is watched from while he is played near the ground.
     */
    update(time: number, dt: number, lionDir: [number, number, number], lionHeading?: readonly number[], speed = 0, roar: Shock = QUIET, from: THREE_NS.Vector3 | null = null) {
      streetOf(lionDir[0], lionDir[1], lionDir[2], lion);
      if ((seen = !!from) && from) {
        streetOf(from.x, from.y, from.z, eye);
        eye.s = wrapDelta(eye.s - lion.s);
        eye.o -= lion.o;
      }
      honks.length = 0;
      shock = roar;
      charge = speed;
      const near = PIGEON.scare + 0.35 * speed;
      for (let i = 0; i < driven.length; i++) {
        const c = driven[i], d = Math.hypot(wrapDelta(c.s - roar.s), c.o - roar.o), t = passed(roar.age, d, roar.reach);
        if (t > 0 && t - dt <= 0) {
          c.springs.v += 1.3 * force(d, roar.reach);
          c.hop.v = Math.max(c.hop.v, 3.6 * roar.k * force(d, roar.reach)); // clean off its wheels
          honk(c);
        }
        const up = c.hop.y > 0;
        if (!stepHop(c.hop, dt).y && up) c.springs.v += 1.4;
        stepSprings(c.springs, dt);
      }
      lionBody.s = lion.s;
      lionBody.o = lion.o;
      if (lionHeading) lionBody.heading = streetHeading(lionDir, lionHeading);
      for (let i = 0; i < pigeons.length; i++) stepPigeon(pigeons[i], dt, lion.s, lion.o, sim, roar.age >= 0 && roar.age < 0.9 ? roar.reach + 2 : near);
      for (let i = 0; i < squirrels.length; i++) stepSquirrel(squirrels[i].q, dt, lion.s, lion.o, sim, squirrels[i].free);
      for (let f = 0; f < fleets.length; f++) {
        const fl = fleets[f];
        stepTraffic(fl.sims, fl.t, dt, aboard ? undefined : lionBody);
        for (const c of driven) if (c.by && c.fleet === f) fl.sims[c.i].v = fl.sims[c.i].a = 0;
      }
      draw(time, dt);
    },
    dispose() {
      for (const m of meshes!) m.dispose();
      for (const g of geometries) g.dispose();
      material.dispose();
      traffic.dispose();
    },
  };
}
