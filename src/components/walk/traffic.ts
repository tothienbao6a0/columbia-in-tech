/*
 * The cars that drive: the same models that park (vehicles.ts), each body one
 * mesh and every wheel an instance of one more, so a wheel can turn. Where
 * they go is life-motion.ts's; life.ts says where each stands this frame.
 */
import type * as THREE_NS from 'three';
import { INK_LAYER } from './ink';
import { partsMaterial } from './render';
import { mergedVehicle, vehicleGeometry } from './vehicle-mesh';
import { drivenFit, sizeOf, vehicleParts, wheelTurn } from './vehicles';

type Three = typeof THREE_NS;
type M4 = THREE_NS.Matrix4;

export function createTraffic(THREE: Three, ramp: THREE_NS.Texture, cars: readonly { kind: 'sedan' | 'taxi' | 'bus'; color: number; length: number }[]) {
  const group = new THREE.Group();
  group.name = 'traffic';
  const material = partsMaterial(THREE, ramp, true);
  const drawn = (geo: THREE_NS.BufferGeometry, n: number) => {
    // The shader is the parts' one: neither foliage nor masonry here.
    geo.setAttribute('aBend', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
    geo.setAttribute('aMat', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    const mesh = new THREE.InstancedMesh(geo, material, n);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.layers.enable(INK_LAYER);
    group.add(mesh);
    return mesh;
  };
  const still = new THREE.Matrix4(), paint = new THREE.Color();
  const fleet = cars.map((car) => {
    const fit = drivenFit(car), parts = vehicleParts(fit.kind, 'cream', fit.load);
    const body = drawn(mergedVehicle(THREE, parts.filter((p) => p.shape.startsWith('car:') && p.shape !== 'car:wheel')), 1);
    body.setMatrixAt(0, still);
    body.setColorAt(0, paint.set(fit.paint));
    const wheels = parts.filter((p) => p.shape === 'car:wheel').map((p) => ({ x: p.at[0], z: p.at[2], d: p.size[1], side: p.at[2] > 0 ? 1 : -1 }));
    return { body, wheels, scale: Math.min(1, car.length / sizeOf(fit.kind).L) };
  });
  const wheelGeo = vehicleGeometry(THREE, 'car:wheel').translate(0, -0.5, 0);
  const wheels = drawn(wheelGeo, Math.max(1, fleet.reduce((n, f) => n + f.wheels.length, 0)));
  wheels.frustumCulled = false; // its instances span the planet
  for (let i = 0; i < wheels.count; i++) wheels.setColorAt(i, paint.set('#ffffff'));
  const first = fleet.map((_, i) => fleet.slice(0, i).reduce((n, f) => n + f.wheels.length, 0));

  // A driver's frame has the nose at +z and the left at +x; a model's nose is at +x.
  const turn = new THREE.Matrix4().makeRotationY(-Math.PI / 2), at = new THREE.Matrix4(), sink = new THREE.Matrix4();
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), size = new THREE.Vector3();
  return {
    group,
    draws: fleet.length + 1,
    triangles: [...fleet.map((f) => f.body.geometry), ...fleet.flatMap((f) => f.wheels.map(() => wheelGeo))].reduce((n, g) => n + g.getAttribute('position').count / 3, 0),
    /** How big car i is drawn: length, width and height to the roof, metres. */
    sizes: cars.map((car, i) => {
      const s = sizeOf(drivenFit(car).kind), k = fleet[i]!.scale;
      return { L: s.L * k, W: s.W * k, H: s.H * k };
    }),
    /** Stand car i at `root`, having driven `distance` metres, its body `dip` metres down on its springs. */
    place(i: number, root: M4, distance: number, dip = 0) {
      const { body, wheels: ws, scale } = fleet[i]!;
      body.matrix.multiplyMatrices(root, turn).scale(size.setScalar(scale));
      body.matrixWorldNeedsUpdate = true;
      ws.forEach((w, k) => {
        e.set(0, w.side > 0 ? 0 : Math.PI, wheelTurn(distance, w.d * scale, w.side));
        at.compose(p.set(w.x, w.d / 2, w.z), q.setFromEuler(e), size.setScalar(w.d));
        wheels.setMatrixAt(first[i]! + k, at.premultiply(body.matrix));
      });
      wheels.instanceMatrix.needsUpdate = true;
      // The wheels stay down; the body sinks between them.
      if (dip) body.matrix.multiply(sink.makeTranslation(0, -dip / scale, 0));
    },
    dispose() {
      for (const f of fleet) f.body.geometry.dispose(), f.body.dispose();
      wheelGeo.dispose();
      wheels.dispose();
      material.dispose();
    },
  };
}
