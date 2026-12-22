/*
 * The letter run drawn: the letters in the air, the light over the address,
 * dust from the paws, ink streaks past a flat-out lion, the ring of a roar.
 * A handful of small instanced meshes, all hidden (no draws) while nobody is
 * playing. What each looks like at a moment is fx-motion.ts.
 */
import type * as THREE_NS from 'three';
import { DUST, beaconAt, SCRAPS, letterAt, puffSize, ringAt, rushAt, scrapAt, streakAt, type LetterPose, type Streak } from './fx-motion';
import { INK_LAYER } from './ink';
import { RUSH, type Rush } from './rush';
import { R } from './world';

type Three = typeof THREE_NS;
type V = THREE_NS.Vector3;

const LETTERS = 160, PUFFS = 140, STREAKS = 22, RINGS = 3;

export function createFx(THREE: Three, ramp: THREE_NS.Texture, colors: { cream: THREE_NS.Color; blue: THREE_NS.Color; ink: THREE_NS.Color; dust: THREE_NS.Color }) {
  const group = new THREE.Group();
  group.name = 'fx';
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(d: T) => (owned.push(d), d);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), tip = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), s = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const instanced = (geo: THREE_NS.BufferGeometry, mat: THREE_NS.Material, n: number, ink: boolean) => {
    const mesh = own(new THREE.InstancedMesh(own(geo), own(mat), n));
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    if (ink) mesh.layers.enable(INK_LAYER);
    group.add(mesh);
    return mesh;
  };

  // ── Letters: an envelope, the same on both faces: a deep flap folded down to a blue seal, and the two folds under it ──
  const envelope = () => {
    const w = 0.265, h = 0.18, d = 0.014, pos: number[] = [], col: number[] = [];
    const face = (k: THREE_NS.Color, ...pts: number[][]) => {
      for (let i = 2; i < pts.length; i++) for (const v of [pts[0], pts[i - 1], pts[i]]) pos.push(...v), col.push(k.r, k.g, k.b);
    };
    const flap = colors.cream.clone().lerp(colors.ink, 0.17), edge = colors.cream.clone().lerp(colors.ink, 0.3), line = colors.cream.clone().lerp(colors.ink, 0.72);
    for (const k of [1, -1]) {
      const at = (x: number, y: number, z: number) => [x * k, y, z * k];
      /** A stroke from one point to another, `t` wide. */
      const stroke = (x0: number, y0: number, x1: number, y1: number, z: number, t: number) => {
        const l = Math.hypot(x1 - x0, y1 - y0), nx = (-(y1 - y0) / l) * t, ny = ((x1 - x0) / l) * t;
        face(line, at(x0 - nx, y0 - ny, z), at(x1 - nx, y1 - ny, z), at(x1 + nx, y1 + ny, z), at(x0 + nx, y0 + ny, z));
      };
      face(colors.cream, at(-w, -h, d), at(w, -h, d), at(w, h, d), at(-w, h, d));
      stroke(-w, -h, -0.03, 0.0, d + 0.002, 0.0055);
      stroke(0.03, 0.0, w, -h, d + 0.002, 0.0055);
      face(flap, at(-w, h, d + 0.003), at(0, -0.045, d + 0.02), at(w, h, d + 0.003));
      stroke(-w, h, 0, -0.045, d + 0.022, 0.008);
      stroke(0, -0.045, w, h, d + 0.022, 0.008);
      face(colors.blue, ...Array.from({ length: 14 }, (_, i) => at(0.058 * Math.cos((i / 14) * Math.PI * 2), -0.03 + 0.058 * Math.sin((i / 14) * Math.PI * 2), d + 0.028)));
    }
    const rim = [[-w, -h], [w, -h], [w, h], [-w, h]];
    rim.forEach(([x, y], i) => {
      const [u, v] = rim[(i + 1) % 4];
      face(edge, [x, y, d], [x, y, -d], [u, v, -d], [u, v, d]);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  };
  const letters = instanced(envelope(), new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, emissive: colors.cream, emissiveIntensity: 0.3 }), LETTERS, true);
  letters.castShadow = true;
  // Plain white, but coloured like every other instance: the shadow pass then needs no program of its own, which compiled mid-run.
  letters.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(LETTERS * 3).fill(1), 3);

  // ── Dust: flat pale puffs. Lit and inked, they were bread rolls. ──
  const dust = instanced(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: colors.dust, transparent: true, opacity: 0.62, depthWrite: false }), PUFFS, false);
  const puffs = Array.from({ length: PUFFS }, () => ({ at: new THREE.Vector3(), v: new THREE.Vector3(), age: 9, life: 1, size: 0 }));
  let nextPuff = 0;

  // ── Speed lines: strokes of ink beside the way ──
  const streaks = instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: colors.ink, transparent: true, opacity: 0.6, depthWrite: false, fog: false }), STREAKS, false);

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

  // ── The address: a shaft of light with a ring at its foot ──
  const shaftGeo = own(new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0));
  const fade = new Float32Array(shaftGeo.attributes.position.count * 4);
  for (let i = 0; i < shaftGeo.attributes.position.count; i++) fade.set([1, 1, 1, shaftGeo.attributes.position.getY(i) > 0.5 ? 0 : 0.75], i * 4);
  shaftGeo.setAttribute('color', new THREE.BufferAttribute(fade, 4));
  const shaftMat = own(new THREE.MeshBasicMaterial({ color: colors.blue, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const shaft = new THREE.Mesh(shaftGeo, shaftMat);
  const core = new THREE.Mesh(shaftGeo, own(new THREE.MeshBasicMaterial({ color: colors.cream, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })));
  const footMat = own(new THREE.MeshBasicMaterial({ color: colors.blue, transparent: true, opacity: 0.55, depthWrite: false }));
  const foot = new THREE.Mesh(own(new THREE.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2)), footMat);
  const beacon = new THREE.Group();
  beacon.add(shaft, core, foot);
  beacon.visible = false;
  group.add(beacon);
  let lit: Rush['at'] = null, litFor = 0;

  const lp: LetterPose = { rise: 0, sway: 0, tilt: 0, size: 1, pull: 0 }, bit = { x: 0, y: 0, size: 0, turn: 0 }, st: Streak = { x: 0, y: 0, z: 0, len: 0, w: 0 }, rp = { r: 0, k: 0 }, bp = { wide: 0, bright: 0 };
  const up = new THREE.Vector3(), bag = new THREE.Vector3(), out = new THREE.Vector3(), basis = new THREE.Matrix4(), side = new THREE.Vector3();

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
    ring(at: V, normal: V, speed: number, life: number) {
      const r = rings[nextRing];
      nextRing = (nextRing + 1) % RINGS;
      Object.assign(r, { t: 0, speed, life });
      r.mesh.position.copy(at).addScaledVector(normal, 0.12);
      r.mesh.quaternion.setFromUnitVectors(Y, normal);
    },
    /** One frame. `lion`: where it stands, which way it goes, how fast and how far it has run; `eye`: where it is seen from. */
    update(time: number, dt: number, rush: Rush, lion: { pos: V; fwd: V; right: V; up: V; speed: number; gone: number }, eye: V) {
      // Letters.
      bag.copy(lion.pos).addScaledVector(lion.up, RUSH.chest).addScaledVector(lion.right, -0.2);
      let n = 0;
      for (const l of rush.letters) {
        if (n >= LETTERS) break;
        up.set(l.at[0], l.at[1], l.at[2]);
        letterAt(time, n * 1.3 + l.h, l.caught, l.called, lp);
        // Upright, and turned to be seen: an envelope edge-on is a stick.
        p.copy(up).multiplyScalar(R + l.h).lerp(bag, lp.pull).addScaledVector(up, lp.rise);
        out.copy(eye).sub(p).addScaledVector(up, -out.dot(up)).normalize();
        side.crossVectors(up, out);
        q.setFromRotationMatrix(basis.makeBasis(side, up, out));
        if (l.caught >= 0)
          for (let i = 0; i < SCRAPS && n < LETTERS; i++) {
            scrapAt(i, l.caught, bit);
            if (bit.size <= 0) break;
            tip.copy(bag).addScaledVector(up, 0.5 + bit.y).addScaledVector(side, bit.x);
            letters.setMatrixAt(n++, m.compose(tip, q3.copy(q).multiply(q2.setFromAxisAngle(Z, bit.turn)), s.setScalar(bit.size)));
          }
        if (lp.size <= 0 || n >= LETTERS) continue;
        q.multiply(q2.setFromAxisAngle(Y, lp.sway)).multiply(q2.setFromAxisAngle(Z, lp.tilt));
        letters.setMatrixAt(n++, m.compose(p, q, s.setScalar(lp.size)));
      }
      letters.count = n;
      letters.visible = n > 0;
      if (n) letters.instanceMatrix.needsUpdate = true;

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

      // Rings.
      for (const r of rings) {
        r.t += dt;
        ringAt(r.t, r.speed, r.life, rp);
        r.mesh.visible = rp.k > 0;
        r.mesh.scale.setScalar(rp.r);
        r.mat.opacity = 0.75 * rp.k;
      }

      // The light.
      if (rush.at !== lit) (lit = rush.at), (litFor = 0);
      litFor += dt;
      beacon.visible = !!lit;
      if (lit) {
        up.set(lit[0], lit[1], lit[2]);
        beacon.position.copy(up).multiplyScalar(R + 0.06);
        beacon.quaternion.setFromUnitVectors(Y, up);
        beaconAt(time, rush.left / rush.limit, litFor, bp);
        shaft.scale.set(2.6 * bp.wide, 78, 2.6 * bp.wide);
        core.scale.set(0.9 * bp.wide, 70, 0.9 * bp.wide);
        foot.scale.setScalar(RUSH.reach * 0.8 * bp.wide);
        shaftMat.opacity = 0.62 * bp.bright;
        footMat.opacity = 0.55 * bp.bright;
      }
    },
    /** Nothing in the air: the visitor has gone. */
    clear() {
      for (const f of puffs) f.age = 9;
      for (const r of rings) (r.t = 9), (r.mesh.visible = false);
      letters.visible = dust.visible = streaks.visible = beacon.visible = false;
    },
    dispose() {
      for (const d of owned) d.dispose();
    },
  };
}
export type Fx = ReturnType<typeof createFx>;
