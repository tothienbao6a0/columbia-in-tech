/**
 * Signs for "Morning on Morningside": the hand-made lettering and pictures
 * that make the street tell its story (after Abeto's "Messenger"). One
 * 1024² canvas atlas, painted at runtime in Canvas 2D with wobbly ink
 * lines, and one merged mesh of quads pasted on the world's own boards:
 * Columbia banners on the lamp posts, the 116 St–Columbia University plate
 * on the subway stairs, street blades at the crossings, fake-script shop
 * signs, ghost signs on blank walls, flyers, Wien Hall's number, a cab's livery.
 * One draw call, toon-lit with the parts' ramp, near-faded like them.
 *
 * Where a sign goes is data: props that own their boards carry SignSpots
 * (props/broadway.ts, props/street.ts, props/details.ts); the blades on the
 * street furniture and the flyers on the sidewalk shed are found from those
 * props' parts. Everything up to the canvas is pure and tested
 * (signs.test.ts); the canvas only exists inside createSigns, so importing
 * this module is safe on the server.
 */
import type * as THREE_NS from 'three';
import { withNearFade } from './fade';
import type { Part, Prop } from './kit';
import { placedProps } from './layout';
import {
  ATLAS_PAD,
  ATLAS_SIZE,
  CELL_NAMES,
  CELL_SIZES,
  PROUD,
  bladeCell,
  cellUv,
  facingAxes,
  flyerCell,
  packAtlas,
  rand,
  roundRect,
  scriptStrokes,
  wobble,
  type CellName,
  type Facing,
  type Pt,
  type Rect,
  type SignSpot,
  type SignedProp,
  type Street,
} from './signs-atlas';
import { K, LOOP, R, type Placement, type Vec3 } from './world';

type Three = typeof THREE_NS;

/** A prop's frame as layout.ts resolves it (render.ts PropFrame). */
export type SignFrame = { origin: Vec3; x: Vec3; y: Vec3; z: Vec3; bent?: boolean; scale?: number };

/* ── Which street is which ───────────────────────────────────────── */

/** The avenues crossing 116th, by raw plan s (layout.ts RAW units) of their crosswalks. */
export const CROSSINGS: readonly { s: number; street: Street }[] = [
  { s: 85, street: 'Broadway' },
  { s: 136, street: 'Claremont Av' },
  { s: 187, street: 'Riverside Dr' },
  { s: 386, street: 'Morningside Dr' },
  { s: 439, street: 'Amsterdam Av' },
];

/** The avenue whose crossing is nearest a (stretched, real) s along the loop. */
export function avenueAt(s: number): Street {
  const raw = s / K, loop = LOOP / K;
  let best = CROSSINGS[0]!, d = Infinity;
  for (const c of CROSSINGS) {
    const dd = Math.abs(((((raw - c.s) % loop) + loop * 1.5) % loop) - loop / 2);
    if (dd < d) (d = dd), (best = c);
  }
  return best.street;
}

/* ── Spots found on other props' parts ───────────────────────────── */

const unrotated = (p: Part) => !p.rot || p.rot.every((r) => r === 0);

/** Stand-off for a blade's picture: just over the painted letters the prop already carries. */
const BLADE_OFF = 0.008;

/**
 * Street-name blades: the green leafDeep plates on a street sign or under a
 * traffic light's arm, a picture on each face. A blade parallel to the road
 * (thin in z) names 116th; one across it names the avenue at the crossing.
 */
export function bladeSpots(prop: Prop, avenue: Street, mastArm = false): SignSpot[] {
  const out: SignSpot[] = [];
  for (const p of prop.parts) {
    if (p.shape !== 'box' || p.tone !== 'leafDeep' || !unrotated(p)) continue;
    const [sx, sy, sz] = p.size;
    if (sy < 0.15 || sy > 0.5) continue;
    const thinZ = sz <= 0.04 && sx >= 0.8, thinX = sx <= 0.04 && sz >= 0.8;
    if (!thinZ && !thinX) continue;
    const name: Street = mastArm || thinZ ? 'W 116 St' : avenue;
    const y = p.at[1] + sy / 2;
    if (thinZ) {
      for (const s of [1, -1]) out.push({ cell: bladeCell(name), at: [p.at[0], y, p.at[2] + s * (sz / 2 + BLADE_OFF)], size: [sx - 0.02, sy - 0.02], facing: s > 0 ? '+z' : '-z' });
    } else {
      for (const s of [1, -1]) out.push({ cell: bladeCell(name), at: [p.at[0] + s * (sx / 2 + BLADE_OFF), y, p.at[2]], size: [sz - 0.02, sy - 0.02], facing: s > 0 ? '+x' : '-x' });
    }
  }
  return out;
}

/**
 * Flyers on a sidewalk shed's plywood parapet (the panels facing the road,
 * metre-high leafDeep boards): a pair on every other panel, pasted a little
 * crooked in height, never two the same side by side.
 */
export function shedFlyerSpots(prop: Prop, seed = 1): SignSpot[] {
  const panels = prop.parts
    .filter((p) => p.shape === 'box' && p.tone === 'leafDeep' && unrotated(p) && Math.abs(p.size[1] - 1.05) < 0.01 && p.size[2] <= 0.04 && p.size[0] > 1 && p.at[2] < 0)
    .sort((a, b) => a.at[0] - b.at[0]);
  const rnd = rand(seed * 613 + 1);
  const out: SignSpot[] = [];
  for (const [i, p] of panels.entries()) {
    if (i % 2 === 0) continue;
    for (const [k, dx] of [[0, -0.4], [1, 0.35]] as const) {
      const y = p.at[1] + 0.5 + (rnd() - 0.5) * 0.12;
      out.push({ cell: flyerCell(i * 2 + k + seed), at: [p.at[0] + dx, y, p.at[2] - p.size[2] / 2 - PROUD], size: [0.42, 0.56], facing: '-z' });
    }
  }
  return out;
}

/** Every sign on one placed prop: those it carries, and those found on its parts. */
export function spotsFor(pl: Placement, prop: Prop): SignSpot[] {
  const own = (prop as SignedProp).signs ?? [];
  switch (pl.prop) {
    case 'streetSign':
      return [...own, ...bladeSpots(prop, avenueAt(pl.s))];
    case 'trafficLight':
      return [...own, ...bladeSpots(prop, avenueAt(pl.s), true)];
    case 'sidewalkShed':
      return [...own, ...shedFlyerSpots(prop, pl.seed ?? 1)];
    default:
      return own;
  }
}

/**
 * The part a sign is pasted on: an unrotated box whose face (along the
 * sign's normal) lies between `near` and `far` metres behind the sign and
 * holds the whole picture. Null if the sign hangs in the air.
 */
export function backing(prop: Prop, spot: SignSpot, near = 0.001, far = 0.06): Part | null {
  const { u, v, n } = facingAxes(spot.facing);
  const ax = (d: readonly number[]) => d.findIndex((c) => c !== 0);
  const iu = ax(u), iv = ax(v), inn = ax(n), sign = n[inn]!;
  for (const p of prop.parts) {
    if (p.shape !== 'box' || !unrotated(p)) continue;
    const lo = [p.at[0] - p.size[0] / 2, p.at[1], p.at[2] - p.size[2] / 2];
    const hi = [p.at[0] + p.size[0] / 2, p.at[1] + p.size[1], p.at[2] + p.size[2] / 2];
    const face = sign > 0 ? hi[inn]! : lo[inn]!;
    const d = (spot.at[inn]! - face) * sign;
    if (d < near || d > far) continue;
    const halfU = spot.size[0] / 2, halfV = spot.size[1] / 2, e = 0.011;
    if (spot.at[iu]! - halfU < lo[iu]! - e || spot.at[iu]! + halfU > hi[iu]! + e) continue;
    if (spot.at[iv]! - halfV < lo[iv]! - e || spot.at[iv]! + halfV > hi[iv]! + e) continue;
    return p;
  }
  return null;
}

/* ── Placing the quads ───────────────────────────────────────────── */

/** A sign's quad on the planet: corners bottom-left, bottom-right, top-right, top-left (counter-clockwise seen from the front). */
export type SignQuad = { cell: CellName; corners: [Vec3, Vec3, Vec3, Vec3]; normal: Vec3 };

/** A point of a rigid prop's frame in planet space (render.ts framePoint, for rigid frames). */
function framePoint(f: SignFrame, p: readonly number[]): Vec3 {
  const k = f.scale ?? 1;
  return [0, 1, 2].map((i) => f.origin[i]! + (f.x[i]! * p[0]! + f.y[i]! * p[1]! + f.z[i]! * p[2]!) * k) as Vec3;
}

/**
 * The frame a sign stands in. Rigid props: the prop's own. Bent strips: the frame a part standing
 * where the sign is gets there (render.ts partMatrix): its base pushed onto the sphere, stood up along
 * the local up, x kept along the strip. Origin at the planet's surface under the sign's (x, z).
 */
export function signFrame(frame: SignFrame, spot: SignSpot): SignFrame {
  if (!frame.bent) return frame;
  const flat = [0, 1, 2].map((i) => frame.origin[i]! + frame.x[i]! * spot.at[0] + frame.z[i]! * spot.at[2]) as Vec3;
  const l = Math.hypot(...flat) || 1;
  const y = flat.map((c) => c / l) as Vec3;
  const d = frame.x[0] * y[0] + frame.x[1] * y[1] + frame.x[2] * y[2];
  const xr = frame.x.map((c, i) => c - y[i]! * d) as Vec3;
  const xl = Math.hypot(...xr) || 1;
  const x = xr.map((c) => c / xl) as Vec3;
  const z: Vec3 = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  return { origin: y.map((c) => c * R) as Vec3, x, y, z };
}

/** A sign spot stood on its prop's frame. */
export function quadFor(frame: SignFrame, spot: SignSpot): SignQuad {
  const { u, v, n } = facingAxes(spot.facing);
  const [w, h] = spot.size;
  const f = signFrame(frame, spot);
  // On a bent strip the sign's own frame sits under it: offsets are from the sign's (x, z).
  const ox = frame.bent ? spot.at[0] : 0, oz = frame.bent ? spot.at[2] : 0;
  const at = (a: number, b: number) =>
    framePoint(f, [0, 1, 2].map((i) => spot.at[i]! - (i === 0 ? ox : i === 2 ? oz : 0) + u[i]! * a * w * 0.5 + v[i]! * b * h * 0.5));
  const normal = [0, 1, 2].map((i) => f.x[i]! * n[0] + f.y[i]! * n[1] + f.z[i]! * n[2]) as Vec3;
  return { cell: spot.cell, corners: [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], normal };
}

/** Every sign in the world, as quads (on bent strips too: College Walk's banners). */
export function signQuads(placed: readonly { pl: Placement; prop: Prop; frame: SignFrame }[] = placedProps()): SignQuad[] {
  const out: SignQuad[] = [];
  for (const { pl, prop, frame } of placed) {
    for (const spot of spotsFor(pl, prop)) out.push(quadFor(frame, spot));
  }
  return out;
}

/** The merged mesh's buffers: four vertices and two triangles per quad, uv into the atlas. */
export function signGeometry(quads: readonly SignQuad[], rects: Readonly<Record<string, Rect>> = packAtlas(), size = ATLAS_SIZE) {
  const position = new Float32Array(quads.length * 12);
  const normal = new Float32Array(quads.length * 12);
  const uv = new Float32Array(quads.length * 8);
  const index = new Uint32Array(quads.length * 6);
  quads.forEach((q, i) => {
    const r = rects[q.cell];
    if (!r) throw new Error(`signs: no atlas cell ${q.cell}`);
    const { u0, u1, v0, v1 } = cellUv(r, size);
    q.corners.forEach((c, k) => {
      position.set(c, i * 12 + k * 3);
      normal.set(q.normal, i * 12 + k * 3);
    });
    uv.set([u0, v0, u1, v0, u1, v1, u0, v1], i * 8);
    const b = i * 4;
    index.set([b, b + 1, b + 2, b, b + 2, b + 3], i * 6);
  });
  return { position, normal, uv, index };
}

/* ── Painting the atlas (browser only) ───────────────────────────── */

/** The sign painter's colours. Brick and cream mirror Walk.tsx's tones. */
export const SIGN_PALETTE = {
  ink: '#2a3236',
  cream: '#f1e9d6',
  paper: '#f4ecd9',
  columbia: '#8fc0e0',
  columbiaDeep: '#5d93ba',
  red: '#c9604f',
  blade: '#3e6a58',
  gold: '#dcb458',
  cab: '#e0b143',
  brown: '#7a5a44',
  ghostPaint: '#e4d8c0',
  ghostRed: '#b07563',
  ghostBlue: '#7c8f99',
} as const;

type Ctx = CanvasRenderingContext2D;
type Palette = typeof SIGN_PALETTE;

const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';

function path(ctx: Ctx, pts: readonly Pt[]) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}

/** A hand-drawn line: wobbled, round-capped. */
function hand(ctx: Ctx, pts: readonly Pt[], width: number, color: string, rnd: () => number, amp = 1.1) {
  path(ctx, wobble(pts, amp, rnd, 5));
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Fill a cell's rect and the half-pad around it, so mipmaps of its edge never take a neighbour's colour. */
function bleed(ctx: Ctx, r: Rect, color: string) {
  const b = ATLAS_PAD / 2;
  ctx.fillStyle = color;
  ctx.fillRect(r.x - b, r.y - b, r.w + 2 * b, r.h + 2 * b);
}

/** A wobbly ink frame just inside the cell. */
function frame(ctx: Ctx, r: Rect, rnd: () => number, width = 2.5, inset = 2.5, radius = 4, color: string = SIGN_PALETTE.ink) {
  hand(ctx, roundRect(r.x + inset, r.y + inset, r.w - 2 * inset, r.h - 2 * inset, radius), width, color, rnd, 0.8);
}

/** Lettering painted by hand: each glyph nudged and tilted a hair, the line squeezed to fit maxW. */
function letters(ctx: Ctx, text: string, cx: number, baseline: number, size: number, maxW: number, color: string, rnd: () => number, weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const widths = [...text].map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0);
  const k = Math.min(1, maxW / Math.max(total, 1));
  let x = cx - (total * k) / 2;
  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  [...text].forEach((ch, i) => {
    ctx.save();
    ctx.translate(x + (widths[i]! * k) / 2, baseline + (rnd() - 0.5) * size * 0.05);
    ctx.rotate((rnd() - 0.5) * 0.06);
    ctx.scale(k, 1);
    ctx.fillText(ch, -widths[i]! / 2, 0);
    ctx.restore();
    x += widths[i]! * k;
  });
}

/** Strokes (script) in one colour. */
function strokes(ctx: Ctx, lines: readonly (readonly Pt[])[], width: number, color: string, rnd: () => number) {
  for (const l of lines) hand(ctx, l, width, color, rnd, 0.5);
}

/** The Columbia crown: a band, three points with balls, filled cream and drawn in ink. */
function crown(ctx: Ctx, cx: number, cy: number, w: number, h: number, p: Palette, rnd: () => number) {
  const x0 = cx - w / 2, x1 = cx + w / 2, yb = cy + h / 2, yBand = cy + h * 0.18, yt = cy - h / 2;
  const outline: Pt[] = [
    [x0, yb], [x1, yb], [x1, yBand], [x1 + w * 0.04, yt + h * 0.2], [cx + w * 0.22, yBand - h * 0.12],
    [cx, yt + h * 0.02], [cx - w * 0.22, yBand - h * 0.12], [x0 - w * 0.04, yt + h * 0.2], [x0, yBand], [x0, yb],
  ];
  path(ctx, wobble(outline, 0.8, rnd, 4));
  ctx.fillStyle = p.cream;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = p.ink;
  ctx.lineJoin = 'round';
  ctx.stroke();
  hand(ctx, [[x0, yBand], [x1, yBand]], 2, p.ink, rnd, 0.5);
  for (const [bx, by] of [[x0 - w * 0.04, yt + h * 0.2], [cx, yt + h * 0.02], [x1 + w * 0.04, yt + h * 0.2]] as const) {
    ctx.beginPath();
    ctx.arc(bx, by - 4, 5, 0, Math.PI * 2);
    ctx.fillStyle = p.cream;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // Jewels on the band.
  for (const f of [-0.28, 0, 0.28]) {
    ctx.beginPath();
    ctx.arc(cx + f * w, (yBand + yb) / 2, 3, 0, Math.PI * 2);
    ctx.fillStyle = p.columbiaDeep;
    ctx.fill();
  }
}

function paintBanner(ctx: Ctx, r: Rect, p: Palette, rnd: () => number) {
  bleed(ctx, r, p.columbia);
  ctx.fillStyle = p.cream;
  ctx.fillRect(r.x, r.y + r.h * 0.84, r.w, r.h * 0.05);
  ctx.fillRect(r.x, r.y + r.h * 0.06, r.w, r.h * 0.025);
  crown(ctx, r.x + r.w / 2, r.y + r.h * 0.4, r.w * 0.58, r.h * 0.2, p, rnd);
  // A thin rule under the crown, where a banner would carry a name; left bare.
  hand(ctx, [[r.x + r.w * 0.25, r.y + r.h * 0.6], [r.x + r.w * 0.75, r.y + r.h * 0.6]], 2.4, p.cream, rnd, 0.6);
  frame(ctx, r, rnd, 3, 2.5, 3);
}

function paintSubway(ctx: Ctx, r: Rect, p: Palette, rnd: () => number) {
  bleed(ctx, r, p.cream);
  const cy = r.y + r.h / 2, R = r.h * 0.32, bx = r.x + r.h * 0.5;
  ctx.beginPath();
  ctx.arc(bx, cy, R, 0, Math.PI * 2);
  ctx.fillStyle = p.red;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = p.ink;
  ctx.stroke();
  letters(ctx, '1', bx, cy + R * 0.42, R * 1.25, R * 1.2, p.cream, rnd);
  const tx = r.x + r.h, tw = r.w - r.h - r.h * 0.25;
  letters(ctx, '116 St', tx + tw / 2, r.y + r.h * 0.56, r.h * 0.42, tw, p.ink, rnd);
  letters(ctx, 'Columbia University', tx + tw / 2, r.y + r.h * 0.84, r.h * 0.2, tw, p.ink, rnd, 600);
  frame(ctx, r, rnd, 3, 3, 6);
}

function paintBlade(ctx: Ctx, r: Rect, street: string, p: Palette, rnd: () => number) {
  bleed(ctx, r, p.blade);
  hand(ctx, roundRect(r.x + 5, r.y + 5, r.w - 10, r.h - 10, 4), 2, p.cream, rnd, 0.6);
  letters(ctx, street, r.x + r.w / 2, r.y + r.h * 0.7, r.h * 0.52, r.w - 30, p.cream, rnd);
  frame(ctx, r, rnd, 2, 1.5, 3);
}

/** A ghost sign: a sun-bleached painted panel with illegible lettering, flaked off where the wall shows through. */
function paintGhost(ctx: Ctx, r: Rect, seed: number, p: Palette, rnd: () => number) {
  ctx.clearRect(r.x - ATLAS_PAD / 2, r.y - ATLAS_PAD / 2, r.w + ATLAS_PAD, r.h + ATLAS_PAD);
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  const ix = r.w * 0.04, iy = r.h * 0.06;
  path(ctx, wobble(roundRect(r.x + ix, r.y + iy, r.w - 2 * ix, r.h - 2 * iy, 6), 2.2, rnd, 8));
  ctx.fillStyle = p.ghostPaint;
  ctx.fill();
  hand(ctx, roundRect(r.x + ix * 2, r.y + iy * 2, r.w - 4 * ix, r.h - 4 * iy, 4), r.h * 0.025, p.ghostRed, rnd, 1.5);
  const inner = { x: r.x + ix * 3, y: r.y + iy * 3, w: r.w - 6 * ix, h: r.h - 6 * iy };
  strokes(ctx, scriptStrokes(seed, { x: inner.x, y: inner.y, w: inner.w, h: inner.h * 0.55 }, 2), r.h * 0.07, p.ghostRed, rnd);
  strokes(ctx, scriptStrokes(seed + 1, { x: inner.x + inner.w * 0.15, y: inner.y + inner.h * 0.66, w: inner.w * 0.7, h: inner.h * 0.3 }, 3, 0.1), r.h * 0.035, p.ghostBlue, rnd);
  // Paint flaked off by a century of weather: punch holes through to the wall.
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  for (let i = 0; i < (r.w * r.h) / 700; i++) {
    const x = r.x + rnd() * r.w, y = r.y + rnd() * r.h, s = 1 + rnd() * rnd() * 5;
    ctx.beginPath();
    ctx.ellipse(x, y, s * (1 + rnd()), s, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
}

const SHOP_COLOURS = (p: Palette): [string, string][] => [
  [p.cream, p.ink],
  [p.blade, p.cream],
  [p.columbia, p.ink],
  [p.red, p.cream],
  [p.ink, p.gold],
  [p.brown, p.cream],
];

/** A shop's painted board: two illegible script words between little ornaments. */
function paintShop(ctx: Ctx, r: Rect, k: number, p: Palette, rnd: () => number) {
  const [bg, fg] = SHOP_COLOURS(p)[k]!;
  bleed(ctx, r, bg);
  hand(ctx, roundRect(r.x + 5, r.y + 5, r.w - 10, r.h - 10, 3), 1.6, fg, rnd, 0.5);
  strokes(ctx, scriptStrokes(100 + k * 17, { x: r.x + 44, y: r.y + 10, w: r.w - 88, h: r.h - 20 }, 1 + (k % 2) + 1), r.h * 0.085, fg, rnd);
  for (const x of [r.x + 22, r.x + r.w - 22]) {
    const cy = r.y + r.h / 2;
    path(ctx, [[x - 7, cy], [x, cy - 7], [x + 7, cy], [x, cy + 7], [x - 7, cy]]);
    ctx.fillStyle = fg;
    ctx.fill();
  }
  frame(ctx, r, rnd, 2, 1.5, 2);
}

const FLYER_PAPER = ['#f4ecd9', '#dcebf2', '#f3d9cf', '#f1e9d6', '#e3edd6', '#f6e5bd'];

/** A flyer: coloured paper, a bold shape, wavy rules standing in for text, tear-off tabs at the foot. No words. */
function paintFlyer(ctx: Ctx, r: Rect, k: number, p: Palette, rnd: () => number) {
  bleed(ctx, r, FLYER_PAPER[k]!);
  const accent = [p.red, p.columbiaDeep, p.blade, p.ink, p.red, p.columbiaDeep][k]!;
  const cx = r.x + r.w / 2;
  ctx.fillStyle = accent;
  if (k % 3 === 0) {
    ctx.beginPath();
    ctx.arc(cx, r.y + r.h * 0.3, r.w * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else if (k % 3 === 1) {
    path(ctx, [[cx, r.y + 8], [cx + r.w * 0.28, r.y + r.h * 0.48], [cx - r.w * 0.28, r.y + r.h * 0.48]]);
    ctx.fill();
  } else {
    ctx.fillRect(r.x + 8, r.y + 8, r.w - 16, r.h * 0.18);
    ctx.fillRect(r.x + 8, r.y + r.h * 0.32, (r.w - 16) * 0.6, r.h * 0.08);
  }
  for (let i = 0; i < 3; i++) {
    const y = r.y + r.h * (0.56 + i * 0.08), x0 = r.x + 9, x1 = r.x + r.w - 9 - rnd() * 14;
    const wave: Pt[] = [];
    for (let x = x0; x <= x1; x += 4) wave.push([x, y + Math.sin(x * 0.7 + i) * 1.2]);
    hand(ctx, wave, 1.6, p.ink, rnd, 0.3);
  }
  for (let x = r.x + 6; x < r.x + r.w - 4; x += 10) hand(ctx, [[x, r.y + r.h * 0.84], [x, r.y + r.h - 3]], 1, p.ink, rnd, 0.2);
  frame(ctx, r, rnd, 1.6, 1.2, 1);
}

/** An enamel house-number plate: only for a number that is real (see signs-atlas.ts). */
function paintNumber(ctx: Ctx, r: Rect, number: string, p: Palette, rnd: () => number) {
  bleed(ctx, r, p.cream);
  letters(ctx, number, r.x + r.w / 2, r.y + r.h * 0.78, r.h * 0.72, r.w - 24, p.ink, rnd);
  frame(ctx, r, rnd, 2.4, 2, 5);
}

/** The cab's livery: yellow, with a checker band along the side. */
function paintCab(ctx: Ctx, r: Rect, side: boolean, p: Palette, rnd: () => number) {
  bleed(ctx, r, p.cab);
  if (!side) return;
  const sq = r.h * 0.16, y0 = r.y + r.h * 0.5 - sq;
  for (let i = 0; i * sq < r.w; i++)
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? p.ink : p.cream;
      ctx.fillRect(r.x + i * sq, y0 + j * sq, sq, sq);
    }
  hand(ctx, [[r.x, r.y + 2], [r.x + r.w, r.y + 2]], 2, p.ink, rnd, 0.3);
}

/** Paint every cell of the atlas onto a size × size 2D context. */
export function paintAtlas(ctx: Ctx, rects: Readonly<Record<string, Rect>>, p: Palette = SIGN_PALETTE) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (const [i, name] of CELL_NAMES.entries()) {
    const r = rects[name]!;
    const rnd = rand(1000 + i * 31);
    const [kind, arg = ''] = name.split(':') as [string, string?];
    switch (kind) {
      case 'banner':
        paintBanner(ctx, r, p, rnd);
        break;
      case 'subway':
        paintSubway(ctx, r, p, rnd);
        break;
      case 'blade':
        paintBlade(ctx, r, arg, p, rnd);
        break;
      case 'ghost':
        paintGhost(ctx, r, arg === 'panel' ? 7 : 11, p, rnd);
        break;
      case 'shop':
        paintShop(ctx, r, Number(arg), p, rnd);
        break;
      case 'flyer':
        paintFlyer(ctx, r, Number(arg), p, rnd);
        break;
      case 'number':
        paintNumber(ctx, r, arg, p, rnd);
        break;
      case 'cab':
        paintCab(ctx, r, arg === 'side', p, rnd);
        break;
    }
  }
}

/* ── The mesh ────────────────────────────────────────────────────── */

export type SignsOptions = {
  /** Texture anisotropy (renderer.capabilities.getMaxAnisotropy()); signs are mostly seen at an angle. */
  anisotropy?: number;
  /** Override painter colours. */
  palette?: Partial<Palette>;
};

/**
 * Paint the atlas and build the signs: one merged, toon-lit mesh, near-faded
 * like the parts, alpha-cut so ghost signs show the wall through their
 * flaking. Receives shadows; casts none (the boards beneath already do).
 */
export function createSigns(THREE: Three, ramp: THREE_NS.Texture, opts: SignsOptions = {}) {
  const rects = packAtlas(CELL_SIZES);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('signs: no 2D canvas');
  paintAtlas(ctx, rects, { ...SIGN_PALETTE, ...opts.palette });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = opts.anisotropy ?? 4;
  texture.needsUpdate = true;

  const quads = signQuads();
  const g = signGeometry(quads, rects);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(g.position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(g.normal, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
  geometry.setIndex(new THREE.BufferAttribute(g.index, 1));
  geometry.computeBoundingSphere();

  const material = new THREE.MeshToonMaterial({
    map: texture,
    gradientMap: ramp,
    alphaTest: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = withNearFade(shader.fragmentShader);
  };
  material.customProgramCacheKey = () => 'morningside-signs';

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'signs';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  const group = new THREE.Group();
  group.add(mesh);
  return {
    group,
    /** How many signs were placed (one quad each). */
    count: quads.length,
    dispose: () => {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}

export type { Facing, SignSpot };
