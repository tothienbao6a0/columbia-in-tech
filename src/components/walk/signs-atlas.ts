/**
 * The sign atlas for "Morning on Morningside", pure: which pictures the one
 * signage texture holds, where each sits in it, and the hand-drawn strokes
 * (wobbly lines, illegible script) the Canvas painter in signs.ts follows.
 * No DOM and no three.js here, so all of it is testable.
 *
 * Every word drawn is a real public fact about the place: the street names
 * at the crossings, the 116 St–Columbia University station on the 1 line,
 * Wien Hall's 411 W 116th. Everything else (shop signs, ghost signs,
 * flyers) is illegible "fake script" or plain shapes. No other building
 * gets a house number: numeral-like marks read as digits ("221"), and an
 * address we don't know is an invented one.
 *
 * Props carry SignSpots (where a picture is pasted on them, in the prop's
 * own frame), so a sign is placed by the same data that builds its board.
 */
import type { Prop } from './kit';

/** The real street names on the blades, as the city signs them. */
export const STREETS = ['W 116 St', 'Broadway', 'Claremont Av', 'Riverside Dr', 'Morningside Dr', 'Amsterdam Av'] as const;
export type Street = (typeof STREETS)[number];

/** Shop-sign and flyer variants (all illegible). */
export const SHOP_VARIANTS = 6;
export const FLYER_VARIANTS = 6;

/** Pixel size of every picture in the atlas (w, h). Aspect ratios follow the boards they cover. */
export const CELL_SIZES = {
  banner: [128, 256], // the Columbia lamp-post banner, 0.46 × 0.92 m
  subway: [512, 144], // the 116 St–Columbia University station sign, 1.0 × 0.28 m
  'blade:W 116 St': [256, 60],
  'blade:Broadway': [256, 60],
  'blade:Claremont Av': [256, 60],
  'blade:Riverside Dr': [256, 60],
  'blade:Morningside Dr': [256, 60],
  'blade:Amsterdam Av': [256, 60],
  'ghost:panel': [512, 236], // a faded painted sign on a party wall, 13 × 6 m
  'ghost:wall': [384, 144], // the same on a shop's end wall, 7 × 2.6 m
  'shop:0': [512, 52],
  'shop:1': [512, 52],
  'shop:2': [512, 52],
  'shop:3': [512, 52],
  'shop:4': [512, 52],
  'shop:5': [512, 52],
  'flyer:0': [72, 96],
  'flyer:1': [72, 96],
  'flyer:2': [72, 96],
  'flyer:3': [72, 96],
  'flyer:4': [72, 96],
  'flyer:5': [72, 96],
  'number:411': [128, 44], // Wien Hall, 411 W 116th St
  'cab:side': [256, 40], // yellow-cab livery with the checker band
  'cab:top': [64, 64],
} as const satisfies Record<string, readonly [number, number]>;

export type CellName = keyof typeof CELL_SIZES;
export const CELL_NAMES = Object.keys(CELL_SIZES) as CellName[];

export const bladeCell = (street: Street) => `blade:${street}` as CellName;
export const shopCell = (i: number) => `shop:${((i % SHOP_VARIANTS) + SHOP_VARIANTS) % SHOP_VARIANTS}` as CellName;
export const flyerCell = (i: number) => `flyer:${((i % FLYER_VARIANTS) + FLYER_VARIANTS) % FLYER_VARIANTS}` as CellName;

/**
 * Which way a sign faces in its prop's frame. Its picture's left-to-right
 * runs along up × normal (so it reads correctly from the side it faces);
 * a '+y' sign lies flat, reading along +x with its top toward −z.
 */
export type Facing = '+x' | '-x' | '+z' | '-z' | '+y';

/** A picture pasted on a prop: its centre (prop frame, metres, already standing proud of the face), size, facing. */
export type SignSpot = { cell: CellName; at: [number, number, number]; size: [number, number]; facing: Facing };

/** A prop that carries its own signs: the boards are its parts, the pictures on them its spots. */
export type SignedProp = Prop & { signs?: SignSpot[] };

/** How far a picture stands proud of the face it is pasted on, metres. */
export const PROUD = 0.012;

/** The picture's right (u) and up (v) directions, and its normal, in the prop frame. */
export function facingAxes(f: Facing): { u: [number, number, number]; v: [number, number, number]; n: [number, number, number] } {
  switch (f) {
    case '+z':
      return { u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] };
    case '-z':
      return { u: [-1, 0, 0], v: [0, 1, 0], n: [0, 0, -1] };
    case '+x':
      return { u: [0, 0, -1], v: [0, 1, 0], n: [1, 0, 0] };
    case '-x':
      return { u: [0, 0, 1], v: [0, 1, 0], n: [-1, 0, 0] };
    case '+y':
      return { u: [1, 0, 0], v: [0, 0, -1], n: [0, 1, 0] };
  }
}

/* ── Packing ─────────────────────────────────────────────────────── */

export const ATLAS_SIZE = 1024;
/** Pixels between cells: each cell's paint bleeds into half of it, so mipmaps don't mix neighbours. */
export const ATLAS_PAD = 8;

export type Rect = { x: number; y: number; w: number; h: number };

/**
 * Shelf-pack the cells into a size × size square, tallest first, `pad`
 * pixels apart and from the edges: each cell goes on the first shelf with
 * room left, else opens a new one. Deterministic; throws if they don't fit.
 */
export function packAtlas(sizes: Readonly<Record<string, readonly [number, number]>> = CELL_SIZES, size = ATLAS_SIZE, pad = ATLAS_PAD): Record<string, Rect> {
  const names = Object.keys(sizes).sort((a, b) => sizes[b]![1] - sizes[a]![1] || sizes[b]![0] - sizes[a]![0] || (a < b ? -1 : 1));
  const out: Record<string, Rect> = {};
  const shelves: { y: number; h: number; x: number }[] = [];
  let top = pad;
  for (const name of names) {
    const [w, h] = sizes[name]!;
    if (w + 2 * pad > size) throw new Error(`atlas: ${name} is wider than the atlas`);
    let shelf = shelves.find((s) => s.h >= h && s.x + w + pad <= size);
    if (!shelf) {
      if (top + h + pad > size) throw new Error(`atlas: out of room at ${name}`);
      shelf = { y: top, h, x: pad };
      shelves.push(shelf);
      top += h + pad;
    }
    out[name] = { x: shelf.x, y: shelf.y, w, h };
    shelf.x += w + pad;
  }
  return out;
}

/**
 * A cell's texture coordinates, inset half a pixel. The canvas texture is
 * flipped (three's default flipY), so pixel row 0 is v = 1.
 */
export function cellUv(r: Rect, size = ATLAS_SIZE, inset = 0.5): { u0: number; u1: number; v0: number; v1: number } {
  return { u0: (r.x + inset) / size, u1: (r.x + r.w - inset) / size, v0: 1 - (r.y + r.h - inset) / size, v1: 1 - (r.y + inset) / size };
}

/* ── Hand-drawn strokes ──────────────────────────────────────────── */

export type Pt = [number, number];

/** Deterministic random (mulberry32). */
export function rand(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A line drawn by hand: the polyline resampled every `step` px and nudged
 * sideways by smooth noise of at most `amp` px. Endpoints stay put within amp.
 */
export function wobble(points: readonly Pt[], amp: number, rnd: () => number, step = 6): Pt[] {
  if (points.length < 2) return points.map((p) => [p[0], p[1]] as Pt);
  const out: Pt[] = [];
  // Two slow sine waves with random phases: a hand's drift, not jitter.
  const f1 = 0.035 + rnd() * 0.03, f2 = 0.09 + rnd() * 0.05, p1 = rnd() * 6.283, p2 = rnd() * 6.283;
  let travelled = 0;
  const noise = (d: number) => amp * (0.65 * Math.sin(d * f1 + p1) + 0.35 * Math.sin(d * f2 + p2));
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i]!, [bx, by] = points[i + 1]!;
    const L = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.ceil(L / step));
    const nx = L ? -(by - ay) / L : 0, ny = L ? (bx - ax) / L : 0;
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      const t = k / n, d = travelled + L * t, w = noise(d);
      out.push([ax + (bx - ax) * t + nx * w, ay + (by - ay) * t + ny * w]);
    }
    travelled += L;
  }
  return out;
}

/** A rounded rectangle as a closed polyline (first point repeated), corners of radius r. */
export function roundRect(x: number, y: number, w: number, h: number, r: number): Pt[] {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  const pts: Pt[] = [];
  const arc = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= 4; i++) {
      const a = a0 + (i * Math.PI) / 8;
      pts.push([cx + k * Math.cos(a), cy + k * Math.sin(a)]);
    }
  };
  arc(x + w - k, y + k, -Math.PI / 2);
  arc(x + w - k, y + h - k, 0);
  arc(x + k, y + h - k, Math.PI / 2);
  arc(x + k, y + k, Math.PI);
  pts.push([pts[0]![0], pts[0]![1]]);
  return pts;
}

/** Bounding box of polylines: [minX, minY, maxX, maxY]. */
export function boundsOf(lines: readonly (readonly Pt[])[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of lines)
    for (const [x, y] of l) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  return [x0, y0, x1, y1];
}

/** Scale and centre polylines to fit inside a box, keeping their aspect. */
export function fitInto(lines: readonly (readonly Pt[])[], box: Rect): Pt[][] {
  const [x0, y0, x1, y1] = boundsOf(lines);
  const k = Math.min(box.w / Math.max(x1 - x0, 1e-6), box.h / Math.max(y1 - y0, 1e-6));
  const ox = box.x + (box.w - (x1 - x0) * k) / 2, oy = box.y + (box.h - (y1 - y0) * k) / 2;
  return lines.map((l) => l.map(([x, y]) => [ox + (x - x0) * k, oy + (y - y0) * k] as Pt));
}

/**
 * Illegible joined-up script: `words` words of loops, humps and tall
 * loops on one baseline, slanted like a sign painter's hand, with the odd
 * dot and crossbar. Unit space first (x-height 1, y down), then fitted into
 * `box`. Reads as lettering from the street; spells nothing.
 */
export function scriptStrokes(seed: number, box: Rect, words = 2, slant = 0.28): Pt[][] {
  const rnd = rand(seed * 7919 + 13);
  const lines: Pt[][] = [];
  let x = 0;
  for (let wi = 0; wi < words; wi++) {
    const stroke: Pt[] = [];
    const letters = 3 + Math.floor(rnd() * 4);
    // A capital-ish swash to open the word: a tall loop.
    for (let li = 0; li < letters; li++) {
      const kind = li === 0 ? 3 : Math.floor(rnd() * 4);
      const w = kind === 1 ? 1.1 : kind === 3 ? 0.8 : 0.75;
      const h = kind === 2 ? 2.1 : kind === 3 ? 2.5 : 1;
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        let px: number, py: number;
        if (kind === 1) {
          // A hump: n or m.
          px = x + w * t;
          py = -h * Math.abs(Math.sin(Math.PI * t * 2)) * (t < 0.5 ? 1 : 0.85);
        } else {
          // A loop: e (short) or l (tall); the swash is a tall loop too.
          px = x + w * t - 0.32 * Math.sin(2 * Math.PI * t);
          py = (-h * (1 - Math.cos(2 * Math.PI * t))) / 2;
        }
        stroke.push([px - py * slant, py]);
      }
      if (kind === 0 && rnd() < 0.35) lines.push([[x + 0.35 + 1.5 * slant, -1.6], [x + 0.42 + 1.5 * slant, -1.5]]); // a dot
      if (kind === 2 && rnd() < 0.4) lines.push([[x - 0.15 + 1.4 * slant, -1.4], [x + 0.75 + 1.4 * slant, -1.45]]); // a crossbar
      x += w;
    }
    // A tail flick to end the word.
    stroke.push([x + 0.3, -0.4]);
    lines.push(stroke);
    x += 0.9 + rnd() * 0.4;
  }
  return fitInto(lines, box);
}
