import { describe, expect, it } from 'vitest';
import { rimAt, withRim } from './rim';

describe('rim light', () => {
  it('lights edges, not faces', () => {
    expect(rimAt(1, 0.5)).toBe(0);
    expect(rimAt(0, 0.5)).toBeCloseTo(0.5);
    expect(rimAt(0.5, 0.5)).toBeLessThan(rimAt(0.2, 0.5));
  });
  it("patches three's toon shader after light is summed, and fails loudly if that moves", () => {
    const src = 'void main() {\n  vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;\n}';
    expect(withRim(src, 0.4)).toContain('outgoingLight += vec3(');
    expect(() => withRim('void main() {}', 0.4)).toThrow();
  });
});
