/**
 * Demo 2's arithmetic: a distance field from a drawn shape, and the camera's
 * way in through the mark's bar. No DOM.
 */
import { BAR, MARK } from '@/components/Logo';

/** Exact squared distance to the nearest zero, in place, along one line (Felzenszwalb & Huttenlocher). */
function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = 0;
    do {
      const r = v[k]!;
      s = (f[q]! - f[r]! + q * q - r * r) / (q - r) / 2;
    } while (s <= z[k]! && --k > -1);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  for (let q = 0, j = 0; q < n; q++) {
    while (z[j + 1]! < q) j++;
    const r = v[j]!;
    d[q] = (q - r) * (q - r) + f[r]!;
  }
}

function edt(grid: Float64Array, w: number, h: number) {
  const n = Math.max(w, h);
  const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x]!;
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y]!;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x]!;
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) grid[y * w + x] = d[x]!;
  }
}

/** Signed distance in pixels from antialiased coverage (0–1): negative inside, zero on the edge. */
export function signedDistance(cover: ArrayLike<number>, w: number, h: number): Float32Array {
  const FAR = 1e12;
  const out = new Float64Array(w * h), inn = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = cover[i]!;
    // A half-covered pixel's centre is on the edge; its coverage says how far off.
    out[i] = a >= 1 ? 0 : a <= 0 ? FAR : Math.max(0, 0.5 - a) ** 2;
    inn[i] = a <= 0 ? 0 : a >= 1 ? FAR : Math.max(0, a - 0.5) ** 2;
  }
  edt(out, w, h);
  edt(inn, w, h);
  return Float32Array.from(out, (v, i) => Math.sqrt(v) - Math.sqrt(inn[i]!));
}

/** One 5×5 box pass: takes out the sub-pixel stair-steps an antialiased source leaves, and nothing larger. */
export function soften(f: Float32Array, w: number, h: number): Float32Array {
  const pass = (src: Float32Array, dx: number, dy: number) =>
    src.map((_, i) => {
      const x = i % w, y = (i - x) / w;
      let sum = 0;
      for (let k = -2; k <= 2; k++) {
        const u = Math.min(w - 1, Math.max(0, x + k * dx)), v = Math.min(h - 1, Math.max(0, y + k * dy));
        sum += src[v * w + u]!;
      }
      return sum / 5;
    });
  return pass(pass(f, 1, 0), 0, 1);
}

/* The wall is measured in mark heights, y down, origin at the mark's centre. */
const toWall = (x: number, y: number) => [(x - MARK.width / 2) / MARK.height, (y - MARK.height / 2) / MARK.height] as const;
const [bx, by] = toWall(BAR.x + BAR.width / 2, BAR.y + BAR.height / 2);
/** The bar as a rounded box: centre, half size, radius. */
export const DOOR = { x: bx, y: by, hw: BAR.width / 2 / MARK.height, hh: BAR.height / 2 / MARK.height, r: BAR.rx / MARK.height };

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Pixels per mark height at rest: it fits the screen with air around it. */
export const restScale = (w: number, h: number) => Math.min(h * 0.6, (w * 0.72 * MARK.height) / MARK.width);

/** Where the mark rests on the screen: its centre from the middle, in screen widths and heights, and its size against restScale. */
export type Framing = { x: number; y: number; size: number };
export const CENTRED: Framing = { x: 0, y: 0, size: 1 };
/** What the last shot has to leave room for, in CSS pixels: the words, the header, the footer and the page's edge. */
export type Room = { w: number; h: number; words: { width: number; height: number }; bar: number; foot: number; edge: number };

/**
 * The last shot: the mark takes the space the words leave. Beside them if it
 * can be nearly as large there as above them, else above. Measured, since a
 * guess from the screen's shape alone once ran the words into the mark.
 */
export function closing({ w, h, words, bar, foot, edge }: Room): Framing & { stack: boolean } {
  const aspect = MARK.width / MARK.height;
  const gap = Math.max(32, Math.min(w, h) * 0.06);
  const tall = h - bar - foot;
  const left = edge + words.width + gap;
  const beside = Math.min(tall * 0.8, h * 0.56, (w - edge - left) / aspect);
  const free = tall - words.height - gap * 2;
  const above = Math.min(free, h * 0.56, (w * 0.62) / aspect);
  const stack = above > beside * 1.25;
  // A window too small for the mark still has a camera: a scale of zero divides by itself.
  const scale = Math.max(1, stack ? above : beside);
  const cx = stack ? w / 2 : (left + w - edge) / 2;
  const cy = bar + (stack ? gap / 2 + free / 2 : tall / 2);
  return { x: cx / w - 0.5, y: cy / h - 0.5, size: scale / restScale(w, h), stack };
}

/**
 * The camera at progress t (0 at rest, 1 through the door): where on the wall
 * the middle of the screen looks, and pixels per mark height. The scale grows
 * by a constant ratio, which is what steady travel looks like.
 */
export function approach(t: number, w: number, h: number, frame: Framing = CENTRED): { x: number; y: number; scale: number } {
  const from = restScale(w, h) * frame.size;
  // Through: the bar covers the screen with room to spare on both axes.
  const to = 1.5 * Math.max(h / (2 * (DOOR.hh - DOOR.r * 0.3)), w / (2 * (DOOR.hw - DOOR.r)));
  const e = t * t * (3 - 2 * t);
  const scale = from * (to / from) ** e;
  // Keep the door moving to the centre in screen space, not on the wall, so it never swings out of frame.
  const k = 1 - (from / scale) * (1 - e);
  return { x: DOOR.x * k - (frame.x * w * (1 - e)) / scale, y: DOOR.y * k - (frame.y * h * (1 - e)) / scale, scale };
}

/**
 * The last stretch, by how far through it the page is (0–1): back out through
 * the door, then the words. The first third of the way is all light, with
 * nothing in it to see move, so it is over in a tenth of the scroll.
 */
export const leave = (p: number) => ({
  back: 0.36 * smooth(0, 0.1, p) + 0.64 * Math.min(1, Math.max(0, (p - 0.06) / 0.76)),
  words: smooth(0.66, 0.9, p),
});

/** How lit word i of n is when a passage is read to p (0–1): a soft edge about four words wide moves along the line. */
export const wordInk = (p: number, i: number, n: number) => 0.2 + 0.8 * smooth(0, 1, (p * (n + 4) - i) / 4);

/** How strongly a name shows, by its distance from the middle of the screen in screen heights: gone before it reaches the header. */
export const nameInk = (d: number) => 0.3 * (1 - smooth(0.16, 0.4, Math.abs(d)));
