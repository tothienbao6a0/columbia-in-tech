/*
 * The crowd drawn. The street's own people are life.ts's: it asks here, for
 * each, whether he has changed their morning. Those who gather round him are
 * drawn here with the same rig, material and shapes, so nobody can tell them
 * apart. The poses are crowd-pose.ts's.
 */
import type * as THREE_NS from 'three';
import { INK_LAYER } from '../ink';
import { newPose, rng, type Pose } from '../life-motion';
import { createRig, newBody, pickAppearance, rest, type Appearance, type Body, type Look } from '../person';
import type { createLife } from '../life';
import { R } from '../world';
import { LIMP, astray, createFolk, type Folk, type Temper } from './crowd';
import { actOut } from './crowd-pose';

type Three = typeof THREE_NS;
type M4 = THREE_NS.Matrix4;
type Life = ReturnType<typeof createLife>;

/** Those who gather: enough that somebody always turns up, few enough that it is still a street. */
const TEMPERS: readonly Temper[] = ['bold', 'wave', 'film', 'bold', 'shy', 'wave', 'film', 'bold', 'wave', 'film', 'wave', 'shy'];

export function createCrowdView(THREE: Three, life: Life, back: THREE_NS.Object3D, small: boolean) {
  const group = new THREE.Group();
  group.name = 'crowd';
  const own: Folk[] = [], looks: Look[] = [];

  // ── Those who gather ──
  const tints: THREE_NS.Color[][] = [[], [], [], [], []], cursor = [0, 0, 0, 0, 0];
  let meshes: THREE_NS.InstancedMesh[] | null = null;
  const rig = createRig(THREE, (shape, color, m) => {
    if (meshes) meshes[shape].setMatrixAt(cursor[shape]++, m);
    else tints[shape].push(color);
  });
  const r = rng(2026);
  const extras = TEMPERS.slice(0, small ? 7 : TEMPERS.length).map((temper, i) => {
    const look = rig.dress({ ...pickAppearance(r), umbrella: false, ...(temper === 'film' ? { phone: true, coffee: false } : { phone: false }), ...(i % 4 === 1 ? { hairStyle: 'cap' } : {}) } satisfies Appearance);
    return { look, folk: createFolk(100 + i, false, false, look.h, temper), from: [0, 0, 0, 0, 0], count: [0, 0, 0, 0, 0], away: false };
  });
  const root = new THREE.Matrix4(), pose = newPose(), body = newBody();
  for (const e of extras) {
    e.from = tints.map((t) => t.length);
    rig.draw(e.look, root, pose, body);
    e.count = tints.map((t, i) => t.length - e.from[i]);
  }
  meshes = life.stock.geometries.map((g, shape) => {
    const mesh = new THREE.InstancedMesh(g, life.stock.material, Math.max(1, tints[shape].length));
    mesh.count = tints[shape].length;
    tints[shape].forEach((c, i) => mesh.setColorAt(i, c));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.layers.enable(INK_LAYER);
    group.add(mesh);
    return mesh;
  });

  const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), quat = new THREE.Quaternion();
  /** Where somebody he has disturbed stands, falls or sits. */
  function rootOf(f: Folk, out: M4): M4 {
    if (f.doing === 'ride') {
      // On his back, more upright than he is.
      back.matrixWorld.extractBasis(x, y, z);
      x.normalize(), y.normalize(), z.normalize();
      y.lerp(rootUp.set(f.dir[0], f.dir[1], f.dir[2]), 0.5).normalize();
      x.crossVectors(y, z).normalize();
      z.crossVectors(x, y);
      at.setFromMatrixPosition(back.matrixWorld).addScaledVector(y, SEAT.up - 0.5 * f.h).addScaledVector(z, SEAT.on);
      return out.makeBasis(x, y, z).setPosition(at);
    }
    y.set(f.dir[0], f.dir[1], f.dir[2]);
    if (f.doing === 'loose' || f.doing === 'lie' || f.doing === 'rise') {
      // They turn about their middle; getting up, that comes back over their feet.
      out.makeRotationFromQuaternion(quat.set(f.toy.q[0], f.toy.q[1], f.toy.q[2], f.toy.q[3]));
      const high = f.doing === 'rise' ? Math.max(f.toy.alt, f.alt + LIMP.half[1] * Math.min(1, f.t / 0.7)) : f.toy.alt;
      at.copy(y).multiplyScalar(R + high);
      out.extractBasis(x, y, z);
      return out.setPosition(at.addScaledVector(y, -LIMP.half[1]));
    }
    z.set(f.face[0], f.face[1], f.face[2]);
    x.crossVectors(y, z).normalize();
    z.crossVectors(x, y);
    return out.makeBasis(x, y, z).setPosition(at.set(f.dir[0], f.dir[1], f.dir[2]).multiplyScalar(R + f.alt));
  }
  const rootUp = new THREE.Vector3(), at = new THREE.Vector3();
  let clock = 0;

  const lay = (f: Folk, p: Pose, b: Body) => {
    actOut(f, clock, p, b);
    b.hat = f.hat;
    b.cup = f.cup;
  };
  return {
    group,
    /** The street's own, by the numbers life.ts gives them, then those who gather. The first fill as life.ts first draws. */
    own,
    extras: extras.map((e) => e.folk),
    /** life.ts asks about each of its people as it draws them. */
    cast(who: number, look: Look, at0: M4, p: Pose, b: Body, sitting: boolean) {
      const f = (own[who] ??= createFolk(who, true, sitting, look.h));
      looks[who] = look;
      const e = at0.elements, l = Math.hypot(e[12], e[13], e[14]);
      for (let i = 0; i < 3; i++) (f.home.dir[i] = e[12 + i] / l), (f.home.face[i] = e[8 + i]);
      if (f.off > 45 && !astray(f)) return;
      if (astray(f)) rootOf(f, at0);
      if (f.heed > 0.01 || astray(f)) lay(f, p, b);
    },
    /** Those who gather, this frame. */
    draw(time: number) {
      clock = time;
      let any = false;
      for (const e of extras) {
        const { folk: f } = e;
        if (!f.on) {
          if (!e.away) {
            // Folded away once, and left.
            meshes!.forEach((m, i) => m.instanceMatrix.array.fill(0, e.from[i] * 16, (e.from[i] + e.count[i]) * 16));
            e.away = any = true;
          }
          continue;
        }
        e.away = false;
        any = true;
        for (let i = 0; i < 5; i++) cursor[i] = e.from[i];
        rest(body);
        pose.hipL = pose.hipR = pose.kneeL = pose.kneeR = pose.bob = pose.sway = pose.twist = pose.shift = 0;
        lay(f, pose, body);
        rig.draw(e.look, rootOf(f, root), pose, body);
      }
      if (any) for (const m of meshes!) m.instanceMatrix.needsUpdate = true;
    },
    /** The clock the street's own are posed by (they are drawn before `draw`). */
    at(time: number) {
      clock = time;
    },
    /** What they have on and in hand, for it to fly off as itself. */
    lookOf: (f: Folk): Look => (f.own ? looks[f.seed] : extras[f.seed - 100].look),
    dispose() {
      for (const m of meshes!) m.dispose(); // the shapes and the material are life.ts's
    },
  };
}
/** Where a rider sits: up from the hind of his back and on toward the withers, metres. */
const SEAT = { up: 0.34, on: 0.42 };
