/*
 * Near fade: anything that comes between the camera and the lion (a bus
 * passing, a lamp post, a low branch) dissolves in an ordered dither instead
 * of filling the frame. Both the colour pass and the ink pass use the same
 * test, so a faded object loses its outline with it. The ground never fades.
 */
import { R } from './world';

export const NEAR_FADE = { from: 0.7, to: 2.0, ground: 0.15 } as const; // only what nearly touches the lens: the dither reads as a screen door

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 0 = gone, 1 = solid, for a fragment `depth` metres in front of the camera, `height` above the ground. */
export const nearFadeAlpha = (depth: number, height = Infinity) =>
  height < NEAR_FADE.ground ? 1 : smoothstep(NEAR_FADE.from, NEAR_FADE.to, depth);

/** 4×4 ordered-dither threshold at a pixel, in [0, 1). */
export function bayer4(x: number, y: number): number {
  const b2 = (a: number, b: number) => {
    const v = Math.floor(a) * 0.5 + Math.floor(b) * Math.floor(b) * 0.75;
    return v - Math.floor(v);
  };
  return b2(x * 0.5, y * 0.5) * 0.25 + b2(x, y);
}

const g = (x: number) => x.toFixed(2);

export const NEAR_FADE_GLSL = /* glsl */ `
float nearFadeB2(vec2 a) { a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
bool nearFaded(float depth, float height) {
  if (height < ${g(NEAR_FADE.ground)}) return false;
  float alpha = smoothstep(${g(NEAR_FADE.from)}, ${g(NEAR_FADE.to)}, depth);
  return alpha < nearFadeB2(gl_FragCoord.xy * 0.5) * 0.25 + nearFadeB2(gl_FragCoord.xy) + 0.03;
}
`;

/** Patch a three.js built-in (toon) fragment shader: dither out fragments close to the camera. */
export function withNearFade(fragment: string): string {
  const main = 'void main() {';
  const clip = '#include <clipping_planes_fragment>';
  if (!fragment.includes(main) || !fragment.includes(clip)) throw new Error('near fade: shader anchors moved');
  return fragment
    .replace(main, `${NEAR_FADE_GLSL}\n${main}`)
    .replace(clip, `${clip}\n  if (nearFaded(vViewPosition.z, 1.0)) discard;`);
}

export const GROUND_RADIUS = R;
