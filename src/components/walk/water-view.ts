/*
 * The bay's splashes, wake and wet prints drawn: flat foam and water like the
 * hydrants' (toys-view.ts), nothing drawn until someone plays. The rings are
 * the ground shader's (ground.ts), so they stop at the wall and run together.
 * Shapes and timing are water.ts's.
 */
import type * as THREE_NS from 'three';
import { PRINT, WAKE, crownAt, crownLife, printAt, rippleLife, stepWake, wakeAt, type Splash, type WakePoint } from './water';
import { R, type Vec3 } from './world';

type Three = typeof THREE_NS;
type V = THREE_NS.Vector3;
/** The rings as the ground's shader reads them: where (on the planet) and how old, and how big. */
export type Ripples = { at: THREE_NS.Vector4[]; size: number[] };

const DROPS = 280, CROWNS = 14, SPIKES = 9;
/** Water this near the lens is left out, whole from this far, metres: a drop there is a beach ball. */
const LENS = [2.2, 5] as const;

export function createWaterView(THREE: Three, ripples: Ripples) {
  const group = new THREE.Group();
  group.name = 'water';
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(d: T) => (owned.push(d), d);
  const foam = own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#effaf8') })), blue = own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#a9dbe8') }));
  const instanced = (geo: THREE_NS.BufferGeometry, mat: THREE_NS.Material, n: number) => {
    const mesh = own(new THREE.InstancedMesh(own(geo), mat, n));
    mesh.frustumCulled = mesh.visible = false;
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  };
  const drops = instanced(new THREE.IcosahedronGeometry(1, 1), foam, DROPS);
  const beads = instanced(new THREE.IcosahedronGeometry(1, 1), blue, DROPS);
  const crowns = instanced(crownGeometry(THREE), foam, CROWNS);
  const prints = instanced(printGeometry(THREE), own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#2f4650'), transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), PRINT.room);

  // The wake: two ribbons through the points he passed.
  const wakePos = new Float32Array(WAKE.room * 2 * 2 * 3), wakeIndex = new Uint16Array(WAKE.room * 2 * 6);
  const wakeGeo = own(new THREE.BufferGeometry());
  wakeGeo.setAttribute('position', new THREE.BufferAttribute(wakePos, 3));
  wakeGeo.setIndex(new THREE.BufferAttribute(wakeIndex, 1));
  const wake = new THREE.Mesh(wakeGeo, own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#dff1f1'), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })));
  wake.frustumCulled = wake.visible = false;
  group.add(wake);

  const flying = Array.from({ length: DROPS }, () => ({ at: new THREE.Vector3(), v: new THREE.Vector3(), size: 0, age: 9 }));
  const standing = Array.from({ length: CROWNS }, () => ({ at: new THREE.Vector3(), up: new THREE.Vector3(), tall: 0, wide: 0, turn: 0, age: 9 }));
  const wet = Array.from({ length: PRINT.room }, () => ({ m: new THREE.Matrix4(), size: 0, age: 99 }));
  const trail: WakePoint[] = [];
  let nextDrop = 0, nextCrown = 0, nextRing = 0, nextPrint = 0;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), way = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const send = (mesh: THREE_NS.InstancedMesh, n: number) => {
    mesh.count = n;
    mesh.visible = n > 0;
    if (n) mesh.instanceMatrix.needsUpdate = true;
  };

  const view = {
    group,
    /** A ring opening in the bay from `at`. */
    ring(at: V, size: number, wait = 0) {
      const i = nextRing;
      nextRing = (nextRing + 1) % ripples.at.length;
      up.copy(at).setLength(R);
      ripples.at[i].set(up.x, up.y, up.z, -1 - wait); // under −1 it waits, −1 to 0 it is off (see update)
      if (!wait) ripples.at[i].w = 0;
      ripples.size[i] = size;
    },
    /** `n` drops thrown up from `at` on top of `away` (m/s), up and out at these speeds. */
    spray(at: V, away: V, n: number, rise: number, out: number, big = 1) {
      up.copy(at).normalize();
      for (let i = 0; i < n; i++) {
        const f = flying[nextDrop];
        nextDrop = (nextDrop + 1) % DROPS;
        const a = i * 2.399 + nextDrop * 0.7, own = (nextDrop * 0.61803) % 1, w = (nextDrop * 0.754) % 1;
        side.set(Math.cos(a), Math.sin(a * 1.7), Math.sin(a));
        side.addScaledVector(up, -side.dot(up)).normalize();
        f.at.copy(up).multiplyScalar(R + 0.03).addScaledVector(side, 0.12 * big);
        f.v.copy(away).multiplyScalar(0.5 + 0.5 * w).addScaledVector(side, out * (0.4 + 0.8 * w)).addScaledVector(up, rise * (0.45 + 0.65 * own));
        f.size = big * (0.035 + 0.05 * w * w);
        f.age = 0;
      }
    },
    /** A whole splash at `at`: its drops, its crown and its ring. */
    splash(at: V, what: Splash, away: V, big = 1) {
      view.spray(at, away, what.drops, what.up, what.out, big);
      view.ring(at, what.ring);
      if (what.ring > 1.2) view.ring(at, what.ring * 0.7, 0.16);
      if (what.crown <= 0) return;
      const c = standing[nextCrown];
      nextCrown = (nextCrown + 1) % CROWNS;
      c.up.copy(at).normalize();
      c.at.copy(c.up).multiplyScalar(R - 0.03);
      Object.assign(c, { tall: what.crown, wide: what.wide, turn: nextCrown * 2.4, age: 0 });
    },
    /** A wet paw put down ashore at `at`, pointing along `fwd`. */
    print(at: V, fwd: V, size: number) {
      const f = wet[nextPrint];
      nextPrint = (nextPrint + 1) % PRINT.room;
      up.copy(at).normalize();
      way.copy(fwd).addScaledVector(up, -fwd.dot(up)).normalize();
      f.m.makeBasis(side.crossVectors(up, way), up, way).setPosition(at.x + up.x * 0.03, at.y + up.y * 0.03, at.z + up.z * 0.03);
      Object.assign(f, { size, age: 0 });
    },
    /** One frame. `speed` m/s, `on`: he is in the water; `eye` the camera; `room` how far the wake may spread to a side here. */
    update(dt: number, dir: Vec3, right: Vec3, speed: number, on: boolean, eye: V, room: (side: -1 | 1) => number) {
      const shows = (p: V) => Math.min(1, Math.max(0, (p.distanceTo(eye) - LENS[0]) / (LENS[1] - LENS[0])));
      for (const [i, r] of ripples.at.entries()) {
        if (r.w >= 0) r.w = r.w + dt > rippleLife(ripples.size[i]) ? -1 : r.w + dt;
        else if (r.w < -1) r.w = r.w + dt >= -1 ? 0 : r.w + dt;
      }
      let a = 0, b = 0;
      for (const [i, f] of flying.entries()) {
        if (f.age > 4) continue;
        f.age += dt;
        up.copy(f.at).normalize();
        f.v.addScaledVector(up, -15 * dt);
        f.at.addScaledVector(f.v, dt);
        if (f.at.length() < R) {
          f.age = 9;
          continue;
        }
        const long = 1 + Math.min(1.6, f.v.length() * 0.16);
        q.setFromUnitVectors(Y, way.copy(f.v).normalize());
        const size = f.size * shows(f.at);
        if (size < 0.004) continue;
        m.compose(f.at, q, s.set(size, size * long, size));
        if (i % 3) drops.setMatrixAt(a++, m);
        else beads.setMatrixAt(b++, m);
      }
      send(drops, a);
      send(beads, b);
      a = 0;
      for (const c of standing) {
        const u = c.age / crownLife(c.tall);
        if (u >= 1) continue;
        c.age += dt;
        const { h, r } = crownAt((c.age - dt / 2) / crownLife(c.tall));
        const k = shows(c.at);
        if (h * k <= 0.02) continue;
        q.setFromUnitVectors(Y, c.up).multiply(q2.setFromAxisAngle(Y, c.turn));
        crowns.setMatrixAt(a++, m.compose(c.at, q, s.set(c.wide * r, c.tall * h * k, c.wide * r)));
      }
      send(crowns, a);
      a = 0;
      for (const f of wet) {
        if (f.age >= PRINT.lasts) continue;
        f.age += dt;
        const k = f.size * printAt(f.age);
        if (k > 0) prints.setMatrixAt(a++, m.copy(f.m).scale(s.setScalar(k)));
      }
      send(prints, a);

      stepWake(trail, dir, right, speed, on, R, room, dt);
      let n = 0;
      for (const [arm, sign] of [-1, 1].entries())
        for (const [i, p] of trail.entries()) {
          const { out, thick } = wakeAt(p.age, p.k), space = p.room[arm], gone = Math.min(out, space);
          const half = (out >= space ? 0 : thick) * (0.75 + 0.45 * Math.sin(i * 1.9 + p.dir[0] * 900)), v = arm * WAKE.room + i;
          for (const e of [0, 1]) for (let c = 0; c < 3; c++) wakePos[(v * 2 + e) * 3 + c] = p.dir[c] * (R + 0.035) + p.right[c] * sign * (gone + (e ? half : -half));
          if (!i || p.first) continue;
          const j = v * 2;
          wakeIndex.set([j - 2, j - 1, j, j, j - 1, j + 1], n);
          n += 6;
        }
      wake.visible = n > 0;
      if (n) {
        wakeGeo.setDrawRange(0, n);
        wakeGeo.attributes.position.needsUpdate = true;
        wakeGeo.index!.needsUpdate = true;
      }
    },
    /** Flat calm: nobody is playing. */
    hide() {
      for (const mesh of [drops, beads, crowns, prints, wake]) mesh.visible = false;
      for (const r of ripples.at) r.w = -1;
      for (const f of flying) f.age = 9;
      for (const c of standing) c.age = 9;
      for (const f of wet) f.age = 99;
      trail.length = 0;
    },
    dispose() {
      for (const d of owned) d.dispose();
    },
  };
  return view;
}
export type WaterView = ReturnType<typeof createWaterView>;

/** A crown of water, 1 m across its foot and 1 m high: round tongues leaning out of a ring, tall and short by turns, each with a bead come away from its tip. */
function crownGeometry(THREE: Three): THREE_NS.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < SPIKES; i++) {
    const a = (i / SPIKES) * Math.PI * 2, tall = [1, 0.62, 0.82][i % 3];
    // Fat at the foot, round at the tip, its bead a little above.
    const line = [[0.17, -0.06], [0.16, 0.12], [0.115, 0.36], [0.075, 0.55], [0.07, 0.68], [0.04, 0.76], [0, 0.78], [0, 0.84], [0.05, 0.88], [0.055, 0.94], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y * tall));
    const raw = new THREE.LatheGeometry(line, 7), g = raw.toNonIndexed();
    g.applyMatrix4(m.compose(new THREE.Vector3(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5), q.setFromEuler(e.set(0.5 * Math.sin(a), 0, -0.5 * Math.cos(a))), new THREE.Vector3(1, 1, 1)));
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    raw.dispose();
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}

/** A lion's print lying flat, toes to +z, about 0.3 m long: a pad and four toes. */
function printGeometry(THREE: Three): THREE_NS.BufferGeometry {
  const pos: number[] = [];
  const blob = (x: number, z: number, rx: number, rz: number) => {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, b = ((i + 1) / 10) * Math.PI * 2;
      pos.push(x, 0, z, x + Math.sin(a) * rx, 0, z + Math.cos(a) * rz, x + Math.sin(b) * rx, 0, z + Math.cos(b) * rz);
    }
  };
  blob(0, -0.05, 0.12, 0.09);
  for (const [x, z] of [[-0.12, 0.07], [-0.043, 0.125], [0.043, 0.125], [0.12, 0.07]]) blob(x, z, 0.036, 0.048);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return out;
}
