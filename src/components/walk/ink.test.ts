import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { COMPOSITE_FRAGMENT, INK, NORMAL_FRAGMENT, NORMAL_VERTEX, createNormalMaterial, depthEdge, isLeaf, isSky } from './ink';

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
