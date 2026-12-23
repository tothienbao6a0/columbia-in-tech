/**
 * The ground of the hero world: the planet surface in the same
 * toon light as the props, its colour drawn per pixel from the street plan
 * (world.ts). Flat bands of colour, every edge box-filtered against the
 * pixel's footprint on the ground (no dithering, no speckle), and every
 * repeating detail fading to its mean colour before it gets small enough
 * to shimmer.
 *
 * - The square (New York): a walk of pale granite pavers in a running bond, brick
 *   soldier bands across, herringbone brick borders, a granite kerb; the paved
 *   crossings to the Flatiron and to the arch; mown lawns with darker edges and
 *   flower beds; and round the park an asphalt avenue with its own crosswalks.
 * - Broadway and the San Francisco street: asphalt with worn patches, utility
 *   cuts and tar-sealed cracks, a muted ochre double centre line, lane dashes,
 *   ladder crosswalks with stop lines, manholes, storm drains in a concrete
 *   gutter, a granite kerb and sidewalks of square concrete flags; the hilltop
 *   park's lawn across from the painted ladies.
 * - The Embarcadero: hexagon pavers along the wall, a granite edging, gravel and
 *   lawn inland, then downtown's pavement; the Ferry Building's pier, and the
 *   bay beyond in drifting painted bands.
 *
 * Kerbs, the lawn's edges, beds, manholes, drains and crosswalk bars are
 * outlined in drawn ink lines (INK), crisp near and fading with distance.
 *
 * The horizon: the eye is ~1.6 m over a 130 m planet, so the ground ends
 * ~20 m off. Its last metres, seen at grazing angles, melt toward the
 * horizon colour (MELT, after the light, so shade and sun melt alike), into
 * the street layer's hazed feet (horizon.ts), and the ink pass leaves the
 * limb itself unlined (ink.ts): a soft band, not the edge of a table.
 *
 * Coordinates: s (metres along the loop) and offset (metres right of it).
 * The pure functions below are the same plan the shader draws, so it can be
 * checked without a GPU (ground.test.ts).
 */
import type * as THREE_NS from 'three';
import { CAP, GREEN, PARK_EDGE, PITCH, POLE, capSurfaceAt, columnWidth, rowPhase } from './fabric';
import { NOISE } from './sky';
import { RIPPLE } from './water';
import { AVENUE, BENDS, BEND_FADE, CROSSWALKS, CROSS_AT, DOWNTOWN, JUNCTIONS, K, LOOP, PIER, R as RADIUS, YARD, inYard, SIDE, SIDE_STREETS, SQUARE, ZONES, onPier, onSideStreet, outOfPark, sdRoundBox, toStreet, wrap, zoneAt, type Vec3, type Zone } from './world';

type Three = typeof THREE_NS;

export type GroundColors = {
  paving: THREE_NS.Color;
  joint: THREE_NS.Color;
  lawn: THREE_NS.Color;
  lawnDeep: THREE_NS.Color;
  asphalt: THREE_NS.Color;
  marking: THREE_NS.Color;
  sidewalk: THREE_NS.Color;
  kerb: THREE_NS.Color;
  gravel: THREE_NS.Color;
  water: THREE_NS.Color;
  /** Border and band bricks. Default: a muted red-brown. */
  brick?: THREE_NS.Color;
  /** The double centre line and tactile pads. Default: a muted ochre. */
  centre?: THREE_NS.Color;
  /** Utility-cut asphalt, newer and darker. Default: from `asphalt`. */
  patch?: THREE_NS.Color;
  /** Manhole covers and drain grates. Default: from `asphalt`. */
  iron?: THREE_NS.Color;
  /** Flower-bed soil. */
  soil?: THREE_NS.Color;
  /** The two flower colours in the beds. */
  flower?: THREE_NS.Color;
  flowerAlt?: THREE_NS.Color;
  /** The Embarcadero's hexagon pavers. Default: from `paving` and `joint`. */
  hex?: THREE_NS.Color;
  /** Ripple highlights and the deeper water. Default: from `water`. */
  waterLight?: THREE_NS.Color;
  waterDeep?: THREE_NS.Color;
  /** The drawn lines on kerbs, edges and outlines. Default: the scene's ink, #2a3236. */
  ink?: THREE_NS.Color;
  /** What the ground's last metres melt toward at its horizon. Default: the scene's fog, #cfe6e2. */
  horizon?: THREE_NS.Color;
};

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The horizon melt: by g = dot(direction to the eye, the ground's up), 1 at
 * the limb (g = 0), gone by g = `width`. From the walking camera that is the
 * last ~6 m before the horizon; the lion's feet and everything near are
 * untouched. `strength` keeps a hint of the ground's own colour.
 */
export const MELT = { width: 0.07, strength: 0.75 } as const;

/** How far (0–1) the ground's colour has melted toward the horizon colour at grazing g. */
export const horizonMelt = (g: number) => MELT.strength * (1 - smoothstep(0, MELT.width, g));

/** g for the ground `d` metres away (along the surface) from an eye `h` metres up a sphere of radius `r`. */
export function grazing(d: number, h: number, r: number): number {
  const a = d / r;
  const px = r * Math.sin(a), py = r * Math.cos(a);
  const ex = -px, ey = r + h - py;
  return (ex * Math.sin(a) + ey * Math.cos(a)) / Math.hypot(ex, ey);
}

/**
 * Asphalt hairlines (sealed cracks, half-width `crack` in noise units, and
 * the utility cuts' tar seams, `seam` metres): box-filtered at their true
 * width they fade by ~4 m at the camera's grazing angle. Within `near`
 * metres of the eye they hold at least `minPx` of the pixel's footprint
 * (each side), easing back to their true width by `far`.
 */
export const ASPHALT = { crack: 0.006, seam: 0.035, near: 6, far: 9, minPx: 0.5 } as const;

/** A hairline's drawn half-width: `half` at its true size, held to `minPx` of footprint `w` near the eye (`eye` metres). */
export const hairline = (half: number, w: number, eye: number) =>
  Math.max(half, ASPHALT.minPx * w * (1 - smoothstep(ASPHALT.near, ASPHALT.far, eye)));

// ── The plan (metres) ────────────────────────────────────────────────

/** Every band of the ground, by offset from the loop. Shared by the shader and `surfaceAt`. */
export const G = {
  walk: {
    /** Outer face of the kerb: the walk is |offset| < half. */
    half: 7,
    /** Granite kerb from here to `half`. */
    kerb: 6.7,
    /** Granite fillet between the pavers and the brick border. */
    fillet: 5.4,
    filletHalf: 0.04,
    paver: [1.8, 0.9] as const,
    /** Brick soldier bands across the walk: every `band` metres, half-width `bandHalf`. */
    band: 12,
    bandHalf: 0.25,
    /** Herringbone brick: width of one brick (length is twice that). */
    brick: 0.1,
  },
  /** The paved crossing from the walk to the avenue, toward the Flatiron's prow (s≈0, right side). */
  crossing: { half: 10, from: 6.9, to: SQUARE.depth, border: 0.6 },
  /** The path to the arch (s≈0, left side), on across the avenue. */
  arch: { half: 3, from: -SQUARE.depth, to: -6.9, border: 0.45 },
  /** Paths from the walk out to the side streets at the park's four corners: metres either side of the axis. */
  paths: { s: 40 * K, half: 2, from: 6.9, to: SQUARE.depth, border: 0.35 },
  /** The avenue round the park, by metres out from the park's kerb (outOfPark): kerbs, a centre line, crosswalks on the axis. */
  avenue: { width: SQUARE.avenue, kerb: 0.25, line: 0.07 },
  /** Width of one mown stripe. */
  stripe: 2.6,
  road: {
    /** Centre of each yellow line, and its half-width. */
    centre: 0.17,
    centreHalf: 0.055,
    lane: 3,
    laneHalf: 0.06,
    /** Lane dashes: every `dash` metres, half-length `dashHalf`. */
    dash: 9,
    dashHalf: 1.5,
    gutter: 5.5,
    kerb: 6,
    sidewalk: 6.3,
    flag: 1.5,
    /** Crosswalks: half their width along s, and the ladder bars across. */
    crossHalf: 2,
    bar: 1.2,
    barHalf: 0.3,
    stopGap: 1.2,
    stopHalf: 0.2,
    manhole: 0.36,
  },
  /**
   * The hilltop park across from the painted ladies (metres along the loop), left of the road only: past
   * `lawn` from the road its ground is grass, not a sidewalk.
   */
  park: { from: 320 * K, to: 382 * K, lawn: 9.5 },
  river: {
    /** Lawn inland of here. */
    inland: -8.2,
    /** Granite edging between gravel and pavers. */
    edging: -4.35,
    promenade: -4.2,
    /** Granite band along the wall's foot. */
    granite: 6.6,
    /** The wall stands from here (riversideEdge sits on offset 8; its granite spans this band). */
    wall: 7,
    /** The bay beyond. */
    water: 8.6,
    /** Downtown's pavement, inland of the lawn. */
    downtown: DOWNTOWN,
    /** The Ferry Building's pier (metres along the loop), from the promenade out to `out`. */
    pier: { from: PIER.from * K, to: PIER.to * K, out: PIER.out },
    /** The paved path across the lawn, from the promenade up to downtown's side street (metres along the loop). */
    path: { s: 243 * K, half: 2.4, border: 0.35 },
    /** Hexagon circumradius. */
    hex: 0.25,
  },
} as const;

/**
 * Drawn ink lines: the ground's own outlines, matching the screen-space ink
 * pass (ink.ts), which cannot see edges painted inside this one mesh. Every
 * line is `px` screen pixels wide and `alpha` opaque. `kerbs` lists, per kind
 * of ground, the [inner, outer] offsets of each kerb band (|offset| on the square
 * and streets, signed on the Embarcadero); a line runs along both faces. The lawn's
 * edge against paths, flower beds, manholes, drains and crosswalk
 * bars are outlined from their own shapes. Paving joints and the walk's thin
 * granite fillet stay tone, not ink.
 */
export const INK = {
  px: 1.1,
  alpha: 0.85,
  /** Footprint (metres per pixel across the line) over which every line fades to the band colour. */
  near: 0.06,
  far: 0.25,
  kerbs: {
    square: [[G.walk.kerb, G.walk.half]],
    street: [[G.road.kerb, G.road.sidewalk]],
    river: [
      [G.river.edging, G.river.promenade],
      [G.river.granite, G.river.wall],
    ],
  } satisfies Record<'square' | 'street' | 'river', readonly (readonly [number, number])[]>,
} as const;

/** Offsets of the crosswalk ladder bars' centres (every bar that clears the gutter). */
export function crossBars(): number[] {
  const R = G.road;
  const k = Math.floor((R.gutter - 0.1 - R.barHalf) / R.bar);
  return Array.from({ length: 2 * k + 1 }, (_, i) => (i - k) * R.bar);
}

/** Flower beds in the park: centre and half-size in (s, offset). */
export const BEDS: readonly { s: number; offset: number; hs: number; ho: number }[] = [
  ...[14, -14, 72, -78].flatMap((s) => [10.5, -10.5].map((offset) => ({ s, offset, hs: 2.2, ho: 1.3 }))),
];
const BED_R = 1.0;

// ── Pure maths ───────────────────────────────────────────────────────

export type Kind = 'square' | 'street' | 'river';

const KIND: Record<Zone, Kind> = {
  square: 'square',
  'square-east': 'square',
  broadway: 'street',
  hillside: 'street',
  embarcadero: 'river',
};

/** Which family of ground stands at s. */
export const zoneKind = (s: number): Kind => KIND[zoneAt(s)];

/** The loop in [0, LOOP) as spans of one kind, in order of s. */
export function kindSpans(): { from: number; to: number; kind: Kind }[] {
  const raw: { from: number; to: number; kind: Kind }[] = [];
  for (const z of ZONES) {
    const from = wrap(z.from), to = wrap(z.to), kind = KIND[z.name];
    if (from < to) raw.push({ from, to, kind });
    else raw.push({ from, to: LOOP, kind }, { from: 0, to, kind });
  }
  raw.sort((a, b) => a.from - b.from);
  const out: typeof raw = [];
  for (const r of raw) {
    const last = out[out.length - 1];
    if (last && last.kind === r.kind && Math.abs(last.to - r.from) < 1e-6) last.to = r.to;
    else out.push({ ...r });
  }
  return out;
}

/** Where the kind of ground changes along the loop, and what lies either side. */
export function kindBoundaries(): { s: number; below: Kind; above: Kind }[] {
  const spans = kindSpans();
  const out: { s: number; below: Kind; above: Kind }[] = [];
  for (let i = 0; i < spans.length; i++) {
    const prev = spans[(i + spans.length - 1) % spans.length];
    if (prev.kind !== spans[i].kind) out.push({ s: spans[i].from, below: prev.kind, above: spans[i].kind });
  }
  return out;
}

/** The square as one continuous stretch of centred s (it straddles s = 0). */
export function squareSpan(): { from: number; to: number } {
  const b = kindBoundaries();
  const start = b.find((x) => x.above === 'square')!.s;
  const end = b.find((x) => x.below === 'square')!.s;
  return { from: start > LOOP / 2 ? start - LOOP : start, to: end };
}

/** s in (−LOOP/2, LOOP/2]: continuous across the square. */
export const centred = (s: number) => {
  const w = wrap(s);
  return w > LOOP / 2 ? w - LOOP : w;
};

/** Crosswalk centres on the two streets. */
export const crossings = (): readonly number[] => CROSSWALKS;

/** The side streets' own crosswalks and stop lines, metres out from where the street begins, and its parking line. */
export const SIDE_MARKS = { cross: 3.6, crossHalf: 1.3, stop: 6.2, stopHalf: 0.2 } as const;

/** Distance to the nearest multiple of p. */
export const rep = (x: number, p: number) => Math.abs(x - p * Math.floor(x / p + 0.5));

/**
 * Herringbone of 2 × 1 bricks (units of one brick width): the brick holding
 * (x, y), as its lower corner and size. Horizontal bricks start at
 * (b + 4j, b); vertical ones at (a, a + 1 + 4j); together they tile the plane.
 */
export function herringbone(x: number, y: number): { x: number; y: number; w: number; h: number } {
  const b = Math.floor(y);
  const j = Math.floor((x - b) / 4);
  if (x - b - 4 * j < 2) return { x: b + 4 * j, y: b, w: 2, h: 1 };
  const a = Math.floor(x);
  return { x: a, y: a + 1 + 4 * Math.floor((y - a - 1) / 4), w: 1, h: 2 };
}

/**
 * Flat-topped hexagons of circumradius r: the centre of the cell holding
 * (x, y) and the distance from the point to that cell's edge.
 */
export function hexCell(x: number, y: number, r: number): { cx: number; cy: number; edge: number } {
  const px = 3 * r, py = Math.sqrt(3) * r;
  const ax = mod(x, px) - px / 2, ay = mod(y, py) - py / 2;
  const bx = mod(x - px / 2, px) - px / 2, by = mod(y - py / 2, py) - py / 2;
  const [qx, qy] = ax * ax + ay * ay < bx * bx + by * by ? [ax, ay] : [bx, by];
  const edge = (Math.sqrt(3) / 2) * r - Math.max(Math.abs(qy), Math.abs(qx) * (Math.sqrt(3) / 2) + Math.abs(qy) * 0.5);
  return { cx: x - qx, cy: y - qy, edge };
}

const mod = (x: number, y: number) => x - y * Math.floor(x / y);

export type Surface =
  | 'paver'
  | 'brick'
  | 'kerb'
  | 'lawn'
  | 'bed'
  | 'plaza'
  | 'asphalt'
  | 'centre-line'
  | 'marking'
  | 'gutter'
  | 'sidewalk'
  | 'promenade'
  | 'gravel'
  | 'wall'
  | 'water'
  | 'pier'
  | 'yard';

/** Is there only the bay at this point of the planet? */
export function overWater(dir: Vec3): boolean {
  const { s, offset } = toStreet(dir);
  return offset > G.river.water && surfaceAt(s, offset) === 'water';
}

/** What the ground is at (s, offset), to the band the shader draws. */
export function surfaceAt(s: number, offset: number): Surface {
  // Beyond the margin, the city's grid (fabric.ts) covers both caps, the bay's far bank included.
  const o = Math.abs(offset);
  const side = onSideStreet(s, offset);
  if (side) {
    if (side.kerb >= SIDE.kerb) return 'sidewalk';
    if (side.kerb >= 0) return 'kerb';
    const out = Math.min(o - side.street.from, AVENUE.from - o), M = SIDE_MARKS;
    if (Math.abs(side.across) > SIDE.road - 0.35) return 'asphalt';
    if (Math.abs(out - M.cross) < M.crossHalf) return rep(side.across, G.road.bar) < G.road.barHalf ? 'marking' : 'asphalt';
    return Math.abs(out - M.stop) < M.stopHalf && side.across * (o - side.street.from < 20 ? 1 : -1) > 0.2 ? 'marking' : 'asphalt';
  }
  const cap = capSurfaceAt(s, offset);
  if (cap) return cap;
  if (inYard(s, offset) && !(offset < 0 && wrap(s) > G.park.from && wrap(s) < G.park.to)) return 'yard';
  switch (zoneKind(s)) {
    case 'square': {
      const c = centred(s), W = G.walk;
      if (o < W.half) {
        if (o >= W.kerb) return 'kerb';
        if (Math.abs(o - W.fillet) < W.filletHalf) return 'kerb';
        if (o > W.fillet) return 'brick';
        if (rep(c - W.band / 2, W.band) < W.bandHalf) return 'brick';
        return 'paver';
      }
      const d = outOfPark(s, offset), A = G.avenue;
      if (d >= A.width + A.kerb) return 'sidewalk';
      if (d >= A.width) return 'kerb';
      if (d >= 0) {
        const zebra = Math.abs(c) < (offset > 0 ? G.crossing.half : G.arch.half);
        if (zebra) return rep(d - A.width / 2, G.road.bar) < G.road.barHalf ? 'marking' : 'asphalt';
        return Math.abs(d - A.width / 2) < A.line ? 'centre-line' : 'asphalt';
      }
      for (const p of [G.crossing, G.arch]) {
        if (Math.abs(c) < p.half && offset > p.from && offset < p.to) return p.half - Math.abs(c) < p.border ? 'brick' : 'paver';
      }
      const path = G.paths.half - Math.abs(Math.abs(c) - G.paths.s);
      if (path > 0 && d < 0) return path < G.paths.border ? 'brick' : 'paver';
      if (d > -A.kerb) return 'kerb';
      if (BEDS.some((b) => sdRoundBox(c - b.s, offset - b.offset, b.hs, b.ho, BED_R) < 0)) return 'bed';
      return 'lawn';
    }
    case 'street': {
      const R = G.road;
      if (o >= R.sidewalk) return offset < -G.park.lawn && wrap(s) > G.park.from && wrap(s) < G.park.to ? 'lawn' : 'sidewalk';
      if (o >= R.kerb) return 'kerb';
      if (o >= R.gutter) return 'gutter';
      const dc = nearest(s, crossings());
      const painted = o < R.gutter - 0.1;
      if (Math.abs(dc) < R.crossHalf) return painted && rep(offset, R.bar) < R.barHalf ? 'marking' : 'asphalt';
      const junction = Math.abs(nearest(s, JUNCTIONS)) < CROSS_AT;
      const stop = offset > 0 ? dc + R.crossHalf + R.stopGap : dc - R.crossHalf - R.stopGap;
      if (painted && !junction && o > 0.3 && Math.abs(stop) < R.stopHalf) return 'marking';
      if (junction || Math.abs(dc) < R.crossHalf + 1.5) return 'asphalt';
      if (Math.abs(o - R.centre) < R.centreHalf) return 'centre-line';
      if (Math.abs(o - R.lane) < R.laneHalf && rep(s, R.dash) < R.dashHalf) return 'marking';
      return 'asphalt';
    }
    case 'river': {
      const V = G.river;
      if (onPier(s, offset)) return offset > V.pier.out - 0.5 ? 'kerb' : 'pier';
      if (offset > V.water) return 'water';
      if (offset > V.wall) return 'wall';
      if (offset > V.granite) return 'kerb';
      if (offset > V.promenade) return 'promenade';
      if (offset > V.edging) return 'kerb';
      if (offset > V.inland) return 'gravel';
      if (offset > V.downtown && Math.abs(wrap(s) - V.path.s) < V.path.half) return V.path.half - Math.abs(wrap(s) - V.path.s) < V.path.border ? 'brick' : 'paver';
      if (offset < V.downtown) return offset > V.downtown - G.avenue.kerb ? 'kerb' : 'sidewalk';
      return 'lawn';
    }
  }
}

/** Signed distance along s from the nearest of `at`. */
function nearest(s: number, at: readonly number[]) {
  let best = Infinity;
  for (const a of at) {
    let d = wrap(s) - a;
    if (d > LOOP / 2) d -= LOOP;
    if (d < -LOOP / 2) d += LOOP;
    if (Math.abs(d) < Math.abs(best)) best = d;
  }
  return best;
}

// ── Shader ───────────────────────────────────────────────────────────

/** A number as a GLSL float literal. */
const f = (x: number) => {
  const t = x.toFixed(6).replace(/0+$/, '').replace(/\.$/, '.0');
  return x < 0 ? `(${t})` : t;
};
const KIND_ID: Record<Kind, number> = { square: 0, street: 1, river: 2 };

/** The GLSL the ground adds to MeshToonMaterial: declarations, and the colour body. */
/** `played`: the ground he plays on, its bay answering him. The page's own is written without a word of it, so the compiler rounds it as it always has. */
export function groundShader(colorNames: readonly string[], played = false) {
  const spans = kindSpans();
  const bounds = kindBoundaries();
  const cross = crossings();
  const camp = squareSpan();
  const W = G.walk, C = G.crossing, B = G.arch, A = G.avenue, Rd = G.road, V = G.river;
  const arr = (xs: number[]) => `float[${xs.length}](${xs.map(f).join(', ')})`;
  const vecs = (xs: [number, number][]) => `vec2[${xs.length}](${xs.map(([a, b]) => `vec2(${f(a)}, ${f(b)})`).join(', ')})`;

  const playedBay = /* glsl */ `/** While he is played: small curved wavelets, each rising and flattening in its own time, for the straight dashes (from the street those read as lane lines). */
float wavelets(float s, float dw, float seed) {
  vec2 P = vec2(3.4, 2.1);
  float row = floor(dw / P.y), x = s + row * 1.7 + (h21(vec2(row, seed)) - 0.5) * uTime * 0.5;
  vec2 cell = vec2(floor(x / P.x), row + seed * 17.0);
  float a = h21(cell), b = h21(cell + 5.3), swell = 0.5 + 0.5 * sin(uTime * (0.7 + 0.6 * b) + a * 6.283);
  vec2 q = vec2(x - (cell.x + 0.5) * P.x + (a - 0.5) * 1.2, dw - (row + 0.5) * P.y + (b - 0.5) * 0.9);
  float wide = (0.45 + 0.6 * b) * (0.35 + 0.65 * swell), u = abs(q.x) / wide;
  return u >= 1.0 ? 0.0 : band(q.y - 0.3 * wide * u * u, 0.055 * (1.0 - u * u), gWO) * step(0.25, a) * keep(gWO, 1.6);
}
/** His rings, light on the crest and dark inside it (rippleAt() in water.ts). */
vec3 rings(vec3 col) {
  float lit = 0.0, low = 0.0;
  for (int i = 0; i < NRING; i++) {
    float age = uRing[i].w, k = uRingSize[i], u = age / (${f(RIPPLE.base)} + ${f(RIPPLE.more)} * k);
    if (u < 0.0 || u >= 1.0) continue;
    float r = ${f(RIPPLE.from)} + ${f(RIPPLE.wide)} * k * (1.0 - pow(1.0 - u, 1.8)), d = distance(vPlanet, uRing[i].xyz);
    if (d > r + 1.0) continue;
    float h = (0.045 + 0.03 * k) * (1.0 - u);
    lit = max(lit, max(band(d - r, h, gWI), band(d - 0.55 * r, 0.6 * h, gWI) * step(u, 0.7)));
    low = max(low, band(d - r + 2.2 * h, 1.2 * h, gWI));
  }
  return mix(mix(col, c_waterDeep, 0.55 * low), vec3(0.62, 1.05, 1.7), lit);
}
/** The bay he plays on: the same water with wavelets for the dashes, bluer (the low sun turned it to lawn), and his rings in it. */
vec3 playedBay(float s, float dw) {
  float far = dw - 9.0 - 1.2 * sin(s * 0.045 + 1.3) - 0.8 * sin(s * 0.11);
  vec3 col = mix(c_water, mix(c_water, c_waterDeep, 0.55), over(far, gWO));
  col = mix(col, c_waterDeep, wavelets(s + 1.1, dw + 0.9, 2.0) * 0.65);
  col = mix(col, c_waterLight, wavelets(s, dw, 1.0));
  col = rings(col * vec3(0.7, 1.02, 1.28));
  col = mix(col, c_waterDeep, over(0.45 - dw, gWO) * 0.7);
  return mix(col, c_waterLight, band(dw - 0.62 - 0.05 * sin(s * 0.9 + uTime * 1.1), 0.035, gWO) * 0.8);
}
`;

  const decl = /* glsl */ `
varying vec3 vPlanet;
uniform float uTime;
${played ? `#define NRING ${RIPPLE.room}
uniform float uPlayed;
uniform vec4 uRing[NRING];
uniform float uRingSize[NRING];
` : ''}${colorNames.map((k) => `uniform vec3 c_${k};`).join('\n')}
${NOISE}
const float L = ${f(LOOP)};
const int NC = ${cross.length};
const float CROSS[NC] = ${arr([...cross])};
const int NJ = ${JUNCTIONS.length};
const float JUNCTION[NJ] = ${arr([...JUNCTIONS])};
const int NSIDE = ${SIDE_STREETS.length};
const vec3 SIDES[NSIDE] = vec3[NSIDE](${SIDE_STREETS.map((x) => `vec3(${f(x.s)}, ${f(x.side)}, ${f(x.from)})`).join(', ')});
const int NBEND = ${BENDS.length};
const vec3 BEND[NBEND] = vec3[NBEND](${BENDS.map((b) => `vec3(${f(b.at)}, ${f(b.half)}, ${f(b.reach)})`).join(', ')});
const int NBD = ${bounds.length};
const float BND[NBD] = ${arr(bounds.map((b) => b.s))};
const int BND_LO[NBD] = int[NBD](${bounds.map((b) => KIND_ID[b.below]).join(', ')});
const int BND_HI[NBD] = int[NBD](${bounds.map((b) => KIND_ID[b.above]).join(', ')});
const int NBED = ${BEDS.length};
const vec2 BED_C[NBED] = ${vecs(BEDS.map((b) => [b.s, b.offset]))};
const vec2 BED_H[NBED] = ${vecs(BEDS.map((b) => [b.hs, b.ho]))};
const int CAP_ROWS = ${CAP.rows};
const float CAP_COLW[CAP_ROWS] = ${arr(Array.from({ length: CAP.rows }, (_, k) => columnWidth(k)))};
const float CAP_PHASE[${2 * CAP.rows}] = ${arr([1, -1].flatMap((side) => Array.from({ length: CAP.rows }, (_, k) => rowPhase(side as 1 | -1, k))))};
const int NGREEN = ${GREEN.length};
const vec3 CAP_GREEN[NGREEN] = vec3[NGREEN](${GREEN.map((g) => `vec3(${f(g.side > 0 ? 0 : 1)}, ${f(g.row)}, ${f(g.col)})`).join(', ')});

// The pixel's footprint on the ground: metres of (s, offset) per screen pixel in x and y.
vec2 gJx, gJy;
float gWS, gWO, gWI;
// Two broad noise fields (metres-scale shapes, never pixel-scale) and their footprints.
float nA, wA, nB, wB, nC, wC;
// Metres from the eye.
float gEye;

/** The road's own offset for a latitude (metres right of the equator) at s: offsetAt() in world.ts, with the latitude's slope along s at that offset and its stretch across. */
vec3 roadOffset(float s, float lat) {
  float c = 0.0, m = 0.0, k = 0.0;
  for (int i = 0; i < NBEND; i++) {
    float d = s - BEND[i].x, h = BEND[i].y, w = ${f(Math.PI)} / h;
    if (abs(d) >= h) continue;
    float a = 0.5 * BEND[i].z;
    c += a * (1.0 + cos(w * d));
    m -= a * w * sin(w * d);
    k -= a * w * w * cos(w * d);
  }
  if (c == 0.0 && m == 0.0) return vec3(lat, 0.0, 1.0);
  float q = sqrt(1.0 + m * m) - 1.0, o = lat - c, F = 1.0, dF = 0.0;
  for (int i = 0; i < 6; i++) {
    float t = clamp((abs(o) - ${f(BEND_FADE.from)}) / ${f(BEND_FADE.to - BEND_FADE.from)}, 0.0, 1.0);
    F = 1.0 - t * t * (3.0 - 2.0 * t);
    dF = -6.0 * t * (1.0 - t) / ${f(BEND_FADE.to - BEND_FADE.from)} * sign(o);
    o -= (o + (c + q * o) * F - lat) / (1.0 + q * F + (c + q * o) * dF);
  }
  return vec3(o, F * (m + o * m * k / (1.0 + q)), 1.0 + q * F + (c + q * o) * dF);
}

int kindAt(float s) {
${spans.map((sp) => `  if (s < ${f(sp.to)}) return ${KIND_ID[sp.kind]};`).join('\n')}
  return ${KIND_ID[spans[spans.length - 1].kind]};
}

/** Footprint across an edge whose normal in (s, offset) is g. */
float wDir(vec2 g) { return abs(dot(g, gJx)) + abs(dot(g, gJy)); }
/** Box-filtered coverage of the band |d| < h, filter width w. */
float band(float d, float h, float w) {
  w = max(w, 1e-5);
  return clamp(min(d + 0.5 * w, h) - max(d - 0.5 * w, -h), 0.0, w) / w;
}
/** The same for a band repeating every P (d = distance to the nearest), easing to its mean before it can alias. */
float bandRep(float d, float h, float w, float P) { return mix(band(d, h, w), 2.0 * h / P, smoothstep(0.3 * P, 0.8 * P, w)); }
/** Box-filtered step: 1 where d > 0. */
float over(float d, float w) { return clamp(d / max(w, 1e-5) + 0.5, 0.0, 1.0); }
/** How much of a detail repeating every P survives at footprint w. */
float keep(float w, float P) { return 1.0 - smoothstep(0.2 * P, 0.6 * P, w); }
float rep(float x, float P) { return abs(x - P * floor(x / P + 0.5)); }
/** A hairline's drawn half-width (hairline() in ground.ts): held to a fraction of the footprint near the eye. */
float hairline(float h, float w) { return max(h, ${f(ASPHALT.minPx)} * w * (1.0 - smoothstep(${f(ASPHALT.near)}, ${f(ASPHALT.far)}, gEye))); }
/** The horizon melt (horizonMelt() in ground.ts) at g = dot(to the eye, up). */
float groundMelt(float g) { return ${f(MELT.strength)} * (1.0 - smoothstep(0.0, ${f(MELT.width)}, g)); }
/**
 * A drawn ink line along d = 0, ${f(INK.px)} px wide (w = metres per pixel across it).
 * It eases out before lines P metres apart can merge, and with distance, so far
 * away the band colour shows instead of noise.
 */
float inkLine(float d, float w, float P) {
  w = max(w, 1e-5);
  float fade = (1.0 - smoothstep(0.2 * P, 0.5 * P, w)) * (1.0 - smoothstep(${f(INK.near)}, ${f(INK.far)}, w));
  return band(d, ${f(INK.px / 2)} * w, w) * fade;
}
/** Ink along both faces of every kerb band at offset x (P = the band's width). */
${(['square', 'street', 'river'] as const)
  .map(
    (k) =>
      `float kerbInk_${k}(float x) {\n  return ${INK.kerbs[k]
        .flatMap(([a, b]) => [`inkLine(x - ${f(a)}, gWO, ${f(b - a)})`, `inkLine(x - ${f(b)}, gWO, ${f(b - a)})`])
        .reduce((acc, e) => (acc ? `max(${acc}, ${e})` : e), '')};\n}`,
  )
  .join('\n')}
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
/** A flat per-tile tint, gone by the time tiles of size P are a pixel or two. */
float tint(vec2 id, float amt, float P) { return (h21(id) - 0.5) * amt * keep(gWI, P); }

/** Signed distance to a box (negative inside) in (s, offset), with its gradient. */
vec3 sdBox(vec2 p, vec2 c, vec2 h) {
  vec2 d = p - c;
  vec2 sg = vec2(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0);
  vec2 q = abs(d) - h;
  if (max(q.x, q.y) > 0.0) { vec2 m = max(q, 0.0); float l = length(m); return vec3(l, sg * m / l); }
  return q.x > q.y ? vec3(q.x, sg.x, 0.0) : vec3(q.y, 0.0, sg.y);
}

/** Running bond: tiles a (along x) by b, joints half-width j; returns joint coverage, writes the tile id. */
float bond(float x, float y, float a, float b, float j, float wx, float wy, out vec2 id) {
  float row = floor(y / b);
  float sh = 0.5 * a * mod(row, 2.0);
  id = vec2(floor((x + sh) / a), row);
  return max(bandRep(rep(x + sh, a), j, wx, a), bandRep(rep(y, b), j, wy, b));
}
/** Square-ish grid of a × b. */
float grid(float x, float y, float a, float b, float j, float wx, float wy, out vec2 id) {
  id = floor(vec2(x / a, y / b));
  return max(bandRep(rep(x, a), j, wx, a), bandRep(rep(y, b), j, wy, b));
}
/** Herringbone of 2u × u bricks (p in metres, x along s); returns joint coverage (see herringbone() in TS). */
float herring(vec2 p, float u, float j, out vec2 id) {
  vec2 q = p / u;
  float b = floor(q.y);
  float j4 = floor((q.x - b) * 0.25);
  vec2 lo, size;
  if (q.x - b - 4.0 * j4 < 2.0) { lo = vec2(b + 4.0 * j4, b); size = vec2(2.0, 1.0); }
  else { float a = floor(q.x); lo = vec2(a, a + 1.0 + 4.0 * floor((q.y - a - 1.0) * 0.25)); size = vec2(1.0, 2.0); }
  id = lo;
  vec2 l = (q - lo) * u;
  vec2 e = min(l, size * u - l);
  float c = max(band(e.x, j, gWS), band(e.y, j, gWO));
  return mix(c, 3.0 * j / u, 1.0 - keep(gWI, u * 2.0));
}
/** Flat-topped hexagons of circumradius r: distance to the cell's edge; writes the cell id. */
float hexEdge(vec2 p, float r, out vec2 id) {
  vec2 per = vec2(3.0 * r, 1.7320508 * r);
  vec2 a = mod(p, per) - 0.5 * per;
  vec2 b = mod(p - 0.5 * per, per) - 0.5 * per;
  vec2 q = dot(a, a) < dot(b, b) ? a : b;
  id = floor((p - q) / (0.5 * per) + 0.5);
  vec2 aq = abs(q);
  return 0.8660254 * r - max(aq.y, dot(aq, vec2(0.8660254, 0.5)));
}

// ── The square ──
vec3 walkCol(float s, float off) {
  float o = abs(off);
  vec2 id;
  float j = bond(s, off, ${f(W.paver[0])}, ${f(W.paver[1])}, 0.008, gWS, gWO, id);
  vec3 c = c_paving * (1.0 + tint(id, 0.07, ${f(W.paver[1])}));
  c = mix(c, c_joint, j * 0.8);
  // Brick soldier bands across the walk.
  float db = rep(s - ${f(W.band / 2)}, ${f(W.band)});
  float bb = band(db, ${f(W.bandHalf)}, gWS) * over(${f(W.fillet)} - o, gWO);
  if (bb > 0.0) {
    vec3 br = c_brick * (1.0 + tint(vec2(floor(off / 0.1), s > 0.0 ? 1.0 : 0.0), 0.12, 0.1));
    float bj = max(band(db, 0.006, gWS), bandRep(rep(off, 0.1), 0.006, gWO, 0.1));
    c = mix(c, mix(br, c_joint, bj * 0.8), bb);
  }
  // Granite fillet, herringbone border, kerb with a lit arris.
  c = mix(c, c_kerb, band(o - ${f(W.fillet)}, ${f(W.filletHalf)}, gWO));
  float b0 = ${f(W.fillet + W.filletHalf)};
  if (o > b0 - 0.1) {
    vec2 hid;
    float hj = herring(vec2(s, o - b0), ${f(W.brick)}, 0.006, hid);
    vec3 hb = c_brick * (1.0 + tint(hid, 0.14, ${f(W.brick * 2)}));
    c = mix(c, mix(hb, c_joint, hj * 0.85), over(o - b0, gWO));
  }
  c *= 1.0 - 0.07 * band(o - ${f(W.kerb)} + 0.06, 0.06, gWO);
  c = mix(c, c_kerb, over(o - ${f(W.kerb)}, gWO));
  c = mix(c, c_kerb * 1.08, band(o - ${f(W.kerb)} - 0.035, 0.02, gWO));
  return c;
}
/** A path laid across the walk's axis (the crossing to the Flatiron, the path to the arch); e = metres in from its side edge. */
vec3 pathCol(float s, float off, float e, float border) {
  vec2 id;
  float j = bond(off, s, ${f(W.paver[0])}, ${f(W.paver[1])}, 0.008, gWO, gWS, id);
  vec3 c = c_paving * (1.0 + tint(id, 0.07, ${f(W.paver[1])}));
  c = mix(c, c_joint, j * 0.8);
  // Brick soldier border down each side.
  vec3 br = c_brick * (1.0 + tint(vec2(floor(off / 0.2), s > 0.0 ? 1.0 : 0.0), 0.12, 0.2));
  float bj = max(bandRep(rep(off, 0.2), 0.006, gWO, 0.2), band(e - 0.5 * border, 0.006, gWS));
  c = mix(c, mix(br, c_joint, bj * 0.8), over(border - e, gWS));
  return mix(c, c_kerb, band(e - border, 0.04, gWS));
}
vec3 plazaCol(float s, float off) {
  vec2 id;
  float j = grid(s, off, 1.2, 1.2, 0.008, gWS, gWO, id);
  return mix(c_paving * (0.97 + tint(id, 0.06, 1.2)), c_joint, j * 0.8);
}
vec3 bedCol(vec3 col, vec2 q, vec3 b) {
  float w = wDir(b.yz);
  col = mix(col, c_lawnDeep * 0.8, over(0.14 - b.x, w));
  vec3 soil = mix(c_soil, c_soil * 0.78, over(b.x + 0.12, w));
  float inner = over(-b.x - 0.25, w);
  vec2 cell = floor(q / 0.5);
  vec2 cc = (cell + 0.3 + 0.4 * vec2(h21(cell), h21(cell + 17.0))) * 0.5;
  vec2 dv = q - cc;
  float r = length(dv), rad = 0.09 + 0.06 * h21(cell + 5.0);
  float hv = h21(cell + 9.0);
  vec3 leaf = c_lawnDeep * 0.72;
  vec3 fc = hv < 0.4 ? c_flower : hv < 0.75 ? c_flowerAlt : leaf;
  float fl = over(rad - r, wDir(dv / max(r, 1e-4))) * inner;
  vec3 mean = mix(soil, (c_flower + c_flowerAlt + leaf) / 3.0, 0.3 * inner);
  soil = mix(mean, mix(soil, fc, fl), keep(gWI, 0.5));
  return mix(col, soil, over(-b.x, w));
}
/** The cities' pavement: concrete flags, each its own shade. */
vec3 flagCol(float s, float off) {
  vec2 id;
  float j = grid(s, off, ${f(Rd.flag)}, ${f(Rd.flag)}, 0.01, gWS, gWO, id);
  return mix(c_sidewalk * (1.0 + tint(id, 0.07, ${f(Rd.flag)})), c_joint, j * 0.75);
}
vec3 square(float s, float off) {
  float o = abs(off), sg = off < 0.0 ? -1.0 : 1.0;
  vec2 p = vec2(s, off);
  // The park's rounded edge: metres outside it (negative inside), with the gradient.
  vec3 park = sdBox(p, vec2(0.0), vec2(${f(SQUARE.half - SQUARE.corner)}, ${f(SQUARE.depth - SQUARE.corner)}));
  park.x -= ${f(SQUARE.corner)};
  float d = park.x, wK = wDir(park.yz);
  // The paved shapes as one signed distance (negative inside), with its gradient.
  vec3 walk = vec3(o - ${f(W.half)}, 0.0, sg);
  vec3 cr = sdBox(p, vec2(0.0, ${f((C.from + C.to) / 2)}), vec2(${f(C.half)}, ${f((C.to - C.from) / 2)}));
  vec3 bu = sdBox(p, vec2(0.0, ${f((B.from + B.to) / 2)}), vec2(${f(B.half)}, ${f((B.to - B.from) / 2)}));
  vec2 pc = vec2(s < 0.0 ? ${f(-G.paths.s)} : ${f(G.paths.s)}, sg * ${f((G.paths.from + G.paths.to) / 2)});
  vec3 pa = sdBox(p, pc, vec2(${f(G.paths.half)}, ${f((G.paths.to - G.paths.from) / 2)}));
  vec3 paved = walk;
  if (cr.x < paved.x) paved = cr;
  if (bu.x < paved.x) paved = bu;
  if (pa.x < paved.x) paved = pa;
  float wP = wDir(paved.yz);

  // Lawn: mown stripes, broad darker patches, darker toward the paving.
  float st = bandRep(rep(s, ${f(2 * G.stripe)}), ${f(G.stripe / 2)}, gWS, ${f(2 * G.stripe)});
  vec3 col = mix(mix(c_lawn, c_lawnDeep, 0.4), c_lawn, st);
  col = mix(col, mix(col, c_lawnDeep, 0.35), over(nA - 0.64, wA));
  col = mix(col, mix(col, c_lawnDeep, 0.5), max(over(1.0 - paved.x, wP), over(d + 1.0, wK)));
  col = mix(col, c_lawnDeep * 0.9, over(0.3 - paved.x, wP));
  col *= 1.0 - 0.12 * over(0.1 - paved.x, wP);
  float ink = 0.0;
  for (int i = 0; i < NBED; i++) {
    vec3 b = sdBox(p, BED_C[i], BED_H[i] - ${f(BED_R)});
    b.x -= ${f(BED_R)};
    if (b.x < 0.6) {
      col = bedCol(col, p - BED_C[i], b);
      ink = max(ink, inkLine(b.x, wDir(b.yz), 1.0));
    }
  }
  // The lawn's edge against the crossing and the path (the walk's own edge is its kerb, below).
  vec3 lawnEdge = cr;
  if (bu.x < lawnEdge.x) lawnEdge = bu;
  if (pa.x < lawnEdge.x) lawnEdge = pa;
  ink = max(ink, inkLine(lawnEdge.x, wDir(lawnEdge.yz), 1.0) * over(-d, wK));

  // Paving inside the park: the crossing and the path.
  if (lawnEdge.x < 1.0) {
    vec3 pv = pa.x < min(cr.x, bu.x) ? pathCol(s - pc.x, off, ${f(G.paths.half)} - abs(s - pc.x), ${f(G.paths.border)}) : cr.x < bu.x ? pathCol(s, off, ${f(C.half)} - abs(s), ${f(C.border)}) : pathCol(s, off, ${f(B.half)} - abs(s), ${f(B.border)});
    col = mix(col, pv, over(-lawnEdge.x, wDir(lawnEdge.yz)));
  }

  // The avenue round the park: asphalt, a centre line, a ladder crosswalk each side on the axis, kerbs, the city's pavement.
  if (d > -1.0) {
    vec3 rd = mix(c_asphalt, c_asphalt * 1.08, over(nA - 0.6, wA) * 0.8);
    float mid = d - ${f(A.width / 2)};
    float zebra = over((off > 0.0 ? ${f(C.half)} : ${f(B.half)}) - abs(s), gWS);
    rd = mix(rd, c_centre, band(mid, ${f(A.line)}, wK) * (1.0 - zebra) * 0.85);
    rd = mix(rd, c_marking, bandRep(rep(mid, ${f(Rd.bar)}), ${f(Rd.barHalf)}, wK, ${f(Rd.bar)}) * zebra * 0.9);
    rd *= 1.0 - 0.14 * max(over(0.3 - d, wK), over(d - ${f(A.width - 0.3)}, wK)); // the gutters darken at the kerbs' feet
    col = mix(col, c_kerb, over(d + ${f(A.kerb)}, wK));
    col = mix(col, rd, over(d, wK));
    col = mix(col, c_kerb, over(d - ${f(A.width)}, wK));
    col = mix(col, flagCol(s, off), over(d - ${f(A.width + A.kerb)}, wK));
    float inner = max(inkLine(d, wK, ${f(A.kerb)}), inkLine(d + ${f(A.kerb)}, wK, ${f(A.kerb)}));
    float outer = max(inkLine(d - ${f(A.width)}, wK, ${f(A.kerb)}), inkLine(d - ${f(A.width + A.kerb)}, wK, ${f(A.kerb)}));
    ink = max(ink, max(inner, outer));
  }

  // The walk on top of everything, its kerb's two faces inked, and a granite threshold where it meets the street.
  if (o < ${f(W.half + 1)}) {
    float on = over(-walk.x, gWO);
    col = mix(col, walkCol(s, off), on);
    ink *= 1.0 - on;
  }
  ink = max(ink, kerbInk_square(o));
  float dEnd = min(${f(camp.to)} - s, s - ${f(camp.from)});
  col = mix(col, c_kerb, over(0.5 - dEnd, gWS) * over(${f(W.half)} - o, gWO));
  return mix(col, c_ink, ${f(INK.alpha)} * ink);
}

// ── Broadway and the San Francisco street ──
vec3 street(float s, float off) {
  float o = abs(off), sg = off < 0.0 ? -1.0 : 1.0;
  vec2 p = vec2(s, off);
  float dc = 1e4;
  for (int i = 0; i < NC; i++) { float d = s - CROSS[i]; if (abs(d) < abs(dc)) dc = d; }
  float dj = 1e4;
  for (int i = 0; i < NJ; i++) dj = min(dj, abs(s - JUNCTION[i]));
  float open = over(dj - ${f(CROSS_AT)}, gWS); // no lines through a junction's middle

  // Asphalt: worn lighter ground, newer utility cuts with tar seams, sealed cracks.
  vec3 col = mix(c_asphalt, c_asphalt * 1.08, over(nA - 0.6, wA) * 0.8);
  float cell = floor(s / 27.0);
  if (h21(vec2(cell, 7.0)) < 0.7) {
    vec2 cen = vec2((cell + 0.3 + 0.4 * h21(vec2(cell, 3.0))) * 27.0, (h21(vec2(cell, 5.0)) - 0.5) * 7.0);
    vec2 hs = vec2(1.0 + 2.0 * h21(vec2(cell, 9.0)), 0.7 + 0.8 * h21(vec2(cell, 11.0)));
    vec2 e = hs - abs(p - cen);
    col = mix(col, c_patch, over(e.x, gWS) * over(e.y, gWO));
    float seam = max(band(e.x, hairline(${f(ASPHALT.seam)}, gWS), gWS) * over(e.y + 0.035, gWO), band(e.y, hairline(${f(ASPHALT.seam)}, gWO), gWO) * over(e.x + 0.035, gWS));
    col = mix(col, c_patch * 0.72, seam);
  }
  col = mix(col, c_asphalt * 0.74, band(nC - 0.5, hairline(${f(ASPHALT.crack)}, wC), wC) * over(nA - 0.5, wA) * 0.8);
  col = mix(col, c_asphalt * 0.88, band(o - ${f(Rd.lane + 0.2)}, 0.02, gWO));

  // Markings: double ochre centre line and lane dashes, stopping short of the ladder crosswalks.
  float wear = 0.9 - 0.18 * over(nB - 0.62, wB);
  float clear = over(abs(dc) - ${f(Rd.crossHalf + 1.5)}, gWS) * open;
  float yellow = band(o - ${f(Rd.centre)}, ${f(Rd.centreHalf)}, gWO) * clear;
  float dash = band(o - ${f(Rd.lane)}, ${f(Rd.laneHalf)}, gWO) * bandRep(rep(s, ${f(Rd.dash)}), ${f(Rd.dashHalf)}, gWS, ${f(Rd.dash)}) * clear;
  float bars = bandRep(rep(off, ${f(Rd.bar)}), ${f(Rd.barHalf)}, gWO, ${f(Rd.bar)}) * over(${f(Rd.crossHalf)} - abs(dc), gWS) * over(${f(Rd.gutter - 0.1)} - o, gWO);
  float stop = band(dc + sg * ${f(Rd.crossHalf + Rd.stopGap)}, ${f(Rd.stopHalf)}, gWS) * open * over(o - 0.3, gWO) * over(${f(Rd.gutter - 0.1)} - o, gWO);
  col = mix(col, c_centre, yellow * wear);
  col = mix(col, c_marking, max(max(dash, bars), stop) * wear);
  // Ink: the kerb's two faces, and each ladder bar outlined.
  float ink = kerbInk_street(o);
  if (abs(dc) < ${f(Rd.crossHalf + 1)}) {
    float k = clamp(floor(off / ${f(Rd.bar)} + 0.5), ${f(-(crossBars().length - 1) / 2)}, ${f((crossBars().length - 1) / 2)});
    vec3 bx = sdBox(vec2(dc, off), vec2(0.0, k * ${f(Rd.bar)}), vec2(${f(Rd.crossHalf)}, ${f(Rd.barHalf)}));
    ink = max(ink, inkLine(bx.x, wDir(bx.yz), ${f(Rd.bar - 2 * Rd.barHalf)}));
  }

  // Manholes: an iron disc with a rim and an inner ring, seated in a dark ring.
  float mc = floor(s / 19.0);
  vec2 mcen = vec2((mc + 0.3 + 0.4 * h21(vec2(mc, 1.0))) * 19.0, (h21(vec2(mc, 2.0)) < 0.5 ? -1.0 : 1.0) * (1.3 + 1.2 * h21(vec2(mc, 4.0))));
  vec2 dv = p - mcen;
  float r = length(dv);
  if (r < 0.8) {
    float w = wDir(dv / max(r, 1e-4)), MR = ${f(Rd.manhole)};
    col = mix(col, c_asphalt * 0.7, band(r - MR - 0.03, 0.03, w));
    col = mix(col, c_iron, over(MR - r, w));
    float ring = max(band(r - MR + 0.04, 0.02, w), band(r - 0.2, 0.015, w));
    col = mix(col, c_iron * 1.3, ring * over(MR - r, w) * keep(w, 0.12));
    ink = max(ink, inkLine(r - MR, w, 2.0 * MR));
  }

  // Gutter: a concrete strip with joints, darker at the kerb's foot.
  vec3 gc = mix(c_sidewalk * 0.88, c_joint * 0.85, bandRep(rep(s, 1.5), 0.01, gWS, 1.5) * 0.7);
  col = mix(col, gc, over(o - ${f(Rd.gutter)}, gWO));
  // Storm drains: a framed iron grate in the gutter, slots across it.
  float dcell = floor(s / 34.0);
  vec2 dcen = vec2((dcell + 0.5) * 34.0, (h21(vec2(dcell, 8.0)) < 0.5 ? -1.0 : 1.0) * ${f((Rd.gutter + Rd.kerb) / 2)});
  vec2 de = vec2(0.5, 0.2) - abs(p - dcen);
  if (min(de.x, de.y) > -0.2) {
    float g = over(de.x, gWS) * over(de.y, gWO);
    float slot = bandRep(rep(s - dcen.x, 0.12), 0.03, gWS, 0.12) * over(de.x - 0.06, gWS) * over(de.y - 0.05, gWO);
    col = mix(col, c_iron * 0.85, g);
    col = mix(col, c_iron * 0.45, slot);
    vec3 dbx = sdBox(p, dcen, vec2(0.5, 0.2));
    ink = max(ink, inkLine(dbx.x, wDir(dbx.yz), 0.4));
  }
  col *= 1.0 - 0.16 * over(o - ${f(Rd.kerb - 0.12)}, gWO) - 0.06 * over(o - ${f(Rd.kerb - 0.3)}, gWO);

  // Granite kerb, lit along its arris.
  col = mix(col, c_kerb, over(o - ${f(Rd.kerb)}, gWO));
  col = mix(col, c_kerb * 1.08, band(o - ${f(Rd.kerb + 0.03)}, 0.02, gWO));

  // Sidewalk: square concrete flags, each its own shade; tactile pads at the crossings.
  if (o > ${f(Rd.sidewalk - 0.2)}) {
    vec2 fid;
    float fj = grid(s, o - ${f(Rd.sidewalk)}, ${f(Rd.flag)}, ${f(Rd.flag)}, 0.01, gWS, gWO, fid);
    vec3 sw = c_sidewalk * (1.0 + tint(fid + sg * 31.0, 0.07, ${f(Rd.flag)}));
    sw = mix(sw, c_joint, fj * 0.75);
    float pad = over(0.9 - abs(dc), gWS) * over(o - ${f(Rd.sidewalk + 0.05)}, gWO) * over(${f(Rd.sidewalk + 0.65)} - o, gWO);
    vec3 pc = mix(c_centre * 0.92, c_centre * 0.75, bandRep(rep(s, 0.1), 0.02, gWS, 0.1) * bandRep(rep(o, 0.1), 0.02, gWO, 0.1));
    sw = mix(sw, pc, pad);
    col = mix(col, sw, over(o - ${f(Rd.sidewalk)}, gWO));
  }
  // The hilltop park, left of the road: lawn past its own pavement, its edge inked.
  float pe = min(s - ${f(G.park.from)}, ${f(G.park.to)} - s);
  if (pe > -1.0 && off < ${f(1 - G.park.lawn)}) {
    vec3 lw = mix(c_lawn, c_lawnDeep, 0.3 + over(nA - 0.55, wA) * 0.4);
    lw = mix(lw, c_lawnDeep * 0.9, over(0.4 - (o - ${f(G.park.lawn)}), gWO) * 0.6);
    float inPark = over(o - ${f(G.park.lawn)}, gWO) * over(pe, gWS);
    col = mix(col, lw, inPark);
    ink = max(ink, inkLine(o - ${f(G.park.lawn)}, gWO, 1.0) * over(pe, gWS));
  }
  return mix(col, c_ink, ${f(INK.alpha)} * ink);
}

// ── The Embarcadero ──
vec3 bay(float s, float dw) {
  float t = uTime;
  float far = dw - 9.0 - 1.2 * sin(s * 0.045 + 1.3) - 0.8 * sin(s * 0.11);
  vec3 col = mix(c_water, mix(c_water, c_waterDeep, 0.55), over(far, gWO));
  // Painted ripple strokes: rows parallel to the wall, broken into drifting dashes.
  float RP = 1.35;
  float y = dw + 0.22 * sin(s * 0.27 + t * 0.35);
  float row = floor(y / RP), hr = h21(vec2(row, 3.7)), fq = 0.16 + 0.1 * hr;
  float u = s * fq + hr * 40.0 - t * (0.05 + 0.04 * hr);
  float light = bandRep(rep(y - 0.5 * RP, RP), 0.07, gWO, RP) * bandRep(rep(u, 1.0), 0.16 + 0.1 * hr, gWS * fq, 1.0);
  float y2 = y + 0.5 * RP;
  float row2 = floor(y2 / RP), hr2 = h21(vec2(row2, 9.1)), fq2 = 0.12 + 0.08 * hr2;
  float u2 = s * fq2 + hr2 * 70.0 + t * (0.03 + 0.03 * hr2);
  float dark = bandRep(rep(y2 - 0.5 * RP, RP), 0.05, gWO, RP) * bandRep(rep(u2, 1.0), 0.1 + 0.08 * hr2, gWS * fq2, 1.0);
  col = mix(col, c_waterDeep, dark * 0.65);
  col = mix(col, c_waterLight, light);
  // Shadow at the wall's foot and the line where the water laps it.
  col = mix(col, c_waterDeep, over(0.45 - dw, gWO) * 0.7);
  col = mix(col, c_waterLight, band(dw - 0.62 - 0.05 * sin(s * 0.9 + t * 1.1), 0.035, gWO) * 0.8);
  return col;
}
${played ? playedBay : ''}vec3 river(float s, float off) {
  // Park lawn inland: broad two-tone patches, darker at the gravel's edge.
  vec3 col = mix(c_lawn, c_lawnDeep, over(nA - 0.55, wA) * 0.6);
  float din = ${f(V.inland)} - off;
  col = mix(col, c_lawnDeep * 0.9, over(0.4 - din, gWO) * 0.7);
  // The path across it to downtown's side street.
  float pa = ${f(V.path.half)} - abs(s - ${f(V.path.s)});
  if (pa > -0.5) col = mix(col, pathCol(s - ${f(V.path.s)}, off, pa, ${f(V.path.border)}), over(pa, gWS));
  // Downtown's pavement past the lawn, behind a kerb.
  float dt = ${f(V.downtown)} - off;
  if (dt > -1.0) {
    col = mix(col, c_kerb, over(dt, gWO));
    col = mix(col, flagCol(s, off), over(dt - ${f(A.kerb)}, gWO));
  }
  // Gravel: two raked tones and a scatter of pebbles.
  vec3 gv = mix(c_gravel, c_gravel * 0.93, over(nB - 0.55, wB));
  vec2 cell = floor(vec2(s, off) / 0.35);
  vec2 pc = (cell + 0.3 + 0.4 * vec2(h21(cell + 3.0), h21(cell + 8.0))) * 0.35;
  vec2 dv = vec2(s, off) - pc;
  float r = length(dv), pr = (0.02 + 0.025 * h21(cell + 1.0)) * step(h21(cell + 6.0), 0.4);
  float peb = over(pr - r, wDir(dv / max(r, 1e-4))) * keep(gWI, 0.35);
  gv = mix(gv, h21(cell + 2.0) < 0.5 ? c_gravel * 0.9 : c_gravel * 1.05, peb);
  col = mix(col, gv, over(-din, gWO));
  col *= 1.0 - 0.12 * band(off - ${f(V.edging - 0.07)}, 0.07, gWO);
  col = mix(col, c_kerb, over(off - ${f(V.edging)}, gWO));
  // Promenade: the classic park hexagons, each its own shade.
  vec2 hid;
  float he = hexEdge(vec2(s, off), ${f(V.hex)}, hid);
  float hj = mix(band(he, 0.012, gWI), 4.62 * 0.012 / ${f(V.hex)}, smoothstep(${f(0.3 * V.hex)}, ${f(0.9 * V.hex)}, gWI));
  vec3 pm = c_hex * (1.0 + tint(hid, 0.08, ${f(2 * V.hex)}));
  pm = mix(pm, c_joint * 0.9, hj * 0.85);
  col = mix(col, pm, over(off - ${f(V.promenade)}, gWO));
  // Granite band and the wall's footing, shadowed at its foot; the bay beyond.
  col = mix(col, c_kerb * 0.97, over(off - ${f(V.granite)}, gWO));
  col *= 1.0 - 0.16 * over(off - ${f(V.wall - 0.14)}, gWO) * over(${f(V.wall)} - off, gWO);
  col = mix(col, c_kerb * 0.85, over(off - ${f(V.wall)}, gWO));
  if (off > ${f(V.water - 1)}) col = mix(col, bay(s, off - ${f(V.water)}), over(off - ${f(V.water)}, gWO));
${played ? `  if (uPlayed > 0.0 && off > ${f(V.water - 1)}) col = mix(col, playedBay(s, off - ${f(V.water)}), uPlayed * over(off - ${f(V.water)}, gWO));
` : ''}  // Ink: both faces of the granite edging and of the band at the wall's foot; downtown's kerb.
  float ink = max(kerbInk_river(off), max(inkLine(dt, gWO, ${f(A.kerb)}), inkLine(dt - ${f(A.kerb)}, gWO, ${f(A.kerb)})));
  // The Ferry Building's pier, over the wall and the water: big flags and a granite coping.
  vec3 pier = sdBox(vec2(s, off), vec2(${f((V.pier.from + V.pier.to) / 2)}, ${f((V.wall + V.pier.out) / 2)}), vec2(${f((V.pier.to - V.pier.from) / 2)}, ${f((V.pier.out - V.wall) / 2)}));
  if (pier.x < 1.0) {
    float wR = wDir(pier.yz);
    vec3 pr = mix(plazaCol(s, off), c_kerb, over(pier.x + 0.5, wR) * over(off - ${f(V.wall + 0.6)}, gWO));
    col = mix(col, pr, over(-pier.x, wR));
    float edge = max(inkLine(pier.x, wR, 1.0), inkLine(pier.x + 0.5, wR, 0.5)) * over(off - ${f(V.wall)}, gWO);
    ink = mix(ink, edge, over(0.1 - pier.x, wR));
  }
  return mix(col, c_ink, ${f(INK.alpha)} * ink);
}

// ── The city on the caps (fabric.ts) ──
/**
 * The cap's grid: d = metres in from the nearest kerb line (negative on
 * asphalt), as capCell() in fabric.ts. The perimeter runs from ring street 0
 * out to the cap's granite edge at |offset| = CAP.from; past it, \`base\` (the
 * loop's own ground) shows.
 */
vec3 capCol(float s, float off, vec3 base) {
  float a = abs(off);
  float si = off > 0.0 ? 0.0 : 1.0;
  float d, wd = gWO;
  int zone = 0; // 0 perimeter, 1 ring street, 2 block, 3 polar park
  bool green = false;
  float rel = a - ${f(CAP.from + CAP.sidewalk)};
  if (rel < 0.0) d = -rel;
  else if (a >= ${f(PARK_EDGE)}) { zone = 3; d = a - ${f(PARK_EDGE)}; }
  else {
    float k = floor(rel / ${f(PITCH)});
    float t = rel - k * ${f(PITCH)};
    if (t < ${f(CAP.street)}) { zone = 1; d = -min(t, ${f(CAP.street)} - t); }
    else {
      zone = 2;
      int ki = min(int(k), CAP_ROWS - 1);
      float cw = CAP_COLW[ki];
      float u = mod(s - CAP_PHASE[ki + (si > 0.5 ? CAP_ROWS : 0)], L);
      float c = min(floor(u / cw), floor(L / cw + 0.5) - 1.0);
      float uc = u - c * cw;
      float e = min(uc, cw - uc) * cos(a / ${f(RADIUS)}) - ${f(CAP.street / 2)};
      float dr = min(t - ${f(CAP.street)}, ${f(PITCH)} - t);
      d = min(dr, e);
      if (e < dr) wd = gWS;
      for (int i = 0; i < NGREEN; i++) if (CAP_GREEN[i] == vec3(si, k, c)) green = true;
    }
  }
  // Asphalt, kerb, sidewalk flags.
  vec3 col = mix(c_asphalt, c_asphalt * 1.08, over(nA - 0.6, wA) * 0.8);
  col *= 1.0 - 0.14 * over(d + 0.3, wd); // the gutter darkens at the kerb's foot
  col = mix(col, c_kerb, over(d, wd));
  col = mix(col, c_sidewalk * (0.97 + 0.06 * nB), over(d - ${f(CAP.kerb)}, wd));
  float ink = max(inkLine(d, wd, ${f(CAP.kerb)}), inkLine(d - ${f(CAP.kerb)}, wd, ${f(CAP.kerb)}));
  if (zone == 0) {
    // The cap's granite edge (a quay along the bay), and the loop's ground beyond it.
    col = mix(col, c_kerb, over(d - ${f(CAP.sidewalk - CAP.edge)}, wd));
    col = mix(col, base, over(d - ${f(CAP.sidewalk)}, wd));
    ink = max(ink, max(inkLine(d - ${f(CAP.sidewalk - CAP.edge)}, wd, ${f(CAP.edge)}), inkLine(d - ${f(CAP.sidewalk)}, wd, ${f(CAP.edge)})));
  } else if (zone >= 2) {
    // Rear yards inside a block; lawn in the parks, the churchyards and round the poles.
    vec3 lawn = mix(c_lawn, c_lawnDeep, over(nA - 0.55, wA) * 0.6);
    vec3 yard = mix(c_lawnDeep, c_joint, 0.45) * (0.95 + 0.1 * nB);
    bool planted = zone == 3 || green;
    vec3 inner = planted ? lawn : yard;
    if (zone == 3) {
      float rho = ${f(POLE)} - a;
      float paved = max(over(rho - ${f(CAP.path[0])}, gWO) * over(${f(CAP.path[1])} - rho, gWO), over(${f(CAP.plaza)} - rho, gWO));
      inner = mix(inner, c_paving * (0.98 + 0.04 * nB), paved);
      ink = max(ink, max(max(inkLine(rho - ${f(CAP.path[0])}, gWO, ${f(CAP.path[1] - CAP.path[0])}), inkLine(rho - ${f(CAP.path[1])}, gWO, ${f(CAP.path[1] - CAP.path[0])})), inkLine(rho - ${f(CAP.plaza)}, gWO, 1.0)));
    }
    col = mix(col, inner, over(d - ${f(CAP.sidewalk)}, wd));
    if (planted) ink = max(ink, inkLine(d - ${f(CAP.sidewalk)}, wd, 1.0));
  }
  return mix(col, c_ink, ${f(INK.alpha)} * ink);
}

// ── The rear yards inside the blocks (inYard in world.ts) ──
vec3 yardCol(int kind, float s, float off, float lat, vec3 base) {
  float o = abs(off), lo = kind == 0 ? ${f(YARD.square)} : kind == 1 ? ${f(YARD.street)} : ${f(YARD.downtown)};
  if (o < lo - 1.0 || o > ${f(YARD.to + 1)} || (kind == 2 && off > 0.0) || (off < 0.0 && s > ${f(G.park.from)} && s < ${f(G.park.to)})) return base;
  float ds = 1e4;
  for (int i = 0; i < NSIDE; i++) {
    if (SIDES[i].y * off < 0.0) continue;
    float d = s - SIDES[i].x;
    d -= L * floor(d / L + 0.5);
    ds = min(ds, abs(d));
  }
  float edge = ds * cos(lat / ${f(RADIUS)}) - ${f(YARD.side)};
  // Grass and trodden earth in patches.
  vec3 yard = mix(mix(c_lawn, c_lawnDeep, 0.35), mix(c_lawnDeep, c_joint, 0.5), over(nA - 0.5, wA) * 0.75) * (0.96 + 0.08 * nB);
  return mix(base, yard, over(o - lo, gWO) * over(${f(YARD.to)} - o, gWO) * over(edge, gWS));
}

// ── The side streets (SIDE_STREETS in world.ts) ──
/** A side street over whatever ground it runs across, out to the perimeter avenue: onSideStreet() and sideKerb(). */
vec3 sideCol(float s, float off, float lat, vec3 base) {
  float o = abs(off);
  if (o < 5.9 || o > ${f(AVENUE.from + 0.1)}) return base;
  float ds = 1e4, from = 0.0;
  for (int i = 0; i < NSIDE; i++) {
    if (SIDES[i].y * off < 0.0) continue;
    float d = s - SIDES[i].x;
    d -= L * floor(d / L + 0.5);
    if (abs(d) < abs(ds)) { ds = d; from = SIDES[i].z; }
  }
  float across = ds * cos(lat / ${f(RADIUS)});
  float b = abs(across) - ${f(SIDE.road)}, inside = o - from, out_ = min(inside, ${f(AVENUE.from)} - o), r = ${f(SIDE.corner)};
  if (inside < -0.1 || b > ${f(SIDE.half - SIDE.road + 0.2)}) return base;
  vec2 g = max(vec2(r - out_, r - b), 0.0);
  float d = min(g.x, g.y) <= 0.0 && max(g.x, g.y) <= 0.0 ? min(out_, b) : r - length(g);
  float w = max(gWS, gWO);
  if (max(g.x, g.y) > 0.0) { vec2 n = g / max(length(g), 1e-4); w = n.x * gWO + n.y * gWS; }
  else w = out_ < b ? gWO : gWS;
  vec3 col = mix(c_asphalt * 0.97, c_asphalt * 1.05, over(nA - 0.6, wA) * 0.8);
  col = mix(col, c_asphalt * 0.76, band(nC - 0.5, hairline(${f(ASPHALT.crack)}, wC), wC) * over(nA - 0.55, wA) * 0.7);
  float lane = over(${f(SIDE.road - 0.35)} - abs(across), gWS);
  float zebra = band(out_ - ${f(SIDE_MARKS.cross)}, ${f(SIDE_MARKS.crossHalf)}, gWO) * bandRep(rep(across, ${f(Rd.bar)}), ${f(Rd.barHalf)}, gWS, ${f(Rd.bar)});
  float stop = band(out_ - ${f(SIDE_MARKS.stop)}, ${f(SIDE_MARKS.stopHalf)}, gWO) * over(across * (inside < 20.0 ? 1.0 : -1.0) - 0.2, gWS);
  col = mix(col, c_marking, max(zebra, stop) * lane * 0.88);
  col *= 1.0 - 0.14 * over(d + 0.3, w);
  col = mix(col, c_kerb, over(d, w));
  col = mix(col, flagCol(ds, o), over(d - ${f(SIDE.kerb)}, w));
  float ink = max(inkLine(d, w, ${f(SIDE.kerb)}), inkLine(d - ${f(SIDE.kerb)}, w, ${f(SIDE.kerb)}));
  col = mix(col, c_ink, ${f(INK.alpha)} * ink);
  // Its sidewalk melts into the pavement either side; at its mouth the street's own surface runs on.
  return mix(base, col, over(${f(SIDE.half - SIDE.road)} - b, gWS) * over(inside, gWO) * over(${f(AVENUE.from)} - o, gWO));
}

vec3 surface(int kind, float s, float sC, float off) {
  if (kind == 0) return square(sC, off);
  if (kind == 1) return street(s, off);
  return river(s, off);
}
`;

  const body = /* glsl */ `{
  gEye = length(vViewPosition);
  vec3 n = normalize(vPlanet);
  float s = mod(atan(n.x, n.z) * ${f(LOOP / (2 * Math.PI))}, L);
  float sC = s > 0.5 * L ? s - L : s;
  float lat = -asin(clamp(n.y, -1.0, 1.0)) * ${f(LOOP / (2 * Math.PI))};
  vec3 road = roadOffset(s, lat);
  float off = road.x;
  // The footprint, from the surface's own axes (no derivative of s, which wraps).
  vec3 fwd = normalize(vec3(n.z, 0.0, -n.x));
  vec3 rgt = cross(fwd, n);
  vec3 dpx = dFdx(vPlanet), dpy = dFdy(vPlanet);
  gJx = vec2(dot(dpx, fwd), dot(dpx, rgt));
  gJy = vec2(dot(dpy, fwd), dot(dpy, rgt));
  // On a bend the offset runs across the road, not the meridian.
  gJx.y = (gJx.y - road.y * gJx.x) / road.z;
  gJy.y = (gJy.y - road.y * gJy.x) / road.z;
  gWS = max(abs(gJx.x) + abs(gJy.x), 1e-5);
  gWO = max(abs(gJx.y) + abs(gJy.y), 1e-5);
  gWI = max(gWS, gWO);
  nA = n3(vPlanet * 0.23); wA = fwidth(nA);
  nB = n3(vPlanet * 0.9 + 11.0); wB = fwidth(nB);
  // Stretched along the loop, for cracks that run with the traffic (s wraps only on the square, which doesn't use it).
  nC = n3(vec3(s * 0.22, off * 1.1, 5.0)); wC = fwidth(nC);

  vec3 col = surface(kindAt(s), s, sC, off);
  for (int i = 0; i < NBD; i++) {
    float d = s - BND[i];
    if (d > 0.5 * L) d -= L;
    if (d < -0.5 * L) d += L;
    if (abs(d) < gWS + 0.01) col = mix(surface(BND_LO[i], s, sC, off), surface(BND_HI[i], s, sC, off), over(d, gWS));
  }
  if (abs(off) > ${f(CAP.from - 1)}) col = capCol(s, off, col);
  col = yardCol(kindAt(s), s, off, lat, col);
  col = sideCol(s, off, lat, col);
  col *= 0.98 + 0.04 * nA;
  diffuseColor.rgb = col;
}`;

  // After the light and the fog: the last metres before the limb melt toward the horizon colour.
  const melt = /* glsl */ `
  gl_FragColor.rgb = mix(gl_FragColor.rgb, c_horizon, groundMelt(dot(normalize(vViewPosition), normalize(vNormal))));`;

  return { decl, body, melt };
}

/** The optional colours, from the required ones where they belong to them. */
function resolveColors(THREE: Three, c: GroundColors): Record<string, THREE_NS.Color> {
  const hex = (h: string) => new THREE.Color(h);
  const defaults = {
    brick: hex('#a86d58'),
    centre: hex('#c4a14f'),
    patch: c.asphalt.clone().multiplyScalar(0.86),
    iron: c.asphalt.clone().lerp(hex('#3a403f'), 0.55),
    soil: hex('#7b6450'),
    flower: hex('#d68c80'),
    flowerAlt: hex('#efe1b0'),
    hex: c.paving.clone().lerp(c.joint, 0.35),
    waterLight: c.water.clone().lerp(hex('#ffffff'), 0.32),
    waterDeep: c.water.clone().lerp(hex('#1f3b4a'), 0.35),
    ink: hex('#2a3236'),
    horizon: hex('#cfe6e2'),
  };
  const out: Record<string, THREE_NS.Color> = { ...defaults };
  for (const [k, v] of Object.entries(c)) if (v) out[k] = v;
  return out;
}

export function createGround(THREE: Three, ramp: THREE_NS.Texture, c: GroundColors) {
  const ripples = { at: Array.from({ length: RIPPLE.room }, () => new THREE.Vector4(0, 0, 0, -1)), size: Array.from({ length: RIPPLE.room }, () => 0) };
  const colors = resolveColors(THREE, c);
  const names = Object.keys(colors);
  const uniforms: Record<string, { value: unknown }> = {
    uTime: { value: 0 },
    uPlayed: { value: 0 },
    uRing: { value: ripples.at },
    uRingSize: { value: ripples.size },
    ...Object.fromEntries(names.map((k) => ['c_' + k, { value: colors[k] }])),
  };
  const paint = (played: boolean) => {
    const mat = new THREE.MeshToonMaterial({ gradientMap: ramp }), { decl, body, melt } = groundShader(names, played);
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPlanet;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlanet = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${decl}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${body}`)
        .replace('#include <fog_fragment>', `#include <fog_fragment>\n${melt}`);
    };
    mat.customProgramCacheKey = () => (played ? 'walk-ground-played' : 'walk-ground');
    return mat;
  };
  const resting = paint(false), played = paint(true);
  const geo = new THREE.SphereGeometry(LOOP / (2 * Math.PI), 256, 128);
  const mesh = new THREE.Mesh(geo, resting);
  mesh.receiveShadow = true;
  // Never drawn: it only has the played ground's program compiled along with the rest (ink.ts compile).
  const understudy = new THREE.Mesh(geo, played);
  understudy.receiveShadow = true;
  understudy.visible = false;
  mesh.add(understudy);
  return {
    mesh,
    /** The rings the bay shows (water-view.ts). */
    ripples,
    /** Drifts the bay's ripples; `time` in seconds. `k` 0..1: how much of the water he plays on, instead of the page's. */
    update: (time: number, k = 0) => void ((uniforms.uTime.value = time), (uniforms.uPlayed.value = k), (mesh.material = k > 0 ? played : resting)),
    dispose: () => (geo.dispose(), resting.dispose(), played.dispose()),
  };
}
