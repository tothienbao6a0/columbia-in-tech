import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { box } from './kit';
import { RAMP, geometryFor, partMatrix, rampTexel } from './render';
import { R, propFrame } from './world';

describe('toon light ramp', () => {
  it('is teal in shade, a thin half-tone at the terminator, warm in light', () => {
    const shade = rampTexel(0), lit = rampTexel(RAMP.size - 1);
    expect(shade[2]).toBeGreaterThan(shade[0]); // cool: more blue than red
    expect(lit[0]).toBeGreaterThan(lit[2]); // warm: more red than blue
    const halves = Array.from({ length: RAMP.size }, (_, i) => rampTexel(i)).filter((t) => t === RAMP.half).length;
    expect(halves).toBeGreaterThanOrEqual(1);
    expect(halves).toBeLessThanOrEqual(2);
    // Light on a face turned away from the sun (N·L = 0 → coord 0.5) falls in shade.
    expect(rampTexel(Math.floor(0.5 * RAMP.size))).toBe(RAMP.shade);
  });
});

describe('walk renderer geometry', () => {
  it('winds the wedge so every face normal points outward', () => {
    const g = geometryFor(THREE, 'wedge');
    const pos = g.getAttribute('position');
    const centre = new THREE.Vector3(0, 0.35, 0.15);
    for (let i = 0; i < pos.count; i += 3) {
      const a = new THREE.Vector3().fromBufferAttribute(pos, i);
      const b = new THREE.Vector3().fromBufferAttribute(pos, i + 1);
      const c = new THREE.Vector3().fromBufferAttribute(pos, i + 2);
      const n = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a));
      const mid = a.clone().add(b).add(c).divideScalar(3);
      expect(n.dot(mid.sub(centre))).toBeGreaterThan(0);
    }
  });

  it('keeps a rigid building in one piece: a high window stays on its wall', () => {
    const f = propFrame({ prop: 'x', s: 30, offset: 20 });
    const wall = new THREE.Vector3().setFromMatrixPosition(partMatrix(THREE, f, box(13.5, 0, 0, 1, 1, 1, 'brick'), new THREE.Matrix4()));
    const high = new THREE.Vector3().setFromMatrixPosition(partMatrix(THREE, f, box(13.5, 30, 0, 1, 1, 1, 'glass'), new THREE.Matrix4()));
    const along = high.clone().sub(wall);
    // Straight up the prop's own axis, 30 m, no outward fan.
    expect(along.length()).toBeCloseTo(30, 6);
    expect(along.normalize().dot(new THREE.Vector3(...f.y))).toBeCloseTo(1, 6);
  });

  it('bends a strip laid along the road onto the curve, upright at every part', () => {
    const f = { ...propFrame({ prop: 'x', s: 30, offset: 12 }), bent: true };
    const m = partMatrix(THREE, f, box(2, 3, 4, 1, 1, 1, 'limestone'), new THREE.Matrix4());
    const p = new THREE.Vector3().setFromMatrixPosition(m);
    expect(p.length()).toBeCloseTo(R + 3, 4);
    const up = new THREE.Vector3(0, 1, 0).transformDirection(m);
    expect(up.dot(p.clone().normalize())).toBeCloseTo(1, 4);
  });
});
