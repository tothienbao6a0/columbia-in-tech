/*
 * Held views of the world: a camera that stands still while the world goes
 * on round it. The footer closes every page on one (FooterWorld.tsx): Low
 * Library on the crest of the planet seen from above South Lawn, the people,
 * the traffic and the lion going about their morning. Written in plan
 * coordinates (s in raw plan units before the K stretch, offsets and
 * heights in metres, like layout.ts), so the view stays put if the planet's
 * size changes.
 */
import { K, R, onLoop, type Vec3 } from './world';

export type Spot = { s: number; offset: number; alt: number };
export type HeldView = { eye: Spot; look: Spot; fov: number };

/** The footer: from above South Lawn, north up the axis to Low's steps and dome. */
export const FOOTER_VIEW: HeldView = {
  eye: { s: 0, offset: -38, alt: 17 }, // over the south edge of South Lawn, short of Butler's steps
  look: { s: 0, offset: 28, alt: 9 }, // Low's portico
  fov: 46,
};

/** A spot on (or above) the planet, in world space. */
export function spotAt(p: Spot): Vec3 {
  const d = onLoop(p.s * K, p.offset).dir;
  return [d[0] * (R + p.alt), d[1] * (R + p.alt), d[2] * (R + p.alt)];
}

/**
 * The camera for a held view: where it stands, what it looks at, its up
 * (the planet's up where it stands), and the ground frame there (up, the
 * level direction it faces, and its right) for lighting it like the street.
 */
export function heldPose(v: HeldView) {
  const pos = spotAt(v.eye), look = spotAt(v.look);
  const lu = Math.hypot(...pos);
  const up: Vec3 = [pos[0] / lu, pos[1] / lu, pos[2] / lu];
  const to = [look[0] - pos[0], look[1] - pos[1], look[2] - pos[2]];
  const along = to[0] * up[0] + to[1] * up[1] + to[2] * up[2];
  const flat = [to[0] - up[0] * along, to[1] - up[1] * along, to[2] - up[2] * along];
  const lf = Math.hypot(flat[0], flat[1], flat[2]) || 1;
  const fwd: Vec3 = [flat[0] / lf, flat[1] / lf, flat[2] / lf];
  // right = fwd × up, as the hero's follow camera has it (Walk.tsx).
  const right: Vec3 = [fwd[1] * up[2] - fwd[2] * up[1], fwd[2] * up[0] - fwd[0] * up[2], fwd[0] * up[1] - fwd[1] * up[0]];
  // Where the sun's shadow box sits: on the ground halfway between the eye and what it looks at.
  const mid = spotAt({ s: (v.eye.s + v.look.s) / 2, offset: (v.eye.offset + v.look.offset) / 2, alt: 0 });
  return { pos, look, up, fwd, right, ground: mid, fov: v.fov };
}
