import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { INK_LAYER } from './ink';
import { MANE, TRUNK, createLion, maneAt, strapBand, superellipsoid, surface, trunkAt, type LionInput, type Surface } from './lion';
import { GROUND_PER_STRIDE, JUMP_PEAK, LEG } from './lion-motion';

const make = () => {
  const ramp = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
  return createLion(THREE, ramp, { coat: new THREE.Color('#d9b07a'), mane: new THREE.Color('#9a6a43'), paper: new THREE.Color('#f1e9d6') });
};
type Lion = ReturnType<typeof make>;

const meshes = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh);
  });
  return out;
};

const input = (over: Partial<LionInput> = {}): LionInput => ({ stride: 0, speed: 0, moving: 0, turn: 0, jump: -1, carrying: false, time: 0, dt: 1 / 60, ...over });

/** Run at a steady speed (0..1+ of a 0.07 rad/s top) for `frames`, calling `each` after every frame. */
const run = (lion: Lion, speed: number, frames: number, each?: (f: number, stride: number) => void, over: Partial<LionInput> = {}) => {
  const dt = 1 / 60;
  let stride = 0;
  for (let f = 0; f < frames; f++) {
    stride += speed * 0.07 * 110 * dt;
    lion.update(input({ stride, speed: Math.min(1, speed), moving: speed, time: f * dt, dt, ...over }));
    lion.group.updateMatrixWorld(true);
    each?.(f, stride);
  }
};

const pose = (l: Lion) => {
  const out: number[] = [];
  l.group.traverse((o) => out.push(o.rotation.x, o.rotation.y, o.rotation.z, o.position.y, o.scale.y));
  return out;
};

describe('lion courier', () => {
  it('builds a cheap rig of shadow-casting toon meshes', () => {
    const lion = make();
    const all = meshes(lion.group);
    expect(all.length).toBeGreaterThan(30);
    expect(all.length).toBeLessThanOrEqual(80);
    expect(all.every((m) => m.castShadow)).toBe(true);
    expect(all.filter((m) => m.material instanceof THREE.MeshToonMaterial).length).toBeGreaterThan(all.length - 4);
  });

  it('is about a lion long and tall at a trot', () => {
    const lion = make();
    run(lion, 0.4, 60);
    const size = new THREE.Box3().setFromObject(lion.group).getSize(new THREE.Vector3());
    expect(size.z).toBeGreaterThan(0.9);
    expect(size.z).toBeLessThan(1.4);
    expect(size.y).toBeGreaterThan(0.6);
    expect(size.y).toBeLessThan(1.1);
  });

  it('shows the letter only while carrying', () => {
    const lion = make();
    expect(lion.group.getObjectById(lion.letter.id)).toBe(lion.letter);
    lion.update(input({ carrying: true }));
    expect(lion.letter.visible).toBe(true);
    lion.update(input({ carrying: false }));
    expect(lion.letter.visible).toBe(false);
  });

  it('poses the same from the same run of inputs', () => {
    const a = make(), b = make();
    run(a, 0.7, 90, undefined, { turn: 0.8, carrying: true });
    run(b, 0.7, 90, undefined, { turn: 0.8, carrying: true });
    expect(pose(b)).toEqual(pose(a));
  });

  it('keeps planted paws still on the ground at a walk, trot and gallop', () => {
    const p = new THREE.Vector3();
    for (const speed of [0.1, 0.4, 0.65, 1, 1.4]) {
      const lion = make();
      const last: (number | null)[] = [null, null, null, null];
      let slip = 0, planted = 0, airborne = 0;
      run(lion, speed, 360, (f, stride) => {
        if (f < 90) return; // let the gait settle in
        let down = 0;
        lion.paws.forEach((paw, i) => {
          if (!lion.contacts[i]) return void (last[i] = null);
          down++;
          paw.getWorldPosition(p);
          const onGround = p.z + stride * GROUND_PER_STRIDE; // the lion has moved forward this far
          if (last[i] !== null) slip = Math.max(slip, Math.abs(onGround - last[i]!));
          last[i] = onGround;
          expect(p.y).toBeGreaterThan(LEG.sole - 0.002);
          expect(p.y).toBeLessThan(LEG.sole + 0.03); // flat, or rolling onto the toes to push off
          planted++;
        });
        if (down === 0) airborne++;
      });
      expect(planted).toBeGreaterThan(100);
      expect(slip).toBeLessThan(0.001); // lion units per frame: under 2 mm in the world
      if (speed >= 1) expect(airborne).toBeGreaterThan(10); // the gallop floats
    }
  });

  it('moves its legs when moving and stands still when stopped', () => {
    const lion = make();
    const legRotations = () => lion.paws.flatMap((paw) => [paw.rotation.x, paw.parent!.rotation.x, paw.parent!.parent!.rotation.x]);
    run(lion, 0, 120);
    const still = legRotations();
    lion.update(input({ stride: 3, time: 119 / 60, dt: 0 })); // stride alone, without moving, does nothing
    expect(legRotations()).toEqual(still);
    run(lion, 0.5, 30);
    expect(legRotations()).not.toEqual(still);
  });

  it('jumps: lifts the group by an arc peaking near 0.9 m and lands back at 0', () => {
    const lion = make();
    const n = 60;
    let peak = 0, off = 0;
    expect(lion.update(input()).lift).toBe(0);
    for (let f = 0; f <= n; f++) {
      const { lift } = lion.update(input({ jump: f / n, time: f / 60 }));
      peak = Math.max(peak, lift);
      if (f === n / 2 && lion.contacts.every((c) => c === 0)) off++;
    }
    expect(peak).toBeCloseTo(JUMP_PEAK, 2);
    expect(off).toBe(1);
    expect(lion.update(input({ jump: 1 })).lift).toBe(0);
    expect(lion.update(input({ jump: -1 })).lift).toBe(0);
  });

  it('leans into a right turn and dips its nose when it sets off', () => {
    const lion = make();
    const body = lion.group.children[0];
    run(lion, 0.8, 60, undefined, { turn: 2 });
    expect(body.rotation.z).toBeGreaterThan(0.05);
    const still = make();
    const b2 = still.group.children[0];
    still.update(input({ speed: 0 }));
    still.update(input({ speed: 0.5, moving: 0.5, stride: 0.1, time: 1 / 60 }));
    for (let f = 2; f < 8; f++) still.update(input({ speed: 0.5 + f * 0.05, moving: 0.5, stride: 0.1 * f, time: f / 60 }));
    expect(b2.rotation.x).toBeGreaterThan(0.01);
  });

  it('stays finite whatever it is fed', () => {
    const lion = make();
    for (const bad of [NaN, Infinity, -Infinity, 1e9, -1e9]) {
      const { lift } = lion.update({ stride: bad, speed: bad, moving: bad, turn: bad, jump: bad, carrying: true, time: bad, dt: bad });
      expect(Number.isFinite(lift)).toBe(true);
    }
    lion.update(input({ dt: 5, stride: 1e6, speed: 1, moving: 1 }));
    expect(pose(lion).every(Number.isFinite)).toBe(true);
  });

  it('keeps the eye highlights off the ink layer even after the host enables it', () => {
    const lion = make();
    lion.group.traverse((o) => o.layers.enable(INK_LAYER));
    lion.update(input());
    const basic = meshes(lion.group).filter((m) => m.material instanceof THREE.MeshBasicMaterial);
    expect(basic.length).toBe(2);
    expect(basic.every((m) => !m.layers.isEnabled(INK_LAYER))).toBe(true);
  });

  it('disposes without throwing', () => {
    const lion = make();
    lion.update(input());
    expect(() => lion.dispose()).not.toThrow();
  });

  it('bends its one trunk with the spine at a gallop, and leaves it at rest standing', () => {
    const lion = make();
    const trunk = meshes(lion.group).find((m) => (m.geometry.attributes.position as THREE.BufferAttribute).usage === THREE.DynamicDrawUsage)!;
    const rest = Float32Array.from(trunk.geometry.attributes.position.array as Float32Array);
    run(lion, 0, 60);
    expect(Array.from(trunk.geometry.attributes.position.array as Float32Array)).toEqual(Array.from(rest));
    let moved = 0;
    run(lion, 1, 120, () => {
      const now = trunk.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < now.length; i++) moved = Math.max(moved, Math.abs(now[i] - rest[i]));
    });
    expect(moved).toBeGreaterThan(0.005);
    expect(moved).toBeLessThan(0.08);
  });
});

/** Every edge of a closed surface is shared by exactly two triangles. */
const closed = (s: Surface) => {
  const edges = new Map<string, number>();
  for (let t = 0; t < s.index.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = s.index[t + k], b = s.index[t + ((k + 1) % 3)];
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  return [...edges.values()].every((n) => n === 2);
};

/** Triangles whose winding disagrees with their vertices' normals (they would be culled from outside). */
const inside = (s: Surface) => {
  let bad = 0;
  const p = s.position, n = s.normal;
  for (let t = 0; t < s.index.length; t += 3) {
    const a = 3 * s.index[t], b = 3 * s.index[t + 1], c = 3 * s.index[t + 2];
    const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
    const w = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (Math.hypot(...f) < 1e-12) continue; // a sliver at a pole
    if (f[0] * (n[a] + n[b] + n[c]) + f[1] * (n[a + 1] + n[b + 1] + n[c + 1]) + f[2] * (n[a + 2] + n[b + 2] + n[c + 2]) < 0) bad++;
  }
  return bad;
};

describe('lion shapes', () => {
  it('builds closed surfaces with unit, outward normals and matching winding', () => {
    for (const s of [surface(12, 20, superellipsoid(1, 0.5, 0.8, 2)), surface(40, 40, trunkAt), surface(30, 144, maneAt(MANE.ring))]) {
      expect(closed(s)).toBe(true);
      expect(inside(s)).toBe(0);
      for (let i = 0; i < s.normal.length; i += 3) expect(Math.hypot(s.normal[i], s.normal[i + 1], s.normal[i + 2])).toBeCloseTo(1, 5);
    }
    const ball = surface(12, 20, superellipsoid(1, 1, 1, 2));
    for (let i = 0; i < ball.normal.length; i += 3) {
      const out = ball.normal[i] * ball.position[i] + ball.normal[i + 1] * ball.position[i + 1] + ball.normal[i + 2] * ball.position[i + 2];
      expect(out).toBeGreaterThan(0.99);
    }
  });

  it('gives the trunk a deep chest, a tucked waist and full haunches', () => {
    const p = new Float64Array(3);
    /** Top, belly and half-width of the trunk's section at body z. */
    const section = (z: number) => {
      const v = (z - TRUNK.back) / (TRUNK.front - TRUNK.back);
      trunkAt(v, Math.PI / 2, p);
      const top = p[1];
      trunkAt(v, -Math.PI / 2, p);
      const belly = p[1];
      trunkAt(v, 0, p);
      return { top, belly, half: p[0] };
    };
    const rump = section(-0.19), waist = section(-0.02), chest = section(0.14);
    expect(chest.top - chest.belly).toBeGreaterThan(waist.top - waist.belly + 0.04);
    expect(chest.belly).toBeLessThan(waist.belly - 0.02); // the belly tucks up behind the chest
    expect(rump.half).toBeGreaterThan(waist.half + 0.015); // the rump fuller than the waist (the haunches add more)
  });

  it('draws the mane from behind as one outline of big locks, the inner layer inside it', () => {
    const p = new Float64Array(3);
    /** The shell's reach from the head's axis at angle a: its widest over front to back. */
    const reach = (m: typeof MANE.ring, a: number) => {
      let r = 0;
      for (let v = 0; v <= 1; v += 0.01) {
        maneAt(m)(v, a, p);
        r = Math.max(r, Math.hypot(p[0], p[1]));
      }
      return r;
    };
    const N = 720;
    const ring = Array.from({ length: N }, (_, i) => reach(MANE.ring, (i / N) * Math.PI * 2));
    const back = Array.from({ length: N }, (_, i) => reach(MANE.back, (i / N) * Math.PI * 2));
    // A few big locks: one tip per lock round the outline.
    const tips = ring.filter((r, i) => r > ring[(i + N - 1) % N] && r >= ring[(i + 1) % N]).length;
    expect(tips).toBe(MANE.ring.locks);
    // The tips stand well out from the valleys, so it reads as locks, not a disc.
    expect(Math.max(...ring) / Math.min(...ring)).toBeGreaterThan(1.25);
    // The back layer stays inside the ring's outline all the way round: one clean silhouette.
    back.forEach((r, i) => expect(r).toBeLessThan(ring[i]));
  });

  it('lays the strap on the trunk as one band', () => {
    const band = strapBand(96);
    const trunk = surface(40, 40, trunkAt);
    // One loop, a rectangle in section: each face carries its own corners, so its edges stay crisp.
    expect(band.position.length).toBe(96 * 8 * 3);
    expect(band.index.length).toBe(96 * 4 * 6);
    expect(inside(band)).toBe(0);
    let far = 0;
    for (let i = 0; i < band.position.length; i += 3) {
      let near = Infinity;
      for (let j = 0; j < trunk.position.length; j += 3)
        near = Math.min(near, Math.hypot(band.position[i] - trunk.position[j], band.position[i + 1] - trunk.position[j + 1], band.position[i + 2] - trunk.position[j + 2]));
      far = Math.max(far, near);
    }
    expect(far).toBeLessThan(0.045); // half its width, its thickness, and the trunk's sampling
  });
});
