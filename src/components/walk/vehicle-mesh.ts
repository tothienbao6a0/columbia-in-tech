/*
 * Vehicles as three.js geometry: the triangles vehicles.ts works out, put in
 * buffers, and the shader line that gives each its colour. All the arithmetic
 * is in vehicle-body.ts and vehicles.ts.
 */
import type * as THREE_NS from 'three';
import type { Part, VehicleShape } from './kit';
import { vehicleMesh } from './vehicles';

type Three = typeof THREE_NS;

/** One vehicle shape, one unit high; `aCoat` says what each corner is painted (vehicle-body.ts Coat). */
export function vehicleGeometry(THREE: Three, shape: VehicleShape, coarse = false): THREE_NS.BufferGeometry {
  const { position, normal, coat } = vehicleMesh(shape, coarse);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('aCoat', new THREE.Float32BufferAttribute(coat, 4));
  return g;
}

/** Several parts of one vehicle as a single geometry in its own frame, for one that moves (a mesh of one instance: see coatGLSL). */
export function mergedVehicle(THREE: Three, parts: readonly Part[]): THREE_NS.BufferGeometry {
  const position: number[] = [], normal: number[] = [], coat: number[] = [];
  const m = new THREE.Matrix4(), turn = new THREE.Matrix4(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const p of parts) {
    const g = vehicleGeometry(THREE, p.shape as VehicleShape);
    const [rx, ry, rz] = p.rot ?? [0, 0, 0];
    m.makeTranslation(...p.at).multiply(turn.makeRotationFromEuler(new THREE.Euler(rx, ry, rz))).scale(v.setScalar(p.size[1]));
    nm.getNormalMatrix(m);
    const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) {
      position.push(...v.fromBufferAttribute(pos, i).applyMatrix4(m).toArray());
      normal.push(...v.fromBufferAttribute(nor, i).applyNormalMatrix(nm).toArray());
    }
    for (const c of g.getAttribute('aCoat').array) coat.push(c);
    g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('aCoat', new THREE.Float32BufferAttribute(coat, 4));
  return g;
}

/** The parts vertex shader (render.ts patchToon) with coats: a corner keeps its own colour unless it takes the instance's paint. */
export function withCoat(vertex: string): string {
  const swap = (src: string, at: string, to: string) => {
    if (!src.includes(at)) throw new Error(`vehicle shader: no ${at}`);
    return src.replace(at, to);
  };
  const declared = swap(vertex, 'void main() {', 'attribute vec4 aCoat;\nvoid main() {');
  const painted = swap(declared, '#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n  vColor.rgb = mix(aCoat.rgb, vColor.rgb, max(aCoat.a, 0.0));\n#endif');
  return swap(painted, 'vPartMat = aMat;', 'vPartMat = aCoat.a < -0.5 ? 1.0 : aMat; // glass (render.ts MAT)');
}
