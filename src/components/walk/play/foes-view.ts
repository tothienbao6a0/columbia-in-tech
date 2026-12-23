/*
 * The machines drawn: couriers on six wheels, drones, and the locker. Each kind
 * is a few instanced meshes, hidden when none is out. Their faces are lamps:
 * mild when they are curious, red when they mean it. What they do is foes.ts's.
 */
import type * as THREE_NS from 'three';
import { INK_LAYER } from '../ink';
import { box, cylinder, dome, sphere, torus, type Part, type Tone } from '../kit';
import { moulded } from '../toys-view';
import { R } from '../world';
import { FOES, type Foe, type FoeKind } from './foes';
import { cross, stood, unit } from './vec';
import type { Vec3 } from '../world';

type Three = typeof THREE_NS;
const rotated = (p: Part, x: number, y: number, z: number): Part => ({ ...p, rot: [x, y, z] });

/** Bodies about their own middles, nose to +z. */
const BODY: Record<FoeKind, Part[]> = {
  scout: [
    box(0, -0.32, 0, 0.92, 0.5, 1.22, 'cream'), box(0, -0.4, 0, 1, 0.16, 1.3, 'slate'), box(0, 0.18, -0.08, 0.84, 0.16, 1, 'cream'), box(0, 0.34, -0.1, 0.72, 0.05, 0.86, 'columbia'),
    box(0, -0.2, 0.6, 0.74, 0.36, 0.06, 'glass'), box(0, -0.36, 0.64, 0.86, 0.1, 0.1, 'iron'),
    ...[-0.36, 0, 0.36].map((z) => box(0.47, -0.12 + 0, z, 0.02, 0.2, 0.24, 'columbia')), ...[-0.36, 0, 0.36].map((z) => box(-0.47, -0.12, z, 0.02, 0.2, 0.24, 'columbia')),
    cylinder(-0.32, 0.34, -0.48, 0.035, 0.95, 'iron'), box(-0.32, 1.02, -0.62, 0.02, 0.24, 0.3, 'red'),
  ],
  flyer: [
    box(0, -0.12, 0, 0.56, 0.26, 0.72, 'cream'), dome(0, 0.12, 0, 0.52, 'columbia', 0.6), box(0, -0.06, 0.35, 0.42, 0.16, 0.06, 'glass'),
    ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].flatMap(([x, z]) => [rotated(box(0.38 * x, 0.02, 0.38 * z, 0.1, 0.07, 0.78, 'iron'), 0, x * z > 0 ? Math.PI / 4 : -Math.PI / 4, 0), cylinder(0.66 * x, -0.02, 0.66 * z, 0.16, 0.2, 'slate'), torus(0.66 * x, 0.14, 0.66 * z, 0.74, 0.05, 'iron')]),
    box(0, -0.62, 0, 0.5, 0.42, 0.5, 'bark'), box(0, -0.63, 0, 0.12, 0.44, 0.52, 'cream'), box(-0.2, -0.24, 0, 0.05, 0.14, 0.3, 'iron'), box(0.2, -0.24, 0, 0.05, 0.14, 0.3, 'iron'),
  ],
  heavy: [
    box(0, -0.88, -0.1, 1.84, 1.9, 1.1, 'slate'), box(0, 1, -0.1, 1.96, 0.15, 1.24, 'iron'), box(0, -0.98, -0.1, 1.96, 0.14, 1.24, 'iron'),
    // The doors it holds in front of it.
    box(0, -0.98, 0.56, 2.06, 1.98, 0.16, 'columbia'), ...[-0.68, 0, 0.68].flatMap((x) => [-0.86, -0.36, 0.14].map((y) => box(x, y, 0.64, 0.58, 0.42, 0.05, 'cream'))), ...[-0.68, 0, 0.68].flatMap((x) => [-0.86, -0.36, 0.14].map((y) => box(x + 0.18, y + 0.17, 0.68, 0.08, 0.08, 0.04, 'iron'))),
    box(0, 0.62, 0.64, 1.94, 0.32, 0.06, 'glass'), box(-0.8, -1.14, 0, 0.34, 0.34, 1.3, 'iron'), box(0.8, -1.14, 0, 0.34, 0.34, 1.3, 'iron'),
    // Its soft back: vents, and a coil that shows.
    box(0, -0.4, -0.7, 1.2, 1, 0.12, 'red'), ...[-0.2, 0.05, 0.3].map((y) => box(0, y - 0.05, -0.78, 1, 0.08, 0.04, 'iron')), cylinder(0.6, 1.14, -0.3, 0.05, 0.6, 'iron'), sphere(0.6, 1.7, -0.3, 0.18, 'red'),
  ],
};
/** Lamps on the face: two each, as [x, y, z, w, h]. */
const EYES: Record<FoeKind, readonly [number, number, number, number, number][]> = {
  scout: [[-0.19, 0, 0.64, 0.17, 0.2], [0.19, 0, 0.64, 0.17, 0.2]],
  flyer: [[-0.11, 0.03, 0.4, 0.12, 0.12], [0.11, 0.03, 0.4, 0.12, 0.12]],
  heavy: [[-0.5, 0.78, 0.69, 0.42, 0.17], [0.5, 0.78, 0.69, 0.42, 0.17]],
};
const WHEELS = [-0.4, 0, 0.4].flatMap((z) => [[-0.52, -0.42, z], [0.52, -0.42, z]] as const);
const ROTORS = [[0.66, 0.16, 0.66], [0.66, 0.16, -0.66], [-0.66, 0.16, 0.66], [-0.66, 0.16, -0.66]] as const;

export function createFoesView(THREE: Three, ramp: THREE_NS.Texture, tones: Record<Tone, THREE_NS.Color>, foes: readonly Foe[]) {
  const group = new THREE.Group();
  group.name = 'foes';
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(d: T) => (owned.push(d), d);
  const toon = own(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp })), lamp = own(new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  const white = new THREE.Color(1, 1, 1);
  const mesh = (geo: THREE_NS.BufferGeometry, mat: THREE_NS.Material, n: number, ink: boolean) => {
    if (ink) {
      geo.setAttribute('aBend', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
      geo.setAttribute('aMat', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    }
    const m = own(new THREE.InstancedMesh(own(geo), mat, n));
    for (let i = 0; i < n; i++) m.setColorAt(i, white);
    m.count = 0;
    m.frustumCulled = m.visible = false;
    if (ink) m.layers.enable(INK_LAYER), (m.castShadow = true);
    group.add(m);
    return m;
  };
  const kinds = Object.keys(BODY) as FoeKind[];
  const bodies = Object.fromEntries(kinds.map((k) => [k, mesh(moulded(THREE, BODY[k], tones), toon, foes.filter((f) => f.kind === k).length, true)])) as Record<FoeKind, THREE_NS.InstancedMesh>;
  const eyes = mesh(new THREE.BoxGeometry(1, 1, 0.05), lamp, foes.length * 2, false);
  const wheelGeo = moulded(THREE, [cylinder(0, -0.07, 0, 0.38, 0.14, 'iron'), cylinder(0, -0.08, 0, 0.2, 0.16, 'cream'), box(0, -0.085, 0, 0.3, 0.17, 0.06, 'cream')], tones).rotateZ(Math.PI / 2);
  const wheels = mesh(wheelGeo, toon, foes.filter((f) => f.kind === 'scout').length * 6, true);
  const rotors = mesh(moulded(THREE, [box(0, 0, 0, 0.7, 0.02, 0.08, 'granite'), box(0, 0, 0, 0.08, 0.02, 0.7, 'granite')], tones), toon, foes.filter((f) => f.kind === 'flyer').length * 4, true);
  // Three spikes over its head: it is about to.
  const spikes = new THREE.Shape();
  for (const a of [-0.62, 0, 0.62]) {
    const p = (r: number, o: number) => [Math.sin(a) * r + Math.cos(a) * o, Math.cos(a) * r - Math.sin(a) * o] as const;
    spikes.moveTo(...p(0.24, -0.06));
    spikes.lineTo(...p(0.85, -0.13));
    spikes.lineTo(...p(0.92, 0));
    spikes.lineTo(...p(0.85, 0.13));
    spikes.lineTo(...p(0.24, 0.06));
  }
  const warn = mesh(new THREE.ShapeGeometry(spikes), lamp, foes.length, false);
  const all = [...Object.values(bodies), eyes, wheels, rotors, warn];

  const m = new THREE.Matrix4(), part = new THREE.Matrix4(), q = new THREE.Quaternion(), lean = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), size = new THREE.Vector3(), c = new THREE.Color(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const mild = new THREE.Color('#c9efff'), angry = new THREE.Color('#ff4a2e'), hot = new THREE.Color('#ff6a35');
  const quat: [number, number, number, number] = [0, 0, 0, 1], side: Vec3 = [0, 0, 0];
  return {
    group,
    draw(time: number, camera: THREE_NS.Camera) {
      for (const x of all) x.count = 0;
      for (const f of foes) {
        if (!f.on) continue;
        at.set(f.dir[0], f.dir[1], f.dir[2]).multiplyScalar(R + f.alt);
        const flying = f.state === 'loose' || f.state === 'rise';
        if (flying) q.set(...f.toy.q);
        else {
          stood(f.dir, f.face, quat);
          q.set(...quat);
          // Back on its heels, leaning into a turn, a wobble in the head.
          const speed = Math.hypot(...f.v), over = unit(cross(f.dir, f.face, side)), slide = f.v[0] * over[0] + f.v[1] * over[1] + f.v[2] * over[2], ahead = f.v[0] * f.face[0] + f.v[1] * f.face[1] + f.v[2] * f.face[2];
          const tip = f.kind === 'flyer' ? 0.05 * ahead : 0.012 * ahead - 0.5 * f.rear * (f.kind === 'heavy' ? 0.45 : 1);
          q.multiply(lean.setFromAxisAngle(X, tip)).multiply(lean.setFromAxisAngle(Z, (f.kind === 'flyer' ? -0.06 : 0.015) * slide + (f.state === 'dizzy' ? 0.2 * Math.sin(f.t * 21) : f.state === 'look' ? 0.12 * Math.sin(f.t * 2.4) : 0)));
          const lift = f.kind === 'flyer' ? 0 : Math.max(0, f.rear) * (f.kind === 'heavy' ? 0.35 : 0.26) + (speed > 1 && f.kind === 'scout' ? 0.025 * Math.abs(Math.sin(f.run * 5)) : 0);
          at.addScaledVector(up3(f.dir), lift);
          if (f.state === 'tell') at.addScaledVector(up3(over), 0.05 * Math.sin(time * 70));
        }
        const s = f.squash;
        m.compose(at, q, size.set(1 + 0.28 * s, 1 - 0.34 * s, 1 + 0.28 * s));
        const body = bodies[f.kind], k = 1 + 3.2 * f.flash;
        body.setMatrixAt(body.count, m);
        body.setColorAt(body.count++, f.fuse >= 0 ? c.setRGB(1 + 1.6 * Math.max(0, Math.sin(time * 45)), 0.75, 0.7) : c.setRGB(k, k, k));
        const blink = f.state === 'dizzy' || f.state === 'loose' ? (Math.sin(time * 38 + f.seed) > 0 ? 1 : 0.15) : (time * 0.7 + f.seed * 0.37) % 1 > 0.95 ? 0.1 : 1;
        const narrow = 1 - 0.45 * f.anger;
        for (const [x, y, z, w, h] of EYES[f.kind]) {
          // Angry, they slant.
          part.compose(size.set(x, y, z), lean.setFromAxisAngle(Z, -Math.sign(x) * -0.42 * f.anger), one).scale(size.set(w * (1 + 0.25 * f.anger), Math.max(0.03, h * narrow * blink), 1));
          eyes.setMatrixAt(eyes.count, part.premultiply(m));
          eyes.setColorAt(eyes.count++, c.copy(mild).lerp(angry, f.anger));
        }
        if (f.kind === 'scout')
          for (const [x, y, z] of WHEELS) wheels.setMatrixAt(wheels.count++, part.makeRotationX(f.run / 0.19 + (f.state === 'tell' ? time * -30 : 0)).setPosition(x, y, z).premultiply(m));
        if (f.kind === 'flyer')
          ROTORS.forEach(([x, y, z], i) => rotors.setMatrixAt(rotors.count++, part.makeRotationY((i % 2 ? 1 : -1) * time * (flying ? 9 : 47) + i).setPosition(x, y, z).premultiply(m)));
        if (f.state === 'tell') {
          const u = Math.min(1, f.t / 0.14), beat = 1 + 0.16 * Math.sin(f.t * 34), big = (f.kind === 'heavy' ? 1.25 : 0.9) * u * beat;
          at.set(f.dir[0], f.dir[1], f.dir[2]).multiplyScalar(R + f.alt + FOES[f.kind].tall + 0.12);
          warn.setMatrixAt(warn.count, m.compose(at, camera.quaternion, size.setScalar(big)));
          warn.setColorAt(warn.count++, hot);
        }
      }
      for (const x of all) {
        x.visible = x.count > 0;
        if (!x.count) continue;
        x.instanceMatrix.needsUpdate = true;
        if (x.instanceColor) x.instanceColor.needsUpdate = true;
      }
    },
    hide() {
      for (const x of all) x.visible = false;
    },
    dispose() {
      for (const d of owned) d.dispose();
    },
  };
  function up3(d: Vec3) {
    return Y.set(d[0], d[1], d[2]);
  }
}
