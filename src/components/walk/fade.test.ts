import { describe, expect, it } from 'vitest';
import { NEAR_FADE, NEAR_FADE_GLSL, bayer4, nearFadeAlpha, withNearFade } from './fade';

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
});
