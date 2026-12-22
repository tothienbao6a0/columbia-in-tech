import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { INK_LAYER } from './ink';
import { AT_REST, createLion, type LionInput } from './lion';
import { LEGS, LION_SCALE } from './lion-motion';

const make = () => {
  const ramp = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
  return createLion(THREE, ramp, { coat: new THREE.Color('#d9b07a'), mane: new THREE.Color('#9a6a43'), paper: new THREE.Color('#f1e9d6') });
};
type Lion = ReturnType<typeof make>;

const meshes = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh);
  });
  return out;
};

const input = (over: Partial<LionInput> = {}): LionInput => ({ ...AT_REST, dt: 1 / 60, ...over });

/** Run at a steady `pace` m/s for `frames`, calling `each` after every frame. */
const run = (lion: Lion, pace: number, frames: number, each?: (f: number, travel: number) => void, over: Partial<LionInput> = {}) => {
  const dt = 1 / 60;
  let travel = 0;
  for (let f = 0; f < frames; f++) {
    travel += pace * dt;
    lion.update(input({ travel, pace, time: f * dt, dt, ...over }));
    lion.group.updateMatrixWorld(true);
    each?.(f, travel);
  }
};

const pose = (l: Lion) => {
  const out: number[] = [];
  l.group.traverse((o) => out.push(o.rotation.x, o.rotation.y, o.rotation.z, o.position.y, o.scale.y));
  return out;
};

describe('lion courier', () => {
  it('is two skins on one skeleton, and a few small things: cheap to draw, all casting shadows', () => {
    const lion = make(), all = meshes(lion.group), skins = all.filter((m) => (m as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh[];
    expect(skins.length).toBe(2);
    expect(skins[0].skeleton).toBe(skins[1].skeleton);
    expect(all.length).toBeLessThanOrEqual(6);
    expect(all.every((m) => m.castShadow)).toBe(true);
  });

  it('is about a lion long and tall at a trot', () => {
    const lion = make();
    run(lion, 3.5, 60);
    const size = new THREE.Box3().setFromObject(lion.group).getSize(new THREE.Vector3());
    expect(size.z).toBeGreaterThan(0.9);
    expect(size.z).toBeLessThan(2.1); // nose to tuft
    expect(size.y).toBeGreaterThan(0.6);
    expect(size.y).toBeLessThan(1.2);
  });

  it('shows the letter only while carrying', () => {
    const lion = make();
    expect(lion.group.getObjectById(lion.letter.id)).toBe(lion.letter);
    lion.update(input({ carrying: true }));
    expect(lion.letter.visible).toBe(true);
    lion.update(input({ carrying: false }));
    expect(lion.letter.visible).toBe(false);
  });

  it('poses the same from the same run of inputs', () => {
    const a = make(), b = make();
    run(a, 9, 90, undefined, { turn: 0.8, carrying: true });
    run(b, 9, 90, undefined, { turn: 0.8, carrying: true });
    expect(pose(b)).toEqual(pose(a));
  });

  /** The worst a planted paw moves over the ground in one frame (lion units), and what the paws did, running at `pace` with a slide and a turn. */
  const watch = (pace: number, slip = 0, turn = 0) => {
    const lion = make(), p = new THREE.Vector3(), dt = 1 / 60;
    // Where the lion has got to, in the ground's own frame, and which way it points.
    let x = 0, z = 0, yaw = 0;
    const last: ([number, number] | null)[] = [null, null, null, null];
    let slid = 0, planted = 0, airborne = 0, high = 0;
    run(lion, pace, 300, (f) => {
      yaw -= turn * dt;
      x += ((pace * Math.sin(yaw) - slip * Math.cos(yaw)) * dt) / LION_SCALE;
      z += ((pace * Math.cos(yaw) + slip * Math.sin(yaw)) * dt) / LION_SCALE;
      let down = 0;
      lion.paws.forEach((paw, i) => {
        if (!lion.contacts[i]) return void (last[i] = null);
        down++;
        paw.getWorldPosition(p);
        const gx = x + p.x * Math.cos(yaw) + p.z * Math.sin(yaw), gz = z - p.x * Math.sin(yaw) + p.z * Math.cos(yaw);
        if (f > 90 && last[i]) {
          slid = Math.max(slid, Math.hypot(gx - last[i]![0], gz - last[i]![1]));
          high = Math.max(high, Math.abs(p.y - (i < 2 ? LEGS.front : LEGS.hind).pad));
          planted++;
        }
        last[i] = [gx, gz];
      });
      if (f > 90 && !down) airborne++;
    }, { slip, turn });
    return { slid, planted, airborne, high };
  };

  it('never slides a planted paw: stalk, trot, gallop, and flat out', () => {
    for (const pace of [1, 2.5, 4, 6, 9, 13, 17, 23]) {
      const w = watch(pace);
      expect(w.planted).toBeGreaterThan(40);
      expect(w.slid, `at ${pace} m/s`).toBeLessThan(0.004); // 6 mm a frame, while the ground goes by 40 times that
      expect(w.high, `at ${pace} m/s`).toBeLessThan(0.012);
      if (pace >= 9) expect(w.airborne).toBeGreaterThan(20); // it flies
    }
  });

  it('steps across, not skates, when it drifts and turns', () => {
    for (const [pace, slip, turn] of [[9, 2, 0], [14, 3, 1.5], [8, 0, -2.5]]) {
      const w = watch(pace, slip, turn);
      expect(w.slid, `${pace} ${slip} ${turn}`).toBeLessThan(0.02); // it does pivot on its paws a little
    }
  });

  it('stands still when stopped, and reaches off the ground in a leap', () => {
    const lion = make();
    const legs = () => lion.paws.map((paw) => paw.getWorldPosition(new THREE.Vector3()).toArray());
    run(lion, 0, 120);
    const still = legs();
    lion.update(input({ time: 121 / 60 }));
    legs().forEach((l, i) => l.forEach((v, k) => expect(v).toBeCloseTo(still[i][k], 2)));
    for (let f = 0; f < 30; f++) lion.update(input({ leap: 0.2, time: 2 + f / 60 }));
    lion.group.updateMatrixWorld(true);
    const air = legs();
    expect([...lion.contacts]).toEqual([0, 0, 0, 0]);
    expect(air[0][2]).toBeGreaterThan(still[0][2] + 0.15); // forepaws thrown out
    expect(air[2][2]).toBeLessThan(still[2][2] - 0.2); // hinds trailing
  });

  it('crouches before a leap, soaks up a landing, and leans into a turn', () => {
    const lion = make(), body = lion.group.children[0];
    run(lion, 0, 60);
    const up = body.position.y;
    lion.update(input({ coil: 1, time: 1 }));
    expect(body.position.y).toBeLessThan(up - 0.08);
    lion.update(input({ time: 1.02, landed: 1 }));
    let low = 0;
    for (let f = 0; f < 20; f++) {
      lion.update(input({ time: 1.04 + f / 60 }));
      low = Math.min(low, body.position.y - up);
    }
    expect(low).toBeLessThan(-0.04);
    run(lion, 13, 60, undefined, { turn: 2 });
    expect(body.rotation.z).toBeGreaterThan(0.15); // + right side down
  });

  it('stays finite whatever it is fed', () => {
    const lion = make();
    for (const bad of [NaN, Infinity, -Infinity, 1e9, -1e9])
      lion.update({ travel: bad, pace: bad, slip: bad, turn: bad, skid: bad, coil: bad, leap: bad, power: bad, landed: bad, roar: bad, carrying: true, time: bad, dt: bad });
    lion.update(input({ dt: 5, travel: 1e6, pace: 20 }));
    expect(pose(lion).every(Number.isFinite)).toBe(true);
  });

  it('keeps the eye highlights off the ink layer even after the host enables it', () => {
    const lion = make();
    lion.group.traverse((o) => o.layers.enable(INK_LAYER));
    lion.update(input());
    const basic = meshes(lion.group).filter((m) => m.material instanceof THREE.MeshBasicMaterial);
    expect(basic.length).toBe(2);
    expect(basic.every((m) => !m.layers.isEnabled(INK_LAYER))).toBe(true);
  });

  it('disposes without throwing', () => {
    const lion = make();
    lion.update(input());
    expect(() => lion.dispose()).not.toThrow();
  });

  /** Where the skins' vertices are now, every `every`th. */
  const skinned = (lion: Lion, every = 97) => {
    lion.group.updateMatrixWorld(true);
    const out: THREE.Vector3[] = [];
    for (const m of meshes(lion.group) as THREE.SkinnedMesh[]) {
      if (!m.isSkinnedMesh) continue;
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i += every) out.push(m.localToWorld(m.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(p, i))));
    }
    return out;
  };

  it('wears its skin where the skeleton is: standing it is as it was sculpted, running nothing flies off or tears', () => {
    const lion = make(), sculpted: THREE.Vector3[] = [];
    for (const m of meshes(lion.group) as THREE.SkinnedMesh[]) if (m.isSkinnedMesh) for (let i = 0; i < m.geometry.attributes.position.count; i += 97) sculpted.push(new THREE.Vector3().fromBufferAttribute(m.geometry.attributes.position, i));
    skinned(lion).forEach((v, i) => expect(v.distanceTo(sculpted[i].multiplyScalar(lion.group.scale.x))).toBeLessThan(0.002));
    let moved = 0;
    for (const [pace, turn] of [[16, 0], [16, 1], [12, -2.2], [3, 0]])
      run(lion, pace, 60, (f) => {
        if (f < 24 || f % 6) return;
        skinned(lion).forEach((v) => {
          moved = Math.max(moved, v.y);
          expect(v.length()).toBeLessThan(2.2);
          expect(v.y, `${pace} m/s, turning ${turn}`).toBeGreaterThan(-0.07); // paws and tuft stay out of the road
        });
      }, { turn });
    expect(moved).toBeGreaterThan(0.7);
  });

  it('blows its mane as one body: neighbouring locks stay together at a full gallop, in a leap and in a roar', () => {
    const lion = make(), hair = (meshes(lion.group).filter((m) => (m as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh[])[1], p = hair.geometry.attributes.position, idx = hair.geometry.index!;
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    /** The most any edge of the hair is stretched. */
    const stretch = () => {
      let most = 0;
      for (let t = 0; t < idx.count; t += 51) {
        const i = idx.getX(t), j = idx.getX(t + 1);
        const was = a.fromBufferAttribute(p, i).distanceTo(b.fromBufferAttribute(p, j));
        if (was < 0.004) continue;
        hair.applyBoneTransform(i, a.fromBufferAttribute(p, i));
        hair.applyBoneTransform(j, b.fromBufferAttribute(p, j));
        most = Math.max(most, a.distanceTo(b) / was);
      }
      return most;
    };
    const watch = (over: Partial<LionInput>, pace: number) => {
      let most = 0;
      run(lion, pace, 60, (f) => void (f % 5 === 0 && (most = Math.max(most, stretch()))), over);
      return most;
    };
    expect(watch({}, 17)).toBeLessThan(3);
    expect(watch({ leap: 0.4 }, 17)).toBeLessThan(3);
    expect(watch({ roar: 0.5 }, 0)).toBeLessThan(3);
  });
});
