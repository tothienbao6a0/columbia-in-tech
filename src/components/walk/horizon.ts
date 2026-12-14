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
  occurrence,
  occurrenceState,
  planeBasis,
  planePoint,
  planeTrack,
  trackState,
  wingBeat,
  writeContrail,
} from './horizon-motion';
import { R } from './world';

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
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  constructor(
    private readonly d: number,
    private readonly tone: Rgb,
    private readonly haze: Rgb,
  ) {}

  private m(deg: number) {
    return this.d * deg * DEG;
  }

  /** A vertex at bearing b, u degrees to its right (on the flat face there), y degrees up. */
  private v(b: number, u: number, y: number) {
    const r = b * DEG, s = Math.sin(r), c = Math.cos(r), uu = this.m(u);
    this.pos.push(s * this.d + c * uu, this.m(y), -c * this.d + s * uu);
    const h = HAZE_BASE * (1 - Math.min(1, Math.max(0, y / HAZE_TOP)));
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
    for (const cut of [0, HAZE_TOP, y1]) {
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
    this.quadOnCircle(b0, b1, 0, 0, t0, t1);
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
