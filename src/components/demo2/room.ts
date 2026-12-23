/**
 * The room behind the wall, as numbers: its walls, the stair at its far end,
 * where the sun stands through the day, and the walk through it. Everything is
 * in mark heights, y down, z into the wall; the mark's centre is the origin.
 * The baker (bake/bake.ts), the shader (light.ts) and the tests all read this
 * file, so it imports nothing.
 */

/** The wall's thickness; the room begins at its back. */
export const WALL = 0.13;
export const ROOM = {
  /** Half the width, the ceiling, the floor, the end wall. */
  x: 1.3, top: -0.95, floor: 0.75, end: 3.6,
  /** The ceiling stops short of the end wall, here, and the wall goes on up out of sight to the lamps. */
  well: { z: 3.18, up: 0.6 },
  /** Twelve steps up to the end wall. */
  stair: { z: 2.95, n: 12, run: 0.045, rise: 0.02 },
};

/** The floor's height at depth z, stairs and all. */
export const floorAt = (z: number) => {
  const { z: z0, n, run, rise } = ROOM.stair;
  return ROOM.floor - rise * Math.min(n, Math.max(0, Math.floor((z - z0) / run + 1)));
};

/** Sun positions the baker lights the room from, evenly along sunSlope's 0…1. */
export const SUNS = 6;
/** What the light maps hold: the hidden lamps, the sky through the mark, then the suns. */
export const SOURCES = 2 + SUNS;
/** Texels across and deep of each surface's light map; surfaces in order. */
export const MAP = { w: 48, h: 64 };
export const SURFACES = ['floor', 'ceiling', 'left', 'right', 'end'] as const;

/** Depth to a light map's row (0…1) and back: rows crowd toward the end wall, where the lamps are. */
const CROWD = 1.6;
export const rowAt = (z: number) => 1 - (1 - (z - WALL) / (ROOM.end - WALL)) ** (1 / CROWD);
export const depthAt = (v: number) => WALL + (ROOM.end - WALL) * (1 - (1 - v) ** CROWD);

/**
 * Where the sunlight goes as it crosses the room, per unit of depth. High in
 * the morning, so the mark lies along the floor; by evening the sun is level
 * and the mark stands upright on the end wall.
 */
export const sunSlope = (u: number): [x: number, y: number] => {
  const e = u * u * (3 - 2 * u);
  return [0.1 - 0.1 * e, 0.35 - 0.36 * e];
};
/** The light maps to mix for a sun at u: the lower one, and how far toward the next. */
export const sunMix = (u: number): [index: number, part: number] => {
  const f = Math.min(1, Math.max(0, u)) * (SUNS - 1);
  const i = Math.min(SUNS - 2, Math.floor(f));
  return [i, f - i];
};

/** Where a ray of sun that ends at (x, y, z) came through the front of the wall. */
export const cameThrough = (x: number, y: number, z: number, u: number): [number, number] => {
  const [a, b] = sunSlope(u);
  return [x - a * z, y - b * z];
};
