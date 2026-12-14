/**
 * The courier: a chibi lion with a big tufted mane and a Columbia-blue
 * satchel, built from a few smooth primitives in the world's toon material so
 * the ink pass draws one clean line around each form. Local frame: x to one
 * side, y up, z forward; one unit is roughly the lion's length.
 *
 * update() is a pure function of its inputs (no state carried between
 * frames), so the same stride, speed and time always give the same pose:
 * - trot: legs swing in diagonal pairs and fold at the knee on the way
 *   forward, the body bobs twice a stride and pitches, the head counters it,
 *   the mane and satchel swing a beat behind, the tail waves with lag down
 *   its links;
 * - idle: breathing, a blink every few seconds, an ear flick now and then,
 *   a slow look around and a lazy tail swish.
 */
import { withRim } from './rim';
import type * as THREE_NS from 'three';
import { INK_LAYER } from './ink';

type Three = typeof THREE_NS;
type V3 = [number, number, number];

const TAU = Math.PI * 2;
/** Rest pitch of each tail link (radians): droop from the rump, then curl up. */
const TAIL_REST = [-0.7, 0.45, 0.6, 0.55, 0.4];
/** Rest yaw of each link: the tail arcs away from the satchel so it reads from behind. */
const TAIL_CURL = [0.1, 0.5, 0.4, 0.25, 0.6]; // the tip flicks out past the body
const TAIL_LINK = 0.075;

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
  const body = node(group, [0, 0, 0]); // bobs and pitches

  // ── Torso: pear-shaped, deep chest in front, round rump behind ─
  const torsoGeo = keep(new THREE.CapsuleGeometry(0.18, 0.24, 8, 20));
  const torso = mesh(torsoGeo, coat, body, [0, 0.43, -0.02]);
  torso.rotation.x = Math.PI / 2;
  const chest = ball(coat, body, [0, 0.42, 0.15], [0.17, 0.17, 0.17]);
  const rump = ball(coat, body, [0, 0.43, -0.13], [0.205, 0.19, 0.19]);

  // ── Legs: hip → upper leg → knee → lower leg → paw with pale toes ─
  const upperGeo = keep(new THREE.CapsuleGeometry(0.068, 0.09, 6, 14));
  const lowerGeo = keep(new THREE.CapsuleGeometry(0.06, 0.08, 6, 14));
  type Leg = { hip: THREE_NS.Group; knee: THREE_NS.Group; paw: THREE_NS.Group; phase: number };
  const legs: Leg[] = [];
  // Front-left with hind-right, front-right with hind-left: the trot's diagonals.
  for (const [x, z, phase, hind] of [
    [0.1, 0.18, 0, false],
    [-0.1, 0.18, Math.PI, false],
    [0.12, -0.17, Math.PI, true],
    [-0.12, -0.17, 0, true],
  ] as const) {
    const hip = node(body, [x, 0.38, z]);
    if (hind) ball(coat, hip, [Math.sign(x) * 0.02, -0.03, 0], [0.07, 0.1, 0.1]); // haunch
    mesh(upperGeo, coat, hip, [0, -0.08, 0]);
    const knee = node(hip, [0, -0.16, 0]);
    mesh(lowerGeo, coat, knee, [0, -0.055, 0]);
    const paw = node(knee, [0, -0.13, 0]);
    ball(coat, paw, [0, -0.045, 0.02], [0.07, 0.046, 0.085]);
    ball(paper, paw, [0, -0.062, 0.08], [0.056, 0.03, 0.042]);
    legs.push({ hip, knee, paw, phase });
  }

  // ── Head: face, muzzle, eyes, ears, and the mane around it all ─
  const HEAD_Y = 0.64;
  const head = node(body, [0, HEAD_Y, 0.34]);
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
  let tailParent: THREE_NS.Object3D = node(body, [0, 0.5, -0.29]);
  TAIL_REST.forEach((_, i) => {
    const link = node(tailParent, i === 0 ? [0, 0, 0] : [0, 0, -TAIL_LINK]);
    const r = 0.026 - i * 0.002;
    const bone = mesh(keep(new THREE.CapsuleGeometry(r, TAIL_LINK - r, 4, 10)), coat, link, [0, 0, -TAIL_LINK / 2]);
    bone.rotation.x = Math.PI / 2;
    tail.push(link);
    tailParent = link;
  });
  tuft(mane, tailParent, [0, 0, -TAIL_LINK + 0.01], [0, 0, -1], 0.09, 0.13);

  // ── Satchel: Columbia blue, cream flap, strap around the chest ─
  const strapRing = mesh(keep(new THREE.TorusGeometry(0.205, 0.014, 8, 48)), strap, body, [0, 0.45, 0.06], [1, 1.18, 1]);
  strapRing.rotation.x = -0.6;
  const satchel = node(body, [0.2, 0.47, -0.02]);
  mesh(boxGeo, bag, satchel, [0.055, -0.1, 0], [0.1, 0.15, 0.19]);
  mesh(boxGeo, paper, satchel, [0.111, -0.065, 0], [0.012, 0.085, 0.2]); // flap
  mesh(boxGeo, strap, satchel, [0.119, -0.095, 0], [0.008, 0.026, 0.032]); // buckle

  // The letter it carries, tucked in the satchel's open top.
  const letter = mesh(boxGeo, paper, satchel, [0.036, -0.005, 0.015], [0.02, 0.12, 0.16]);
  letter.rotation.set(-0.12, 0, -0.28);

  let inkFixed = false;

  return {
    group,
    letter,
    /** Pose from the game's stride phase (radians), speed (0..1), whether it carries a letter, and the clock (s). */
    update(stride: number, moving: number, carrying: boolean, time: number) {
      // The host turns every part onto the ink layer; the eye highlights stay
      // off it so the outline pass doesn't swallow them into the pupil.
      if (!inkFixed) {
        for (const s of shines) s.layers.disable(INK_LAYER);
        inkFixed = true;
      }
      const k = Math.min(1, Math.max(0, moving));
      const idle = 1 - k;

      // Trot: hips swing (negative x swings the paw forward); on the forward
      // swing the knee folds so the paw lifts, and the paw tips to stay level.
      for (const leg of legs) {
        const p = stride + leg.phase;
        leg.hip.rotation.x = -Math.sin(p) * 0.5 * k;
        const lift = Math.max(0, Math.cos(p));
        leg.knee.rotation.x = lift * lift * 1.1 * k;
        leg.paw.rotation.x = -leg.knee.rotation.x * 0.55 - leg.hip.rotation.x * 0.6;
      }

      // Body: two bobs a stride, a little pitch; breathing when still.
      const twice = 2 * stride;
      const breath = Math.sin(time * 1.7);
      body.position.y = (0.5 + 0.5 * Math.cos(twice)) * 0.045 * k;
      body.rotation.x = Math.sin(twice) * 0.035 * k;
      const swell = 1 + breath * 0.014 * idle;
      torso.scale.set(swell, 1, swell);
      chest.scale.setScalar(0.17 * (1 + breath * 0.02 * idle));
      rump.scale.set(0.205 * swell, 0.19 * swell, 0.19);

      // Head: counters the bob and pitch, leans in when trotting, and looks
      // around slowly when idle.
      head.position.y = HEAD_Y - body.position.y * 0.45 + breath * 0.004 * idle;
      head.rotation.x = -body.rotation.x * 1.3 + 0.08 * k + Math.sin(time * 0.5) * 0.03 * idle;
      head.rotation.y = Math.sin(time * 0.37) * 0.2 * idle;
      head.rotation.z = Math.sin(time * 0.23 + 1) * 0.05 * idle;

      // Mane: jiggles a beat behind the body.
      maneRig.rotation.x = Math.sin(twice - 1.1) * 0.06 * k + breath * 0.01 * idle;
      maneRig.rotation.z = Math.sin(stride - 0.9) * 0.04 * k;

      // Blink every 3.7 s; the eyes squash shut for 0.14 s.
      const b = time % 3.7;
      const shut = b < 0.14 ? Math.sin((Math.PI * b) / 0.14) : 0;
      for (const eye of eyes) eye.scale.y = 1 - 0.9 * shut;

      // Ears: back a little at a trot; one flicks every 5.3 s, the other every 7.9 s.
      ears.forEach((ear, i) => {
        const period = i === 0 ? 5.3 : 7.9;
        const f = (time + i * 2.1) % period;
        const flick = f < 0.3 ? Math.sin((Math.PI * f) / 0.3) : 0;
        ear.rotation.x = -0.25 * k - flick * 0.5;
        ear.rotation.z = (i === 0 ? -0.25 : 0.25) + (i === 0 ? -1 : 1) * flick * 0.35;
      });

      // Tail: proud at a trot, lazy when still; each link waves a beat after
      // the one before it, more toward the tip.
      tail.forEach((link, i) => {
        const lag = i * 0.6;
        const reach = 0.12 + i * 0.07;
        link.rotation.x = TAIL_REST[i] + (i === 0 ? 0.4 * k : 0) + Math.sin(twice - lag) * 0.07 * k;
        link.rotation.y = TAIL_CURL[i] + Math.sin(stride - lag) * reach * k + Math.sin(time * 1.5 - lag) * reach * 1.4 * idle;
      });

      // Satchel: hangs a touch outward, swings with the trot.
      satchel.rotation.z = 0.08 + Math.sin(twice - 0.7) * 0.1 * k;
      satchel.rotation.x = Math.sin(stride - 0.5) * 0.12 * k;

      letter.visible = carrying;
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
