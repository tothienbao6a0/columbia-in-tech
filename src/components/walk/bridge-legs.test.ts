import * as THREE from 'three';
import { expect, it } from 'vitest';
import { bridgeLegs } from './bridge-legs';
import { overWater } from './ground';
import { buildWorld } from './layout';
import { partMatrix } from './render';
import { R, type Vec3 } from './world';

/** The height of each foot's four bottom corners, metres above the water, and of its top. */
const feet = (placed: ReturnType<typeof bridgeLegs>) =>
  placed.map(({ frame, part }) => {
    const m = partMatrix(THREE, frame, part, new THREE.Matrix4()), at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(m);
    const low = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([x, z]) => at(x, 0, z));
    return { low: Math.max(...low.map((p) => p.length() - R)), top: at(0, 1, 0).length() - R, wet: low.some((p) => overWater(p.clone().normalize().toArray() as Vec3)), part };
  });

it('stands every leg of both bridges in the bay', () => {
  const legs = feet(bridgeLegs());
  expect(legs.length).toBe(4 * 3 + 2);
  for (const l of legs) {
    expect(l.low).toBeLessThan(-0.3);
    expect(l.top).toBeGreaterThan(0.1);
    expect(l.wet).toBe(true); // (Brooklyn's near bent has one end on the shore)
  }
  // Without them the ends hang: the reason this file exists.
  const pylons = feet(buildWorld().filter(({ part }) => part.shape === 'box' && Math.abs(part.at[0]) === 41 && part.size[1] === 13.4));
  expect(pylons).toHaveLength(4);
  for (const p of pylons) {
    expect(p.low).toBeGreaterThan(2);
    // Each is carried on by one of the same section, from its foot.
    expect(legs.some((l) => l.part.at[0] === p.part.at[0] && l.part.at[2] === p.part.at[2] && l.part.size[0] === p.part.size[0] && Math.abs(l.part.at[1] + l.part.size[1] - p.part.at[1]) < 1e-9)).toBe(true);
  }
});
