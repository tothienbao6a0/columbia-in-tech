/*
 * The playthings drawn: one mesh for each kind of loose thing, one for the
 * hydrants stood here for the player, and the water of a burst one. All of it
 * is hidden (no draws) until someone plays, and then only what is near enough
 * to see is sent. Where each thing is is toys.ts's.
 */
import type * as THREE_NS from 'three';
import { INK_LAYER } from './ink';
import type { Part, Tone } from './kit';
import { hydrant } from './props/street';
import { geometryFor, partMatrix } from './render';
import { GEYSER, KINDS, standing, waterAt, type Kind, type Playground } from './toys';
import { R } from './world';

type Three = typeof THREE_NS;

/** Room for each kind, drawn no further off than `far` metres; and the drops in each of the `jets` that can stand at once. */
export const TOY_VIEW = { room: 160, far: 95, jets: 3, drops: 44 } as const;
const HEAD = 9;
const HERE = { origin: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] } as const;

/** Some parts as one geometry, each vertex in its part's tone. */
export function moulded(THREE: Three, parts: readonly Part[], tones: Record<Tone, THREE_NS.Color>): THREE_NS.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], m = new THREE.Matrix4();
  for (const part of parts) {
    const raw = geometryFor(THREE, part.shape), g = raw.index ? raw.toNonIndexed() : raw;
    partMatrix(THREE, HERE as unknown as Parameters<typeof partMatrix>[1], part, m);
    g.applyMatrix4(m);
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    const t = tones[part.tone];
    for (let i = 0; i < g.attributes.position.count; i++) col.push(t.r, t.g, t.b);
    raw.dispose();
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

/** How far down from each pole a ball's cap comes, of the way to the other. */
const POLE = 0.075;
/** A ball of radius `r`, round, in coloured panels from pole to pole under two small caps. */
export function ballGeometry(THREE: Three, r: number, panels: readonly THREE_NS.Color[], cap: THREE_NS.Color): THREE_NS.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], each = 5, rows = [0, POLE, ...Array.from({ length: 13 }, (_, i) => POLE + ((i + 1) / 14) * (1 - 2 * POLE)), 1 - POLE, 1];
  const at = (u: number, v: number) => [Math.sin(v * Math.PI) * Math.cos(u), Math.cos(v * Math.PI), -Math.sin(v * Math.PI) * Math.sin(u)];
  const turn = panels.length * each;
  for (let i = 0; i < turn; i++)
    for (let j = 0; j + 1 < rows.length; j++) {
      const a = (i / turn) * Math.PI * 2, b = ((i + 1) / turn) * Math.PI * 2, t = j === 0 || j === rows.length - 2 ? cap : panels[Math.floor(i / each)];
      const p = at(a, rows[j]), q = at(a, rows[j + 1]), s = at(b, rows[j + 1]), w = at(b, rows[j]);
      for (const tri of [[p, q, s], [p, s, w]]) {
        if (tri[0][1] === tri[1][1] && tri[1][1] === tri[2][1]) continue;
        if ((j === 0 && tri[2] === w) || (j === rows.length - 2 && tri[1] === q)) continue; // a sliver at the pole
        for (const x of tri) pos.push(x[0] * r, x[1] * r, x[2] * r), nor.push(...x), col.push(t.r, t.g, t.b);
      }
    }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

export function createToysView(THREE: Three, ramp: THREE_NS.Texture, tones: Record<Tone, THREE_NS.Color>) {
  const group = new THREE.Group();
  group.name = 'toys';
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(d: T) => (owned.push(d), d);
  const toon = own(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp }));
  const instanced = (geo: THREE_NS.BufferGeometry, mat: THREE_NS.Material, n: number, shadow = true) => {
    // The ink pass draws everything with the parts' one shader: no foliage here (render.ts aBend).
    geo.setAttribute('aBend', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
    geo.setAttribute('aMat', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    const mesh = own(new THREE.InstancedMesh(own(geo), mat, n));
    mesh.castShadow = mesh.receiveShadow = shadow;
    mesh.frustumCulled = mesh.visible = false;
    mesh.count = 0;
    mesh.layers.enable(INK_LAYER);
    group.add(mesh);
    return mesh;
  };
  const shaped = (k: Kind) => {
    const { parts, panels, half } = KINDS[k];
    return panels ? ballGeometry(THREE, half[0], panels.map((t) => tones[t]), tones[parts[0].tone]) : moulded(THREE, parts, tones);
  };
  const kinds = Object.fromEntries((Object.keys(KINDS) as Kind[]).map((k) => [k, instanced(shaped(k), toon, TOY_VIEW.room)])) as Record<Kind, THREE_NS.InstancedMesh>;
  const plugs = instanced(moulded(THREE, hydrant().parts, tones), toon, 40);
  // Its own light, like the sky's: lit by the low sun, water was a sandstone post.
  const wet = own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#8fd0e4') })), foam = own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#effaf8') }));
  // A column that swells toward its head, the foam tumbling there, and the drops that fall from it.
  const column = [[0.13, 0], [0.16, 0.4], [0.2, 0.68], [0.3, 0.84], [0.4, 0.92], [0.36, 0.98], [0.2, 1.02], [0, 1.03]].map(([x, y]) => new THREE.Vector2(x, y));
  const jet = instanced(new THREE.LatheGeometry(column, 14), wet, TOY_VIEW.jets);
  const streak = instanced(new THREE.CylinderGeometry(0.05, 0.03, 1, 5).translate(0, 0.5, 0), foam, TOY_VIEW.jets * 6, false);
  const drop = instanced(new THREE.IcosahedronGeometry(1, 1), foam, TOY_VIEW.jets * (TOY_VIEW.drops + HEAD), false);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), up = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const all = [...Object.values(kinds), plugs, jet, streak, drop];
  const send = (mesh: THREE_NS.InstancedMesh, n: number) => {
    mesh.count = n;
    mesh.visible = n > 0;
    if (n) mesh.instanceMatrix.needsUpdate = true;
  };
  return {
    group,
    /** One frame of it as seen from `eye`; what is in the bay rides the swell at `time`. */
    update(ground: Playground, eye: THREE_NS.Vector3, time = 0) {
      const n = Object.fromEntries(Object.keys(kinds).map((k) => [k, 0])) as Record<Kind, number>;
      const near = (dir: readonly number[]) => p.set(dir[0], dir[1], dir[2]).multiplyScalar(R).distanceToSquared(eye) < TOY_VIEW.far ** 2;
      s.setScalar(1);
      for (const t of ground.toys) {
        if (!(t.kind in n) || n[t.kind as Kind] >= TOY_VIEW.room || !near(t.dir)) continue;
        p.set(...t.dir).multiplyScalar(R + t.alt + (t.afloat ? 0.07 * Math.sin(time * 2.1 + t.home.dir[0] * 90) : 0));
        kinds[t.kind as Kind].setMatrixAt(n[t.kind as Kind]++, m.compose(p, q.set(...t.q), s));
      }
      for (const k of Object.keys(kinds) as Kind[]) send(kinds[k], n[k]);

      let stood = 0, jets = 0, streaks = 0, drops = 0;
      for (const h of ground.hydrants) {
        if (!near(h.dir)) continue;
        up.set(...h.dir);
        if (h.ours && stood < 40) plugs.setMatrixAt(stood++, m.compose(p.copy(up).multiplyScalar(R), q.set(...standing(h.dir, h.s)), s.setScalar(1)));
        const tall = waterAt(h.t);
        if (tall <= 0.05 || jets >= TOY_VIEW.jets) continue;
        const wobble = 1 + 0.07 * Math.sin(h.t * 23), fat = 1.5 * Math.min(1, tall / 3);
        q.setFromUnitVectors(Y, up);
        jet.setMatrixAt(jets++, m.compose(p.copy(up).multiplyScalar(R + 0.4), q, s.set(fat * wobble, tall, fat * (2 - wobble))));
        a.set(up.y, up.z, up.x).cross(up).normalize();
        b.crossVectors(up, a);
        for (let i = 0; i < 6; i++) {
          // White threads racing up the outside of it.
          const u = (h.t * 2.6 + i * 0.29) % 1, turn = i * 1.047 + h.t, long = tall * 0.3 * Math.sin(Math.PI * u), r = 0.2 * fat + 0.03;
          p.copy(up).multiplyScalar(R + 0.4 + tall * 0.62 * u).addScaledVector(a, Math.cos(turn) * r).addScaledVector(b, Math.sin(turn) * r);
          streak.setMatrixAt(streaks++, m.compose(p, q, s.set(1.4, long, 1.4)));
        }
        for (let i = 0; i < HEAD; i++) {
          const turn = i * 2.399 + h.t * 1.3, r = 0.5 * fat * Math.sqrt((i + 0.4) / HEAD), w = (0.3 + 0.13 * Math.sin(h.t * 9 + i * 2)) * fat * 0.8;
          p.copy(up).multiplyScalar(R + 0.4 + tall * 0.98 + 0.12 * Math.sin(h.t * 11 + i * 1.7)).addScaledVector(a, Math.cos(turn) * r).addScaledVector(b, Math.sin(turn) * r);
          drop.setMatrixAt(drops++, m.compose(p, q, s.set(w, w * 0.85, w)));
        }
        for (let i = 0; i < TOY_VIEW.drops; i++) {
          // Each leaves the head in its turn, out and over, and is down again within its beat.
          const own = (i * 0.61803) % 1, beat = 1.2 + 0.4 * own, u = (h.t + own * 3) % beat, turn = i * 2.399, fast = 2 + 3 * ((i * 0.754) % 1);
          const y = tall + (2.2 + 2 * own) * u - 10.5 * u * u;
          if (y < 0.05 || h.t < u) continue;
          p.copy(up).multiplyScalar(R + 0.4 + y).addScaledVector(a, Math.cos(turn) * fast * u).addScaledVector(b, Math.sin(turn) * fast * u);
          const w = (0.09 + 0.14 * ((i * 0.382) % 1)) * Math.min(1, 6 * u + 0.3);
          drop.setMatrixAt(drops++, m.compose(p, q, s.set(w, w * 1.5, w)));
        }
      }
      send(plugs, stood);
      send(jet, jets);
      send(streak, streaks);
      send(drop, drops);
    },
    /** Put away: nobody is playing. */
    hide() {
      for (const mesh of all) mesh.visible = false;
    },
    dispose() {
      for (const d of owned) d.dispose();
    },
  };
}
export type ToysView = ReturnType<typeof createToysView>;
