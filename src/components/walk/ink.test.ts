import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { STREET } from './horizon';
import { DEG, baseDrop, horizonDip } from './horizon-motion';
import { COMPOSITE_FRAGMENT, GRADE, INK, NORMAL_FRAGMENT, NORMAL_VERTEX, createInk, createNormalMaterial, depthEdge, grade, inksAsGround, isBackdrop, isGround, isLeaf, isSky, lineAlpha } from './ink';
import { R } from './world';

/** GLSL ES 3.0 reserved words that are easy to reach for as identifiers. */
const RESERVED = ['flat', 'smooth', 'sample', 'patch', 'input', 'output', 'filter', 'active', 'common', 'partition', 'centroid', 'invariant', 'precise', 'buffer', 'shared', 'half', 'fixed', 'long', 'short', 'double', 'union', 'enum', 'cast', 'interface'];
const words = (src: string) =>
  new Set(
    src
      .split('\n')
      .filter((l) => !l.trim().startsWith('#'))
      .join('\n')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
      .match(/[A-Za-z_]\w*/g) ?? [],
  );

describe('ink edges', () => {
  it('leaves the seams between one crown\'s clumps clean', () => {
    // Two clumps of a crown, 1 m apart in depth, 15 m away: no line among leaves, a line between solids.
    expect(depthEdge(15, 16, true)).toBe(0);
    expect(depthEdge(15, 16, false)).toBe(1);
  });

  it('still inks a real overlap: one tree in front of the next', () => {
    expect(depthEdge(20, 28, true)).toBe(1);
    expect(depthEdge(120, 135, true)).toBe(1);
  });

  it('keeps solid edges as they were', () => {
    expect(depthEdge(20, 20.5, false)).toBe(1);
    expect(depthEdge(20, 20.05, false)).toBe(0);
  });

  it('tells foliage from solids by the stored normal\'s length, through filtering', () => {
    expect(isLeaf(INK.leafLength)).toBe(true);
    expect(isLeaf(1)).toBe(false);
    // Two crown normals 90° apart blended by the linear filter shrink, and still read as foliage.
    expect(isLeaf(INK.leafLength * Math.SQRT1_2)).toBe(true);
    expect(INK.leafSplit).toBeGreaterThan(INK.leafLength);
  });

  it('finds the sky only where nothing was drawn, near or far', () => {
    expect(isSky(1, false)).toBe(true);
    expect(isSky(1, true)).toBe(false);
    // The distant skyline (not in the ink layer) is still drawn geometry: depth below 1.
    const near = 0.1, far = 700, z = 600;
    const skyline = (far / (far - near)) * (1 - near / z);
    expect(isSky(skyline, false)).toBe(false);
  });
});

describe('the horizon and the backdrop', () => {
  const sky = { depth: 0, length: 0 };
  const ground = (depth: number) => ({ depth, length: INK.groundLength });
  const solid = (depth: number) => ({ depth, length: 1 });
  const street = { depth: 200, length: INK.backdropLength };
  const fade = 0.8;

  it('leaves the planet\'s own limb unlined, against the sky, the street or anything beyond', () => {
    // Either side of the edge sees it: the ground pixel and the pixel past it.
    for (const far of [sky, street, solid(40), ground(19.5)]) {
      expect(lineAlpha(ground(18.6), far, fade)).toBe(0);
      expect(lineAlpha(far, ground(18.6), fade)).toBe(0);
    }
  });

  it('keeps every line of what stands on the ground', () => {
    // The lion's leg in front of the paving: from the leg's side and from the ground's.
    expect(lineAlpha(solid(6.4), ground(7.5), fade)).toBe(fade);
    expect(lineAlpha(ground(7.5), solid(6.4), fade)).toBe(fade);
    // A lamp post against the sky and against the street backdrop.
    expect(lineAlpha(solid(12), sky, fade)).toBe(fade);
    expect(lineAlpha(solid(12), street, fade)).toBe(fade);
    expect(lineAlpha(street, solid(12), 0.3)).toBe(0.3);
  });

  it('draws the street backdrop\'s own outline lightly', () => {
    expect(lineAlpha(street, sky, 0.3)).toBe(INK.backdropAlpha);
    expect(lineAlpha(sky, street, 0.3)).toBe(INK.backdropAlpha);
    expect(INK.backdropAlpha).toBeLessThan(0.6);
  });

  it('tells ground, backdrop, solids and foliage apart by stored length', () => {
    expect(isGround(INK.groundLength)).toBe(true);
    expect(isGround(1)).toBe(false);
    expect(isGround(INK.backdropLength)).toBe(false);
    expect(isBackdrop(INK.backdropLength)).toBe(true);
    expect(isBackdrop(INK.groundLength)).toBe(false);
    expect(isLeaf(INK.groundLength) || isLeaf(INK.backdropLength)).toBe(false);
  });

  it('flags the planet\'s surface as ground, not the low faces of what stands on it', () => {
    expect(inksAsGround(0, 1)).toBe(true);
    expect(inksAsGround(-0.01, 0.9999)).toBe(true); // mid-triangle, a centimetre under the true sphere
    expect(inksAsGround(0, 0)).toBe(false); // a wall's foot
    expect(inksAsGround(0.15, 1)).toBe(false); // a kerb or plinth top
  });

  it('finds the street backdrop by height: it rides far above anything on the planet', () => {
    const eye = R + 1.6;
    const drop = baseDrop(STREET.distance, horizonDip(R, 1.6));
    const sunk = STREET.distance * Math.tan(STREET.sink * DEG);
    const lowest = Math.hypot(eye - drop - sunk - STREET.distance * Math.tan(4 * DEG), STREET.distance) - R; // its sunk feet
    expect(lowest).toBeGreaterThan(INK.backdropHeight);
    expect(INK.backdropHeight).toBeGreaterThan(40); // taller than any building on the planet
  });
});

describe('the grade', () => {
  const luma = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const chroma = (c: number[]) => Math.max(...c) - Math.min(...c);

  it('pushes shadows toward teal and keeps highlights warm', () => {
    const dark = grade([0.03, 0.03, 0.03]);
    expect(dark[2]).toBeGreaterThan(dark[0]);
    expect(dark[1]).toBeGreaterThan(dark[0]);
    const bright = grade([0.75, 0.75, 0.75]);
    expect(bright[0]).toBeGreaterThan(bright[2]);
  });

  it('no longer desaturates', () => {
    expect(GRADE.saturation).toBeGreaterThan(1);
    // Mid-tones, between the shadow push and the warmth: a little more saturated, as bright.
    for (const mid of [[0.5, 0.3, 0.2], [0.2, 0.4, 0.25]] as [number, number, number][]) {
      expect(luma(mid)).toBeGreaterThan(GRADE.shadow[1]);
      expect(luma(mid)).toBeLessThan(GRADE.highlight[0]);
      expect(chroma(grade(mid))).toBeCloseTo(chroma(mid) * GRADE.saturation, 6);
      expect(luma(grade(mid))).toBeCloseTo(luma(mid), 6);
    }
  });

  it('builds the shader\'s grade from the same numbers', () => {
    expect(COMPOSITE_FRAGMENT).toContain(`mix(vec3(l), c, ${GRADE.saturation})`);
    expect(COMPOSITE_FRAGMENT).toContain('vec3(0.78, 0.95, 1.04)');
    expect(COMPOSITE_FRAGMENT).toContain('vec3(0.0, 0.05, 0.07)');
  });
});

describe('ink shaders', () => {
  it('reads aBend in the normal pass: jittered rims, crown normals, foliage flag', () => {
    expect(NORMAL_VERTEX).toMatch(/attribute vec4 aBend;/);
    expect(NORMAL_VERTEX).toContain('foliageJitter(p, normal, seed)');
    expect(NORMAL_VERTEX).toContain('world - aBend.xyz');
    expect(NORMAL_FRAGMENT).toContain(`vLeaf > 0.5 ? ${INK.leafLength}`);
  });

  it('skips the grade on sky pixels and gates leaf edges by depth gap', () => {
    expect(COMPOSITE_FRAGMENT).toContain('uniform sampler2D uDepth;');
    expect(COMPOSITE_FRAGMENT).toContain('sky ? color.rgb : grade(color.rgb)');
    expect(COMPOSITE_FRAGMENT).toContain(`smoothstep(${INK.leafGap[0]}, ${INK.leafGap[1].toFixed(1)}, gap)`);
  });

  it('stores the ground and the backdrop at their own lengths, and reads them unfiltered', () => {
    expect(NORMAL_VERTEX).toContain('varying float vGround;');
    expect(NORMAL_VERTEX).toContain(`vHeight > ${INK.backdropHeight.toFixed(1)}`);
    expect(NORMAL_FRAGMENT).toContain(`vGround > 0.5 ? ${INK.groundLength}`);
    expect(NORMAL_FRAGMENT).toContain(`vBackdrop > 0.5 ? ${INK.backdropLength.toFixed(1)}`);
    expect(COMPOSITE_FRAGMENT).toContain('if (groundAt(fr)) return 0.0;');
    expect(COMPOSITE_FRAGMENT).toContain('floor(vUv / uTexel + dir * ceil(k - 0.01)) + 0.5');
  });

  it('defaults the attributes to a plain solid on meshes that lack them', () => {
    const m = createNormalMaterial(THREE);
    const defaults = m.defaultAttributeValues as Record<string, number[]>;
    expect(defaults.aBend).toEqual([0, 0, 0, 0]);
    expect(defaults.aMat).toEqual([0]);
    m.dispose();
  });

  it('uses no GLSL reserved word as an identifier', () => {
    for (const src of [NORMAL_VERTEX, NORMAL_FRAGMENT, COMPOSITE_FRAGMENT]) {
      const w = words(src);
      for (const r of RESERVED) expect(w.has(r), r).toBe(false);
    }
  });
});

describe('the lion at the lens', () => {
  it('keeps its ink wherever it stands: what bends on bones is solid, and is not thinned out near the lens like the street', () => {
    // Its lines once went within 2 m while its colour stayed, so in a roar the outlines behind drew over its face.
    expect(NORMAL_VERTEX).toMatch(/#ifdef USE_SKINNING[\s\S]*vSolid = 1\.0;/);
    expect(NORMAL_VERTEX).toContain('#include <skinning_vertex>');
    expect(NORMAL_FRAGMENT).toMatch(/vSolid < 0\.5 && !nearInked/);
  });
});

describe('compiling at load', () => {
  it('asks every program about itself once it is ready, so nothing seen for the first time in play stops a frame to do it', async () => {
    // The first question to a program waits for every frame the GPU still has queued: 75 to 190 ms, the first time a letter or a speed line showed.
    let ready = false;
    const asked: string[] = [];
    const program = (name: string) => ({
      getUniforms: () => (expect(ready).toBe(true), asked.push(`${name} uniforms`)),
      getAttributes: () => (expect(ready).toBe(true), asked.push(`${name} attributes`)),
    });
    const renderer = {
      setRenderTarget() {},
      compileAsync: () => new Promise<void>((r) => setTimeout(() => ((ready = true), r()), 5)),
      info: { programs: [program('street'), program('letters')] },
    } as unknown as THREE.WebGLRenderer;
    const ink = createInk(THREE, new THREE.Color(), 0);
    await ink.compile(renderer, new THREE.Scene());
    expect(asked).toEqual(['street uniforms', 'street attributes', 'letters uniforms', 'letters attributes']);
    ink.dispose();
  });
});
