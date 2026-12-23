/**
 * The lion: a big male lion in the world's ink-and-toon look. Heavy
 * shoulders over a deep chest, a tucked waist, muscled haunches, broad paws,
 * a head carried low in front of the withers, and a mane with real volume
 * that streams and lags. It wears a Columbia-blue satchel.
 * Local frame: x to the lion's left, y up, z forward; one unit is 1.6 m.
 *
 * `lion-form.ts` sculpts it once, standing, as two skins (hide and hair) with
 * bone weights; `lion-motion.ts` holds the maths of how it moves. This file
 * builds the skeleton, hangs the skins on it and poses it each frame: two
 * draws, and no seams between a limb and the body for the ink to find.
 */
import type * as THREE_NS from 'three';
import { INK_LAYER } from './ink';
import { BIND, BONE, BONES, EAR, EYE, HEAD, HEAD_SIZE, HIP, JAW, MANE_BIND, MANE_RINGS, MANE_WAYS, NECK, PIVOT_Y, RINGS, SHOULDER, STAND, TAIL_LINK, TAIL_LINKS, TAIL_ROOT, form, type Colors, type Drawn } from './lion-form';
import {
  LEGS,
  LION_SCALE,
  TAIL_CURL,
  TAIL_REST,
  blendGait,
  blink,
  clamp,
  createBodyPose,
  createGaitBlend,
  createLeap,
  earFlick,
  gaitBody,
  gaitWeights,
  glance,
  groundPast,
  leapShape,
  pawPath,
  roarAt,
  smoothstep,
  solveLeg,
  spring,
  springStep,
  tailFlick,
  tailStep,
  toSegment,
  weightShift,
  type Frame,
  type Act,
  type TailDrive,
} from './lion-motion';
import { withRim } from './rim';
import type { V3 } from './sculpt';

type Three = typeof THREE_NS;

// ── The rig ──────────────────────────────────────────────────────────

/** What the host passes each frame. Speeds in metres, as the world has them. */
export type LionInput = {
  /** Metres covered over the ground so far, forward (+) and back. The paws keep time with it. */
  travel: number;
  /** Speed over the ground along the way it faces, m/s; picks the gait. */
  pace: number;
  /** Sideways speed, m/s, + = sliding to its right. */
  slip: number;
  /** Turning rate, rad/s, + = turning right. */
  turn: number;
  /** 0–1: digging in, paws braced and sliding. */
  skid: number;
  /** 0–1: coiled to spring. */
  coil: number;
  /** How far through a leap it is, 0..1, or −1 with its paws on something; and how big a leap, 0..1. */
  leap: number;
  power: number;
  /** How hard it came down this frame, 0..1 (0 = it did not). */
  landed: number;
  /** Seconds since a roar began, or −1. */
  roar: number;
  /** Seconds it has been filling its chest for one, or −1: it swells and shakes the longer it holds. */
  held?: number;
  /** Radians to its left to hold its head, and how surely, 0..1 (someone to look at); 0 and it looks where it likes. */
  look?: number;
  heed?: number;
  /** 0..1: the mane laid close along the crest of the neck, as it is when someone is near enough to see its edge. */
  sleek?: number;
  /** Something it does over the top of its gait (lion-motion.ts Act), or none. */
  act?: Act | null;
  /** Clock and frame time, seconds. */
  time: number;
  dt: number;
};

/** A lion standing still: spread over it what this frame changes. */
export const AT_REST: LionInput = { travel: 0, pace: 0, slip: 0, turn: 0, skid: 0, coil: 0, leap: -1, power: 1, landed: 0, roar: -1, time: 0, dt: 0 };

type Grown = { coat: Drawn; hair: Drawn; satchel: V3 };
export type LionColors = Record<keyof Colors, THREE_NS.Color>;
/** Sculpted once a page: the hero's lion and the footer's are the same animal. */
const grown = new Map<string, Grown>();

/** Sculpt the lion a part at a time (~30 ms each), so a load can give the page back in between; done at once if it has been already. */
export function* growLion(colors: LionColors): Generator<void, Grown> {
  const key = [colors.coat, colors.mane, colors.paper].map((c) => c.getHexString()).join();
  let made = grown.get(key);
  if (!made) {
    const rgb = (c: THREE_NS.Color): V3 => [c.r, c.g, c.b];
    made = yield* form({ coat: rgb(colors.coat), mane: rgb(colors.mane), paper: rgb(colors.paper) });
    grown.set(key, made);
  }
  return made;
}

export function createLion(THREE: Three, ramp: THREE_NS.Texture, colors: LionColors) {
  const growing = growLion(colors);
  let step = growing.next();
  while (!step.done) step = growing.next();
  const made = step.value;
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(d: T) => {
    disposables.push(d);
    return d;
  };

  /** Morning light catches the edges: less on the mane, whose locks all face out of it, so from behind every one is edge-on. */
  const toon = (name: string, rim: number) => {
    const m = keep(new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: ramp, vertexColors: true }));
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = withRim(shader.fragmentShader, rim);
    };
    m.customProgramCacheKey = () => name;
    return m;
  };

  // ── The skeleton ─────────────────────────────────────────────
  const bones: THREE_NS.Bone[] = [];
  const node = (parent: THREE_NS.Object3D, at: V3, index = -1) => {
    const b = new THREE.Bone();
    b.position.set(at[0], at[1], at[2]);
    parent.add(b);
    if (index >= 0) bones[index] = b;
    return b;
  };
  const both = <T,>(f: (s: number, i: number) => T): T[] => [f(1, 0), f(-1, 1)];

  const group = new THREE.Group();
  const body = node(group, [0, 0, 0]); // lifts, turns, pitches, leans
  body.rotation.order = 'YXZ';
  // The spine: the fore (chest, forelegs, neck) and hind (rump, hind legs,
  // tail) fold against each other about the middle of the back; the skin
  // between is shared by both (SPINE_SHARE), so it arches as one back.
  const fore = node(body, [0, PIVOT_Y, 0]), hind = node(body, [0, PIVOT_Y, 0]);
  fore.rotation.order = hind.rotation.order = 'YXZ';
  /** The trunk's own halves: these squash and stretch, and nothing hung from the spine does. */
  const trunk = [node(fore, [0, 0, 0], BONE.chest), node(hind, [0, 0, 0], BONE.rump)];

  type Leg = { hip: THREE_NS.Object3D; knee: THREE_NS.Object3D; ankle: THREE_NS.Object3D; paw: THREE_NS.Object3D; blade: THREE_NS.Object3D | null; x: number; y: number; z: number; stand: number; front: boolean };
  const legs: Leg[] = [];
  const BLADE: V3 = [0.103, 0.65 - PIVOT_Y, 0.2];
  for (const front of [true, false]) {
    const L = front ? LEGS.front : LEGS.hind, at = front ? SHOULDER : HIP, seg = front ? fore : hind, { angles } = front ? BIND.front : BIND.hind;
    both((side, i) => {
      const x = side * at.x, first = BONE.legs + (front ? 0 : 8) + 4 * i;
      const hip = node(seg, [x, at.y - PIVOT_Y, at.z], first);
      hip.rotation.order = 'ZXY';
      const knee = node(hip, [0, -L.upper, 0], first + 1), ankle = node(knee, [0, -L.lower, 0], first + 2), paw = node(ankle, [0, -L.foot, 0], first + 3);
      hip.rotation.x = angles[1];
      knee.rotation.x = angles[2];
      ankle.rotation.x = angles[3];
      paw.rotation.x = angles[4];
      // The shoulder blade turns about its top edge, under the skin of the withers.
      const blade = front ? node(seg, [side * BLADE[0], BLADE[1], BLADE[2]], BONE.blades + i) : null;
      legs.push({ hip, knee, ankle, paw, blade, x, y: at.y, z: at.z, stand: front ? STAND.front : STAND.hind, front });
    });
  }

  const neck = node(fore, NECK, BONE.neck), head = node(neck, HEAD, BONE.head);
  neck.rotation.order = head.rotation.order = 'YXZ';
  head.scale.setScalar(HEAD_SIZE);
  const jaw = node(head, JAW, BONE.jaw);
  const eyes = both((s, i) => {
    const eye = node(head, [s * EYE[0], EYE[1], EYE[2]], BONE.eyes + i);
    eye.rotation.set(-0.12, s * 0.56, s * 0.2);
    return eye;
  });
  const ears = both((s, i) => node(head, [s * EAR[0], EAR[1], EAR[2]], BONE.ears + i));

  /** The shoulders' part of the mane: it lies on the withers, following the neck only part of the way. */
  const mantle = node(fore, NECK, BONE.mantle);
  mantle.rotation.order = 'YXZ';
  const maneParents = [head, neck, mantle], stands = [[0, 0.65, 0.525], [0, 0.545, 0.26], [0, 0.545, 0.26]];
  for (let r = 0; r < MANE_RINGS; r++)
    MANE_BIND[r].forEach(({ joints: [a, b] }, w) => {
      const i = BONE.mane + (r * MANE_WAYS + w) * 2, k = r === 0 ? 1 / HEAD_SIZE : 1;
      const first = node(maneParents[r], [0, 1, 2].map((c) => (a.at[c] - stands[r][c]) * k) as unknown as V3, i);
      node(first, [0, 1, 2].map((c) => (b.at[c] - a.at[c]) * k) as unknown as V3, i + 1);
    });

  const tail: THREE_NS.Object3D[] = [];
  for (let i = 0; i < TAIL_LINKS; i++) {
    const link = node(i ? tail[i - 1] : hind, i ? [0, 0, -TAIL_LINK] : TAIL_ROOT, BONE.tail + i);
    link.rotation.order = 'YXZ';
    tail.push(link);
  }
  const anchor = made.satchel;
  const satchel = node(body, anchor, BONE.satchel);
  if (bones.length !== BONES || bones.includes(undefined as never)) throw new Error('lion: a bone is missing');

  // ── The skins ────────────────────────────────────────────────
  group.updateMatrixWorld(true);
  const skeleton = keep(new THREE.Skeleton(bones));
  const skin = (d: Drawn, material: THREE_NS.Material) => {
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(d.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3));
    g.setAttribute('color', new THREE.BufferAttribute(d.color, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(d.skinIndex, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(d.skinWeight, 4));
    g.setIndex(new THREE.BufferAttribute(d.index, 1));
    const m = new THREE.SkinnedMesh(g, material);
    m.castShadow = true;
    m.frustumCulled = false; // it moves out of its standing bounds
    group.add(m);
    m.bind(skeleton);
    return m;
  };
  const material = toon('lion', 0.34);
  skin(made.coat, material);
  const hair = toon('lion-mane', 0.12);
  hair.emissive.setRGB(0.15, 0.06, 0.017); // hair glows a little with the light in it: its shade stays warm, not slate
  hair.emissiveIntensity = 0.55;
  skin(made.hair, hair);

  const shine = keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), dot = keep(new THREE.SphereGeometry(0.0034, 8, 6));
  const shines = eyes.map((eye) => {
    const m = new THREE.Mesh(dot, shine);
    m.position.set(0.004, 0.0015, 0.0148);
    m.castShadow = true;
    eye.add(m);
    return m;
  });

  // ── Motion state: allocated once, reused every frame ─────────
  const weights = new Float64Array(3);
  const gait = createGaitBlend();
  const pose = createBodyPose();
  const leap = createLeap();
  const path = new Float64Array(4), past = new Float64Array(2), at = new Float64Array(3), ik = new Float64Array(5);
  const look = new Float64Array(3), roar = new Float64Array(3);
  const frame: Frame = { y: 0, pitch: 0, roll: 0, yaw: 0, pivotY: PIVOT_Y, segPitch: 0, segYaw: 0 };
  const tailOut = new Float64Array(TAIL_REST.length * 2);
  const tailDrive: TailDrive = { pitch: TAIL_REST[0], yaw: TAIL_CURL[0], curl: 1, bendPitch: 0, bendYaw: 0 };
  const tailSprings = Array.from({ length: TAIL_REST.length * 2 }, (_, i) => {
    // Start at rest: absolute angles are the running sums of the rest bends.
    const rest = i & 1 ? TAIL_CURL : TAIL_REST;
    let sum = 0;
    for (let k = 0; k <= i >> 1; k++) sum += rest[k];
    return spring(sum);
  });
  const lean = spring(), surge = spring(), settle = spring(), curve = spring(), squash = spring(), low = spring();
  const earBob = spring(), bagSwing = spring(0.05), bagTip = spring(), bagBob = spring();
  const headYaw = spring(), headPitch = spring();
  // The mane trails what it grows on: a set of springs for each ring and one more for the last tips, each slower than the one in front, so a turn of the head runs back through it.
  const trail = Array.from({ length: MANE_RINGS + 1 }, () => ({ x: spring(), y: spring(), z: spring() }));
  const wind = trail.map(() => new THREE.Vector3());
  /** Which paws are on the ground (1) or in the air (0), updated each frame. */
  const contacts = new Float64Array(4).fill(1);
  let lastTravel = NaN, lastPace = 0, cycle = 0, move = 0, stay = 0, inkFixed = false;
  const whole = new THREE.Euler(), turned = new THREE.Quaternion();
  const want = new THREE.Vector3(), rest = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();

  /** Turn each lock's two joints from the way they lie to the way they are blown: the whole mass leans with the wind, a slow ripple running back through it. */
  const nod = new Float64Array(MANE_RINGS);
  const layMane = (time: number, rush: number, flare: number, tremor: number, sleek = 0) => {
    for (let r = 0; r < MANE_RINGS; r++)
      for (let w = 0; w < MANE_WAYS; w++) {
        const { out, joints } = MANE_BIND[r][w], i = BONE.mane + (r * MANE_WAYS + w) * 2;
        for (let k = 0; k < 2; k++) {
          const { way } = joints[k], blow = wind[r + k], loose = (0.55 + 0.45 * k) * (r === 0 ? 0.7 : 1);
          const beat = time * (2.2 + 9 * rush) - r * 0.9 - k * 1.1, ripple = (Math.sin(beat - w * 0.5) * (0.015 + 0.075 * rush) + tremor * 0.05) * (0.4 + 0.6 * k);
          // Over the crest the last tips would stand up off the withers like a fin.
          const crest = r > 0 ? sleek * (0.3 + 0.35 * k) * Math.max(0, out[1]) * (1 - Math.min(1, flare * 2)) : 0;
          const up = -crest + flare * (0.75 - 0.25 * k) * (r === 2 ? 0.45 : 1) + ripple;
          rest.set(way[0], way[1], way[2]);
          want.set(way[0] + blow.x * loose + out[0] * up, way[1] + blow.y * loose + out[1] * up, way[2] + blow.z * loose);
          // Hair hangs from the back, not from the nose: as the neck goes down it does not stand up behind.
          const c = Math.cos(nod[r]), n = Math.sin(nod[r]), y = want.y;
          want.set(want.x, y * c + want.z * n, want.z * c - y * n).normalize();
          if (k === 0) bones[i].quaternion.copy(q0.setFromUnitVectors(rest, want));
          else bones[i + 1].quaternion.copy(q0.invert()).multiply(q1.setFromUnitVectors(rest, want));
        }
      }
  };
  layMane(0, 0, 0, 0);

  return {
    group,
    /** Where a rider sits: the withers and the back behind them move with this. */
    back: hind,
    /** The four paw nodes (front-left, front-right, hind-left, hind-right); their origins are the paws' middles. */
    paws: legs.map((l) => l.paw),
    contacts,
    /** Pose the lion for this frame, where it stands: the host raises the group in a leap and tips it up a wall. */
    update(s: LionInput) {
      // The host turns every part onto the ink layer; the eye highlights stay
      // off it so the outline pass doesn't swallow them into the pupil.
      if (!inkFixed) {
        for (const sh of shines) sh.layers.disable(INK_LAYER);
        inkFixed = true;
      }
      const num = (x: number, lo: number, hi: number) => clamp(Number.isFinite(x) ? x : 0, lo, hi);
      const dt = num(s.dt, 0, 0.1), time = Number.isFinite(s.time) ? s.time : 0;
      const pace = num(s.pace, -40, 40) / LION_SCALE, slip = num(s.slip, -20, 20) / LION_SCALE; // lion units/s
      const speed = Math.abs(pace) * LION_SCALE, turn = num(s.turn, -9, 9);
      const rush = smoothstep(6, 19, speed); // how flat out it is
      const skid = num(s.skid, 0, 1), coil = num(s.coil, 0, 1);
      const inAir = s.leap >= 0;
      leapShape(inAir ? s.leap : -1, s.power, leap);
      roarAt(Number.isFinite(s.roar) ? s.roar : -1, roar);

      // ── Gait phase: from ground actually covered, so paws keep pace ──
      let ground = (s.travel - lastTravel) / LION_SCALE;
      if (!Number.isFinite(ground) || Math.abs(ground) > 3) ground = 0; // first frame, or a teleport
      lastTravel = s.travel;
      gaitWeights(speed, weights);
      blendGait(weights, pace, gait);
      const going = clamp(speed / 0.5, 0, 1);
      move += (going - move) * (1 - Math.exp(-14 * dt));
      const idle = 1 - move;
      // Turning on the spot: quick steps in place, forepaws crossing over.
      const shuffle = clamp(Math.abs(turn) / 1.6, 0, 1) * idle;
      if (!inAir) cycle += (ground / gait.strideLength) * (1 - skid);
      cycle += Math.abs(turn) * dt * 0.5 * shuffle;
      cycle -= Math.floor(cycle);
      const step = Math.max(move, shuffle) * (1 - skid);
      gaitBody(cycle, weights, pose);
      stay += ((inAir ? 1 : 0) - stay) * (1 - Math.exp(-22 * dt)); // eased, so a leap folds back into the run
      const run = move * (1 - stay) * (1 - skid);

      // ── Whole-body springs: bank into turns, squat to drive off, brace to stop, soak up a landing ──
      const accel = dt > 0 ? ((pace - lastPace) / dt) * LION_SCALE : 0; // m/s²
      lastPace = pace;
      if (s.landed > 0) squash.v += 3.2 * num(s.landed, 0, 1);
      const bank = clamp(Math.atan2(turn * pace * LION_SCALE, 9.8 * 2.6), -0.5, 0.5);
      springStep(lean, bank * (inAir ? 0.6 : 1), 11, 0.62, dt);
      springStep(surge, clamp(accel * -0.0085, -0.2, 0.17), 13, 0.5, dt); // + nose down
      springStep(settle, weightShift(time) * 0.03 * idle, 2.2, 0.9, dt);
      springStep(curve, clamp(-turn * (0.1 + 0.05 * move), -0.42, 0.42), 11, 0.7, dt);
      springStep(squash, 0, 17, 0.55, dt);
      const drop = clamp(squash.x, -0.03, 0.17);
      const stalk = weights[0] * move;
      springStep(low, 0.055 * stalk + 0.03 * rush - 0.02 * idle, 6, 0.9, dt);

      const breath = Math.sin(time * 1.9);
      frame.y = (pose.y - gait.crouch) * run - 0.13 * coil - 0.075 * skid - drop + breath * 0.004 * idle - 0.05 * roar[0] - 0.02 * roar[1];
      frame.pitch = pose.pitch * run + surge.x * (1 - stay) + leap.pitch * 1 - 0.1 * skid + 0.1 * coil + drop * 0.5 - 0.07 * roar[0] + 0.05 * roar[1];
      frame.roll = lean.x + pose.roll * run + settle.x;
      // Drifting, it looks where it slides to.
      frame.yaw = clamp(-slip * 0.03, -0.35, 0.35) * move;
      const act = s.act && s.act.w > 0 ? s.act : null;
      if (act) {
        frame.y += act.y * act.w;
        frame.pitch += act.pitch * act.w;
        frame.roll += act.roll * act.w;
        frame.yaw += act.yaw * act.w;
      }
      const flex = (act ? act.flex * act.w : 0) + pose.flex * run + leap.flex + 0.32 * coil + 0.2 * skid + drop * 1.6 - 0.05 * roar[1];
      const side = curve.x + pose.sway * run;
      body.position.x = body.position.z = 0;
      body.position.y = frame.y;
      body.rotation.x = frame.pitch;
      body.rotation.y = frame.yaw;
      body.rotation.z = frame.roll;
      fore.rotation.x = flex * 0.5; // + arches: the chest drops…
      hind.rotation.x = -flex * 0.5; // …and so does the rump
      fore.rotation.y = side * 0.5;
      hind.rotation.y = -side * 0.5;

      // Squash and stretch the trunk (volume kept), with breathing on top.
      const long = 1 + leap.stretch - 0.05 * flex * run - drop * 0.4 - 0.07 * coil;
      const thin = 1 / Math.sqrt(long);
      const full = clamp(num(s.held ?? -1, -1, 9), 0, 1.2);
      const swell = 1 + breath * 0.012 * idle + (0.05 + 0.07 * full) * roar[0] + 0.012 * roar[2] + 0.012 * full * Math.sin(time * 60);
      for (const half of trunk) half.scale.set(thin * swell, thin * swell, long);

      // ── Legs: paw targets on the ground, reached by the leg's three bones ──
      for (let i = 0; i < 4; i++) {
        const leg = legs[i], L = leg.front ? LEGS.front : LEGS.hind, seg = leg.front ? fore : hind;
        pawPath(cycle - gait.offsets[i], gait.duty, gait.lift, leg.front, path);
        // The sweep lies along the way the ground goes past this leg: straight back at a run, across in a turn or a slide.
        groundPast(pace, slip, turn, leg.z, past);
        const gone = Math.hypot(past[0], past[1]) || 1, sweep = gait.sweep * Math.max(move, 0.3 * shuffle) * (1 - skid);
        // The hinds land well under the belly at a gallop, and the fores no further out than the leg can hold on to; at a stalk the paws come in under the middle, one print in front of the other.
        const home = leg.stand + (leg.front ? -0.05 : 0.055) * weights[2] * run;
        let tx = leg.x * (1 - 0.3 * run) - (past[0] / gone) * sweep * path[0];
        let tz = home - (past[1] / gone) * sweep * path[0];
        let ty = path[1] * step, fold = path[2] * step, down = step > 0.05 ? path[3] : 1;
        if (skid > 0) {
          // Digging in: forelegs braced out ahead, hinds under the belly.
          tz += (leg.front ? 0.13 : 0.17) * skid;
          tx += leg.x * 0.3 * skid;
        }
        if (coil > 0) tz += (leg.front ? -0.02 : 0.09) * coil;
        if (stay > 0.002) {
          const az = leg.stand + (leg.front ? leap.foreZ : leap.hindZ), ay = leg.front ? leap.foreY : leap.hindY, af = leg.front ? leap.foreFold : leap.hindFold;
          // Never quite a pair: one paw leads.
          const lead = (i & 1 ? 1 : -1) * (leg.front ? 0.03 : 0.025);
          tx += (leg.x * 0.85 - tx) * stay;
          tz += (az + lead - tz) * stay;
          ty += (Math.max(0, ay + lead * 0.8) - ty) * stay;
          fold += (af - fold) * stay;
          if (inAir) down = 0;
        }
        if (act) {
          const k = act.paws[i * 4 + 3] * act.w;
          tx += (act.paws[i * 4] - tx) * k;
          ty += (act.paws[i * 4 + 1] - ty) * k;
          tz += (act.paws[i * 4 + 2] - tz) * k;
          fold += (0.25 - fold) * k;
          if (k > 0.5 && act.paws[i * 4 + 1] > 0.06) down = 0;
        }
        contacts[i] = down > 0.5 ? 1 : 0;
        frame.segPitch = seg.rotation.x;
        frame.segYaw = seg.rotation.y;
        toSegment(tx, ty + L.pad, tz, frame, at);
        const pitched = frame.pitch + frame.segPitch;
        // On the ground the paw lies flat; in the air it hangs with the foot.
        const droop = clamp(fold, 0, 1.5) * (leg.front ? 0.9 : 0.7) * (contacts[i] ? 0 : 1);
        solveLeg(at[0] - leg.x, at[1] - (leg.y - PIVOT_Y), at[2] - leg.z, L, fold, -pitched + droop, ik);
        leg.hip.rotation.z = ik[0];
        leg.hip.rotation.x = ik[1];
        leg.knee.rotation.x = ik[2];
        leg.ankle.rotation.x = ik[3];
        leg.paw.rotation.x = ik[4];
        if (leg.blade) {
          const slide = pose.blade * (leg.x > 0 ? 1 : -1) * run;
          // It swings with the arm and rides up over the ribs as the leg takes the weight.
          leg.blade.rotation.x = clamp((ik[1] - BIND.front.angles[1]) * 0.3, -0.4, 0.4);
          leg.blade.position.y = BLADE[1] + slide + 0.022 * stalk + 0.02 * coil;
        }
      }

      // ── Head: scans when idle, looks into turns when moving, held level and low ──
      glance(time, look);
      const quiet = idle * (1 - coil) * (roar[0] + roar[1] > 0 ? 0 : 1);
      const heed = num(s.heed ?? 0, 0, 1);
      springStep(headYaw, look[0] * quiet * (1 - heed) + (num(s.look ?? 0, -1.2, 1.2) / 1.1) * heed - clamp(turn * 0.16, -0.5, 0.5), 9, 0.72, dt);
      springStep(headPitch, look[1] * quiet * (1 - heed), 5, 0.8, dt);
      const tilt = clamp(frame.pitch + fore.rotation.x, -0.7, 0.7);
      const bob = pose.nod * run;
      // The neck reaches: down and out in front at a stalk and a sprint, up when it stands, thrown forward in a roar.
      const reach = 0.42 * stalk + 0.14 * weights[2] * move + 0.35 * skid + 0.3 * coil + 0.25 * stay;
      neck.position.set(NECK[0], NECK[1] - low.x - 0.02 * roar[0], NECK[2] + 0.02 * weights[2] * move + 0.03 * roar[1] - 0.03 * roar[0]);
      neck.rotation.x = reach - 0.12 * idle - 0.55 * tilt - 0.4 * roar[0] + 0.32 * roar[1] + headPitch.x * 0.4;
      neck.rotation.y = headYaw.x * 0.45;
      head.rotation.x = -reach * 0.8 + 0.1 - 0.35 * tilt + bob + headPitch.x * 0.6 - 0.15 * roar[0] - 0.42 * roar[1] + 0.03 * roar[2];
      head.rotation.y = headYaw.x * 0.65;
      head.rotation.z = -frame.roll * 0.7 + Math.sin(time * 0.23 + 1) * 0.04 * idle - headYaw.x * 0.1;
      jaw.rotation.x = 0.72 * roar[1] + 0.05 * roar[2] + (0.07 + 0.04 * Math.sin(time * 9)) * rush + 0.035 * (0.5 + 0.5 * breath) * idle;
      if (act) {
        neck.rotation.x += 0.5 * act.nod * act.w;
        head.rotation.x += 0.5 * act.nod * act.w;
        neck.rotation.y += 0.4 * act.face * act.w;
        head.rotation.y += 0.6 * act.face * act.w;
        jaw.rotation.x = Math.max(jaw.rotation.x, 0.6 * act.jaw * act.w);
      }
      mantle.position.copy(neck.position);
      mantle.rotation.set(neck.rotation.x * 0.3, neck.rotation.y * 0.4, 0);

      // ── Mane: the wind of the run, and what the head has just done ──
      // Down in the neck frame turns with the neck; near enough, along y.
      const bobY = frame.y - tilt * 0.3 + (inAir ? 0.22 * (0.5 - s.leap) : 0);
      const windY = -0.1 * rush, windZ = -clamp(pace * 0.05, -0.2, 0.62), windX = clamp(turn * 0.12 + slip * 0.06, -0.5, 0.5) + headYaw.x * 0.2;
      for (let k = 0; k < trail.length; k++) {
        const t = trail[k], w = 13 - 2.4 * k, z = 0.42 - 0.04 * k;
        springStep(t.x, windX, w, z, dt);
        springStep(t.z, windZ, w, 0.6, dt);
        springStep(t.y, bobY * 4, w, z, dt); // the lag of this spring, not where it is, is what shows
        wind[k].set(t.x.x, clamp((t.y.x - bobY * 4) * 0.8, -0.25, 0.2) + windY, t.z.x);
      }
      // Gathered for the next stride the whole forehand tips down, and the hair on it would stand up into a crown.
      const tip = Math.max(0, body.rotation.x + fore.rotation.x);
      nod[0] = 0.7 * clamp(neck.rotation.x + head.rotation.x, -0.5, 0.9) + 0.4 * tip;
      nod[1] = 0.75 * neck.rotation.x + 0.8 * tip;
      nod[2] = 0.3 * mantle.rotation.x + 1.15 * tip;
      layMane(time, rush, 0.85 * roar[1] + 0.1 * coil - 0.1 * roar[0], roar[2], num(s.sleek ?? 0, 0, 1));

      // Blink every few seconds and whenever the head turns to a new look; narrow at a sprint and in a roar.
      const shut = Math.max(blink(time, idle > 0.5 ? look[2] : 99), 0.4 * roar[1]);
      for (let i = 0; i < eyes.length; i++) eyes[i].scale.y = 1 - 0.9 * shut;

      // Ears: pinned back at speed and in a roar, flick now and then.
      springStep(earBob, bobY, 18, 0.28, dt);
      const earJig = clamp(earBob.x - bobY, -0.05, 0.05), pinned = Math.max(rush, roar[1], 0.6 * stalk);
      for (let i = 0; i < 2; i++) {
        const sd = i === 0 ? 1 : -1, flick = earFlick(time, i) * (0.3 + 0.7 * idle);
        ears[i].rotation.set(-0.5 * pinned - flick * 0.5 - earJig * 4, 0, -sd * (0.3 * pinned + flick * 0.35));
      }

      // Tail: a spring chain. The root carries the gait (low at a stalk, streaming at a gallop, a rudder in a turn) and lashes when it stands.
      const lash = Math.sin(time * 1.7) * 0.3 + tailFlick(time) * 0.95;
      tailDrive.pitch = TAIL_REST[0] + pose.tailLift * run + 0.75 * stay * (1 - (inAir ? s.leap : 0)) + 0.4 * skid + 0.35 * coil + 0.35 * roar[1] + 0.22 * Math.min(1.5, Math.abs(turn)) * move; // up in a turn, or the lean would trail it through the road
      tailDrive.yaw = TAIL_CURL[0] * (1 - run) + pose.tailSway * run + lash * idle + turn * 0.16 * move;
      tailDrive.curl = 1 - 0.75 * Math.max(weights[2] * run, stay) - 0.3 * stalk;
      tailDrive.bendPitch = -0.03 * weights[2] * run + 0.05 * stay;
      tailDrive.bendYaw = turn * 0.045 * move + lash * 0.12 * idle;
      tailStep(tailSprings, tailDrive, dt, tailOut);
      for (let i = 0; i < tail.length; i++) {
        tail[i].rotation.x = tailOut[2 * i];
        tail[i].rotation.y = tailOut[2 * i + 1];
      }

      // Satchel: a pendulum on the strap. It tries to hang plumb as the body
      // leans and pitches, and bounces on the gait, always a beat late.
      springStep(bagSwing, 0.05 - frame.roll * 0.85 + 0.25 * rush, 10, 0.24, dt);
      springStep(bagTip, -frame.pitch * 0.85 + 0.2 * rush, 9, 0.25, dt);
      springStep(bagBob, bobY, 14, 0.3, dt);
      if (s.act && (s.act.spin || s.act.over || s.act.flip)) {
        // About the middle of him, not his paws.
        const { spin, over, flip } = s.act, c = 0.5, lx = body.position.x, ly = body.position.y - c, ca = Math.cos(over), sa = Math.sin(over), cf = Math.cos(flip), sf = Math.sin(flip);
        whole.set(flip, spin, over, 'YXZ');
        turned.setFromEuler(whole);
        body.quaternion.premultiply(turned);
        const y = lx * sa + ly * ca, z = y * sf, x = lx * ca - ly * sa;
        body.position.set(x * Math.cos(spin) + z * Math.sin(spin), c + y * cf, z * Math.cos(spin) - x * Math.sin(spin));
      }
      satchel.rotation.z = Math.max(0, bagSwing.x);
      satchel.rotation.x = bagTip.x;
      satchel.position.y = anchor[1] + clamp(bagBob.x - bobY, -0.03, 0.03);
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
