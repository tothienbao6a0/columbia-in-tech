/*
 * What a blow looks like: a sweep of light where the paw went, a star where
 * it landed, sparks, and the bits that fly off (screws, panels, hats, cups).
 * Pools of each, hidden when empty; nothing is made while anyone plays.
 */
import type * as THREE_NS from 'three';
import { INK_LAYER } from '../ink';
import { cylinder, dome, sphere, type Tone } from '../kit';
import { moulded } from '../toys-view';
import { R } from '../world';

type Three = typeof THREE_NS;
type V = THREE_NS.Vector3;
const SHARDS = 90, BITS = 70, OF = 14, STARS = 8, ARCS = 6;
export const SWEEP = { life: 0.2 } as const;
export type Bit = 'lump' | 'plate' | 'hat' | 'cup' | 'parcel';

/** A crescent round +y, from `from` to `to` radians (0 ahead, + left), widest past its middle, sharp at both ends. */
function crescent(THREE: Three, span: number): THREE_NS.BufferGeometry {
  const n = 28, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = (u - 0.5) * span, w = 0.36 * Math.sin(Math.PI * u ** 1.6);
    for (const r of [1, 1 - w]) pos.push(Math.sin(a) * r, 0, Math.cos(a) * r);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
/** A comic's star, `n` points, facing +z. */
function star(THREE: Three, n: number): THREE_NS.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / n) * Math.PI, r = i % 2 ? 0.42 : 0.8 + 0.2 * ((i * 0.618) % 1);
    i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(s);
}

export function createSparks(THREE: Three, ramp: THREE_NS.Texture, tones: Record<Tone, THREE_NS.Color>) {
  const group = new THREE.Group();
  group.name = 'sparks';
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(d: T) => (owned.push(d), d);
  const instanced = (geo: THREE_NS.BufferGeometry, mat: THREE_NS.Material, n: number, ink: boolean) => {
    if (ink) {
      geo.setAttribute('aBend', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
      geo.setAttribute('aMat', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    }
    const mesh = own(new THREE.InstancedMesh(own(geo), mat, n));
    for (let i = 0; i < n; i++) mesh.setColorAt(i, white);
    mesh.frustumCulled = mesh.visible = false;
    mesh.count = 0;
    if (ink) mesh.layers.enable(INK_LAYER), (mesh.castShadow = true);
    group.add(mesh);
    return mesh;
  };
  const white = new THREE.Color('#ffffff'), glow = [new THREE.Color('#fff3c4'), new THREE.Color('#ffc65c'), new THREE.Color('#ff8a4c')];
  const flat = own(new THREE.MeshBasicMaterial({ color: white })), toon = own(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp }));
  const plain = (g: THREE_NS.BufferGeometry) => (g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)), g);
  const pale = Object.fromEntries(Object.keys(tones).map((k) => [k, white])) as Record<Tone, THREE_NS.Color>;

  // ── Shards ──
  const shardMesh = instanced(new THREE.BoxGeometry(0.05, 0.05, 1), flat, SHARDS, false);
  const shards = Array.from({ length: SHARDS }, () => ({ at: new THREE.Vector3(), v: new THREE.Vector3(), t: 9, life: 0.3, c: 0 }));
  // ── Bits ──
  const shapes: Record<Bit, THREE_NS.InstancedMesh> = {
    lump: instanced(plain(new THREE.BoxGeometry(0.17, 0.12, 0.14).toNonIndexed()), toon, OF, true),
    plate: instanced(plain(new THREE.BoxGeometry(0.42, 0.05, 0.3).toNonIndexed()), toon, OF, true),
    hat: instanced(moulded(THREE, [dome(0, -0.05, 0, 0.26, 'cream', 0.8), cylinder(0, -0.06, 0.1, 0.22, 0.015, 'cream')], pale), toon, OF, true),
    cup: instanced(moulded(THREE, [cylinder(0, -0.07, 0, 0.09, 0.13, 'cream'), cylinder(0, 0.055, 0, 0.1, 0.02, 'granite')], tones), toon, OF, true),
    parcel: instanced(moulded(THREE, [sphere(0, -0.2, 0, 0.4, 'cream')], pale), toon, OF, true),
  };
  const bits = Array.from({ length: BITS }, (_, i) => ({ kind: (Object.keys(shapes) as Bit[])[Math.floor(i / OF)], at: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), v: new THREE.Vector3(), spin: new THREE.Vector3(), q: new THREE.Quaternion(), c: new THREE.Color(), t: 9, life: 2, size: 1, floor: 0 }));
  // ── Stars, sweeps ──
  const starGeo = [own(star(THREE, 7)), own(star(THREE, 9))];
  const flash = (geo: THREE_NS.BufferGeometry, order: number) => {
    const mat = own(new THREE.MeshBasicMaterial({ color: white, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = mesh.frustumCulled = false;
    mesh.renderOrder = order;
    group.add(mesh);
    return { mesh, mat, t: 9, life: 0.13, size: 1, turn: 0 };
  };
  const stars = Array.from({ length: STARS }, (_, i) => ({ ...flash(starGeo[i % 2], 12), core: flash(starGeo[(i + 1) % 2], 13) }));
  const paw = own(crescent(THREE, 2.7)), round = own(crescent(THREE, 6.1));
  const sweeps = Array.from({ length: ARCS }, () => ({ ...flash(paw, 11), base: new THREE.Quaternion(), way: 1, from: 0, to: 0 }));
  const cursor = { shard: 0, star: 0, sweep: 0, bit: { lump: 0, plate: 0, hat: 0, cup: 0, parcel: 0 } as Record<Bit, number> };

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), dq = new THREE.Quaternion(), s = new THREE.Vector3(), a = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  let seed = 1;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return {
    group,
    /** Sparks at a spot, thrown along `away` (m/s) and about it. */
    shards(at: V, away: V, n: number, hard = 1) {
      for (let i = 0; i < n; i++) {
        const p = shards[(cursor.shard = (cursor.shard + 1) % SHARDS)];
        p.at.copy(at);
        p.v.copy(away).add(a.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(17 * hard));
        p.t = 0;
        p.life = 0.16 + 0.24 * rand();
        p.c = Math.floor(rand() * 3);
      }
    },
    /** Something that comes off and bounces: `up` is the way up there. */
    bit(kind: Bit, at: V, up: V, v: V, color: THREE_NS.Color, size = 1) {
      const slot = (cursor.bit[kind] = (cursor.bit[kind] + 1) % OF), p = bits[(Object.keys(shapes) as Bit[]).indexOf(kind) * OF + slot];
      p.at.copy(at);
      p.up.copy(up);
      p.v.copy(v).add(a.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(5)).addScaledVector(up, 3 + 4 * rand());
      p.spin.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(26);
      p.c.copy(color);
      p.t = 0;
      p.life = 1.7 + rand();
      p.size = size;
      p.floor = R + 0.05;
    },
    /** A blow landing: a star, `size` metres. */
    star(at: V, size: number, hot = false) {
      const p = stars[(cursor.star = (cursor.star + 1) % STARS)];
      for (const x of [p, p.core]) (x.t = 0), (x.turn = rand() * 6), x.mesh.position.copy(at);
      p.size = size;
      p.core.size = size * 0.6;
      p.mat.color.set(hot ? '#8fc0e0' : '#ffb84d');
      p.core.mat.color.set('#fffbe8');
      p.life = p.core.life = 0.13 + 0.03 * size;
    },
    /** The light a paw leaves: round `at`, in the plane square to `normal`, from `from` to `to` radians round from `ahead`. */
    sweep(at: V, normal: V, ahead: V, size: number, from: number, to: number, whole = false, hot = false) {
      const p = sweeps[(cursor.sweep = (cursor.sweep + 1) % ARCS)];
      p.t = 0;
      p.life = SWEEP.life + (whole ? 0.1 : 0);
      p.size = size;
      p.mesh.geometry = whole ? round : paw;
      p.mesh.position.copy(at);
      s.crossVectors(normal, ahead).normalize();
      a.crossVectors(s, normal);
      p.base.setFromRotationMatrix(m.makeBasis(s, normal, a));
      p.from = from;
      p.to = to;
      p.way = Math.sign(to - from);
      p.mat.color.set(hot ? '#bfe3f7' : '#fffaf0');
    },
    /** One frame, seen by `camera`. */
    update(dt: number, camera: THREE_NS.Camera) {
      let n = 0;
      for (const p of shards) {
        if (p.t >= p.life) continue;
        p.t += dt;
        p.at.addScaledVector(p.v, dt);
        p.v.multiplyScalar(Math.exp(-4 * dt)).addScaledVector(a.copy(p.at).normalize(), -14 * dt);
        const k = 1 - p.t / p.life, speed = p.v.length();
        if (k <= 0) continue;
        q.setFromUnitVectors(Z, a.copy(p.v).divideScalar(speed || 1));
        shardMesh.setMatrixAt(n, m.compose(p.at, q, s.set(0.4 + k, 0.4 + k, Math.max(0.05, 0.055 * speed * k))));
        shardMesh.setColorAt(n++, glow[p.c]);
      }
      shardMesh.count = n;
      shardMesh.visible = n > 0;
      if (n) (shardMesh.instanceMatrix.needsUpdate = true), (shardMesh.instanceColor!.needsUpdate = true);

      for (const kind of Object.keys(shapes) as Bit[]) shapes[kind].count = 0;
      for (const p of bits) {
        if (p.t >= p.life) continue;
        p.t += dt;
        p.v.addScaledVector(p.up, -22 * dt);
        p.at.addScaledVector(p.v, dt);
        if (p.at.length() < p.floor) {
          p.at.setLength(p.floor);
          const down = p.v.dot(p.up);
          p.v.addScaledVector(p.up, -down * 1.45).multiplyScalar(0.55);
          p.spin.multiplyScalar(0.45);
        }
        const w = p.spin.length();
        if (w > 0.1) p.q.premultiply(dq.setFromAxisAngle(a.copy(p.spin).divideScalar(w), w * dt));
        const mesh = shapes[p.kind], k = p.size * Math.min(1, (p.life - p.t) * 4);
        if (k <= 0) continue;
        mesh.setMatrixAt(mesh.count, m.compose(p.at, p.q, s.setScalar(k)));
        mesh.setColorAt(mesh.count++, p.c);
      }
      for (const kind of Object.keys(shapes) as Bit[]) {
        const mesh = shapes[kind];
        mesh.visible = mesh.count > 0;
        if (mesh.count) (mesh.instanceMatrix.needsUpdate = true), (mesh.instanceColor!.needsUpdate = true);
      }

      for (const g of stars)
        for (const p of [g, g.core]) {
          p.mesh.visible = p.t < p.life;
          if (!p.mesh.visible) continue;
          p.t += dt;
          const u = Math.min(1, p.t / p.life);
          p.mesh.quaternion.copy(camera.quaternion).multiply(dq.setFromAxisAngle(Z, p.turn));
          p.mesh.scale.setScalar(p.size * (0.55 + 0.75 * (1 - (1 - u) ** 3)));
          p.mat.opacity = 1 - u ** 3;
        }
      for (const p of sweeps) {
        p.mesh.visible = p.t < p.life;
        if (!p.mesh.visible) continue;
        p.t += dt;
        const u = Math.min(1, p.t / p.life), on = 1 - (1 - u) ** 2;
        p.mesh.quaternion.copy(p.base).multiply(dq.setFromAxisAngle(Y, p.from + (p.to - p.from) * on));
        p.mesh.scale.set(p.size * p.way, p.size, p.size);
        p.mat.opacity = 0.92 * (1 - u ** 2.2);
      }
    },
    clear() {
      for (const p of [...shards, ...bits, ...sweeps, ...stars, ...stars.map((x) => x.core)]) p.t = 99;
      for (const o of group.children) o.visible = false;
    },
    dispose() {
      for (const d of owned) d.dispose();
    },
  };
}
export type Sparks = ReturnType<typeof createSparks>;
