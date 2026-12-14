import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { INK_LAYER } from './ink';
import { createLion } from './lion';

const make = () => {
  const ramp = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
  return createLion(THREE, ramp, { coat: new THREE.Color('#d9b07a'), mane: new THREE.Color('#9a6a43'), paper: new THREE.Color('#f1e9d6') });
};

const meshes = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh);
  });
  return out;
};

describe('lion courier', () => {
  it('builds a cheap rig of shadow-casting toon meshes', () => {
    const lion = make();
    const all = meshes(lion.group);
    expect(all.length).toBeGreaterThan(30);
    expect(all.length).toBeLessThan(120);
    expect(all.every((m) => m.castShadow)).toBe(true);
    expect(all.filter((m) => m.material instanceof THREE.MeshToonMaterial).length).toBeGreaterThan(all.length - 4);
  });

  it('is about a lion long and tall at a trot', () => {
    const lion = make();
    lion.update(0.8, 1, true, 1);
    lion.group.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(lion.group).getSize(new THREE.Vector3());
    expect(size.z).toBeGreaterThan(0.9);
    expect(size.z).toBeLessThan(1.4);
    expect(size.y).toBeGreaterThan(0.6);
    expect(size.y).toBeLessThan(1.1);
  });

  it('shows the letter only while carrying', () => {
    const lion = make();
    expect(lion.group.getObjectById(lion.letter.id)).toBe(lion.letter);
    lion.update(1, 1, true, 2);
    expect(lion.letter.visible).toBe(true);
    lion.update(1, 1, false, 2);
    expect(lion.letter.visible).toBe(false);
  });

  it('poses deterministically from its inputs, with no state carried between frames', () => {
    const a = make(), b = make();
    a.update(3.1, 0.7, true, 12.4);
    b.update(0.2, 0, false, 1);
    b.update(3.1, 0.7, true, 12.4);
    const pose = (l: ReturnType<typeof make>) => {
      const out: number[] = [];
      l.group.traverse((o) => out.push(o.rotation.x, o.rotation.y, o.rotation.z, o.position.y, o.scale.y));
      return out;
    };
    expect(pose(b)).toEqual(pose(a));
  });

  it('moves its legs when trotting and keeps them planted when still', () => {
    const lion = make();
    const legRotations = () => meshes(lion.group).map((m) => m.parent!.rotation.x + 0); // + 0 folds -0 into 0
    lion.update(0, 0, false, 0.5);
    const still = legRotations();
    lion.update(1.2, 0, false, 0.5);
    expect(legRotations()).toEqual(still); // stride alone does nothing at rest
    lion.update(1.2, 1, false, 0.5);
    expect(legRotations()).not.toEqual(still);
  });

  it('keeps the eye highlights off the ink layer even after the host enables it', () => {
    const lion = make();
    lion.group.traverse((o) => o.layers.enable(INK_LAYER));
    lion.update(0, 0, false, 0);
    const basic = meshes(lion.group).filter((m) => m.material instanceof THREE.MeshBasicMaterial);
    expect(basic.length).toBe(2);
    expect(basic.every((m) => !m.layers.isEnabled(INK_LAYER))).toBe(true);
  });

  it('disposes without throwing', () => {
    const lion = make();
    lion.update(0, 0, false, 0);
    expect(() => lion.dispose()).not.toThrow();
  });
});
