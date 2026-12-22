import { describe, expect, it } from 'vitest';
import { NEAR_FADE, NEAR_FADE_GLSL, bayer4, nearFadeAlpha, nearInked, withNearFade } from './fade';
import { NORMAL_FRAGMENT } from './ink';

describe('near fade', () => {
  it('dissolves what is right at the camera and keeps the rest solid', () => {
    expect(nearFadeAlpha(NEAR_FADE.from - 0.1)).toBe(0);
    expect(nearFadeAlpha(NEAR_FADE.to + 0.1)).toBe(1);
    const mid = (NEAR_FADE.from + NEAR_FADE.to) / 2;
    expect(nearFadeAlpha(mid)).toBeGreaterThan(0);
    expect(nearFadeAlpha(mid)).toBeLessThan(1);
  });
  it('never fades the ground under the camera', () => {
    expect(nearFadeAlpha(0.5, 0)).toBe(1);
  });
  it('dithers with 16 distinct thresholds in [0, 1)', () => {
    const t = new Set<number>();
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) t.add(bayer4(x, y));
    expect(t.size).toBe(16);
    for (const v of t) expect(v >= 0 && v < 1).toBe(true);
    // A fully solid fragment (alpha 1) clears every threshold the shader compares against (+0.03).
    expect(Math.max(...t) + 0.03).toBeLessThan(1);
  });
  it('patches the toon shader after clipping, with its helpers before main', () => {
    const src = 'varying vec3 vViewPosition;\nvoid main() {\n  #include <clipping_planes_fragment>\n}';
    const out = withNearFade(src);
    expect(out.indexOf('bool nearFaded')).toBeLessThan(out.indexOf('void main() {'));
    expect(out).toContain('if (nearFaded(vViewPosition.z, 1.0)) discard;');
    expect(NEAR_FADE_GLSL).not.toMatch(/\b(flat|input|output|sample|filter)\b/);
    expect(() => withNearFade('void main() {}')).toThrow();
  });
  it('inks nothing the colour pass dithers, so a dissolving object is not a slab of edges', () => {
    // Any depth where some pixels survive the dither and others do not must be dropped whole from the
    // normals target: a screen door there makes every hole a depth edge.
    for (let d = 0; d <= NEAR_FADE.to + 0.5; d += 0.05) {
      const a = nearFadeAlpha(d);
      if (a > 0 && a < 1) expect(nearInked(d)).toBe(false);
      if (a >= 1) expect(nearInked(d)).toBe(true);
    }
    expect(nearInked(0.3, 0)).toBe(true); // the ground keeps its lines under the lens
    expect(NORMAL_FRAGMENT).toContain('if (vSolid < 0.5 && !nearInked(vDepth, vHeight)) discard;');
    expect(NORMAL_FRAGMENT).not.toContain('if (nearFaded(');
    expect(NEAR_FADE_GLSL).toContain(`depth >= ${NEAR_FADE.to.toFixed(2)}`);
  });
});

