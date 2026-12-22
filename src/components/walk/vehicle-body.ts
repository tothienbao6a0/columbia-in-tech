/**
 * The arithmetic of a vehicle's body: rounded outlines stacked into shells,
 * wheel arches cut out of them, and everything drawn on their skin (glass,
 * lamps, shut lines, bumpers). Points in, triangles out; no three.js.
 *
 * Metres, in the parked car's frame: the nose at +x, y up, the car's right
 * side at +z. A shell is described for its right half and mirrored.
 *
 * A place on a shell is a column and a height. A column runs round the
 * outline as `a`: 0 at the middle of the nose, 1–2 the front corner, 2–3 the
 * side, 3–4 the rear corner, 5 the middle of the tail. It can also be named
 * by `x` along the side or by `z` across an end.
 */
export type P3 = [number, number, number];
/** Linear rgb, then what it is: 1 takes the car's own paint, 0 keeps this colour, −1 is this colour as glass. */
export type Coat = readonly [number, number, number, number];
export type MeshData = { position: number[]; normal: number[]; coat: number[]; triangles: number };

/** Creases sharper than this stay hard. Under the ink pass's own threshold (~41°, ink.ts normalEdge), so an edge is either smooth or inked. */
export const CREASE = (38 * Math.PI) / 180;

/** Straight lines between [at, value] knots, flat past the ends. */
export type Knots = readonly (readonly [number, number])[];
export function knots(k: Knots, t: number): number {
  if (t <= k[0]![0]) return k[0]![1];
  for (let i = 1; i < k.length; i++) {
    const [b, vb] = k[i]!, [a, va] = k[i - 1]!;
    if (t <= b) return b === a ? vb : va + ((vb - va) * (t - a)) / (b - a);
  }
  return k[k.length - 1]![1];
}

/* ── Outlines ────────────────────────────────────────────────────── */

/** The outline at one height: nose and tail x, half-width, and each corner's reach along x and across z. */
export type Ring = { f: number; r: number; h: number; fc: readonly [number, number]; rc: readonly [number, number] };
export type Col = { a: number } | { x: number } | { z: number; end: 1 | -1 };

/** Where a column stands on an outline, as `a`. */
export function toA(g: Ring, c: Col): number {
  if ('a' in c) return c.a;
  const quarter = Math.PI / 2, unit = (v: number) => Math.min(1, Math.max(0, v));
  if ('x' in c) {
    const from = g.f - g.fc[0], to = g.r + g.rc[0];
    if (c.x > from) return 1 + Math.acos(unit((c.x - from) / g.fc[0])) / quarter;
    if (c.x < to) return 3 + Math.asin(unit((to - c.x) / g.rc[0])) / quarter;
    return 2 + (from - c.x) / (from - to);
  }
  const cz = c.end > 0 ? g.fc[1] : g.rc[1], flat = g.h - cz;
  const a = c.z <= flat ? c.z / flat : 1 + Math.asin(unit((c.z - flat) / cz)) / quarter;
  return c.end > 0 ? a : 5 - a;
}

/** The outline's point at `a`, and its normal in plan: x, z, nx, nz. */
export function ringAt(g: Ring, a: number): [number, number, number, number] {
  const corner = (t: number, x: number, reach: readonly [number, number], s: 1 | -1): [number, number, number, number] => {
    const th = (t * Math.PI) / 2, c = Math.cos(th), n = Math.sin(th);
    const nx = (s * c) / reach[0], nz = n / reach[1], l = Math.hypot(nx, nz);
    return [x + s * (c - 1) * reach[0], g.h - reach[1] + reach[1] * n, nx / l, nz / l];
  };
  if (a <= 1) return [g.f, Math.max(0, a) * (g.h - g.fc[1]), 1, 0];
  if (a <= 2) return corner(a - 1, g.f, g.fc, 1);
  if (a <= 3) return [g.f - g.fc[0] + (a - 2) * (g.r + g.rc[0] - g.f + g.fc[0]), g.h, 0, 1];
  if (a <= 4) return corner(4 - a, g.r, g.rc, -1);
  return [g.r, Math.max(0, 5 - a) * (g.h - g.rc[1]), -1, 0];
}

/** A skin things can be drawn on: its outline at each height, and the heights and columns where its mesh bends. */
export type Skin = { ring: (y: number) => Ring; rows: readonly number[]; bends: readonly number[] };

/** A place on a skin, standing `off` metres proud of it. */
export function onSkin(k: Skin, c: Col, y: number, off = 0): P3 {
  const g = k.ring(y), [x, z, nx, nz] = ringAt(g, toA(g, c));
  return [x + nx * off, y, z + nz * off];
}

/** Values from lo to hi with every one of `at` that falls strictly between. */
export function between(lo: number, hi: number, at: readonly number[]): number[] {
  const e = 1e-4;
  return [lo, ...at.filter((v) => v > lo + e && v < hi - e).sort((p, q) => p - q), hi];
}

/* ── The mesh ────────────────────────────────────────────────────── */

const SIDES = [1, -1] as const;
/** Which sides of the car something is on: 1 its right (the kerb), −1 its left. */
export type Sides = readonly (1 | -1)[];

export function createMesh() {
  const position: number[] = [], coat: number[] = [], group: number[] = [];
  let g = 0;
  /** A triangle, counter-clockwise from outside; `s` = −1 mirrors it to the left side. */
  function tri(a: P3, b: P3, c: P3, k: Coat, s: 1 | -1 = 1) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    if (Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!) < 1e-7) return; // pinched to nothing
    for (const p of s > 0 ? [a, b, c] : [a, c, b]) position.push(p[0], p[1], p[2] * s);
    coat.push(...k, ...k, ...k);
    group.push(g);
  }
  function quad(a: P3, b: P3, c: P3, d: P3, k: Coat, s: 1 | -1 = 1) {
    tri(a, b, c, k, s);
    tri(a, c, d, k, s);
  }
  /** What is drawn after this shades apart from what came before. */
  const next = () => void g++;

  /** A grid of points, columns running nose to tail and rows upward, as a skin facing out. */
  function sheet(at: readonly (readonly P3[])[], k: Coat, s: 1 | -1) {
    for (let i = 0; i + 1 < at.length; i++) for (let j = 0; j + 1 < at[i]!.length; j++) quad(at[i + 1]![j]!, at[i]![j]!, at[i]![j + 1]!, at[i + 1]![j + 1]!, k, s);
  }

  /** The columns from the first of `cols` to the last, with the skin's own bends between them; heights follow. */
  function spread(skin: Skin, cols: readonly Col[], lo: readonly number[], hi: readonly number[]) {
    const out: { c: Col; lo: number; hi: number }[] = [];
    cols.forEach((c, i) => {
      out.push({ c, lo: lo[i]!, hi: hi[i]! });
      const to = cols[i + 1];
      if (!to) return;
      const g0 = skin.ring((lo[i]! + hi[i]!) / 2), a0 = toA(g0, c), a1 = toA(g0, to);
      for (const a of between(a0, a1, skin.bends).slice(1, -1)) {
        const t = (a - a0) / (a1 - a0);
        out.push({ c: { a }, lo: lo[i]! + (lo[i + 1]! - lo[i]!) * t, hi: hi[i]! + (hi[i + 1]! - hi[i]!) * t });
      }
    });
    return out;
  }

  /**
   * Something drawn on a skin, `off` proud of it: glass, a lamp, a shut line. `cols` run nose to tail; `lo` and `hi`
   * are its heights at each. With `edge`, it is a solid band that far off the skin (a bumper, a sill), its rims closed.
   */
  function patch(skin: Skin, cols: readonly Col[], lo: number | readonly number[], hi: number | readonly number[], k: Coat, o: { off?: number; edge?: boolean; sides?: Sides } = {}) {
    const each = (v: number | readonly number[]) => (typeof v === 'number' ? cols.map(() => v) : v);
    const list = spread(skin, cols, each(lo), each(hi));
    const lowest = Math.min(...list.map((c) => c.lo)), highest = Math.max(...list.map((c) => c.hi));
    const steps = between(0, 1, skin.rows.map((y) => (y - lowest) / (highest - lowest)));
    const off = o.off ?? 0.008;
    const at = list.map((c) => steps.map((t) => onSkin(skin, c.c, c.lo + (c.hi - c.lo) * t, off)));
    next();
    for (const s of o.sides ?? SIDES) {
      sheet(at, k, s);
      if (!o.edge) continue;
      const back = list.map((c) => steps.map((t) => onSkin(skin, c.c, c.lo + (c.hi - c.lo) * t, -0.02)));
      const n = steps.length - 1, m = list.length - 1;
      for (let i = 0; i < m; i++) {
        quad(at[i + 1]![n]!, at[i]![n]!, back[i]![n]!, back[i + 1]![n]!, k, s);
        quad(at[i]![0]!, at[i + 1]![0]!, back[i + 1]![0]!, back[i]![0]!, k, s);
      }
      for (let j = 0; j < n; j++) {
        quad(at[0]![j]!, back[0]![j]!, back[0]![j + 1]!, at[0]![j + 1]!, k, s);
        quad(back[m]![j]!, at[m]![j]!, at[m]![j + 1]!, back[m]![j + 1]!, k, s);
      }
    }
  }

  /** A round lamp on the nose (end 1) or tail (−1), `r` across its half. */
  function round(skin: Skin, z: number, y: number, r: number, end: 1 | -1, k: Coat, off: number, n = 12) {
    next();
    const at = (i: number): P3 => {
      const t = (i / n) * Math.PI * 2, yy = y + r * Math.sin(t);
      return [onSkin(skin, { z, end }, y)[0] + end * off, yy, z + end * -r * Math.cos(t)];
    };
    const mid: P3 = [onSkin(skin, { z, end }, y)[0] + end * off, y, z];
    for (const s of SIDES) for (let i = 0; i < n; i++) tri(mid, at(i), at(i + 1), k, s);
  }

  /** A box from corner to corner; `sides` mirrors it. */
  function cuboid(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, k: Coat, sides: Sides = [1]) {
    next();
    const p = (x: number, y: number, z: number): P3 => [x, y, z];
    for (const s of sides) {
      quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), k, s);
      quad(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), k, s);
      quad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), k, s);
      quad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), k, s);
      quad(p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0), k, s);
      quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), k, s);
    }
  }

  /** A square bar from p to q, `w` thick. */
  function bar(p: P3, q: P3, w: number, k: Coat) {
    next();
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d), u = d.map((v) => v / l);
    const ref = Math.abs(u[1]!) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const cross = (m: number[], n: number[]) => [m[1]! * n[2]! - m[2]! * n[1]!, m[2]! * n[0]! - m[0]! * n[2]!, m[0]! * n[1]! - m[1]! * n[0]!];
    const e = cross(u, ref), el = Math.hypot(...e), v = e.map((c) => c / el), t = cross(u, v);
    const at = (end: P3, i: number): P3 => {
      const c = i === 0 || i === 3 ? -w / 2 : w / 2, n = i < 2 ? -w / 2 : w / 2;
      return [0, 1, 2].map((m) => end[m]! + v[m]! * c + t[m]! * n) as P3;
    };
    for (let i = 0; i < 4; i++) quad(at(p, i), at(p, (i + 1) % 4), at(q, (i + 1) % 4), at(q, i), k);
    quad(at(p, 3), at(p, 2), at(p, 1), at(p, 0), k);
    quad(at(q, 0), at(q, 1), at(q, 2), at(q, 3), k);
  }

  /** A ring standing in the plane across `axis` (x or z), `r` to the middle of its tube: a bicycle's tyre. */
  function hoop(c: P3, r: number, tube: number, axis: 'x' | 'z', k: Coat, n = 14) {
    next();
    const at = (i: number, j: number): P3 => {
      const t = (i / n) * Math.PI * 2, f = (j / 4) * Math.PI * 2, R = r + tube * Math.cos(f), w = tube * Math.sin(f);
      return axis === 'z' ? [c[0] + R * Math.cos(t), c[1] + R * Math.sin(t), c[2] + w] : [c[0] + w, c[1] + R * Math.cos(t), c[2] + R * Math.sin(t)];
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), k);
  }

  /** A profile of [radius, z, coat of the band that follows] turned round the z axis at height `y`: a wheel. */
  function turned(profile: readonly (readonly [number, number, Coat])[], y: number, n: number) {
    const at = (i: number, r: number, z: number): P3 => [r * Math.cos((i / n) * Math.PI * 2), y + r * Math.sin((i / n) * Math.PI * 2), z];
    for (let j = 0; j + 1 < profile.length; j++) {
      const [r0, z0, k] = profile[j]!, [r1, z1] = profile[j + 1]!;
      for (let i = 0; i < n; i++) quad(at(i, r0, z0), at(i + 1, r0, z0), at(i + 1, r1, z1), at(i, r1, z1), k);
    }
  }

  /** The finished triangles: normals smoothed across every edge flatter than CREASE, within what was drawn together. */
  function done(): MeshData {
    const n = group.length, normal = new Array<number>(n * 9), face: number[] = [], angle: number[] = [];
    const at = new Map<string, number[]>();
    const key = (t: number, v: number) => `${group[t]}|${[0, 1, 2].map((i) => Math.round(position[(t * 3 + v) * 3 + i]! * 5000)).join()}`;
    for (let t = 0; t < n; t++) {
      const p = (v: number, i: number) => position[(t * 3 + v) * 3 + i]!;
      const u = [0, 1, 2].map((i) => p(1, i) - p(0, i)), v = [0, 1, 2].map((i) => p(2, i) - p(0, i));
      const c = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], l = Math.hypot(...c);
      face.push(c[0]! / l, c[1]! / l, c[2]! / l);
      // Weighed by its angle at each corner, so how a quad is split does not tilt the shading.
      for (let k = 0; k < 3; k++) {
        const a = (k + 1) % 3, b = (k + 2) % 3, q = [0, 1, 2].map((i) => p(a, i) - p(k, i)), w = [0, 1, 2].map((i) => p(b, i) - p(k, i));
        angle.push(Math.acos(Math.min(1, Math.max(-1, (q[0]! * w[0]! + q[1]! * w[1]! + q[2]! * w[2]!) / (Math.hypot(...q) * Math.hypot(...w))))));
      }
      for (let k = 0; k < 3; k++) {
        const id = key(t, k), list = at.get(id);
        if (list) list.push(t * 3 + k);
        else at.set(id, [t * 3 + k]);
      }
    }
    const flat = Math.cos(CREASE);
    for (let t = 0; t < n; t++)
      for (let k = 0; k < 3; k++) {
        const sum = [0, 0, 0];
        for (const v of at.get(key(t, k))!) {
          const o = Math.floor(v / 3);
          if (face[t * 3]! * face[o * 3]! + face[t * 3 + 1]! * face[o * 3 + 1]! + face[t * 3 + 2]! * face[o * 3 + 2]! < flat) continue;
          for (let i = 0; i < 3; i++) sum[i]! += face[o * 3 + i]! * angle[v]!;
        }
        const l = Math.hypot(...sum);
        for (let i = 0; i < 3; i++) normal[(t * 3 + k) * 3 + i] = sum[i]! / l;
      }
    return { position, normal, coat, triangles: n };
  }

  return { tri, quad, next, sheet, patch, round, cuboid, bar, hoop, turned, done };
}
export type Mesh = ReturnType<typeof createMesh>;

/* ── Shells ──────────────────────────────────────────────────────── */

export type Shell = {
  /** How far the nose and tail reach at each height, and half the width there. */
  nose: Knots;
  tail: Knots;
  half: Knots;
  /** The corners' reach along x and across z. */
  fc: readonly [number, number];
  rc: readonly [number, number];
  /** Bottom edge; the top edge along x; how round that edge is; how much the top swells to its middle. */
  low: number;
  top: Knots;
  bevel: number;
  crown: number;
  /** Wheel arches cut into the sides: axle x and height, and the opening's radius. */
  arches?: readonly { x: number; y: number; r: number }[];
  /** An open bed: from this x back to its tailgate, floor height, the walls' thickness. */
  bed?: { x: number; floor: number; wall: number };
};

const ARCH_STEPS = 9;
const FINE = [0, 0.5, 1, 1.25, 1.5, 1.75, 2, 3, 3.25, 3.5, 3.75, 4, 4.5, 5], COARSE = [0, 1, 1.5, 2, 3, 3.5, 4, 5];

/** The heights where a shell's skin bends: the knots of its outlines above its bottom edge. */
export const rowsOf = (sh: Shell) => [...new Set([...sh.nose, ...sh.tail, ...sh.half].map(([y]) => y))].filter((y) => y > sh.low + 1e-4).sort((a, b) => a - b);

/** The skin of a shell, to draw on. */
export function skinOf(sh: Shell, coarse = false): Skin {
  return {
    ring: (y) => ({ f: knots(sh.nose, y), r: knots(sh.tail, y), h: knots(sh.half, y), fc: sh.fc, rc: sh.rc }),
    rows: coarse ? rowsOf(sh).slice(1, 2) : rowsOf(sh),
    bends: coarse ? COARSE : FINE,
  };
}

/** An arch's edge from its front foot over the top to its rear foot. */
export function archEdge(arch: { x: number; y: number; r: number }, low: number, steps = ARCH_STEPS): [number, number][] {
  const over = Array.from({ length: steps }, (_, i) => (i / (steps - 1)) * Math.PI).map((t): [number, number] => [arch.x + arch.r * Math.cos(t), arch.y + arch.r * Math.sin(t)]);
  return [[arch.x + arch.r, low], ...over, [arch.x - arch.r, low]];
}

/** The height of a shell's top at (x, z), its swell included. */
export function deckAt(sh: Shell, x: number, z: number): number {
  const h = knots(sh.half, knots(sh.top, x)), w = Math.min(1, Math.abs(z) / h);
  const ends = Math.min(1, Math.max(0, Math.min(knots(sh.nose, sh.low) - x, x - knots(sh.tail, sh.low)) / 0.5));
  return knots(sh.top, x) + sh.crown * ends * (w < 0.5 ? 1 - 0.5 * w : 1.5 * (1 - w));
}

/** Draw a shell: its wall with the arches cut out and lined, its rounded top edge, its deck (or the bed sunk in it). */
export function shell(m: Mesh, sh: Shell, k: Coat, dark: Coat, coarse = false) {
  const skin = skinOf(sh, coarse), arches = coarse ? [] : (sh.arches ?? []);
  type C = { c: Col; low: number; x: number };
  const cols: C[] = skin.bends.map((a) => ({ c: { a }, low: sh.low, x: onSkin(skin, { a }, sh.low + 0.3)[0] }));
  const side: C[] = [];
  for (const arch of arches) for (const [x, y] of archEdge(arch, sh.low)) side.push({ c: { x }, low: y, x });
  const [front, rear] = [2, 3].map((a) => onSkin(skin, { a }, sh.low + 0.3)[0]) as [number, number];
  const bends = [...sh.top.map(([x]) => x), ...(sh.bed ? [sh.bed.x + 1e-3, sh.bed.x] : [])];
  for (const x of bends)
    if (x < front - 0.02 && x > rear + 0.02) {
      const arch = arches.find((q) => Math.abs(q.x - x) < q.r);
      side.push({ c: { x }, low: arch ? arch.y + Math.sqrt(arch.r ** 2 - (x - arch.x) ** 2) : sh.low, x });
    }
  // An arch may reach into a corner: there its own columns take the corner's place. The sort is stable, so an arch's foot and its spring line, at one x, keep their order.
  const flank = (c: C) => 'a' in c.c && c.c.a > 1 && c.c.a < 4;
  const kept = cols.filter((c) => flank(c) && !arches.some((q) => Math.abs(q.x - c.x) < q.r + 0.01));
  const nose = cols.findIndex(flank), n = cols.filter(flank).length;
  cols.splice(nose, n, ...[...kept, ...side].sort((p, q) => q.x - p.x));

  const wall: P3[][] = [], deck: P3[][] = [];
  for (const { c, low } of cols) {
    const topY = (y: number) => knots(sh.top, onSkin(skin, c, y)[0]);
    const y = topY(topY(sh.low + 0.4)), shoulder = y - sh.bevel;
    const rows = [low, ...skin.rows, shoulder].map((r) => Math.min(shoulder, Math.max(low, r)));
    const edge = onSkin(skin, c, y, -sh.bevel);
    wall.push([...rows.map((r) => onSkin(skin, c, r)), edge]);
    if (sh.bed && edge[0] <= sh.bed.x) {
      const { floor, wall: thick } = sh.bed, tail = knots(sh.tail, y);
      const x = Math.min(sh.bed.x - thick, Math.max(tail + thick, edge[0])), z = Math.min(edge[2], knots(sh.half, y) - thick);
      deck.push([edge, [x, y, z], [x, floor, z], [x, floor, 0]]);
    } else {
      // Ahead of a bed the deck bends where the bed's walls stand, so the bed's front wall is square.
      const bend = sh.bed ? Math.min(edge[2], knots(sh.half, y) - sh.bed.wall) : edge[2] / 2;
      const over = (z: number): P3 => [edge[0], deckAt(sh, edge[0], z), z];
      deck.push(sh.bed ? [edge, over(bend), over(bend), over(0)] : [edge, over(bend), over(0), over(0)]);
    }
  }
  m.next();
  for (const s of SIDES) {
    m.sheet(wall, k, s);
    m.sheet(deck, k, s);
  }
  // A floor, so light does not fall through the car's own shadow.
  m.next();
  const feet = wall.filter((_, i) => cols[i]!.low === sh.low).map((w) => w[0]!);
  for (const s of SIDES) for (let i = 0; i + 1 < feet.length; i++) m.quad(feet[i]!, feet[i + 1]!, [feet[i + 1]![0], sh.low, 0], [feet[i]![0], sh.low, 0], dark, s);
  // The wells: a lining from each arch's edge inward, and a wall behind the wheel.
  m.next();
  for (const arch of arches) {
    const edge = archEdge(arch, sh.low), deep = knots(sh.half, arch.y) - 0.34;
    const out = edge.map(([x, y]) => onSkin(skin, { x }, y)), back = edge.map(([x, y]): P3 => [x, y, deep]);
    for (const s of SIDES)
      for (let i = 0; i + 1 < edge.length; i++) {
        m.quad(out[i]!, out[i + 1]!, back[i + 1]!, back[i]!, dark, s);
        m.tri([arch.x, sh.low, deep], back[i]!, back[i + 1]!, dark, s);
      }
  }
}

/** A flare round each arch: a lip `w` wide standing `off` proud, following the body. */
export function flares(m: Mesh, sh: Shell, w: number, off: number, k: Coat) {
  const skin = skinOf(sh);
  for (const arch of sh.arches ?? []) {
    const ring = (r: number) => archEdge({ ...arch, r }, sh.low);
    const at = (r: number, o: number) => ring(r).map(([x, y]) => onSkin(skin, { x }, y, o));
    const inner = at(arch.r, off), outer = at(arch.r + w, off), foot = at(arch.r + w, -0.01), lip = at(arch.r, -0.01);
    m.next();
    for (const s of SIDES)
      for (let i = 0; i + 1 < inner.length; i++) {
        m.quad(inner[i]!, outer[i]!, outer[i + 1]!, inner[i + 1]!, k, s);
        m.quad(outer[i]!, foot[i]!, foot[i + 1]!, outer[i + 1]!, k, s);
        m.quad(lip[i]!, inner[i]!, inner[i + 1]!, lip[i + 1]!, k, s);
      }
  }
}

/** Something flat on a shell's deck from x0 to x1 (x0 the rearward), z0 to z1 across, mirrored: a shut line, a sunroof. */
export function onDeck(m: Mesh, sh: Shell, x0: number, x1: number, z0: number, z1: number, k: Coat, off = 0.008) {
  const xs = between(x0, x1, sh.top.map(([x]) => x)), zs = between(z0, z1, [knots(sh.half, knots(sh.top, (x0 + x1) / 2)) / 2]);
  const at = (x: number, z: number): P3 => [x, deckAt(sh, x, z) + off, z];
  m.next();
  for (const s of SIDES)
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) m.quad(at(xs[i]!, zs[j + 1]!), at(xs[i + 1]!, zs[j + 1]!), at(xs[i + 1]!, zs[j]!), at(xs[i]!, zs[j]!), k, s);
}
