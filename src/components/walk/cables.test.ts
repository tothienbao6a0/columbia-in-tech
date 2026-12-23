import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CABLE, createCables, type Cables } from './cables';
import { createGame } from './game';
import { buildWorld } from './layout';
import { NOTHING, createProwl, stepProwl } from './prowl';
import type { PlacedPart } from './render';
import { buildTerrain, type Span, type Terrain } from './terrain';
import { tangent } from './navigation';
import { R, type Vec3 } from './world';

let placed: PlacedPart[], cables: Cables, terrain: Terrain;
beforeAll(() => {
  placed = buildWorld();
  cables = createCables(THREE, placed);
  const solid = buildTerrain(THREE, placed);
  terrain = { count: solid.count, spansAt: (d, m) => cables.spansAt(d, [...solid.spansAt(d, m)] as Span[]) };
}, 60_000);

/** The middle of a cable part, as a point on the planet, and the way up it. */
const middles = () =>
  placed.filter((p) => p.part.cable).map(({ frame, part }) => {
    const [x, , z] = part.at, at = (k: number): Vec3 => {
      const e = new THREE.Euler(...(part.rot ?? [0, 0, 0])), v = new THREE.Vector3(0, part.size[1] * k, 0).applyEuler(e).add(new THREE.Vector3(x, part.at[1], z)).multiplyScalar(frame.scale ?? 1);
      const p = new THREE.Vector3(...frame.origin).addScaledVector(new THREE.Vector3(...frame.x), v.x).addScaledVector(new THREE.Vector3(...frame.y), v.y).addScaledVector(new THREE.Vector3(...frame.z), v.z).normalize();
      return p.toArray() as Vec3;
    };
    return at(0.5);
  });

describe('the bridge cables', () => {
  it('are there on both bridges, narrow, and rising', () => {
    expect(cables.count).toBeGreaterThan(40);
    const on = middles().map((m) => cables.at(m)).filter((c) => c.length > 0);
    expect(on.length).toBe(cables.count);
    for (const c of on) expect(Math.min(...c.map((u) => u.off))).toBeLessThan(0.05);
    expect(Math.max(...on.flatMap((c) => c.map((u) => u.alt)))).toBeGreaterThan(30);
    expect(cables.at([0, 1, 0])).toEqual([]);
  });
  it('carry him up to the tower without a hand on the tiller, and he never drops through', () => {
    let climbed = 0;
    for (const m of middles().filter((_, i) => i % 5 === 0)) {
      const low = cables.at(m).reduce((a, b) => (a.alt < b.alt ? a : b));
      const g = createGame(m, tangent(m, low.along), 0), p = createProwl();
      g.idleFor = 0;
      p.body.alt = low.alt;
      let held = 0, most = low.alt;
      for (let i = 0; i < 60 * 3; i++) {
        stepProwl(p, g, { ...NOTHING, forward: 1, sprint: true }, 0, { terrain, ready: true, streets: () => false, cables }, { stops: [], hub: m }, 1 / 60, true);
        most = Math.max(most, p.body.alt);
        if (p.body.alt > low.alt - 1) held++;
        expect(p.run.v).toBeLessThan(30);
      }
      if (most > low.alt + 3) climbed++;
      expect(held).toBeGreaterThan(20);
    }
    expect(climbed).toBeGreaterThan(5);
    expect(CABLE.half * R).toBeGreaterThan(0);
  });
});
