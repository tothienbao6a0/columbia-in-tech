/*
 * What a lion throws up as it goes: dust from the paws, ink streaks past a
 * flat-out run, the ring of a roar, leaves shaken out of the trees. A handful
 * of small meshes, all hidden (no draws) while nobody is playing. What each
 * looks like at a moment is fx-motion.ts.
 */
import type * as THREE_NS from 'three';
import { DUST, EDGE, LEAF, edgeAt, puffSize, ringAt, rushAt, shedAt, streakAt, type Streak } from './fx-motion';
import { INK_LAYER } from './ink';

type Three = typeof THREE_NS;
type V = THREE_NS.Vector3;

const LEAVES = 260, PUFFS = 140, STREAKS = 22, RINGS = 6;

export function createFx(THREE: Three, ramp: THREE_NS.Texture, colors: { cream: THREE_NS.Color; leaves: THREE_NS.Color[]; ink: THREE_NS.Color; dust: THREE_NS.Color }) {
  const group = new THREE.Group();
  group.name = 'fx';
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(d: T) => (owned.push(d), d);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const instanced = (geo: THREE_NS.BufferGeometry, mat: THREE_NS.Material, n: number, ink: boolean) => {
    const mesh = own(new THREE.InstancedMesh(own(geo), own(mat), n));
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    if (ink) mesh.layers.enable(INK_LAYER);
    group.add(mesh);
    return mesh;
  };

  // ── Leaves ──
  const leaves = instanced(new THREE.OctahedronGeometry(1, 0).scale(0.17, 0.02, 0.1), new THREE.MeshToonMaterial({ gradientMap: ramp }), LEAVES, false);
  const fallen = Array.from({ length: LEAVES }, (_, i) => {
    leaves.setMatrixAt(i, m.makeScale(0, 0, 0));
    leaves.setColorAt(i, colors.leaves[i % colors.leaves.length]);
    return { at: new THREE.Vector3(), up: new THREE.Vector3(), h: 0, t: 999, seed: (i * 0.61803) % 1 };
  });
  let nextLeaf = 0;

  // ── Dust: flat pale puffs, solid, so a handful of them is one cloud. Lit and inked, they were bread rolls; see-through, a pile of discs. ──
  const dust = instanced(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: colors.dust }), PUFFS, false);
  const puffs = Array.from({ length: PUFFS }, () => ({ at: new THREE.Vector3(), v: new THREE.Vector3(), age: 9, life: 1, size: 0 }));
  let nextPuff = 0;

  // ── Speed lines: strokes of ink beside the way ──
  const streaks = instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: colors.ink, transparent: true, opacity: 0.6, depthWrite: false, fog: false }), STREAKS, false);

  // ── The rush at the edge of the frame: tapered strokes laid on the lens itself ──
  const edgeGeo = own(new THREE.BufferGeometry());
  {
    const pos = new Float32Array(EDGE.strokes * 9);
    for (let i = 0; i < EDGE.strokes; i++) for (let k = 0; k < 3; k++) pos.set([i, k, 0], (i * 3 + k) * 3);
    edgeGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  }
  const reach = new Float32Array(EDGE.strokes), edgeUniforms = { uReach: { value: reach }, uColor: { value: colors.cream }, uInk: { value: colors.ink }, uAspect: { value: 1 } };
  const edge = new THREE.Mesh(
    edgeGeo,
    own(
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: edgeUniforms,
        vertexShader: /* glsl */ `
          uniform float uReach[${EDGE.strokes}];
          uniform float uAspect;
          varying float vK;
          varying float vInk;
          void main() {
            vInk = mod(position.x, 3.0) < 0.5 ? 1.0 : 0.0; // every third in ink, the rest in light: one or the other shows on any ground
            int i = int(position.x + 0.5);
            float k = uReach[i], a = (position.x + 0.7 * fract(position.x * 0.618)) * 6.28318 / ${EDGE.strokes.toFixed(1)};
            float tip = position.y < 0.5 ? 1.0 : 0.0, side = position.y < 0.5 ? 0.0 : position.y * 2.0 - 3.0;
            float r = mix(1.12, mix(1.02, ${EDGE.inmost.toFixed(2)}, k), tip);
            a += side * (0.018 + 0.026 * fract(position.x * 0.755)) * mix(1.0, 0.55, vInk) * min(1.0, k * 3.0);
            // On the half-diagonal of the frame, so a stroke points at the middle whatever its shape.
            float w = uAspect, h = 1.0, d = length(vec2(w, h));
            vK = 1.0 - tip;
            gl_Position = vec4(cos(a) * r * d / w, sin(a) * r * d / h, 0.0, 1.0);
            if (k < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform vec3 uInk;
          varying float vK;
          varying float vInk;
          void main() {
            gl_FragColor = vec4(mix(uColor, uInk, vInk), 0.35 + 0.55 * vK);
            #include <colorspace_fragment>
          }`,
      }),
    ),
  );
  edge.frustumCulled = false;
  edge.renderOrder = 50;
  edge.visible = false;
  group.add(edge);

  // ── Rings along the ground ──
  const ringGeo = own(new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2));
  const rings = Array.from({ length: RINGS }, () => {
    const mat = own(new THREE.MeshBasicMaterial({ color: colors.cream, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.visible = false;
    group.add(mesh);
    return { mesh, mat, t: 9, speed: 40, life: 0.6 };
  });
  let nextRing = 0;

  const st: Streak = { x: 0, y: 0, z: 0, len: 0, w: 0 }, rp = { r: 0, k: 0 }, lf = { down: 0, swing: 0, turn: 0, size: 0 };
  const basis = new THREE.Matrix4(), side = new THREE.Vector3();

  return {
    group,
    /** Throw up `n` puffs at a spot, away along `away` (m/s) and up, `size` 1 for a footfall, 2 for a landing. */
    puff(at: V, normal: V, away: V, n: number, size: number, spread = 1) {
      n *= 3; // three small ones break up better than a ball
      for (let i = 0; i < n; i++) {
        const f = puffs[nextPuff];
        nextPuff = (nextPuff + 1) % PUFFS;
        const a = (i / n) * Math.PI * 2 + (nextPuff * 2.4) % 1;
        side.set(Math.cos(a), Math.sin(a * 1.7), Math.sin(a)).addScaledVector(normal, -side.dot(normal)).normalize();
        f.at.copy(at).addScaledVector(side, (0.1 + 0.16 * ((i * 0.77) % 1)) * spread * size);
        f.v.copy(away).addScaledVector(side, (0.8 + spread) * size).addScaledVector(normal, 0.7 + 0.5 * size);
        f.age = 0;
        f.life = DUST.life * (0.7 + 0.15 * size + 0.3 * ((i * 0.618) % 1));
        f.size = DUST.size * size * (0.55 + 0.45 * ((i * 0.382 + 0.4) % 1));
      }
    },
    /** Send a ring out along the ground: a roar's at 40 m/s, a landing's slower. */
    ring(at: V, normal: V, speed: number, life: number, wait = 0) {
      const r = rings[nextRing];
      nextRing = (nextRing + 1) % RINGS;
      Object.assign(r, { t: -wait, speed, life });
      r.mesh.position.copy(at).addScaledVector(normal, 0.12);
      r.mesh.quaternion.setFromUnitVectors(Y, normal);
    },
    /** Shake `n` leaves out of a crown standing on the unit direction `normal`: `h` metres up to its middle, `wide` across. */
    shed(foot: V, normal: V, h: number, wide: number, n: number) {
      for (let i = 0; i < n; i++) {
        const f = fallen[nextLeaf];
        nextLeaf = (nextLeaf + 1) % LEAVES;
        const a = f.seed * 40 + i, r = wide * 0.5 * Math.sqrt((i * 0.754 + f.seed) % 1);
        side.set(Math.cos(a), Math.sin(a * 1.7), Math.sin(a)).addScaledVector(normal, -side.dot(normal)).normalize();
        f.up.copy(normal);
        f.h = h * (0.75 + 0.5 * ((i * 0.382) % 1));
        f.at.copy(foot).addScaledVector(normal, f.h + 0.04).addScaledVector(side, r);
        f.t = -0.25 * ((i * 0.618) % 1);
      }
    },
    /** One frame. `lion`: where it stands, which way it goes, how fast and how far it has run. */
    update(time: number, dt: number, lion: { pos: V; fwd: V; right: V; up: V; speed: number; gone: number }, lens: { amount: number; aspect: number }) {
      // Leaves.
      let n = 0;
      leaves.visible = false;
      for (const [i, f] of fallen.entries()) {
        if (f.t > 90) continue;
        f.t += dt;
        shedAt(f.t, f.seed, f.h, lf);
        if (lf.size <= 0 && f.t > f.h / LEAF.fall + LEAF.lie) f.t = 999;
        side.set(f.up.y, f.up.z, f.up.x).cross(f.up).normalize();
        p.copy(f.at).addScaledVector(f.up, -lf.down).addScaledVector(side, lf.swing);
        q.setFromUnitVectors(Y, f.up).multiply(q2.setFromAxisAngle(s.set(0.6, 0.8, 0), lf.down < f.h - 0.01 ? lf.turn : 0));
        leaves.setMatrixAt(i, m.compose(p, q, s.setScalar(f.t > 90 ? 0 : lf.size)));
        n++;
      }
      if (n) (leaves.count = LEAVES), (leaves.visible = true), (leaves.instanceMatrix.needsUpdate = true);

      // Dust.
      n = 0;
      for (const f of puffs) {
        if (f.age >= f.life) continue;
        f.age += dt;
        f.at.addScaledVector(f.v, dt);
        f.v.multiplyScalar(Math.exp(-5 * dt));
        const k = puffSize(f.age / f.life) * f.size;
        if (k > 0.004) dust.setMatrixAt(n++, m.compose(f.at, q.setFromUnitVectors(Y, lion.up), s.set(k, k * 0.62, k)));
      }
      dust.count = n;
      dust.visible = n > 0;
      if (n) dust.instanceMatrix.needsUpdate = true;

      // Streaks.
      const fast = rushAt(lion.speed);
      streaks.visible = fast > 0.02;
      if (streaks.visible) {
        basis.makeBasis(lion.right, lion.up, side.copy(lion.fwd).negate());
        q.setFromRotationMatrix(basis);
        for (let i = 0; i < STREAKS; i++) {
          streakAt(i, STREAKS, lion.gone, fast, st);
          p.copy(lion.pos).addScaledVector(lion.right, st.x).addScaledVector(lion.up, st.y).addScaledVector(lion.fwd, st.z);
          streaks.setMatrixAt(i, m.compose(p, q, s.set(st.w, st.w, st.w > 0 ? st.len : 0)));
        }
        streaks.count = STREAKS;
        streaks.instanceMatrix.needsUpdate = true;
      }

      // The edge.
      edge.visible = lens.amount > 0.02;
      if (edge.visible) {
        for (let i = 0; i < EDGE.strokes; i++) reach[i] = edgeAt(i, time, lens.amount);
        edgeUniforms.uAspect.value = lens.aspect;
      }

      // Rings.
      for (const r of rings) {
        r.t += dt;
        ringAt(r.t, r.speed, r.life, rp);
        r.mesh.visible = rp.k > 0;
        r.mesh.scale.setScalar(rp.r);
        r.mat.opacity = 0.75 * rp.k;
      }
    },
    /** Nothing in the air: the visitor has gone. */
    clear() {
      for (const f of puffs) f.age = 9;
      for (const r of rings) (r.t = 9), (r.mesh.visible = false);
      for (const f of fallen) f.t = 999;
      leaves.visible = dust.visible = streaks.visible = edge.visible = false;
    },
    dispose() {
      for (const d of owned) d.dispose();
    },
  };
}
export type Fx = ReturnType<typeof createFx>;
