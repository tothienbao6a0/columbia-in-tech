/* The big machine drawn: tracks, drums, a head with a lamp face and a turning beacon, an arm, its parcels and the rings where they will land. */
import type * as THREE_NS from 'three';
import { INK_LAYER } from '../ink';
import { box, cone, cylinder, sphere, type Tone } from '../kit';
import { moulded } from '../toys-view';
import { R } from '../world';
import { HAULER, type Hauler } from './hauler';
import { stood } from './vec';

type Three = typeof THREE_NS;
export function createHaulerView(THREE: Three, ramp: THREE_NS.Texture, tones: Record<Tone, THREE_NS.Color>, h: Hauler) {
  const group = new THREE.Group(), root = new THREE.Group(), owned: { dispose(): void }[] = [];
  group.name = 'hauler';
  group.visible = false;
  group.add(root);
  const own = <T extends { dispose(): void }>(d: T) => (owned.push(d), d);
  const toon = own(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp })), red = own(new THREE.MeshBasicMaterial({ color: '#ff4a2e' })), mark = own(new THREE.MeshBasicMaterial({ color: '#ff6a35', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
  const beam = own(new THREE.MeshBasicMaterial({ color: '#ff6a4a', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
  const solid = (parts: Parameters<typeof moulded>[1], to: THREE_NS.Object3D) => {
    const g = own(moulded(THREE, parts, tones));
    g.setAttribute('aBend', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
    g.setAttribute('aMat', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
    const m = own(new THREE.InstancedMesh(g, toon, 1));
    m.setMatrixAt(0, new THREE.Matrix4());
    m.setColorAt(0, new THREE.Color(1, 1, 1));
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.layers.enable(INK_LAYER);
    to.add(m);
    return m;
  };
  const lamp = (geo: THREE_NS.BufferGeometry, mat: THREE_NS.Material, to: THREE_NS.Object3D) => {
    const m = new THREE.Mesh(own(geo), mat);
    m.frustumCulled = false;
    to.add(m);
    return m;
  };
  solid([
    ...[-1.15, 1.15].flatMap((x) => [box(x, 0.12, 0, 0.75, 1, 3.3, 'iron'), box(x, 0, 0, 0.7, 1.24, 2.7, 'slate'), ...[-1.1, -0.37, 0.37, 1.1].map((z) => ({ ...cylinder(x + Math.sign(x) * 0.36, 0.62, z, 0.6, 0.06, 'cream'), rot: [0, 0, Math.PI / 2] as [number, number, number] }))]),
    box(0, 0.5, 0, 1.7, 1, 2.6, 'granite'), box(0, 0.75, 1.3, 1.6, 0.5, 0.2, 'red'), cylinder(0, 1.4, 0, 2.5, 0.3, 'iron'),
  ], root);
  const drums = Array.from({ length: HAULER.drums }, (_, i) =>
    solid([cylinder(0, 0.05, 0, 2.7, HAULER.drum - 0.12, i % 2 ? 'cream' : 'columbia'), cylinder(0, 0, 0, 2.84, 0.14, 'iron'), ...[0, 1, 2, 3, 4, 5].map((k) => ({ ...box(Math.sin(k * 1.047) * 1.32, 0.55, Math.cos(k * 1.047) * 1.32, 0.8, 0.75, 0.16, 'glass'), rot: [0, k * 1.047, 0] as [number, number, number] }))], root));
  const head = new THREE.Group();
  root.add(head);
  solid([cylinder(0, 0, 0, 2.3, 0.16, 'iron'), box(0, 0.14, 0, 2.3, 1.05, 1.9, 'cream'), box(0, 0.36, 0.9, 1.9, 0.6, 0.14, 'glass'), box(0, 1.19, 0, 2.45, 0.12, 2.05, 'red'), cylinder(0, 1.3, 0, 0.4, 0.14, 'iron')], head);
  for (const x of [-0.48, 0.48]) lamp(new THREE.BoxGeometry(0.62, 0.22, 0.06).rotateZ(x > 0 ? 0.3 : -0.3).translate(x, 0.68, 1), red, head);
  const beacon = new THREE.Group();
  beacon.position.y = 1.55;
  head.add(beacon);
  lamp(new THREE.SphereGeometry(0.2, 12, 8), red, beacon);
  for (const a of [0, Math.PI]) lamp(new THREE.ConeGeometry(0.75, 5, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 2.5).rotateY(a), beam, beacon);
  // The arm: a boom from the turntable, and a fist like a wrecking ball.
  const arm = solid([box(0, 1.35, 1.6, 0.42, 0.42, 3.4, 'bronze'), box(0, 1.1, 3.3, 0.5, 0.9, 0.5, 'iron'), sphere(0, 0.25, 4.5, 1.9, 'red'), box(0, 0.75, 3.7, 0.36, 0.9, 1.3, 'iron')], root);
  const parcels = h.parcels.map(() => solid([box(0, -0.42, 0, 1, 0.84, 1, 'bark'), box(0, -0.425, 0, 0.2, 0.85, 1.01, 'cream'), cone(0, 0.42, 0, 0.2, 0.1, 'red')], group));
  const rings = h.parcels.map(() => lamp(new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2), mark, group));
  const q: [number, number, number, number] = [0, 0, 0, 1], up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  return {
    group,
    draw(time: number) {
      group.visible = h.on || h.parcels.some((p) => p.on);
      if (!group.visible) return;
      root.visible = h.on;
      up.set(...h.dir);
      root.position.copy(up).multiplyScalar(R);
      root.quaternion.set(...stood(h.dir, h.face, q));
      const sway = h.state === 'reel' || h.state === 'fall' ? 0.16 * Math.sin(h.t * 13) * Math.max(0.15, 1 - h.t) : h.state === 'tell' ? 0.02 * Math.sin(time * 60) : 0.015 * Math.sin(h.run * 4);
      root.rotateZ(sway);
      if (h.state === 'fall') root.rotateX(0.5 * h.t * h.t);
      // Drums stand from the head down: what goes is taken from under it.
      let y = h.high - HAULER.head;
      head.position.y = y;
      head.rotation.y = h.state === 'aim' ? 0 : 0.25 * Math.sin(time * 0.9);
      const k = 1 + 2.6 * h.flash;
      for (let i = 0; i < drums.length; i++) {
        drums[i].visible = i < h.drums;
        if (i >= h.drums) continue;
        y -= HAULER.drum;
        drums[i].position.y = Math.max(HAULER.base, y);
        drums[i].rotation.y = (i % 2 ? 1 : -1) * time * 0.5;
        drums[i].setColorAt(0, c.setRGB(k, k, k));
        drums[i].instanceColor!.needsUpdate = true;
      }
      arm.rotation.y = h.arm;
      arm.position.y = h.state === 'tell' ? 0.25 : 0;
      beacon.rotation.y = time * 5.5;
      h.parcels.forEach((p, i) => {
        parcels[i].visible = p.on;
        rings[i].visible = p.on && !p.back;
        if (!p.on) return;
        parcels[i].position.set(...p.toy.dir).multiplyScalar(R + p.toy.alt);
        parcels[i].rotation.set(time * 5 + i, time * 3, 0);
        rings[i].position.set(...p.to).multiplyScalar(R + 0.09);
        rings[i].quaternion.setFromUnitVectors(Y, up.set(...p.to));
        rings[i].scale.setScalar(HAULER.near * (1.9 - 0.9 * Math.min(1, p.t / HAULER.lob)));
      });
    },
    dispose() {
      for (const d of owned) d.dispose();
    },
  };
}
