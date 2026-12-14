import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SKY, cloudMasks, createSky, regions } from './sky';

/** GLSL ES 3.0 reserved words that are easy to reach for as variable names. */
const RESERVED = ['flat', 'smooth', 'sample', 'patch', 'input', 'output', 'filter', 'active', 'common', 'partition', 'centroid', 'invariant', 'precise'];

describe('sky shader', () => {
  it('never declares a variable with a GLSL reserved word (a "flat" vector once turned the sky black)', () => {
    const c = new THREE.Color();
    const sky = createSky(THREE, { top: c, horizon: c, cloud: c, cloudShade: c });
    const src = (sky.mesh.material as THREE.ShaderMaterial).fragmentShader;
    for (const word of RESERVED) expect(src).not.toMatch(new RegExp(`\\b(?:float|vec[234]|int|bool)\\s+${word}\\b`));
    sky.dispose();
  });

  it('paints clouds as a few big masses, not speckle (the old field was pin-holed and fringed with islands)', () => {
    const C = 360, ROWS = 90;
    const measure = (o: Parameters<typeof cloudMasks>[2] = {}) => {
      const m = cloudMasks(C, ROWS, o);
      const tiny = (sizes: number[]) => sizes.filter((n) => n < 20).length;
      return { cover: m.reduce((a, b) => a + b, 0) / m.length, islands: tiny(regions(m, C, ROWS, 1)), holes: tiny(regions(m, C, ROWS, 0)) };
    };
    const now = measure();
    expect(now.cover).toBeGreaterThan(0.15); // a sky with clouds in it
    expect(now.cover).toBeLessThan(0.4); // not an overcast
    expect(now.islands).toBeLessThanOrEqual(6);
    expect(now.holes).toBeLessThanOrEqual(6);
    // The old shapes (five octaves, a threshold wobbled at 18× scale) fail the same measure.
    const old = measure({ edge: 0.604, octaves: 5, wobble: 0.072, wobbleScale: 18 });
    expect(old.islands + old.holes).toBeGreaterThan(30);
    expect(SKY.octaves).toBeLessThan(5);
  });
});
