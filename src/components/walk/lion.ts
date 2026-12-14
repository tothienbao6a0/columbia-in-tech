/**
 * The courier: a chibi lion with a big tufted mane and a Columbia-blue
 * satchel, built from a few smooth primitives in the world's toon material so
 * the ink pass draws one clean line around each form. Local frame: x to the
 * lion's left, y up, z forward; one unit is roughly the lion's length.
 *
 * The maths lives in lion-motion.ts; this file builds the rig and wires it.
 * Rig: body (lifts, pitches, leans) → fore and hind spine segments (flex
 * against each other) → hips → knee → paw on each leg, head and mane on the
 * fore, tail on the hind, satchel and strap on the body.
 *
 * update() blends four ways of moving by speed, with springs carried between
 * frames for everything that lags:
 * - idle: breathing, weight settling from paw to paw, ear flicks, a lazy tail
 *   swish with the odd flick, a look around now and then (with a blink as the
 *   head turns);
 * - walk: four-beat, three paws down, a side-to-side sway and a nod;
 * - trot: diagonal pairs, the body dipping at each mid-stance;
 * - gallop: a rotary bound, the spine arching and stretching, the body
 *   rocking nose-up then nose-down, the head held steadier than the body;
 * paws are placed by two-bone IK so planted paws stay put on the ground, and
 * the mane, satchel, ears and tail spring along behind; the body leans into
 * turns and dips its nose as it speeds up; a jump crouches, stretches off the
 * ground, tucks, reaches for the landing and squashes into it.
 */
import { withRim } from './rim';
import type * as THREE_NS from 'three';
import { INK_LAYER } from './ink';
import {
  GROUND_PER_STRIDE,
  LEG,
  LION_SCALE,
  TAIL_CURL,
  TAIL_REST,
  blendGait,
  blink,
  clamp,
  createBodyPose,
  createGaitBlend,
  createJumpShape,
  earFlick,
  gaitBody,
  gaitWeights,
  glance,
  hipInGround,
  jumpShape,
  pawPath,
  reachFrom,
  spring,
  springStep,
  tailFlick,
  tailStep,
  weightShift,
  type TailDrive,
} from './lion-motion';

type Three = typeof THREE_NS;
type V3 = [number, number, number];

const TAU = Math.PI * 2;
const TAIL_LINK = 0.075;
/** The body rides this high above the rig's origin at rest, so the legs stand with a little bend. */
const BODY_Y = 0.02;
/** Height (in the body) the fore and hind spine segments pivot about. */
const PIVOT_Y = 0.43;
/** Hip height in the body. */
const HIP_Y = 0.38;

/** What the host passes each frame. */
export type LionInput = {
  /** The game's stride accumulator (game.ts: +110 per radian walked). */
  stride: number;
  /** Speed, 0..1 of top speed, eased. Picks the gait. */
  speed: number;
  /** Ground actually covered this step, fraction of top speed (game.moving). */
  moving: number;
  /** Turning rate, rad/s, + = turning right. */
  turn: number;
  /** Jump phase 0..1, or −1 when not jumping. */
  jump: number;
  carrying: boolean;
  /** Clock and frame time, seconds. */
  time: number;
  dt: number;
};

export function createLion(THREE: Three, ramp: THREE_NS.Texture, colors: { coat: THREE_NS.Color; mane: THREE_NS.Color; paper: THREE_NS.Color }) {
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(d: T) => {
    disposables.push(d);
    return d;
  };
  const toon = (c: THREE_NS.Color) => {
    const m = new THREE.MeshToonMaterial({ color: c, gradientMap: ramp });
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = withRim(shader.fragmentShader, 0.45); // morning light catching the mane's edge
    };
    m.customProgramCacheKey = () => 'morningside-lion';
    return keep(m);
  };

  // ── Palette ──────────────────────────────────────────────────
  const coat = toon(colors.coat);
  const mane = toon(colors.mane);
  const maneTip = toon(colors.mane.clone().lerp(colors.coat, 0.5));
  const paper = toon(colors.paper);
  const dark = toon(new THREE.Color('#2e2a28'));
  const earInner = toon(colors.coat.clone().lerp(colors.paper, 0.55));
  const bagColor = new THREE.Color('#8fc0e0');
  const bag = toon(bagColor);
  const strap = toon(new THREE.Color('#e0a93a')); // the one saturated accent: a mustard strap and buckle, so the courier pops
  const shine = keep(new THREE.MeshBasicMaterial({ color: 0xffffff }));

  // ── Shared geometry: a few smooth shapes, scaled per part ────
  const sphereGeo = keep(new THREE.SphereGeometry(1, 22, 14));
  const boxGeo = keep(new THREE.BoxGeometry(1, 1, 1));
  // A tuft: a teardrop on +y, round at the root (y = 0), pointed at the tip
  // (y = 1), one unit across at its widest.
  const tuftProfile: THREE_NS.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = Math.pow(i / 14, 1.4);
    tuftProfile.push(new THREE.Vector2(1.22 * Math.sqrt(t) * Math.pow(1 - t, 0.85), t));
  }
  const tuftGeo = keep(new THREE.LatheGeometry(tuftProfile, 14));

  const mesh = (geo: THREE_NS.BufferGeometry, m: THREE_NS.Material, parent: THREE_NS.Object3D, at: V3, scale?: V3) => {
    const o = new THREE.Mesh(geo, m);
    o.castShadow = true;
    o.position.set(at[0], at[1], at[2]);
    if (scale) o.scale.set(scale[0], scale[1], scale[2]);
    parent.add(o);
    return o;
  };
  const ball = (m: THREE_NS.Material, parent: THREE_NS.Object3D, at: V3, r: V3) => mesh(sphereGeo, m, parent, at, r);
  const node = (parent: THREE_NS.Object3D, at: V3) => {
    const g = new THREE.Group();
    g.position.set(at[0], at[1], at[2]);
    parent.add(g);
    return g;
  };
  const yAxis = new THREE.Vector3(0, 1, 0);
  const aim = new THREE.Vector3();
  /** A tuft rooted at `root`, pointing along `dir`, `w` across and `len` long. */
  const tuft = (m: THREE_NS.Material, parent: THREE_NS.Object3D, root: V3, dir: V3, w: number, len: number) => {
    const o = mesh(tuftGeo, m, parent, root, [w, len, w]);
    o.quaternion.setFromUnitVectors(yAxis, aim.set(dir[0], dir[1], dir[2]).normalize());
    return o;
  };

  const group = new THREE.Group();
  const body = node(group, [0, BODY_Y, 0]); // lifts, pitches, leans
  // The spine: the fore (chest, forelegs, head) and hind (rump, hind legs,
  // tail) pitch against each other about the middle of the back.
  const fore = node(body, [0, PIVOT_Y, 0]);
  const hind = node(body, [0, PIVOT_Y, 0]);
  const inFore = (y: number) => y - PIVOT_Y;

  // ── Torso: pear-shaped, deep chest in front, round rump behind ─
  const torsoGeo = keep(new THREE.CapsuleGeometry(0.18, 0.24, 8, 20));
  const torso = mesh(torsoGeo, coat, body, [0, 0.43, -0.02]);
  torso.rotation.x = Math.PI / 2; // its length (local y) runs along z; local z is height
  const chest = ball(coat, fore, [0, inFore(0.42), 0.15], [0.17, 0.17, 0.17]);
  const rump = ball(coat, hind, [0, inFore(0.43), -0.13], [0.205, 0.19, 0.19]);

  // ── Legs: hip → upper leg → knee → lower leg → paw with pale toes ─
  const upperGeo = keep(new THREE.CapsuleGeometry(0.068, 0.09, 6, 14));
  const lowerGeo = keep(new THREE.CapsuleGeometry(0.06, 0.09, 6, 14));
  type Leg = { hip: THREE_NS.Group; knee: THREE_NS.Group; paw: THREE_NS.Group; x: number; z: number; front: boolean; seg: THREE_NS.Group };
  const legs: Leg[] = [];
  for (const [x, z, front] of [
    [0.1, 0.18, true],
    [-0.1, 0.18, true],
    [0.12, -0.17, false],
    [-0.12, -0.17, false],
  ] as const) {
    const seg = front ? fore : hind;
    const hip = node(seg, [x, inFore(HIP_Y), z]);
    if (!front) ball(coat, hip, [Math.sign(x) * 0.02, -0.03, 0], [0.07, 0.1, 0.1]); // haunch
    mesh(upperGeo, coat, hip, [0, -LEG.upper / 2, 0]);
    const knee = node(hip, [0, -LEG.upper, 0]);
    mesh(lowerGeo, coat, knee, [0, -LEG.lower / 2, 0]);
    const paw = node(knee, [0, -LEG.lower, 0]);
    ball(coat, paw, [0, -0.03, 0.02], [0.07, 0.046, 0.085]);
    ball(paper, paw, [0, -0.047, 0.08], [0.056, 0.03, 0.042]);
    legs.push({ hip, knee, paw, x, z, front, seg });
  }

  // ── Head: face, muzzle, eyes, ears, and the mane around it all ─
  const HEAD_Y = inFore(0.64);
  const head = node(fore, [0, HEAD_Y, 0.34]);
  head.scale.setScalar(1.1); // chibi: the head and mane run big
  ball(coat, head, [0, 0, 0.07], [0.152, 0.138, 0.138]);
  ball(paper, head, [0.033, -0.042, 0.185], [0.05, 0.042, 0.042]);
  ball(paper, head, [-0.033, -0.042, 0.185], [0.05, 0.042, 0.042]);
  ball(dark, head, [0, -0.01, 0.222], [0.032, 0.02, 0.018]); // nose
  // A small smile: two thin dark strokes under the muzzle, corners up.
  for (const s of [1, -1]) {
    const stroke = mesh(boxGeo, dark, head, [s * 0.022, -0.083, 0.205], [0.036, 0.006, 0.006]);
    stroke.rotation.z = s * 0.45;
  }
  const eyes: THREE_NS.Group[] = [];
  const shines: THREE_NS.Mesh[] = [];
  for (const s of [1, -1]) {
    const eye = node(head, [s * 0.058, 0.03, 0.19]);
    ball(dark, eye, [0, 0, 0], [0.022, 0.028, 0.014]);
    shines.push(ball(shine, eye, [s * 0.006 + 0.002, 0.01, 0.012], [0.007, 0.007, 0.004]));
    eyes.push(eye);
  }
  const ears: THREE_NS.Group[] = [];
  for (const s of [1, -1]) {
    const a = Math.PI / 2 - s * 0.63;
    const ear = node(head, [Math.cos(a) * 0.135, 0.02 + Math.sin(a) * 0.135, 0.03]);
    ball(coat, ear, [0, 0.025, 0], [0.05, 0.045, 0.024]);
    ball(earInner, ear, [0, 0.022, 0.016], [0.03, 0.026, 0.01]);
    ears.push(ear);
  }

  // The mane: a dark ball behind the face and three rings of tufts radiating
  // from it, so from behind it reads as one big round, layered ruff.
  const maneRig = node(head, [0, 0.02, 0]);
  ball(mane, maneRig, [0, 0, -0.04], [0.19, 0.19, 0.16]);
  const ring = (n: number, r0: number, z0: number, tilt: number, offset: number, w: number, len: number, light: (i: number) => boolean) => {
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + offset + (i * TAU) / n;
      const wobble = 1 + 0.12 * Math.sin(i * 2.3 + n);
      const c = Math.cos(a), sn = Math.sin(a);
      tuft(light(i) ? maneTip : mane, maneRig, [c * r0, sn * r0, z0], [c * Math.cos(tilt), sn * Math.cos(tilt), -Math.sin(tilt)], w, len * wobble);
    }
  };
  ring(10, 0.12, 0.0, 0.3, Math.PI / 10, 0.11, 0.14, (i) => i % 3 === 1); // framing the face
  ring(8, 0.1, -0.07, 0.8, 0, 0.13, 0.15, (i) => i % 4 === 2); // behind it
  ring(4, 0.05, -0.12, 1.2, Math.PI / 4, 0.12, 0.12, (i) => i === 0); // the back of the ruff

  // ── Tail: an S-curve of tapering links ending in a dark tuft ───
  const tail: THREE_NS.Group[] = [];
  let tailParent: THREE_NS.Object3D = node(hind, [0, inFore(0.5), -0.29]);
  TAIL_REST.forEach((_, i) => {
    const link = node(tailParent, i === 0 ? [0, 0, 0] : [0, 0, -TAIL_LINK]);
    const r = 0.026 - i * 0.002;
    const bone = mesh(keep(new THREE.CapsuleGeometry(r, TAIL_LINK - r, 4, 10)), coat, link, [0, 0, -TAIL_LINK / 2]);
    bone.rotation.x = Math.PI / 2;
    link.rotation.set(TAIL_REST[i], TAIL_CURL[i], 0);
    tail.push(link);
    tailParent = link;
  });
  tuft(mane, tailParent, [0, 0, -TAIL_LINK + 0.01], [0, 0, -1], 0.09, 0.13);

  // ── Satchel: Columbia blue, cream flap, strap around the chest ─
  const strapRing = mesh(keep(new THREE.TorusGeometry(0.205, 0.014, 8, 48)), strap, body, [0, 0.45, 0.06], [1, 1.18, 1]);
  strapRing.rotation.x = -0.6;
  const SATCHEL_Y = 0.47;
  const satchel = node(body, [0.2, SATCHEL_Y, -0.02]);
  mesh(boxGeo, bag, satchel, [0.055, -0.1, 0], [0.1, 0.15, 0.19]);
  mesh(boxGeo, paper, satchel, [0.111, -0.065, 0], [0.012, 0.085, 0.2]); // flap
  mesh(boxGeo, strap, satchel, [0.119, -0.095, 0], [0.008, 0.026, 0.032]); // buckle

  // The letter it carries, tucked in the satchel's open top.
  const letter = mesh(boxGeo, paper, satchel, [0.036, -0.005, 0.015], [0.02, 0.12, 0.16]);
  letter.rotation.set(-0.12, 0, -0.28);

  // ── Motion state: allocated once, reused every frame ─────────
  const weights = new Float64Array(3);
  const gait = createGaitBlend();
  const pose = createBodyPose();
  const jump = createJumpShape();
  const path = new Float64Array(4);
  const hipAt = new Float64Array(3);
  const ik = new Float64Array(2);
  const look = new Float64Array(3);
  const tailOut = new Float64Array(TAIL_REST.length * 2);
  const tailDrive: TailDrive = { pitch: TAIL_REST[0], yaw: TAIL_CURL[0], curl: 1, bendPitch: 0, bendYaw: 0 };
  const tailSprings = Array.from({ length: TAIL_REST.length * 2 }, (_, i) => {
    // Start at rest: absolute angles are the running sums of the rest bends.
    const rest = i & 1 ? TAIL_CURL : TAIL_REST;
    let sum = 0;
    for (let k = 0; k <= i >> 1; k++) sum += rest[k];
    return spring(sum);
  });
  const lean = spring(), surge = spring(), settle = spring();
  const heave = spring(BODY_Y), earBob = spring(BODY_Y), bagBob = spring(BODY_Y);
  const maneRoll = spring(), maneYaw = spring();
  const bagSwing = spring(0.08), bagTip = spring();
  const headYaw = spring(), headPitch = spring();
  /** Which paws are on the ground (1) or in the air (0), updated each frame. */
  const contacts = new Float64Array(4).fill(1);
  let lastStride = NaN;
  let lastSpeed = 0;
  let cycle = 0;
  let move = 0;
  let pace = 0;

  /** update()'s return value, reused every frame. */
  const result = { lift: 0 };

  let inkFixed = false;

  return {
    group,
    letter,
    /** The four paw nodes (front-left, front-right, hind-left, hind-right); their origins are the ankles. */
    paws: legs.map((l) => l.paw),
    contacts,
    /**
     * Pose the lion for this frame. Returns `lift`: world metres the host
     * should raise the group along its up (the jump's arc; 0 otherwise). The
     * returned object is reused: read it, don't keep it.
     */
    update(s: LionInput): { lift: number } {
      // The host turns every part onto the ink layer; the eye highlights stay
      // off it so the outline pass doesn't swallow them into the pupil.
      if (!inkFixed) {
        for (const sh of shines) sh.layers.disable(INK_LAYER);
        inkFixed = true;
      }
      const dt = clamp(Number.isFinite(s.dt) ? s.dt : 0, 0, 0.1);
      const time = Number.isFinite(s.time) ? s.time : 0;
      const speed = clamp(Number.isFinite(s.speed) ? s.speed : 0, 0, 1);
      const turn = clamp(Number.isFinite(s.turn) ? s.turn : 0, -6, 6);
      const moving = Number.isFinite(s.moving) ? Math.abs(s.moving) : 0;

      // ── Gait phase: from ground actually covered, so paws keep pace ──
      let dStride = s.stride - lastStride;
      if (!Number.isFinite(dStride) || Math.abs(dStride) > 4) dStride = 0; // first frame, or a teleport
      lastStride = s.stride;
      const ground = dStride * GROUND_PER_STRIDE;
      if (dt > 0) pace += (Math.abs(ground) / dt - pace) * (1 - Math.exp(-8 * dt));
      gaitWeights(speed, weights);
      blendGait(weights, pace, gait);
      cycle += ground / gait.strideLength;
      move += (clamp(moving / 0.06, 0, 1) - move) * (1 - Math.exp(-10 * dt));
      const idle = 1 - move;
      // Turning on the spot: little steps in place.
      const shuffle = clamp(Math.abs(turn) / 1.6, 0, 1) * idle;
      cycle += Math.abs(turn) * dt * 0.55 * shuffle;
      cycle -= Math.floor(cycle);
      const step = Math.max(move, shuffle);
      const sweep = gait.sweep * (move + 0.25 * shuffle);

      gaitBody(cycle, weights, pose);
      jumpShape(s.jump, jump);

      // ── Whole-body springs: lean into turns, nose down when speeding up ──
      const accel = dt > 0 ? (speed - lastSpeed) / dt : 0;
      lastSpeed = speed;
      springStep(lean, clamp(turn * (0.03 + 0.12 * speed) * move, -0.24, 0.24), 8, 0.65, dt);
      springStep(surge, clamp(accel * 0.035, -0.1, 0.12), 7, 0.55, dt);
      springStep(settle, weightShift(time) * 0.035 * idle, 2.2, 0.9, dt);

      const breath = Math.sin(time * 1.7);
      const bodyY = BODY_Y + (pose.y - gait.crouch) * move - jump.crouch + breath * 0.003 * idle;
      const bodyPitch = pose.pitch * move + surge.x + jump.pitch;
      const bodyRoll = lean.x + pose.roll * move + settle.x;
      const flex = pose.flex * move + jump.flex;
      body.position.y = bodyY;
      body.rotation.x = bodyPitch;
      body.rotation.z = bodyRoll;
      fore.rotation.x = flex * 0.5; // + arches: the chest drops…
      hind.rotation.x = -flex * 0.5; // …and so does the rump

      // Squash and stretch the trunk (volume kept), with breathing on top.
      const long = 1 + jump.stretch;
      const thin = 1 / Math.sqrt(long);
      const swell = 1 + breath * 0.014 * idle;
      torso.scale.set(thin * swell, long, thin * swell);
      const chestR = 0.17 * (1 + breath * 0.02 * idle);
      chest.scale.set(chestR * thin, chestR * thin, chestR * long);
      rump.scale.set(0.205 * swell * thin, 0.19 * swell * thin, 0.19 * long);

      // ── Legs: paw targets on the ground, reached by two-bone IK ──
      for (let i = 0; i < 4; i++) {
        const leg = legs[i];
        pawPath(cycle - gait.offsets[i], gait.duty, sweep, gait.lift, leg.front, path);
        // Forepaws land a touch behind the shoulder: the leg is short, and the chest rides high as they reach.
        const home = leg.front ? leg.z - 0.015 : leg.z;
        let tz = home + path[0];
        let ty = LEG.sole + path[1] * step;
        let curl = path[2] * step;
        let down = step > 0.05 ? path[3] : 1;
        if (jump.air > 0) {
          // In the air: hinds drive back off the ground, everything tucks, forepaws reach for the landing.
          const a = jump.air;
          const az = leg.front ? 0.05 * jump.push - 0.06 * jump.tuck + 0.13 * jump.reach : -0.16 * jump.push + 0.09 * jump.tuck - 0.02 * jump.reach;
          const ay = leg.front ? 0.04 * jump.push + 0.13 * jump.tuck + 0.02 * jump.reach : 0.03 * jump.push + 0.12 * jump.tuck + 0.04 * jump.reach;
          const ac = leg.front ? 0.9 * jump.tuck - 0.3 * jump.reach : 0.6 * jump.tuck + 0.5 * jump.push;
          tz += (home + az - tz) * a;
          ty += (LEG.sole + ay - ty) * a;
          curl += (ac - curl) * a;
          down *= 1 - a;
        }
        contacts[i] = down > 0.5 ? 1 : 0;
        const segPitch = leg.front ? fore.rotation.x : hind.rotation.x;
        hipInGround(leg.x, HIP_Y, leg.z, PIVOT_Y, segPitch, bodyY, bodyPitch, bodyRoll, hipAt);
        reachFrom(hipAt, ty, tz, leg.front ? 1 : -1, ik);
        leg.hip.rotation.x = ik[0];
        leg.hip.rotation.z = -bodyRoll * 0.7; // legs stay under the lean
        leg.knee.rotation.x = ik[1];
        leg.paw.rotation.x = curl - (hipAt[2] + ik[0] + ik[1]); // flat on the ground unless curling
      }

      // ── Head: looks around when idle, into turns when moving, held level ──
      glance(time, look);
      springStep(headYaw, look[0] * idle - turn * 0.14 * move, 7, 0.72, dt);
      springStep(headPitch, look[1] * idle, 5, 0.8, dt);
      const tilt = forwardTilt(bodyPitch + fore.rotation.x);
      const proud = s.carrying ? -0.09 : 0;
      head.rotation.x = 0.06 * move + pose.nod * move + headPitch.x + proud + jump.head - 0.85 * tilt + Math.sin(time * 0.5) * 0.025 * idle;
      head.rotation.y = headYaw.x;
      head.rotation.z = -bodyRoll * 0.55 + Math.sin(time * 0.23 + 1) * 0.045 * idle - headYaw.x * 0.12;
      // Steadier than the body: give back over half the gait's bob, and the drop of the chest as it pitches.
      head.position.y = HEAD_Y - pose.y * move * 0.55 + tilt * 0.12 + breath * 0.004 * idle + (s.carrying ? 0.008 : 0);

      // Where the head is heading vertically (body, jump arc, pitch), for the things that hang off it.
      const headH = bodyY + jump.lift / LION_SCALE - tilt * 0.34;

      // Mane: lags the head's rise and fall (flaring, then settling), its lean and its turns.
      springStep(heave, headH, 13, 0.32, dt);
      springStep(maneRoll, bodyRoll, 10, 0.35, dt);
      springStep(maneYaw, headYaw.x, 11, 0.4, dt);
      const jig = clamp(heave.x - headH, -0.06, 0.06);
      maneRig.rotation.x = -jig * 2.2 + breath * 0.01 * idle;
      maneRig.rotation.z = (maneRoll.x - bodyRoll) * 0.9;
      maneRig.rotation.y = (maneYaw.x - headYaw.x) * 0.7;
      maneRig.scale.set(1 - jig * 0.6, 1 + jig * 1.4, 1);

      // Blink every few seconds and whenever the head turns to a new look.
      const shut = blink(time, idle > 0.5 ? look[2] : 99);
      for (let i = 0; i < eyes.length; i++) eyes[i].scale.y = 1 - 0.9 * shut;

      // Ears: back at speed, flick now and then, bounce on every footfall.
      springStep(earBob, headH, 18, 0.28, dt);
      const earJig = clamp(earBob.x - headH, -0.05, 0.05);
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        const flick = earFlick(time, i) * (0.3 + 0.7 * idle);
        ears[i].rotation.x = -0.35 * speed * move - flick * 0.5 - earJig * 5 + jump.push * 0.3;
        ears[i].rotation.z = side * 0.25 + side * flick * 0.35 + side * earJig * 2;
      }

      // Tail: a spring chain. The root carries the gait (proud at a trot,
      // streaming at a gallop) and the idle swish; the links follow late.
      const swish = Math.sin(time * 1.5) * 0.35 + tailFlick(time) * 0.6;
      tailDrive.pitch = TAIL_REST[0] + pose.tailLift * move + 0.12 * jump.push - 1.5 * jump.crouch + (s.carrying ? 0.1 : 0);
      tailDrive.yaw = TAIL_CURL[0] + pose.tailSway * move + swish * idle - turn * 0.08 * move;
      tailDrive.curl = 1 - 0.6 * weights[2] * move;
      tailDrive.bendPitch = -0.05 * weights[2] * move + 0.08 * jump.tuck;
      tailDrive.bendYaw = -turn * 0.05 * move;
      tailStep(tailSprings, tailDrive, dt, tailOut);
      for (let i = 0; i < tail.length; i++) {
        tail[i].rotation.x = tailOut[2 * i];
        tail[i].rotation.y = tailOut[2 * i + 1];
      }

      // Satchel: a pendulum on the strap. It tries to hang plumb as the body
      // leans and pitches, and bounces on the gait, always a beat late.
      springStep(bagSwing, 0.08 - bodyRoll * 0.85, 9, 0.22, dt);
      springStep(bagTip, -bodyPitch * 0.85 - flex * 0.2, 8, 0.25, dt);
      springStep(bagBob, bodyY + jump.lift / LION_SCALE, 14, 0.3, dt);
      satchel.rotation.z = bagSwing.x;
      satchel.rotation.x = bagTip.x;
      satchel.position.y = SATCHEL_Y + clamp(bagBob.x - bodyY - jump.lift / LION_SCALE, -0.035, 0.035);

      letter.visible = s.carrying;
      result.lift = jump.lift;
      return result;
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/** The forward pitch the head would inherit from the body, softened at extremes. */
const forwardTilt = (a: number) => clamp(a, -0.6, 0.6);
