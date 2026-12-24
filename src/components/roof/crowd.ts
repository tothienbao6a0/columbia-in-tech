/*
 * People who stay where they are, talk, sip and look about: the party on the
 * roof, and the ones met on the way through About. Drawn by the street's own
 * rig (walk/person.ts), all of them in five instanced meshes.
 */
import type * as THREE_NS from 'three';
import { INK_LAYER } from '../walk/ink';
import { newPose } from '../walk/life-motion';
import { BOX, CAPSULE, CYLINDER, SPHERE, TAPER, beat, createRig, gesture, holdArms, newAct, newBody, rest, stance, taperGeometry, type Appearance } from '../walk/person';
import type { World } from '../walk/scene';

export type Member = {
  /** Where their feet are, y up, facing +z. */
  at: THREE_NS.Matrix4;
  look: Appearance;
  /** So that no two move together. */
  seed: number;
  /** The height of the seat, if they sit. */
  sit?: number;
  talk?: boolean;
  glass?: boolean;
  lean?: number;
};

/** Nothing to carry: both hands are for the glass and the talk. */
const EMPTY = { build: 1, coffee: false, phone: false, umbrella: false, book: false, scarf: false, tote: false, backpack: false, satchel: false, headphones: false } as const;

export function createCrowd(THREE: typeof THREE_NS, world: Pick<World, 'scene' | 'ramp'>, members: readonly Member[]) {
  let count = [0, 0, 0, 0, 0], meshes: THREE_NS.InstancedMesh[] | null = null;
  const tints: THREE_NS.Color[][] = [[], [], [], [], []];
  const rig = createRig(THREE, (shape, color, m) => {
    if (meshes) meshes[shape]!.setMatrixAt(count[shape]!, m);
    else tints[shape]!.push(color);
    count[shape]!++;
  });
  const people = members.map((m) => ({ ...m, look: rig.dress({ ...m.look, ...EMPTY, glass: !!m.glass }), h: m.look.h }));
  const pose = newPose(), body = newBody(), act = newAct(), root = new THREE.Matrix4(), lift = new THREE.Matrix4();
  const update = (t: number) => {
    count = [0, 0, 0, 0, 0];
    for (const { at, look, seed, h, sit, talk, glass, lean } of people) {
      stance(t, seed, pose);
      rest(body);
      const says = talk ? beat(t, seed, 7, 0.6) : 0;
      if (says) gesture(t, seed, says, 1, pose, body);
      act.sip = glass ? beat(t, seed, 11, 0.16) : 0;
      if (sit) {
        pose.hipL = 1.42; pose.hipR = 1.5; pose.kneeL = 1.5; pose.kneeR = 1.42;
        pose.shift = pose.sway = pose.twist = pose.bob = 0;
        pose.armR = 0.5; pose.elbowR = 0.8;
        body.lean = -0.08;
      }
      holdArms(look.a, pose, body, act);
      body.lean += lean ?? 0;
      body.headYaw = 0.35 * Math.sin(t * 0.23 + seed);
      root.copy(at).multiply(lift.makeTranslation(0, (sit ? sit + 0.09 - 0.5 * h : 0) + 0.03 * h, 0));
      rig.draw(look, root, pose, body);
    }
    meshes?.forEach((m) => (m.instanceMatrix.needsUpdate = true));
  };
  update(0);
  const material = new THREE.MeshToonMaterial({ gradientMap: world.ramp });
  const shapes: Record<number, THREE_NS.BufferGeometry> = {
    [SPHERE]: new THREE.SphereGeometry(0.5, 20, 14),
    [CAPSULE]: new THREE.CapsuleGeometry(0.5, 3, 5, 14),
    [BOX]: new THREE.BoxGeometry(1, 1, 1),
    [CYLINDER]: new THREE.CylinderGeometry(0.5, 0.5, 1, 18),
    [TAPER]: taperGeometry(THREE, 18),
  };
  const group = new THREE.Group();
  meshes = tints.map((list, s) => {
    const m = new THREE.InstancedMesh(shapes[s]!, material, Math.max(1, list.length));
    m.count = list.length;
    list.forEach((c, i) => m.setColorAt(i, c));
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.layers.enable(INK_LAYER);
    group.add(m);
    return m;
  });
  world.scene.add(group);
  update(0);
  return {
    group,
    update,
    dispose() {
      meshes!.forEach((m) => (m.geometry.dispose(), m.dispose()));
      material.dispose();
    },
  };
}
