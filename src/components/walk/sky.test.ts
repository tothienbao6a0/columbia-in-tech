import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createSky } from './sky';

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
});
