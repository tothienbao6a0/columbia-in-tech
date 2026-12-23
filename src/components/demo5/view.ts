/*
 * The camera and the sun. The camera looks down a long lens at the square, so
 * the ground is locked to the page: a metre is the same number of pixels
 * everywhere, and scrolling the page is all the flying there is.
 *
 * Ground: metres, x right, z down the page, y up. Page: CSS pixels.
 */

/** How far down the camera looks. 90 would show only hats. */
export const PITCH = (56 * Math.PI) / 180;
/** The sun: how high, and which way shadows fall (from straight down the page, turning left). */
export const SUN_HEIGHT = (24 * Math.PI) / 180;
export const SHADOW_TURN = (-66 * Math.PI) / 180;

export const SIN = Math.sin(PITCH);
export const COS = Math.cos(PITCH);

/** Which way a shadow runs along the ground, per metre of its caster's height. */
export const SHADOW = {
  x: Math.sin(SHADOW_TURN) / Math.tan(SUN_HEIGHT),
  z: Math.cos(SHADOW_TURN) / Math.tan(SUN_HEIGHT),
};
/** Unit vector towards the sun. */
export const SUN = {
  x: -Math.sin(SHADOW_TURN) * Math.cos(SUN_HEIGHT),
  y: Math.sin(SUN_HEIGHT),
  z: -Math.cos(SHADOW_TURN) * Math.cos(SUN_HEIGHT),
};

/** Tallest person, hat and all, and half the width of one with a swinging arm. */
export const TALL = 1.86;
export const HALF = 0.36;

/** CSS pixels to a metre of ground: people a little smaller on a phone. */
export const metre = (width: number) => 30 + 7 * Math.min(1, Math.max(0, (width - 390) / 900)) + Math.max(0, width - 1600) * 0.006;

export type Point = { x: number; z: number };
/** A place on the page, in pixels. */
export type Rect = { left: number; top: number; right: number; bottom: number };

export const toGround = (px: number, py: number, scale: number): Point => ({ x: px / scale, z: py / (scale * SIN) });
export const toPage = (x: number, z: number, y: number, scale: number) => ({ x: x * scale, y: (z * SIN - y * COS) * scale });
