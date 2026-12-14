/**
 * Turns placed props into three.js: every part of a shape in one
 * InstancedMesh, colour per instance, in a toon material with a three-step
 * light ramp (lit, half, shade), like Messenger's cel look. Outlines come
 * from the ink pass (ink.ts). Positions: a part's base point in the prop's
 * frame, bent onto the planet so tall things stand up along the local up.
 */
import type * as THREE_NS from 'three';
import type { Part, Shape, Tone } from './kit';
import { R, norm, type Vec3 } from './world';

type Three = typeof THREE_NS;

/**
 * A prop's frame. `bent` props (long strips laid along the road) follow the
 * curve part by part; every other prop stands rigid, as one object.
 */
export type PropFrame = { origin: Vec3; x: Vec3; y: Vec3; z: Vec3; bent?: boolean; scale?: number };
export type PlacedPart = { frame: PropFrame; part: Part };

/**
 * The light ramp, indexed by 0.5 + 0.5·N·L: a cool teal shade, a thin
 * half-tone at the terminator, then warm light. Its colour multiplies the
 * light, so shade sides and cast shadows go teal (as in Messenger) instead
 * of just darker.
 */
export const RAMP = { size: 16, shadeTo: 0.55, halfTo: 0.62, shade: [82, 104, 116], half: [196, 204, 204], lit: [255, 251, 243] } as const;

export function rampTexel(i: number): readonly number[] {
  const t = (i + 0.5) / RAMP.size;
  return t < RAMP.shadeTo ? RAMP.shade : t < RAMP.halfTo ? RAMP.half : RAMP.lit;
}

export function toonRamp(THREE: Three) {
  const data = new Uint8Array(RAMP.size * 4);
  for (let i = 0; i < RAMP.size; i++) data.set([...rampTexel(i), 255], i * 4);
  const tex = new THREE.DataTexture(data, RAMP.size, 1, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function wedgeGeometry(THREE: Three) {
  // Low edge at z = −0.5 (y = 0), high edge at z = +0.5 (y = 1), base 1 × 1.
  const v = [
    [-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5], // base
    [-0.5, 1, 0.5], [0.5, 1, 0.5], // ridge
  ];
  // Wound counter-clockwise seen from outside, so normals point out.
  const faces = [
    [0, 1, 2], [0, 2, 3], // bottom (−y)
    [3, 2, 5], [3, 5, 4], // back (+z)
    [0, 5, 1], [0, 4, 5], // slope (up and toward −z)
    [0, 3, 4], // left end (−x)
    [1, 5, 2], // right end (+x)
  ];
  const pos: number[] = [];
  for (const f of faces) for (const i of f) pos.push(...v[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function geometryFor(THREE: Three, shape: Shape): THREE_NS.BufferGeometry {
  switch (shape) {
    case 'box':
      return new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 20).translate(0, 0.5, 0);
    case 'cone':
      return new THREE.ConeGeometry(0.5, 1, 20).translate(0, 0.5, 0);
    case 'sphere':
      return new THREE.SphereGeometry(0.5, 24, 15).translate(0, 0.5, 0); // canopies: 18×12 faceted; 28×18 dropped frames
    case 'dome':
      return new THREE.SphereGeometry(0.5, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    case 'pyramid':
      return new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
    case 'wedge':
      return wedgeGeometry(THREE);
    case 'torus':
      return new THREE.TorusGeometry(0.4, 0.1, 8, 24).rotateX(Math.PI / 2);
  }
}

/**
 * Stand a part on the planet.
 *
 * Rigid props (buildings, anything facing the road): the part sits in the
 * prop's own flat frame, so a building stays one solid object. (Bending each
 * part from its own base fans tall buildings apart: a window 30 m up at
 * 13.5 m from the origin landed 4.8 m off its wall on an 85 m planet.)
 *
 * Bent props (long strips laid along the road): each part's base is pushed
 * onto the sphere and stood up along the local up there, so a 40 m walk
 * follows the curve. Safe because their tall pieces (lamps) share one base.
 */
export function partMatrix(THREE: Three, frame: PropFrame, part: Part, out: THREE_NS.Matrix4) {
  const [px, py, pz] = part.at;
  if (!frame.bent) {
    const k = frame.scale ?? 1;
    const vx = new THREE.Vector3(...frame.x), vy = new THREE.Vector3(...frame.y), vz = new THREE.Vector3(...frame.z);
    const p = new THREE.Vector3(...frame.origin).addScaledVector(vx, px * k).addScaledVector(vy, py * k).addScaledVector(vz, pz * k);
    out.makeBasis(vx, vy, vz).setPosition(p);
    const [rx, ry, rz] = part.rot ?? [0, 0, 0];
    if (rx || ry || rz) out.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
    return out.scale(new THREE.Vector3(part.size[0] * k, part.size[1] * k, part.size[2] * k));
  }
  const flat: Vec3 = [0, 1, 2].map((k) => frame.origin[k] + frame.x[k] * px + frame.z[k] * pz) as Vec3;
  const up = norm(flat);
  const base: Vec3 = up.map((v) => v * (R + py)) as Vec3;
  const vy = new THREE.Vector3(...up);
  const vx = new THREE.Vector3(...frame.x).addScaledVector(vy, -new THREE.Vector3(...frame.x).dot(vy)).normalize();
  const vz = new THREE.Vector3().crossVectors(vx, vy);
  out.makeBasis(vx, vy, vz).setPosition(...base);
  const [rx, ry, rz] = part.rot ?? [0, 0, 0];
  if (rx || ry || rz) out.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  return out.scale(new THREE.Vector3(...part.size));
}

export function buildParts(THREE: Three, placed: readonly PlacedPart[], tones: Record<Tone, THREE_NS.Color>, ramp: THREE_NS.Texture) {
  const group = new THREE.Group();
  const byShape = new Map<Shape, PlacedPart[]>();
  for (const p of placed) byShape.set(p.part.shape, [...(byShape.get(p.part.shape) ?? []), p]);
  const material = new THREE.MeshToonMaterial({ gradientMap: ramp });
  const disposables: { dispose(): void }[] = [material];
  const m = new THREE.Matrix4();
  for (const [shape, list] of byShape) {
    const geo = geometryFor(THREE, shape);
    const mesh = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach(({ frame, part }, i) => {
      mesh.setMatrixAt(i, partMatrix(THREE, frame, part, m));
      mesh.setColorAt(i, tones[part.tone]);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    disposables.push(geo, mesh);
    group.add(mesh);
  }
  return { group, dispose: () => disposables.forEach((d) => d.dispose()) };
}
