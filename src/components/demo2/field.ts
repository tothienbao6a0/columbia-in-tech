/**
 * Demo 2's arithmetic: a distance field from a drawn shape, and where the
 * camera stands for each of the page's pictures. No DOM.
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

/** The corners of a closed outline drawn with absolute M, Q and Z, each curve cut into `cuts` straight pieces. */
export function outline(path: string, cuts = 16): [number, number][] {
  const n = path.match(/[MQZ]|-?[\d.]+/g)!, out: [number, number][] = [];
  let x = 0, y = 0;
  for (let i = 0; i < n.length; ) {
    if (n[i] === 'M') {
      out.push([(x = +n[i + 1]!), (y = +n[i + 2]!)]);
      i += 3;
    } else if (n[i] === 'Q' || n[i] === 'Z') i++;
    else {
      const [a, b, c, d] = [+n[i]!, +n[i + 1]!, +n[i + 2]!, +n[i + 3]!];
      for (let k = 1; k <= cuts; k++) {
        const t = k / cuts, s = 1 - t;
        out.push([s * s * x + 2 * s * t * a + t * t * c, s * s * y + 2 * s * t * b + t * t * d]);
      }
      [x, y] = [c, d];
      i += 4;
    }
  }
  return out;
}

/**
 * Within `band` pixels of the outline, the distance to the outline itself:
 * pixels only know the edge to a fraction of a pixel, and that shows as facets
 * when the camera is close. The sign stays the pixels' own, except beside the edge.
 */
export function sharpen(f: Float32Array, w: number, h: number, line: readonly (readonly [number, number])[], band = 5): Float32Array {
  const near = new Float32Array(w * h).fill(Infinity), side = new Float32Array(w * h);
  let area = 0;
  line.forEach(([ax, ay], i) => {
    const [bx, by] = line[(i + 1) % line.length]!, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    area += ax * by - bx * ay;
    if (!l2) return;
    for (let y = Math.max(0, Math.floor(Math.min(ay, by) - band)); y < Math.min(h, Math.max(ay, by) + band); y++)
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - band)); x < Math.min(w, Math.max(ax, bx) + band); x++) {
        const px = x + 0.5 - ax, py = y + 0.5 - ay, t = Math.min(1, Math.max(0, (px * dx + py * dy) / l2));
        const d = Math.hypot(px - dx * t, py - dy * t);
        if (d >= near[y * w + x]!) continue;
        near[y * w + x] = d;
        side[y * w + x] = dx * py - dy * px;
      }
  });
  return f.map((v, i) => (near[i]! > band ? v : near[i]! * (near[i]! > 1.5 ? Math.sign(v) : side[i]! * area > 0 ? -1 : 1)));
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

/** The lens: how many screen heights away the screen stands. */
export const FOCUS = 0.95;
/** Pixels per mark height at rest: it fits the screen with air around it. */
export const restScale = (w: number, h: number) => Math.min(h * 0.6, (w * 0.72 * MARK.height) / MARK.width);

/** Where the mark rests on the screen: its centre from the middle, in screen widths and heights, and its size against restScale. */
export type Framing = { x: number; y: number; size: number };
export const CENTRED: Framing = { x: 0, y: 0, size: 1 };
/** What the last shot has to leave room for, in CSS pixels: the words, the header, the footer and the page's edge. */
export type Room = { w: number; h: number; words: { width: number; height: number }; bar: number; foot: number; edge: number; most?: number };

/**
 * The first and last shots: the mark takes the space the words leave. Beside them if it
 * can be nearly as large there as above them, else above. Measured, since a
 * guess from the screen's shape alone once ran the words into the mark.
 */
export function closing({ w, h, words, bar, foot, edge, most = 0.56 }: Room): Framing & { stack: boolean } {
  const aspect = MARK.width / MARK.height;
  const gap = Math.max(32, Math.min(w, h) * 0.06);
  const tall = h - bar - foot;
  const left = edge + words.width + gap;
  const beside = Math.min(tall * 0.8, h * most, (w - edge - left) / aspect);
  const free = tall - words.height - gap * 2;
  const above = Math.min(free, h * most, (w * 0.62) / aspect);
  const stack = above > beside * 1.1;
  // A window too small for the mark still has a camera: a scale of zero divides by itself.
  const scale = Math.max(1, stack ? above : beside);
  const cx = stack ? w / 2 : (left + w - edge) / 2;
  const cy = bar + (stack ? gap / 2 + free / 2 : tall / 2);
  return { x: cx / w - 0.5, y: cy / h - 0.5, size: scale / restScale(w, h), stack };
}

/** A camera: where it stands, and how far its picture is slid across the lens (per unit of depth). It always looks straight ahead. */
export type Shot = { x: number; y: number; z: number; shift: [number, number]; focus: number };

/** In front of the wall, with the mark where `frame` puts it. */
export function outside(w: number, h: number, frame: Framing = CENTRED): Shot {
  return { x: 0, y: 0, z: -(FOCUS * h) / (restScale(w, h) * frame.size), shift: [(frame.x * w) / (FOCUS * h), frame.y / FOCUS], focus: FOCUS };
}
