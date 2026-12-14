/*
 * A warm rim of morning light along the silhouette of characters (the lion
 * and the people), so they lift off the scene. Patches a toon fragment
 * shader after three has summed its light.
 */
export const RIM = { color: [1.0, 0.886, 0.69] as const, power: 3 } as const;

const ANCHOR = 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;';

/** Rim strength at a facing (1 = facing the camera, 0 = edge-on). */
export const rimAt = (facing: number, strength: number) => Math.pow(1 - Math.min(1, Math.max(0, facing)), RIM.power) * strength;

export function withRim(fragment: string, strength: number): string {
  if (!fragment.includes(ANCHOR)) throw new Error('rim: shader anchor moved');
  const [r, g, b] = RIM.color.map((x) => x.toFixed(3));
  return fragment.replace(
    ANCHOR,
    `${ANCHOR}\n  outgoingLight += vec3(${r}, ${g}, ${b}) * pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), ${RIM.power.toFixed(1)}) * ${strength.toFixed(2)};`,
  );
}
