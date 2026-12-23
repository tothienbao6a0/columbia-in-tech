/**
 * The prop contract for the eye-level hero world.
 * A prop is plain data: a list of Parts in its own local frame, in METRES.
 * The engine bends every prop onto the tiny planet and draws all parts of a
 * shape in one instanced draw, cel-shaded with clean ink outlines (the look
 * of Abeto's "Messenger"). No three.js here.
 *
 * Local frame of a prop:
 *   x  to the prop's right (when you stand in front of it, facing it, its
 *      right is your left — think of it as the prop facing −z toward you)
 *   y  up; y = 0 is the ground at the prop's origin
 *   z  away from the viewer, i.e. the prop's FRONT faces −z
 * The engine places a prop by an origin on the ground and a heading.
 *
 * Scale (real metres): a storey ≈ 3.5 m; a lamp post ≈ 4.5 m; a bench seat
 * 0.45 m high; the lion ≈ 1.4 m long and 1.1 m tall; the camera
 * rides ~2.4 m up, ~6 m behind it. The planet radius is 85 m, so the ground
 * falls away fast: keep any single prop within ~40 m of its origin.
 */

export const TONES = [
  'limestone', // warm pale stone: towers, trim, steps
  'granite', // cooler grey stone: plinths, kerbs
  'brick', // Columbia's red-brown brick (McKim, Mead & White), brownstones
  'brownstone', // darker warm brown for stoops and townhouse fronts
  'copper', // weathered green copper: cupolas, roof trim, statues' patina
  'bronze', // dark warm bronze: Alma Mater, plaques
  'iron', // near-black green: lamp posts, railings, fences, bike racks
  'slate', // blue-grey roofs
  'paving', // pale warm paving: plazas, sidewalks
  'asphalt', // road surface, darker cool grey
  'leaf', // tree canopy, lit
  'leafDeep', // tree canopy, deeper clumps; hedges
  'grass', // lawns
  'bark', // trunks, wooden bench slats
  'water', // the Hudson, fountains
  'columbia', // Columbia blue: banners, awnings, the one brand accent
  'cream', // painted trim, signs, window frames, awnings' stripes
  'glass', // windows (dark, slightly blue)
  'red', // a single small accent where real: fire hydrant, halal-cart umbrella
] as const;

export type Tone = (typeof TONES)[number];

export type Shape =
  | 'box' // unit cube: bottom face at y = 0, centred in x and z
  | 'cylinder' // diameter 1, height 1, base at y = 0
  | 'cone' // base diameter 1, height 1, base at y = 0
  | 'sphere' // diameter 1, centred at y = 0.5
  | 'dome' // half sphere, diameter 1, flat side at y = 0, height 0.5
  | 'pyramid' // square pyramid, base 1×1 at y = 0, apex at y = 1
  | 'wedge' // a ramp / lean-to: base 1 (x) × 1 (z) at y = 0, low edge along x at z = −0.5, high edge (y = 1) along x at z = +0.5. Two back to back make a gable: use gable().
  | 'torus' // ring in the x–z plane, outer diameter 1, tube 0.2 (scaled), centred at y = 0
  | VehicleShape;

/**
 * A vehicle's body, wheel or load (vehicles.ts), drawn from its own mesh and colours; the part's tone is its paint.
 * Its size is the space it fills, for spacing and climbing; it is drawn at one scale, its size's y, never stretched.
 */
export type VehicleShape = `car:${string}`;
export const isVehicle = (shape: Shape): shape is VehicleShape => shape.startsWith('car:');

export type Part = {
  shape: Shape;
  /** Base point (x, y, z) in the prop frame, metres. */
  at: [number, number, number];
  /** Size along x, y, z in metres (diameters for round shapes). */
  size: [number, number, number];
  /** Euler rotation (x, y, z), radians, about the base point; optional. */
  rot?: [number, number, number];
  tone: Tone;
  /** Cloth stretched on a frame (an awning, an umbrella): it springs whoever lands on it. */
  soft?: true;
  /** A bridge's main cable: a line to run up (cables.ts), not a wall. */
  cable?: true;
};
/** What springs a lion that lands on it: cloth, and the roof of a car. */
export const isSoft = (p: Part) => !!p.soft || p.shape.startsWith('car:');

export type Prop = {
  /** Stable name, e.g. 'low-library'. */
  name: string;
  parts: Part[];
  /** Ground footprint half-extents (x, z) in metres, for spacing and collision. */
  footprint: [number, number];
};

/** Cloth. */
export const soft = (p: Part): Part => ({ ...p, soft: true });

/* ── Helpers ─────────────────────────────────────────────────────── */

const rotY = (r: number) => (r ? ([0, r, 0] as [number, number, number]) : undefined);

export const box = (x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone, ry = 0): Part => ({ shape: 'box', at: [x, y, z], size: [w, h, d], rot: rotY(ry), tone });
export const cylinder = (x: number, y: number, z: number, diameter: number, h: number, tone: Tone): Part => ({ shape: 'cylinder', at: [x, y, z], size: [diameter, h, diameter], tone });
export const cone = (x: number, y: number, z: number, diameter: number, h: number, tone: Tone): Part => ({ shape: 'cone', at: [x, y, z], size: [diameter, h, diameter], tone });
export const sphere = (x: number, y: number, z: number, diameter: number, tone: Tone, squash = 1): Part => ({ shape: 'sphere', at: [x, y, z], size: [diameter, diameter * squash, diameter], tone });
export const dome = (x: number, y: number, z: number, diameter: number, tone: Tone, squash = 1): Part => ({ shape: 'dome', at: [x, y, z], size: [diameter, diameter * squash, diameter], tone });
export const pyramid = (x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone, ry = 0): Part => ({ shape: 'pyramid', at: [x, y, z], size: [w, h, d], rot: rotY(ry), tone });
export const wedge = (x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone, ry = 0): Part => ({ shape: 'wedge', at: [x, y, z], size: [w, h, d], rot: rotY(ry), tone });
export const torus = (x: number, y: number, z: number, diameter: number, tube: number, tone: Tone): Part => ({ shape: 'torus', at: [x, y, z], size: [diameter, tube / 0.2, diameter], tone });

/** A gable roof over a w × d box whose top is at y: two slopes meeting at a ridge along x. */
export function gable(x: number, y: number, z: number, w: number, d: number, rise: number, tone: Tone): Part[] {
  return [wedge(x, y, z - d / 4, w, rise, d / 2, tone, 0), wedge(x, y, z + d / 4, w, rise, d / 2, tone, Math.PI)];
}

/**
 * A solid flight of steps rising toward +z, starting at z: tread i is a slab
 * from z + i·run to the back of the flight, at height y + i·rise.
 */
export function steps(x: number, y: number, z: number, w: number, n: number, rise: number, run: number, tone: Tone): Part[] {
  return Array.from({ length: n }, (_, i) => box(x, y + i * rise, z + (i * run + n * run) / 2, w, rise, (n - i) * run, tone));
}

/** Repeat a function at evenly spaced x positions from x0 to x1 (inclusive). */
export function rowX(n: number, x0: number, x1: number, make: (x: number, i: number) => Part[]): Part[] {
  return Array.from({ length: n }, (_, i) => make(n === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (n - 1), i)).flat();
}

/** Deterministic random for variation. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Checks every prop must pass (each prop's test calls this). */
export function validateProp(p: Prop): string[] {
  const out: string[] = [];
  if (!p.name) out.push('missing name');
  if (p.parts.length < 4) out.push(`${p.name}: only ${p.parts.length} parts`);
  if (p.parts.length > 1200) out.push(`${p.name}: ${p.parts.length} parts (budget 1200)`);
  for (const [i, part] of p.parts.entries()) {
    if (part.size.some((s) => !(s > 0))) out.push(`${p.name}: part ${i} has a non-positive size`);
    if (Math.hypot(part.at[0], part.at[2]) > 45) out.push(`${p.name}: part ${i} is ${Math.hypot(part.at[0], part.at[2]).toFixed(1)} m out`);
    if (part.at[1] < -1) out.push(`${p.name}: part ${i} is below ground`);
    if (!TONES.includes(part.tone)) out.push(`${p.name}: part ${i} tone ${part.tone}`);
  }
  if (!(p.footprint[0] > 0 && p.footprint[1] > 0)) out.push(`${p.name}: footprint`);
  return out;
}
