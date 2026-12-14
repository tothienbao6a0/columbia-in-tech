import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { INK_LAYER } from './ink';
import { createLion, type LionInput } from './lion';
import { GROUND_PER_STRIDE, JUMP_PEAK, LEG } from './lion-motion';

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

const input = (over: Partial<LionInput> = {}): LionInput => ({ stride: 0, speed: 0, moving: 0, turn: 0, jump: -1, carrying: false, time: 0, dt: 1 / 60, ...over });

/** Run at a steady speed (0..1+ of a 0.07 rad/s top) for `frames`, calling `each` after every frame. */
const run = (lion: Lion, speed: number, frames: number, each?: (f: number, stride: number) => void, over: Partial<LionInput> = {}) => {
  const dt = 1 / 60;
  let stride = 0;
  for (let f = 0; f < frames; f++) {
    stride += speed * 0.07 * 110 * dt;
    lion.update(input({ stride, speed: Math.min(1, speed), moving: speed, time: f * dt, dt, ...over }));
    lion.group.updateMatrixWorld(true);
    each?.(f, stride);
  }
};

const pose = (l: Lion) => {
  const out: number[] = [];
  l.group.traverse((o) => out.push(o.rotation.x, o.rotation.y, o.rotation.z, o.position.y, o.scale.y));
  return out;
};

describe('lion courier', () => {
  it('builds a cheap rig of shadow-casting toon meshes', () => {
    const lion = make();
    const all = meshes(lion.group);
    expect(all.length).toBeGreaterThan(30);
    expect(all.length).toBeLessThan(110);
    expect(all.every((m) => m.castShadow)).toBe(true);
    expect(all.filter((m) => m.material instanceof THREE.MeshToonMaterial).length).toBeGreaterThan(all.length - 4);
  });

  it('is about a lion long and tall at a trot', () => {
    const lion = make();
    run(lion, 0.4, 60);
    const size = new THREE.Box3().setFromObject(lion.group).getSize(new THREE.Vector3());
    expect(size.z).toBeGreaterThan(0.9);
    expect(size.z).toBeLessThan(1.4);
    expect(size.y).toBeGreaterThan(0.6);
    expect(size.y).toBeLessThan(1.1);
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
    run(a, 0.7, 90, undefined, { turn: 0.8, carrying: true });
    run(b, 0.7, 90, undefined, { turn: 0.8, carrying: true });
    expect(pose(b)).toEqual(pose(a));
  });

  it('keeps planted paws still on the ground at a walk, trot and gallop', () => {
    const p = new THREE.Vector3();
    for (const speed of [0.1, 0.4, 0.65, 1, 1.4]) {
      const lion = make();
      const last: (number | null)[] = [null, null, null, null];
      let slip = 0, planted = 0, airborne = 0;
      run(lion, speed, 360, (f, stride) => {
        if (f < 90) return; // let the gait settle in
        let down = 0;
        lion.paws.forEach((paw, i) => {
          if (!lion.contacts[i]) return void (last[i] = null);
          down++;
          paw.getWorldPosition(p);
          const onGround = p.z + stride * GROUND_PER_STRIDE; // the lion has moved forward this far
          if (last[i] !== null) slip = Math.max(slip, Math.abs(onGround - last[i]!));
          last[i] = onGround;
          expect(p.y).toBeGreaterThan(LEG.sole - 0.002);
          expect(p.y).toBeLessThan(LEG.sole + 0.03); // flat, or rolling onto the toes to push off
          planted++;
        });
        if (down === 0) airborne++;
      });
      expect(planted).toBeGreaterThan(100);
      expect(slip).toBeLessThan(0.001); // lion units per frame: under 2 mm in the world
      if (speed >= 1) expect(airborne).toBeGreaterThan(10); // the gallop floats
    }
  });

  it('moves its legs when moving and stands still when stopped', () => {
    const lion = make();
    const legRotations = () => lion.paws.flatMap((paw) => [paw.rotation.x, paw.parent!.rotation.x, paw.parent!.parent!.rotation.x]);
    run(lion, 0, 120);
    const still = legRotations();
    lion.update(input({ stride: 3, time: 119 / 60, dt: 0 })); // stride alone, without moving, does nothing
    expect(legRotations()).toEqual(still);
    run(lion, 0.5, 30);
    expect(legRotations()).not.toEqual(still);
  });

  it('jumps: lifts the group by an arc peaking near 0.9 m and lands back at 0', () => {
    const lion = make();
    const n = 60;
    let peak = 0, off = 0;
    expect(lion.update(input()).lift).toBe(0);
    for (let f = 0; f <= n; f++) {
      const { lift } = lion.update(input({ jump: f / n, time: f / 60 }));
      peak = Math.max(peak, lift);
      if (f === n / 2 && lion.contacts.every((c) => c === 0)) off++;
    }
    expect(peak).toBeCloseTo(JUMP_PEAK, 2);
    expect(off).toBe(1);
    expect(lion.update(input({ jump: 1 })).lift).toBe(0);
    expect(lion.update(input({ jump: -1 })).lift).toBe(0);
  });

  it('leans into a right turn and dips its nose when it sets off', () => {
    const lion = make();
    const body = lion.group.children[0];
    run(lion, 0.8, 60, undefined, { turn: 2 });
    expect(body.rotation.z).toBeGreaterThan(0.05);
    const still = make();
    const b2 = still.group.children[0];
    still.update(input({ speed: 0 }));
    still.update(input({ speed: 0.5, moving: 0.5, stride: 0.1, time: 1 / 60 }));
    for (let f = 2; f < 8; f++) still.update(input({ speed: 0.5 + f * 0.05, moving: 0.5, stride: 0.1 * f, time: f / 60 }));
    expect(b2.rotation.x).toBeGreaterThan(0.01);
  });

  it('stays finite whatever it is fed', () => {
    const lion = make();
    for (const bad of [NaN, Infinity, -Infinity, 1e9, -1e9]) {
      const { lift } = lion.update({ stride: bad, speed: bad, moving: bad, turn: bad, jump: bad, carrying: true, time: bad, dt: bad });
      expect(Number.isFinite(lift)).toBe(true);
    }
    lion.update(input({ dt: 5, stride: 1e6, speed: 1, moving: 1 }));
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
});
