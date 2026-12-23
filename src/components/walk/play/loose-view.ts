/*
 * What has come loose, drawn where it has got to: a mesh for each, made the
 * first time it goes and kept. Cars wear the traffic's own paint and wheels;
 * alarmed, their corners blink. Where they are is loose.ts's.
 */
import type * as THREE_NS from 'three';
import { INK_LAYER } from '../ink';
import type { Tone } from '../kit';
import { partsMaterial } from '../render';
import { moulded } from '../toys-view';
import { mergedVehicle } from '../vehicle-mesh';
import { R } from '../world';
import type { Thing } from './loose';

type Three = typeof THREE_NS;
const LAMPS = 48;

export function createLooseView(THREE: Three, ramp: THREE_NS.Texture, tones: Record<Tone, THREE_NS.Color>, things: readonly Thing[]) {
  const group = new THREE.Group();
  group.name = 'loose';
  const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp }), coat = partsMaterial(THREE, ramp, true), glow = new THREE.MeshBasicMaterial({ color: '#ffb347' });
  const made = new Map<number, THREE_NS.InstancedMesh>();
  const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.12, 0.26), glow, LAMPS);
  lamps.frustumCulled = lamps.visible = false;
  group.add(lamps);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3(), lamp = new THREE.Matrix4();
  /** A thing's mesh, about its own middle. */
  function mesh(t: Thing) {
    const parts = t.parts.map((p) => p.part), car = parts.some((p) => p.shape === 'car:wheel');
    const geo = (car ? mergedVehicle(THREE, parts.filter((p) => p.shape.startsWith('car:'))) : moulded(THREE, parts, tones)).translate(-t.centre[0], -t.centre[1], -t.centre[2]);
    geo.setAttribute('aBend', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
    geo.setAttribute('aMat', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
    const out = new THREE.InstancedMesh(geo, car ? coat : toon, 1), body = parts.find((p) => p.shape.startsWith('car:') && p.shape !== 'car:wheel');
    out.setColorAt(0, car && body ? tones[body.tone] : new THREE.Color('#ffffff'));
    out.castShadow = out.receiveShadow = true;
    out.frustumCulled = false;
    out.layers.enable(INK_LAYER);
    group.add(out);
    return out;
  }
  return {
    group,
    /** Where a thing's middle is, turned and dented. */
    pose(t: Thing, out: THREE_NS.Matrix4) {
      const { toy } = t;
      return out.compose(at.set(toy.dir[0], toy.dir[1], toy.dir[2]).multiplyScalar(R + toy.alt), q.set(toy.q[0], toy.q[1], toy.q[2], toy.q[3]), size.set(1 + 0.03 * t.dent, 1 - 0.16 * t.dent, 1 + 0.03 * t.dent).multiplyScalar(t.frame?.scale ?? 1));
    },
    draw(time: number) {
      let n = 0;
      for (const t of things) {
        const has = made.get(t.id);
        if (!t.out && t.alarm <= 0) {
          if (has) has.visible = false;
          continue;
        }
        this.pose(t, m);
        if (t.out && t.car < 0) {
          const x = has ?? mesh(t);
          if (!has) made.set(t.id, x);
          x.visible = true;
          x.setMatrixAt(0, m);
          x.instanceMatrix.needsUpdate = true;
        } else if (has) has.visible = false;
        if (t.alarm > 0 && Math.sin(time * 11) > 0)
          for (let i = 0; i < 4 && n < LAMPS; i++) {
            const { half } = t.toy.make, a = i & 1 ? 1 : -1, b = i & 2 ? 1 : -1, long = half[0] > half[2];
            // Its corners, whichever way its length runs.
            lamp.makeTranslation(a * (half[0] - (long ? 0.03 : 0.2)), -0.12 * half[1], b * (half[2] - (long ? 0.2 : 0.03)));
            lamps.setMatrixAt(n++, lamp.premultiply(m));
          }
      }
      lamps.count = n;
      lamps.visible = n > 0;
      if (n) lamps.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const x of made.values()) x.geometry.dispose(), x.dispose();
      lamps.geometry.dispose();
      lamps.dispose();
      for (const x of [toon, coat, glow]) x.dispose();
    },
  };
}
