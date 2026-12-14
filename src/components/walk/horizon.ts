/**
 * The horizon and sky life of "Morning on Morningside": the distant city,
 * birds, and the odd plane.
 *
 * The planet is so small that the ground curves away ~25 m out, so the
 * city cannot stand on it. Instead a backdrop rides with the camera in a
 * frame anchored to the planet (horizon-motion.ts): turning the camera
 * shows a different stretch of skyline, walking the loop never spins it.
 * Each layer's base sits just under the horizon line for the camera's
 * height, so the towers rise from beyond the curve and the ground hides
 * their feet.
 *
 *   south  Midtown (Empire State with its mast, the Chrysler crown, a
 *          pencil tower, slant-topped towers) over Upper West Side roofs
 *          and water towers; Downtown and One World Trade, palest, behind.
 *   west   The Palisades across the Hudson, a few New Jersey towers.
 *   north  The George Washington Bridge: two towers, deck, cables.
 *   east   Low Harlem and Upper East Side rooftops, water towers, a few
 *          slab towers and a steeple.
 *
 * Flat cel silhouettes in four hazy tones (farther is paler, toward the
 * fog and sky), lighter still toward their feet where the haze lies. Basic
 * materials, no fog, never on the ink layer: atmosphere, not foreground.
 *
 * In front of them, the street layer (STREET): the neighbourhood's own
 * roofs, trees and towers, the middle distance between the ground's
 * horizon and the city, in toon colours, lightly outlined by the ink pass.
 */
import type * as THREE_NS from 'three';
import {
  DEG,
  FLOCK,
  GULLS,
  PLANE,
  baseDrop,
  bearingOf,
  birdGlyph,
  fade,
  flockBird,
  flockSize,
  gullAt,
  hash01,
  horizonDip,
  horizonFrame,
  loopPosition,
  occurrence,
  occurrenceState,
  planeBasis,
  planePoint,
  planeTrack,
  promenadeWeight,
  trackState,
  wingBeat,
  writeContrail,
} from './horizon-motion';
import { INK_LAYER } from './ink';
import { LOOP, R, ZONES } from './world';

type Three = typeof THREE_NS;
export type Rgb = readonly [number, number, number];

// ── The panorama, pure ───────────────────────────────────────────────────

/** Backdrop layers: distance from the eye (metres) and tone. Farther is paler. */
export const LAYERS = {
  near: { distance: 222, tone: '#8fabad' },
  mid: { distance: 240, tone: '#9fb6b4' },
  cliffs: { distance: 256, tone: '#adc4c1' },
  far: { distance: 278, tone: '#bfd3cf' },
} as const;
export type LayerName = keyof typeof LAYERS;
/** What the silhouettes fade toward at their feet: between the fog (#dbe6e8) and the sky's horizon. */
export const HAZE = '#d6e8e3';

/**
 * Where the landmarks stand, compass degrees (0 north, 90 east). Heights
 * below are degrees above the base line, so they read the same on any layer.
 */
export const PANORAMA = {
  empireState: 178,
  chrysler: 169,
  oneWtc: 197,
  gwb: { west: 334, east: 350, from: 322, to: 364 },
  palisades: { from: 216, to: 348 },
  rooftopsEast: { from: 26, to: 136 },
  rooftopsSouth: { from: 136, to: 228 },
  heightsNorth: { from: 344, to: 392 },
} as const;

/** Degrees below the base line the silhouettes reach, so a lower horizon never shows their feet. */
const EXT = 4;
/** Haze lightens silhouettes from their feet up to this height (degrees). */
const HAZE_TOP = 3.4;
const HAZE_BASE = 0.55;

export type SkylineLayer = { name: LayerName; distance: number; positions: Float32Array; colors: Float32Array };

/** Accumulates flat triangles on a cylinder `d` metres round the eye; shapes are given in degrees. */
class Sketch {
  readonly pos: number[] = [];
  readonly col: number[] = [];
  /** Metres nearer than `d` the next shapes stand: coplanar shapes of different tones would z-fight. */
  inset = 0;
  constructor(
    private readonly d: number,
    /** The colour of the next shapes. */
    public tone: Rgb,
    private readonly haze: Rgb,
    private readonly hazeTop = HAZE_TOP,
    private readonly hazeBase = HAZE_BASE,
  ) {}

  private m(deg: number) {
    return this.d * deg * DEG;
  }

  /** A vertex at bearing b, u degrees to its right (on the flat face there), y degrees up. */
  private v(b: number, u: number, y: number) {
    const r = b * DEG, s = Math.sin(r), c = Math.cos(r), uu = this.m(u), d = this.d - this.inset;
    this.pos.push(s * d + c * uu, this.m(y), -c * d + s * uu);
    const h = this.hazeBase * (1 - Math.min(1, Math.max(0, y / this.hazeTop)));
    for (let k = 0; k < 3; k++) this.col.push(this.tone[k] + (this.haze[k] - this.tone[k]) * h);
  }

  /** A convex polygon facing the eye at bearing b: [u, y, u, y, …] in degrees. */
  poly(b: number, pts: readonly number[]) {
    for (let k = 2; k + 3 < pts.length; k += 2) {
      this.v(b, pts[0], pts[1]);
      this.v(b, pts[k], pts[k + 1]);
      this.v(b, pts[k + 2], pts[k + 3]);
    }
  }

  /** A rectangle w wide from y0 to y1, centred u to the right of bearing b; split where the haze bends. */
  rect(b: number, w: number, y0: number, y1: number, u = 0) {
    const l = u - w / 2, r = u + w / 2;
    let a = y0;
    for (const cut of [0, this.hazeTop, y1]) {
      if (cut <= a || cut > y1) continue;
      this.poly(b, [l, a, r, a, r, cut, l, cut]);
      a = cut;
    }
  }

  /** A building standing on the base line. */
  tower(b: number, w: number, h: number, u = 0) {
    this.rect(b, w, -EXT, h, u);
  }

  /** A ground-standing band following the circle from b0 to b1, its top sloping from t0 to t1. */
  band(b0: number, b1: number, t0: number, t1 = t0) {
    this.quadOnCircle(b0, b1, -EXT, -EXT, 0, 0);
    const hz = this.hazeTop;
    if (t0 > hz && t1 > hz) {
      // Split where the haze stops, so the colour bends there as it does in `rect`.
      this.quadOnCircle(b0, b1, 0, 0, hz, hz);
      this.quadOnCircle(b0, b1, hz, hz, t0, t1);
    } else this.quadOnCircle(b0, b1, 0, 0, t0, t1);
  }

  /** A ribbon following the circle: centre line y0 → y1, `thick` degrees tall. */
  ribbon(b0: number, b1: number, y0: number, y1: number, thick: number) {
    const h = thick / 2;
    this.quadOnCircle(b0, b1, y0 - h, y1 - h, y0 + h, y1 + h);
  }

  private quadOnCircle(b0: number, b1: number, lo0: number, lo1: number, hi0: number, hi1: number) {
    this.v(b0, 0, lo0), this.v(b1, 0, lo1), this.v(b1, 0, hi1);
    this.v(b0, 0, lo0), this.v(b1, 0, hi1), this.v(b0, 0, hi0);
  }

  build(name: LayerName): SkylineLayer {
    return { name, distance: this.d, positions: new Float32Array(this.pos), colors: new Float32Array(this.col) };
  }
}

type Top = 'flat' | 'slantL' | 'slantR' | 'needle';

function building(s: Sketch, b: number, w: number, h: number, top: Top = 'flat') {
  s.tower(b, w, h);
  const hw = w / 2;
  if (top === 'slantR') s.poly(b, [-hw, h, hw, h, hw, h + w * 0.8]);
  if (top === 'slantL') s.poly(b, [-hw, h, hw, h, -hw, h + w * 0.8]);
  if (top === 'needle') {
    s.rect(b, w * 0.4, h, h + 0.15);
    s.poly(b, [-0.03, h + 0.15, 0.03, h + 0.15, 0, h + 0.75]);
  }
}

function waterTower(s: Sketch, b: number, roof: number, u = 0) {
  s.rect(b, 0.04, roof, roof + 0.22, u - 0.15);
  s.rect(b, 0.04, roof, roof + 0.22, u + 0.15);
  s.rect(b, 0.42, roof + 0.22, roof + 0.62, u);
  s.poly(b, [u - 0.24, roof + 0.62, u + 0.24, roof + 0.62, u, roof + 0.82]);
}

/** A hashed run of low roofs from b0 to b1, some carrying water towers or bulkheads. */
function roofline(s: Sketch, b0: number, b1: number, lo: number, hi: number, seed: number, towers: number) {
  for (let b = b0, k = 0; b < b1; k++) {
    const e = Math.min(b1, b + 0.9 + 2.2 * hash01(k, seed));
    const h = lo + (hi - lo) * hash01(k, seed + 1);
    s.band(b, e, h);
    const w = e - b, mid = (b + e) / 2;
    if (w > 0.9 && hash01(k, seed + 2) < towers) waterTower(s, mid + (hash01(k, seed + 3) - 0.5) * w * 0.4, h);
    else if (w > 0.6 && hash01(k, seed + 4) < 0.3) s.rect(mid, w * 0.3, h, h + 0.18);
    b = e;
  }
}

function empireState(s: Sketch, b: number) {
  s.tower(b, 1.3, 2.6);
  s.tower(b, 1.0, 3.5);
  s.tower(b, 0.66, 4.4);
  s.rect(b, 0.44, 4.3, 4.8);
  s.rect(b, 0.24, 4.7, 5.2);
  s.poly(b, [-0.06, 5.15, 0.06, 5.15, 0.02, 6.2, -0.02, 6.2]);
}

function chrysler(s: Sketch, b: number) {
  s.tower(b, 0.85, 2.9);
  s.tower(b, 0.58, 3.55);
  // The crown: stacked, shrinking arches, then the needle.
  for (const [yc, r] of [[3.55, 0.29], [3.86, 0.21], [4.1, 0.14]] as const) {
    const pts: number[] = [];
    for (let k = 0; k <= 8; k++) {
      const a = Math.PI * (1 - k / 8);
      pts.push(Math.cos(a) * r, yc + Math.sin(a) * r);
    }
    s.poly(b, pts);
  }
  s.poly(b, [-0.04, 4.2, 0.04, 4.2, 0, 5.15]);
}

function oneWtc(s: Sketch, b: number) {
  s.rect(b, 1.1, -EXT, 0);
  s.poly(b, [-0.55, 0, 0.55, 0, 0.3, 4.7, -0.3, 4.7]);
  s.rect(b, 0.36, 4.65, 4.82);
  s.poly(b, [-0.03, 4.8, 0.03, 4.8, 0.01, 6.1, -0.01, 6.1]);
}

function gwb(s: Sketch) {
  const { west, east, from, to } = PANORAMA.gwb;
  const deckLo = 1.5, deckHi = 1.62, top = 3.5, cable = 3.42, sagTo = 1.72;
  for (let b = from; b < to; b += 2) s.ribbon(b, Math.min(to, b + 2), (deckLo + deckHi) / 2, (deckLo + deckHi) / 2, deckHi - deckLo);
  for (const tb of [west, east]) {
    s.tower(tb, 0.12, top, -0.22);
    s.tower(tb, 0.12, top, 0.22);
    s.rect(tb, 0.58, top - 0.18, top);
    s.rect(tb, 0.58, 2.42, 2.52);
    s.rect(tb, 0.58, 1.0, 1.08);
  }
  // Main cable: a parabola between the tower tops, down to just over the deck.
  const mid = (west + east) / 2, half = (east - west) / 2;
  const main = (b: number) => cable - (cable - sagTo) * (1 - ((b - mid) / half) ** 2);
  for (let b = west; b < east; b += 1) s.ribbon(b, b + 1, main(b), main(b + 1), 0.085);
  // Side spans: from each tower top down to the anchorage at the deck's end, sagging a little.
  const side = (a: number, ya: number, z: number, yz: number) => {
    const n = Math.ceil(Math.abs(z - a));
    const y = (t: number) => ya + (yz - ya) * t - 0.25 * 4 * t * (1 - t);
    for (let k = 0; k < n; k++) s.ribbon(a + ((z - a) * k) / n, a + ((z - a) * (k + 1)) / n, y(k / n), y((k + 1) / n), 0.085);
  };
  side(from, deckHi, west, cable);
  side(east, cable, to, deckHi);
}

/** The whole panorama as flat triangles per layer, in the backdrop frame (x east, y up, z south). */
export function buildSkyline(tones: Record<LayerName, Rgb>, haze: Rgb): SkylineLayer[] {
  const sk = (n: LayerName) => new Sketch(LAYERS[n].distance, tones[n], haze);
  const near = sk('near'), mid = sk('mid'), cliffs = sk('cliffs'), far = sk('far');

  // South: Midtown, with Downtown palest behind and Upper West Side roofs in front.
  empireState(mid, PANORAMA.empireState);
  chrysler(mid, PANORAMA.chrysler);
  const midtown: [number, number, number, Top?][] = [
    [149, 0.9, 1.5], [152, 0.7, 2.0], [155.5, 1.1, 1.7], [158.5, 0.6, 2.5, 'slantR'], [161.5, 0.8, 2.0],
    [164.5, 0.5, 2.7], [172.5, 0.8, 2.3], [174.8, 0.55, 2.9, 'needle'], [181.2, 0.32, 4.1], [183.6, 0.9, 2.6],
    [186.2, 0.65, 3.2, 'needle'], [189, 1.0, 2.1], [191.8, 0.6, 2.5], [203, 0.8, 3.0, 'slantL'],
    [205.6, 0.6, 2.6, 'slantL'], [208.2, 0.9, 1.8], [212, 0.7, 1.4],
  ];
  for (const [b, w, h, t] of midtown) building(mid, b, w, h, t);
  oneWtc(far, PANORAMA.oneWtc);
  const distant: [number, number, number][] = [
    [190.5, 1.2, 1.7], [193.6, 0.8, 2.2], [199.6, 0.7, 2.6], [201.6, 1.0, 1.9], [204.5, 0.8, 1.4],
    [128, 0.6, 1.6], [133, 0.8, 1.9], [138, 0.7, 2.2], [143, 1.0, 1.6],
  ];
  for (const [b, w, h] of distant) building(far, b, w, h);
  roofline(far, 120, 222, 0.7, 1.1, 31, 0);
  roofline(near, PANORAMA.rooftopsSouth.from, PANORAMA.rooftopsSouth.to, 0.3, 1.1, 5, 0.4);

  // East: Harlem and the Upper East Side, low, with a few slabs and a steeple.
  roofline(near, PANORAMA.rooftopsEast.from, PANORAMA.rooftopsEast.to, 0.3, 1.35, 9, 0.35);
  for (const [b, w, h] of [[61, 0.9, 2.0], [69, 0.8, 2.25], [97, 1.1, 1.8], [118, 0.7, 1.9]] as const) building(near, b, w, h);
  near.tower(84, 0.5, 1.45);
  near.poly(84, [-0.2, 1.45, 0.2, 1.45, 0, 2.5]);

  // West: the Palisades across the Hudson, rising from the river's south end, and New Jersey towers.
  const { from: pf, to: pt } = PANORAMA.palisades;
  const cliffTop = (b: number) =>
    0.1 + (1.75 + 0.18 * Math.sin(b * 0.23) + 0.1 * Math.sin(b * 0.61 + 1.3) + 0.05 * Math.sin(b * 1.7) - 0.1) * smoothRamp(b, pf, pf + 16);
  for (let b = pf; b < pt; b += 1.5) cliffs.band(b, Math.min(pt, b + 1.5), cliffTop(b), cliffTop(Math.min(pt, b + 1.5)));
  for (const [b, w, h] of [[291, 0.5, 2.5], [295, 0.4, 2.8], [320.5, 0.5, 2.8], [324, 0.45, 3.1], [327.5, 0.55, 2.6]] as const) building(mid, b, w, h);

  // North: the George Washington Bridge over Washington Heights' low roofs.
  gwb(mid);
  roofline(near, PANORAMA.heightsNorth.from, PANORAMA.heightsNorth.to, 0.2, 0.75, 13, 0.2);

  return [near.build('near'), mid.build('mid'), cliffs.build('cliffs'), far.build('far')];
}

function smoothRamp(v: number, a: number, b: number) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// ── The street layer, pure ───────────────────────────────────────────────

/**
 * The middle distance. The eye stands ~1.6 m over a 130 m planet, so the
 * ground's own horizon is ~20 m away and the far skyline 220 m+: without
 * this, wide shots end in a hard ground edge under empty sky. This layer
 * is Morningside's own near neighbourhood, drawn at the size a street
 * 50–90 m off would have (rooftops 1.5–2.6° tall, water towers ~1.2°), in
 * the scene's toon colours, only lightly hazed: so the view reads in three
 * planes, mid (this), far city, haze.
 *
 * It rides with the camera like the far layers, but nearer (200 m: behind
 * anything that stands on the planet, in front of the far skyline, so it
 * never cuts a prop), and it is drawn on the ink layer, where ink.ts gives
 * it a light, thin outline. Its feet fade toward the fog, as the ground's
 * last metres do (ground.ts), so ground and street meet in a soft band.
 *
 * Bearings as the far panorama (0 north, forward along the loop is south):
 * low brownstone roofs south, under Midtown; the cathedral south-east;
 * Morningside Park's canopy and Harlem's roofs with a spire east; Riverside
 * Church and Grant's Tomb north-west; low roofs and trees north, under the
 * bridge; Claremont's roofs with a spire, then Riverside Park's canopy, west.
 * On the Riverside promenade the west opens to the river and the Palisades,
 * and the east becomes Riverside Park's slope and Riverside Drive's wall
 * (`promenadeWeight`): those shapes sink below the horizon and rise again.
 */
export const STREET = {
  /** Metres from the eye. */
  distance: 200,
  /** How far every colour moves toward the fog: a little air, still clearly nearer than the city. */
  haze: 0.18,
  /**
   * The feet fade toward the fog up to `hazeTop` degrees, by `hazeBase` at the base line: at the
   * ground's limb (0.45° up) about as far as the ground's own last metres (ground.ts MELT), so they meet.
   */
  hazeTop: 1.3,
  hazeBase: 0.95,
  /** Degrees a hidden variant sinks: its tallest shape goes below the horizon. */
  sink: 6,
  /** Metres over which the variants trade places at each end of the Riverside zone. */
  blend: 26,
  /** Bearing windows (degrees) where the street stays low so the far landmarks show over it. */
  midtownWindow: { from: 148, to: 212, top: 2.3 },
  bridgeWindow: { from: 324, to: 362, top: 1.45 },
  /** Open over the river on the promenade. */
  riverWindow: { from: 216, to: 292 },
} as const;

/** The fog the street hazes toward, as Walk.tsx's scene fog. */
export const STREET_FOG = '#cfe6e2';

/** The scene's own palette (Walk.tsx), deepened a little: hazed, every tone stays darker than the nearest far layer. */
export const STREET_TONES = {
  canopy: '#557f6c',
  canopyLit: '#6e977c',
  brownstone: '#8a5e4c',
  brick: '#9a6656',
  limestone: '#9c8670',
  stone: '#8f8c84',
  timber: '#6e5b45',
  copper: '#6d9686',
} as const;
export type StreetTone = keyof typeof STREET_TONES;

/** Which shapes show where: always, away from the promenade, or only on it. */
export const STREET_GROUPS = ['always', 'inland', 'promenade'] as const;
export type StreetGroup = (typeof STREET_GROUPS)[number];

export type StreetLayer = {
  distance: number;
  positions: Float32Array;
  colors: Float32Array;
  /** Each vertex faces the eye, for the ink pass's normal target. */
  normals: Float32Array;
  /** Vertex ranges per group, in STREET_GROUPS order, contiguous. */
  ranges: { group: StreetGroup; start: number; count: number }[];
};

type Tones = Record<StreetTone, Rgb>;

/** Insets (metres) by shape kind, so overlapping shapes never z-fight; small enough that the ink sees one plane. */
const INSET = { row: 0, church: 0.25, tree: 0.5, treeAlt: 0.75, front: 1.0 } as const;

function blob(s: Sketch, b: number, cy: number, r: number) {
  const pts: number[] = [];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    pts.push(Math.cos(a) * r, cy + Math.sin(a) * r * 0.86);
  }
  s.poly(b, pts);
  s.rect(b, r * 1.8, -EXT, cy);
}

/** Tree masses from b0 to b1: overlapping rounded crowns topping out between lo and hi, two greens. */
function canopy(s: Sketch, t: Tones, b0: number, b1: number, lo: number, hi: number, seed: number, front = 0) {
  for (let b = b0, k = 0; b < b1; k++) {
    const r = 0.55 + 0.5 * hash01(k, seed);
    const top = lo + (hi - lo) * hash01(k, seed + 1);
    const lit = hash01(k, seed + 2) < 0.45;
    s.tone = lit ? t.canopyLit : t.canopy;
    s.inset = front + (k % 2 ? INSET.treeAlt : INSET.tree);
    blob(s, Math.min(b1, b + r * 0.7), top - r * 0.86, r);
    b += r * (0.9 + 0.5 * hash01(k, seed + 3));
  }
}

/** A water tower standing on a roof at `roof`, twice the far layer's: legs, barrel, conical cap. */
function streetWaterTower(s: Sketch, t: Tones, b: number, roof: number, u = 0) {
  s.tone = t.timber;
  s.rect(b, 0.06, roof, roof + 0.32, u - 0.24);
  s.rect(b, 0.06, roof, roof + 0.32, u + 0.24);
  s.rect(b, 0.62, roof + 0.32, roof + 0.92, u);
  s.poly(b, [u - 0.36, roof + 0.92, u + 0.36, roof + 0.92, u, roof + 1.2]);
}

const FACADES: StreetTone[] = ['brownstone', 'brick', 'limestone', 'brick'];

/**
 * A run of pre-war roofs from b0 to b1: brownstones and apartment houses
 * of hashed widths and heights in [lo, hi], each with a cornice, some
 * carrying a water tower (`towers` of them), chimneys or a stair bulkhead.
 */
function rows(s: Sketch, t: Tones, b0: number, b1: number, lo: number, hi: number, seed: number, towers: number, front = 0) {
  for (let b = b0, k = 0; b < b1; k++) {
    const e = Math.min(b1, b + 1.3 + 2.2 * hash01(k, seed));
    const h = lo + (hi - lo) * hash01(k, seed + 1);
    const face = t[FACADES[Math.floor(hash01(k, seed + 2) * FACADES.length)]];
    const w = e - b, mid = (b + e) / 2;
    s.inset = front + INSET.row;
    s.tone = face;
    s.band(b, e, h);
    // Cornice: a darker lip, a touch wider than the front.
    s.tone = [face[0] * 0.82, face[1] * 0.82, face[2] * 0.82];
    s.rect(mid, w + 0.08, h - 0.02, h + 0.07);
    const roof = h + 0.07, pick = hash01(k, seed + 3);
    if (w > 1.2 && pick < towers) streetWaterTower(s, t, mid + (hash01(k, seed + 4) - 0.5) * w * 0.5, roof);
    else if (pick < towers + 0.35) {
      s.tone = face;
      for (const u of [-0.32, 0.3]) s.rect(mid, 0.11, roof, roof + 0.3, u * w);
    } else if (w > 0.9) {
      s.tone = t.stone;
      s.rect(mid, 0.5, roof, roof + 0.26, (hash01(k, seed + 5) - 0.5) * w * 0.4);
    }
    b = e;
  }
}

/** A church tower and spire: body, belfry, needle, with pinnacles at the belfry's corners. */
function spire(s: Sketch, t: Tones, b: number, body: number, w: number) {
  s.inset = INSET.church;
  s.tone = t.stone;
  s.rect(b, w, -EXT, body);
  s.rect(b, w * 0.8, body, body + w * 1.1);
  const top = body + w * 1.1;
  for (const u of [-0.4, 0.4]) s.poly(b, [u * w - 0.05, top, u * w + 0.05, top, u * w, top + w * 0.6]);
  s.tone = t.copper;
  s.poly(b, [-w * 0.34, top, w * 0.34, top, 0, top + w * 3.6]);
}

/** Riverside Church: a long nave and its tall square Gothic tower, crowned with pinnacles. */
function riversideChurch(s: Sketch, t: Tones, b: number) {
  s.inset = INSET.church;
  s.tone = t.stone;
  s.band(b - 4.6, b - 0.5, 2.4);
  s.poly(b - 2.55, [-2.05, 2.4, 2.05, 2.4, 0, 2.95]);
  s.rect(b, 1.15, -EXT, 4.0);
  s.rect(b, 0.95, 4.0, 4.8);
  for (const u of [-0.41, -0.14, 0.14, 0.41]) s.poly(b, [u - 0.07, 4.8, u + 0.07, 4.8, u, 5.2]);
}

/** Grant's Tomb: a temple base, a colonnaded drum, a stepped conical roof. */
function grantsTomb(s: Sketch, t: Tones, b: number) {
  s.inset = INSET.church;
  s.tone = t.limestone;
  s.rect(b, 1.9, -EXT, 1.55);
  s.rect(b, 1.2, 1.55, 2.25);
  s.poly(b, [-0.7, 2.25, 0.7, 2.25, 0.38, 2.58, -0.38, 2.58]);
  s.poly(b, [-0.38, 2.58, 0.38, 2.58, 0, 2.9]);
}

/** The cathedral (St. John the Divine): a long, high nave under a steep roof, its west front's two square towers. */
function cathedral(s: Sketch, t: Tones, b0: number, b1: number) {
  s.inset = INSET.church;
  s.tone = t.stone;
  s.band(b0, b1 - 2.4, 2.6);
  const mid = (b0 + b1 - 2.4) / 2, half = (b1 - 2.4 - b0) / 2;
  s.poly(mid, [-half, 2.6, half, 2.6, half - 0.7, 3.3, -half + 0.7, 3.3]);
  for (const tb of [b1 - 2.1, b1 - 0.6]) {
    s.rect(tb, 1.0, -EXT, 3.9);
    for (const u of [-0.38, 0.38]) s.poly(tb, [u - 0.07, 3.9, u + 0.07, 3.9, u, 4.3]);
  }
  s.rect(b1 - 1.35, 0.6, -EXT, 3.3);
}

/** The street layer as flat triangles in the backdrop frame (x east, y up, z south), grouped by variant. */
export function buildStreet(tones: Tones, fog: Rgb): StreetLayer {
  const t = Object.fromEntries(
    Object.entries(tones).map(([k, c]) => [k, c.map((v, i) => v + (fog[i] - v) * STREET.haze) as unknown as Rgb]),
  ) as Tones;
  const sketch = () => new Sketch(STREET.distance, t.stone, fog, STREET.hazeTop, STREET.hazeBase);
  const always = sketch(), inland = sketch(), prom = sketch();
  const M = STREET.midtownWindow, B = STREET.bridgeWindow;

  // South: low brownstone roofs and a few street trees under Midtown; the cathedral south-east.
  rows(always, t, 140, M.to + 2, 1.3, 1.85, 41, 0);
  canopy(always, t, 157, 161, 1.6, 2.15, 43, INSET.front);
  canopy(always, t, 193, 196.5, 1.6, 2.2, 45, INSET.front);
  cathedral(always, t, 128, 142);
  // North-west and north: Riverside Church, Grant's Tomb, trees; low roofs under the bridge.
  canopy(always, t, 294, 324, 1.6, 2.4, 47);
  riversideChurch(always, t, 308);
  grantsTomb(always, t, 317.5);
  rows(always, t, B.from - 1, B.to, 0.95, 1.05, 49, 0);
  canopy(always, t, 338, 346, 1.1, 1.4, 51, INSET.front);
  rows(always, t, B.to - 360, 26, 1.5, 2.4, 53, 0.4);

  // Inland only. East: Morningside Park's canopy, then Harlem's roofs with a spire.
  canopy(inland, t, 24, 97, 2.0, 3.0, 61);
  rows(inland, t, 95, 129, 1.5, 2.4, 63, 0.4);
  spire(inland, t, 108, 2.7, 0.45);
  // West: Claremont's roofs and a spire, then Riverside Park's canopy down to the river.
  rows(inland, t, M.to + 1, 238, 1.5, 2.4, 65, 0.35);
  spire(inland, t, 226, 2.6, 0.42);
  canopy(inland, t, 236, 296, 1.7, 2.5, 67);

  // The promenade only: Riverside Park's slope east, then Riverside Drive's tall wall of apartment houses.
  canopy(prom, t, 24, 72, 1.9, 2.8, 71, INSET.front);
  rows(prom, t, 70, 129, 2.2, 3.0, 73, 0.45, INSET.front);

  const parts = [always, inland, prom];
  const n = parts.reduce((a, p) => a + p.pos.length, 0);
  const positions = new Float32Array(n), colors = new Float32Array(n), normals = new Float32Array(n);
  const ranges: StreetLayer['ranges'] = [];
  let o = 0;
  parts.forEach((p, g) => {
    positions.set(p.pos, o);
    colors.set(p.col, o);
    ranges.push({ group: STREET_GROUPS[g], start: o / 3, count: p.pos.length / 3 });
    o += p.pos.length;
  });
  for (let i = 0; i < n; i += 3) {
    const x = positions[i], z = positions[i + 2], l = Math.hypot(x, z) || 1;
    normals[i] = -x / l, normals[i + 1] = 0, normals[i + 2] = -z / l;
  }
  return { distance: STREET.distance, positions, colors, normals, ranges };
}

/** Writes each street vertex's height: its base height, less how far its group has sunk (metres). */
export function sinkStreet(base: Float32Array, out: Float32Array, ranges: StreetLayer['ranges'], sunk: Record<StreetGroup, number>): void {
  for (const r of ranges) {
    const d = sunk[r.group];
    for (let v = r.start, end = r.start + r.count; v < end; v++) out[v * 3 + 1] = base[v * 3 + 1] - d;
  }
}

// ── Sky life colours ─────────────────────────────────────────────────────

const BIRD = '#5e6d76';
const GULL = '#7b8a92';
const AIRCRAFT = '#8796a0';
const CONTRAIL = '#fbfcfa';

/** The plane's silhouette in its face-on frame: x forward, y up, metres. */
const PLANE_SHAPE = [
  // fuselage and nose
  -2.1, -0.16, 2.1, -0.16, 2.1, 0.16, -2.1, -0.16, 2.1, 0.16, -2.1, 0.16, 2.1, -0.16, 2.5, 0, 2.1, 0.16,
  // tail fin, tailplane
  -2.1, 0.16, -1.4, 0.16, -2.25, 1.0, -1.7, 0, -2.1, 0, -2.3, -0.35,
  // near wing (swept, below), far wing (foreshortened, above)
  0.5, -0.05, -0.3, -0.05, -0.9, -0.75, 0.4, 0.1, -0.2, 0.1, -0.6, 0.45,
];

// ── Three ────────────────────────────────────────────────────────────────

export function createHorizon(THREE: Three, opts: { small: boolean }) {
  const group = new THREE.Group();
  group.name = 'horizon';
  const rgb = (h: string): Rgb => {
    const c = new THREE.Color(h);
    return [c.r, c.g, c.b];
  };
  const geos: THREE_NS.BufferGeometry[] = [];
  const mats: THREE_NS.Material[] = [];

  // Skyline: one mesh per layer, each dropped to its own base line every frame.
  const skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  mats.push(skyMat);
  const tones = Object.fromEntries(Object.entries(LAYERS).map(([k, v]) => [k, rgb(v.tone)])) as Record<LayerName, Rgb>;
  const layers = buildSkyline(tones, rgb(HAZE)).map((l) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(l.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(l.colors, 3));
    geo.computeBoundingSphere();
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, skyMat);
    mesh.name = `horizon-${l.name}`;
    mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh, distance: l.distance };
  });

  // The street: one mesh, also on the ink layer (ink.ts outlines it lightly). Its two variants
  // trade places by sinking on the CPU, only while you walk into or out of Riverside, so the
  // ink pass (which overrides the material) always sees the same shapes as the colour pass.
  const streetTones = Object.fromEntries(Object.entries(STREET_TONES).map(([k, v]) => [k, rgb(v)])) as Record<StreetTone, Rgb>;
  const st = buildStreet(streetTones, rgb(STREET_FOG));
  const streetBase = st.positions.slice();
  const streetGeo = new THREE.BufferGeometry();
  const streetPos = new THREE.BufferAttribute(st.positions, 3).setUsage(THREE.DynamicDrawUsage);
  streetGeo.setAttribute('position', streetPos);
  streetGeo.setAttribute('color', new THREE.BufferAttribute(st.colors, 3));
  streetGeo.setAttribute('normal', new THREE.BufferAttribute(st.normals, 3));
  geos.push(streetGeo);
  const street = new THREE.Mesh(streetGeo, skyMat);
  street.name = 'horizon-street';
  street.frustumCulled = false;
  street.layers.enable(INK_LAYER);
  group.add(street);
  const sinkM = STREET.distance * Math.tan(STREET.sink * DEG);
  const sunk: Record<StreetGroup, number> = { always: 0, inland: 0, promenade: 0 };
  const dynStart = st.ranges[1].start, dynCount = st.positions.length / 3 - dynStart;
  const riverside = ZONES.find((z) => z.name === 'riverside')!;
  let shown = NaN;

  // Birds: flock and gulls share one dynamic mesh of face-on glyphs, alpha per vertex.
  const maxFlock = opts.small ? FLOCK.smallMax : FLOCK.max;
  const slots = maxFlock + GULLS.count;
  const birdPos = new Float32Array(slots * 18), birdCol = new Float32Array(slots * 24);
  const birdGeo = new THREE.BufferGeometry();
  const birdPosAttr = new THREE.BufferAttribute(birdPos, 3).setUsage(THREE.DynamicDrawUsage);
  const birdColAttr = new THREE.BufferAttribute(birdCol, 4).setUsage(THREE.DynamicDrawUsage);
  birdGeo.setAttribute('position', birdPosAttr);
  birdGeo.setAttribute('color', birdColAttr);
  const lifeMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const birds = new THREE.Mesh(birdGeo, lifeMat);
  birds.frustumCulled = false;
  birds.name = 'horizon-birds';
  group.add(birds);
  geos.push(birdGeo);
  mats.push(lifeMat);
  const birdRgb = rgb(BIRD), gullRgb = rgb(GULL);
  const paint = (slot: number, c: Rgb, a: number) => {
    for (let v = 0; v < 6; v++) {
      const o = (slot * 6 + v) * 4;
      birdCol[o] = c[0], birdCol[o + 1] = c[1], birdCol[o + 2] = c[2], birdCol[o + 3] = a;
    }
  };

  // The plane: a fixed silhouette placed face-on each frame, and its contrail ribbon.
  const planeGeo = new THREE.BufferGeometry();
  const planeVerts = new Float32Array((PLANE_SHAPE.length / 2) * 3);
  const k = PLANE.size / 4.6;
  for (let i = 0; i < PLANE_SHAPE.length / 2; i++) (planeVerts[i * 3] = PLANE_SHAPE[i * 2] * k), (planeVerts[i * 3 + 1] = PLANE_SHAPE[i * 2 + 1] * k);
  planeGeo.setAttribute('position', new THREE.BufferAttribute(planeVerts, 3));
  const planeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(AIRCRAFT), transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const plane = new THREE.Mesh(planeGeo, planeMat);
  plane.matrixAutoUpdate = false;
  plane.frustumCulled = false;
  plane.visible = false;
  plane.name = 'horizon-plane';
  group.add(plane);
  geos.push(planeGeo);
  mats.push(planeMat);

  const segs = opts.small ? 14 : 24;
  const trailPos = new Float32Array((segs + 1) * 6), trailCol = new Float32Array((segs + 1) * 8);
  const trailGeo = new THREE.BufferGeometry();
  const trailPosAttr = new THREE.BufferAttribute(trailPos, 3).setUsage(THREE.DynamicDrawUsage);
  const trailColAttr = new THREE.BufferAttribute(trailCol, 4).setUsage(THREE.DynamicDrawUsage);
  trailGeo.setAttribute('position', trailPosAttr);
  trailGeo.setAttribute('color', trailColAttr);
  const idx: number[] = [];
  for (let s = 0; s < segs; s++) idx.push(2 * s, 2 * s + 1, 2 * s + 2, 2 * s + 1, 2 * s + 3, 2 * s + 2);
  trailGeo.setIndex(idx);
  const trailMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const trail = new THREE.Mesh(trailGeo, trailMat);
  trail.frustumCulled = false;
  trail.visible = false;
  trail.name = 'horizon-contrail';
  trail.renderOrder = -1; // behind the plane
  group.add(trail);
  geos.push(trailGeo);
  mats.push(trailMat);
  const contrailRgb = rgb(CONTRAIL);

  // ── Per-frame scratch: nothing below allocates ─────────────────────────
  const upC = new THREE.Vector3(), east = new THREE.Vector3(), south = new THREE.Vector3();
  const look = new THREE.Vector3(), local = new THREE.Vector3(), basis = new THREE.Matrix4();
  const bp = new THREE.Vector3(), bh = new THREE.Vector3();
  const pp = new THREE.Vector3(), pf = new THREE.Vector3(), pu = new THREE.Vector3(), pn = new THREE.Vector3();
  const occ = occurrenceState();
  const track = trackState();
  // A crossing aims at where the camera looked when it began; one first seen half-way (the page
  // opened mid-crossing) is skipped rather than popping in.
  const flock = { cycle: NaN, aim: 0, skip: false };
  const gulls = Array.from({ length: GULLS.count }, () => ({ cycle: NaN, skip: false }));
  const flight = { cycle: NaN, skip: false };
  const begin = (st: { cycle: number; skip: boolean }) => {
    if (st.cycle === occ.cycle) return false;
    st.cycle = occ.cycle;
    st.skip = occ.u > 0.05;
    return true;
  };

  return {
    group,
    update(time: number, _dt: number, camera: THREE_NS.PerspectiveCamera, up: THREE_NS.Vector3) {
      // Frame: the horizon is a circle round the camera's own radial (it sits metres behind the lion,
      // whose `up` would tilt the horizon by a few degrees), so use that, falling back to `up`.
      const len = camera.position.length();
      if (len > 1e-6) upC.copy(camera.position).divideScalar(len);
      else upC.copy(up).normalize();
      horizonFrame(upC, east, south);
      basis.makeBasis(east, upC, south);
      group.quaternion.setFromRotationMatrix(basis);
      group.position.copy(camera.position);
      const dip = horizonDip(R, Math.max(0.05, len - R));
      for (let i = 0; i < layers.length; i++) layers[i].mesh.position.y = -baseDrop(layers[i].distance, dip);
      street.position.y = -baseDrop(STREET.distance, dip);
      const prom = promenadeWeight(loopPosition(camera.position, R), riverside.from, riverside.to, LOOP, STREET.blend);
      if (!(Math.abs(prom - shown) < 1e-4)) {
        shown = prom;
        sunk.inland = prom * sinkM;
        sunk.promenade = (1 - prom) * sinkM;
        sinkStreet(streetBase, st.positions, st.ranges, sunk);
        streetPos.clearUpdateRanges();
        streetPos.addUpdateRange(dynStart * 3, dynCount * 3);
        streetPos.needsUpdate = true;
      }

      camera.getWorldDirection(look);
      local.set(look.dot(east), look.dot(upC), look.dot(south));
      const aim = bearingOf(local);

      // Flock.
      let slot = 0;
      occurrence(time, FLOCK.schedule, occ);
      if (occ.active) {
        if (begin(flock)) flock.aim = aim;
        if (!flock.skip) {
          const n = flockSize(occ.cycle, maxFlock), a = 0.9 * fade(occ.u, 0.12);
          for (let i = 0; i < n; i++, slot++) {
            flockBird(i, occ.cycle, time, occ.u, flock.aim, bp, bh);
            const beat = wingBeat(time, FLOCK.flapHz * (0.9 + 0.2 * hash01(i, 13)), Math.PI * 2 * hash01(i, 14), 0.6);
            birdGlyph(bp, FLOCK.span, beat, birdPos, slot * 18);
            paint(slot, birdRgb, a);
          }
        }
      }
      // Gulls, over the river side.
      for (let g = 0; g < GULLS.count; g++) {
        occurrence(time, GULLS.schedules[g], occ);
        if (!occ.active) continue;
        begin(gulls[g]);
        if (gulls[g].skip) continue;
        gullAt(g, occ.cycle, occ.u, bp, bh);
        birdGlyph(bp, GULLS.span, wingBeat(time, GULLS.flapHz, 2.1 * g + 0.7, 1), birdPos, slot * 18);
        paint(slot, gullRgb, 0.85 * fade(occ.u, 0.15));
        slot++;
      }
      for (; slot < slots; slot++) {
        birdPos.fill(0, slot * 18, slot * 18 + 18);
        paint(slot, birdRgb, 0);
      }
      birdPosAttr.needsUpdate = true;
      birdColAttr.needsUpdate = true;

      // The plane and its contrail.
      occurrence(time, PLANE.schedule, occ);
      let flying = false;
      if (occ.active) {
        if (begin(flight)) planeTrack(occ.cycle, aim, track);
        flying = !flight.skip;
      }
      plane.visible = trail.visible = flying;
      if (flying) {
        planePoint(track, occ.u, pp);
        planeBasis(pp, track.dir, pf, pu, pn);
        plane.matrix.makeBasis(pf, pu, pn).setPosition(pp);
        plane.matrixWorldNeedsUpdate = true;
        const fa = fade(occ.u, 0.06);
        planeMat.opacity = 0.9 * fa;
        writeContrail(track, occ.u, segs, contrailRgb, fa, trailPos, trailCol);
        trailPosAttr.needsUpdate = true;
        trailColAttr.needsUpdate = true;
      }
    },
    dispose() {
      group.removeFromParent();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
