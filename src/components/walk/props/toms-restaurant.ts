/**
 * Tom's Restaurant on its corner of Broadway, modelled at real size like a
 * presentation model (the engine scales it down).
 *
 * Plain data in metres, front facing −z (see ../kit.ts); rotations follow
 * three.js's Euler XYZ. The prop is re-centred on its bounding box, and its
 * footprint is that box's half-extents.
 */

import { box, cone, cylinder, rowX, sphere, type Part, type Prop, type Shape, type Tone } from '../kit';

import { cornice, frontWindow, place, slab } from './classical';

const PI = Math.PI;
const LS: Tone = 'limestone';
const BR: Tone = 'brick';
const GL: Tone = 'glass';
const IR: Tone = 'iron';
const SL: Tone = 'slate';
const CR: Tone = 'cream';

type Bits = (Part | Part[])[];
const collect = () => {
  const parts: Part[] = [];
  const add = (...xs: Bits) => {
    for (const x of xs) Array.isArray(x) ? parts.push(...x) : parts.push(x);
  };
  return { parts, add };
};

/* ── Finishing ───────────────────────────────────────────────────── */

const LOCAL_Y: Record<Shape, [number, number]> = { box: [0, 1], cylinder: [0, 1], cone: [0, 1], sphere: [0, 1], dome: [0, 0.5], pyramid: [0, 1], wedge: [0, 1], torus: [-0.1, 0.1] };

/** World-space x and z extent of a part (its unit box, scaled, turned Euler XYZ about the base point). */
function extentXZ(p: Part): [number, number, number, number] {
  const [sx, sy, sz] = p.size;
  const [rx, ry, rz] = p.rot ?? [0, 0, 0];
  const [y0, y1] = LOCAL_Y[p.shape];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const cx of [-0.5, 0.5])
    for (const cy of [y0, y1])
      for (const cz of [-0.5, 0.5]) {
        let x = cx * sx, y = cy * sy, z = cz * sz;
        [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
        [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
        [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
        x0 = Math.min(x0, x + p.at[0]);
        x1 = Math.max(x1, x + p.at[0]);
        z0 = Math.min(z0, z + p.at[2]);
        z1 = Math.max(z1, z + p.at[2]);
      }
  return [x0, x1, z0, z1];
}

/** Re-centre a prop on its bounding box in x and z; the footprint is that box's half-extents. */
function finish(name: string, parts: Part[]): Prop {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of parts) {
    const [a, b, c, d] = extentXZ(p);
    x0 = Math.min(x0, a);
    x1 = Math.max(x1, b);
    z0 = Math.min(z0, c);
    z1 = Math.max(z1, d);
  }
  const r = (v: number) => Math.round(v * 20) / 20 || 0;
  const cx = r((x0 + x1) / 2), cz = r((z0 + z1) / 2);
  const moved = parts.map((p) => ({ ...p, at: [p.at[0] - cx, p.at[1], p.at[2] - cz] as [number, number, number] }));
  const up = (v: number) => Math.ceil(v * 10 + 0.5) / 10;
  return { name, parts: moved, footprint: [up((x1 - x0) / 2), up((z1 - z0) / 2)] };
}

/* ── Generic pieces ──────────────────────────────────────────────── */

/** A bar in the x–y plane from (ax, ay) to (bx, by), `t` thick, `d` deep, centred on z. */
function rod(ax: number, ay: number, bx: number, by: number, z: number, t: number, d: number, tone: Tone): Part {
  const dx = bx - ax, dy = by - ay;
  return { shape: 'box', at: [ax, ay, z], size: [t, Math.hypot(dx, dy), d], rot: [0, 0, Math.atan2(-dx, dy)], tone };
}

/* ── Tom's Restaurant ─────────────────────────────────────────── */

/** Stroke glyphs on a 2 × 4 grid: [x0, y0, x1, y1] segments. */
const GLYPHS: Record<string, [number, number, number, number][]> = {
  R: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 2], [2, 2, 0, 2], [0.8, 2, 2, 0]],
  E: [[0, 0, 0, 4], [0, 4, 2, 4], [0, 2, 1.5, 2], [0, 0, 2, 0]],
  S: [[0, 4, 2, 4], [0, 4, 0, 2], [0, 2, 2, 2], [2, 2, 2, 0], [2, 0, 0, 0]],
  T: [[0, 4, 2, 4], [1, 4, 1, 0]],
  A: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 0], [0, 2, 2, 2]],
  U: [[0, 4, 0, 0], [0, 0, 2, 0], [2, 0, 2, 4]],
  N: [[0, 0, 0, 4], [0, 4, 2, 0], [2, 0, 2, 4]],
  O: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 0], [2, 0, 0, 0]],
  M: [[0, 0, 0, 4], [0, 4, 1, 2], [1, 2, 2, 4], [2, 4, 2, 0]],
  "'": [[1, 4, 1, 3]],
};

/**
 * Neon letters on a sign face at zFace, `h` tall, centred on cx. A viewer in
 * front of a prop has its +x on their left, so the text runs toward −x and
 * each glyph is mirrored: it reads correctly from the street.
 */
function neon(text: string, cx: number, y: number, zFace: number, h: number, pitch: number, tone: Tone = CR): Part[] {
  const u = h / 4, ux = u * 1.1, th = Math.max(0.05, h * 0.09);
  const n = text.length;
  const out: Part[] = [];
  [...text].forEach((ch, i) => {
    const lx = cx + ((n - 1) / 2 - i) * pitch;
    for (const [a, b, c, d] of GLYPHS[ch] ?? []) {
      const x0 = lx - (a - 1) * ux, y0 = y + b * u, x1 = lx - (c - 1) * ux, y1 = y + d * u;
      const L = Math.hypot(x1 - x0, y1 - y0), ex = ((x1 - x0) / L) * (th / 2), ey = ((y1 - y0) / L) * (th / 2);
      out.push(rod(x0 - ex, y0 - ey, x1 + ex, y1 + ey, zFace - 0.04, th, 0.08, tone));
    }
  });
  return out;
}

/** A diner storefront run along a face at zFace from x0 to x1: bulkhead, plate glass with iron mullions, transom. */
function storefront(x0: number, x1: number, zFace: number, mullions: number): Part[] {
  return [
    ...slab(x0, x1, 0, 0.75, zFace - 0.15, zFace + 0.05, 'brownstone'),
    ...slab(x0, x1, 0.72, 0.06, zFace - 0.22, zFace + 0.05, IR),
    ...slab(x0, x1, 0.78, 2.87, zFace - 0.08, zFace + 0.02, GL),
    ...slab(x0, x1, 3.65, 0.12, zFace - 0.14, zFace + 0.02, IR),
    ...slab(x0, x1, 3.77, 0.43, zFace - 0.06, zFace + 0.02, GL),
    ...rowX(mullions, x0 + 0.05, x1 - 0.05, (x) => [box(x, 0.75, zFace - 0.07, 0.1, 3.45, 0.14, IR)]),
  ];
}

/**
 * Tom's Restaurant at Broadway and 112th Street: a corner diner in the
 * ground floor of a pre-war brick building. Plate-glass windows with iron
 * mullions and a glass door near the corner; the red sign band wrapping the
 * corner with "RESTAURANT" in cream neon strokes on both streets; the
 * smaller red "TOM'S" sign on iron brackets above the corner; three brick
 * storeys with stone-trimmed windows, a fire escape with its drop ladder, a
 * bracketed cornice, and a wooden water tank on the roof.
 */
export function tomsRestaurant(): Prop {
  const { parts, add } = collect();
  const X0 = -8.8, X1 = 9, Z0 = -5.8, Z1 = 6;
  const G = 5.6; // top of the ground storey and sign band
  const UP = 3.2;
  const TOP = G + 3 * UP; // 15.2: cornice base

  // Ground storey body, set back behind the storefront glass; the corner pier.
  add(slab(-8.6, X1, 0, G, -5.6, Z1, BR));
  add(box(-8.6, 0, -5.6, 0.5, 4.2, 0.5, 'brownstone'), box(8.8, 0, -5.7, 0.4, 4.2, 0.3, 'brownstone'));
  // Broadway storefront: a narrow pane by the corner, the door, then the long run of plate glass.
  add(storefront(-8.3, -7.45, -5.6, 2), storefront(-6.15, 8.6, -5.6, 7));
  add(box(-6.8, 0.02, -5.62, 1.1, 2.55, 0.08, GL), box(-7.38, 0, -5.68, 0.12, 2.7, 0.16, IR), box(-6.22, 0, -5.68, 0.12, 2.7, 0.16, IR), box(-6.8, 2.58, -5.68, 1.28, 0.14, 0.16, IR));
  add(box(-6.8, 2.72, -5.62, 1.1, 1.48, 0.08, GL), box(-6.8, 1.1, -5.7, 0.5, 0.06, 0.06, 'cream'));
  // Side-street storefront, built facing −z and turned to face −x.
  add(place(storefront(-3.4, 3.4, 0, 4), -8.6, -1.8, PI / 2));

  // The red sign band wrapping the corner, cream neon "RESTAURANT" on both streets, a neon border.
  add(slab(-9.25, X1, 4.2, 1.4, -6.25, -5.6, 'red'), slab(-9.25, -8.6, 4.2, 1.4, -5.6, 2.0, 'red'));
  add(neon('RESTAURANT', -0.5, 4.45, -6.25, 0.9, 1.25));
  add(slab(-9.2, 8.95, 4.27, 0.05, -6.29, -6.24, CR), slab(-9.2, 8.95, 5.48, 0.05, -6.29, -6.24, CR));
  add(place([...neon('RESTAURANT', 0, 4.5, 0, 0.8, 0.72), ...slab(-3.75, 3.75, 4.27, 0.05, -0.04, 0.01, CR), ...slab(-3.75, 3.75, 5.48, 0.05, -0.04, 0.01, CR)], -9.25, -1.8, PI / 2));
  // "TOM'S" above the corner, on two iron brackets, facing the crossing.
  const sign: Part[] = [box(0, 5.85, 0, 3.4, 1.35, 0.3, 'red'), ...neon("TOM'S", 0, 6.1, -0.15, 0.85, 0.62), ...slab(-1.62, 1.62, 5.93, 0.05, -0.19, -0.14, CR), ...slab(-1.62, 1.62, 7.07, 0.05, -0.19, -0.14, CR)];
  add(place(sign, X0 - 0.95, Z0 - 0.95, PI / 4));
  for (const y of [6.1, 6.85]) add(box(X0 - 0.42, y, Z0 - 0.42, 0.07, 0.07, 1.25, IR, PI / 4));

  // Brick storeys: belt course, windows with stone surrounds and cream sash bars.
  add(slab(X0, X1, G, TOP - G, Z0, Z1, BR));
  add(box((X0 + X1) / 2, G, (Z0 + Z1) / 2, X1 - X0 + 0.3, 0.3, Z1 - Z0 + 0.3, LS));
  const frontXs = [-6.6, -3.2, 0.2, 3.6, 7.0];
  const sideXs = [-4.2, -1.4, 1.4, 4.2];
  const side: Part[] = [];
  for (let k = 0; k < 3; k++) {
    const y = G + 0.9 + k * UP;
    for (const x of frontXs) add(frontWindow(x, y, Z0, 1.3, 1.9, 'none', LS), box(x, y + 0.92, Z0 - 0.08, 1.3, 0.07, 0.06, CR));
    for (const x of sideXs) side.push(...frontWindow(x, y, 0, 1.3, 1.9, 'none', LS), box(x, y + 0.92, -0.08, 1.3, 0.07, 0.06, CR));
  }
  side.push(...cornice(-5.9, 6.72, TOP, 0, true, LS)); // runs on round the corner under the front cornice's return
  add(place(side, X0, (Z0 + Z1) / 2, PI / 2));
  add(cornice(X0, X1, TOP, Z0, true, LS));

  // Roof: parapet with coping, stair bulkhead, chimney, the water tank on its iron legs.
  add(slab(X0, X1, TOP, 1.0, Z0, Z1, BR));
  add(slab(X0, X1, TOP + 1.0, 0.8, Z0 + 0.1, Z0 + 0.5, BR), slab(X0, X0 + 0.4, TOP + 1.0, 0.8, Z0 + 0.5, Z1, BR), slab(X1 - 0.4, X1, TOP + 1.0, 0.8, Z0 + 0.5, Z1, BR), slab(X0 + 0.4, X1 - 0.4, TOP + 1.0, 0.8, Z1 - 0.4, Z1, BR));
  add(slab(X0 - 0.05, X1 + 0.05, TOP + 1.8, 0.12, Z0 + 0.05, Z0 + 0.55, LS));
  add(box(-5, TOP + 1.0, 3, 2.6, 2.8, 3.2, BR), box(-5, TOP + 3.8, 3, 2.9, 0.2, 3.5, LS), box(7.6, TOP + 1.0, 4.6, 0.9, 2.4, 0.9, BR));
  const wx = 3.6, wz = 2.6, wy = TOP + 1.0;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(cylinder(wx + sx * 1.1, wy, wz + sz * 1.1, 0.16, 2.4, IR));
  add(box(wx, wy + 1.0, wz, 2.4, 0.08, 0.08, IR), box(wx, wy + 1.0, wz, 0.08, 0.08, 2.4, IR));
  add(box(wx, wy + 2.4, wz, 3.4, 0.15, 3.4, 'bark'), cylinder(wx, wy + 2.55, wz, 3.2, 3.4, 'bark'));
  for (const h of [0.5, 1.5, 2.5]) add(cylinder(wx, wy + 2.55 + h, wz, 3.28, 0.1, IR));
  add(cone(wx, wy + 5.95, wz, 3.5, 1.4, SL), sphere(wx, wy + 7.25, wz, 0.28, IR));

  // Fire escape across the two right-hand bays: platforms, railings, stairs, drop ladder.
  const fx0 = 2.3, fx1 = 8.3, fd = 1.2;
  const ys = [0, 1, 2].map((k) => G + 0.72 + k * UP);
  for (const y of ys) {
    add(slab(fx0, fx1, y, 0.08, Z0 - fd, Z0, IR));
    add(slab(fx0, fx1, y + 0.95, 0.05, Z0 - fd - 0.02, Z0 - fd + 0.03, IR), slab(fx0, fx1, y + 0.45, 0.04, Z0 - fd - 0.02, Z0 - fd + 0.03, IR));
    for (const x of [fx0, fx1]) add(slab(x - 0.03, x + 0.03, y + 0.95, 0.05, Z0 - fd, Z0, IR));
    add(rowX(5, fx0, fx1, (x) => [box(x, y, Z0 - fd + 0.01, 0.05, 1.0, 0.05, IR)]));
    add(rowX(12, fx0 + 0.5, fx1 - 0.5, (x) => [box(x, y + 0.08, Z0 - fd + 0.01, 0.025, 0.87, 0.025, IR)]));
  }
  for (let k = 0; k < 2; k++) {
    add(rod(7.6, ys[k]! + 0.08, 3.4, ys[k + 1]!, Z0 - 0.6, 0.14, 0.6, IR), rod(7.8, ys[k]! + 1.0, 3.6, ys[k + 1]! + 0.9, Z0 - 0.92, 0.05, 0.05, IR));
  }
  const ly = ys[0]!;
  for (const dx of [-0.22, 0.22]) add(box(7.6 + dx, ly - 1.7, Z0 - fd + 0.12, 0.05, 1.7, 0.05, IR));
  for (let i = 0; i < 4; i++) add(box(7.6, ly - 1.55 + i * 0.4, Z0 - fd + 0.12, 0.44, 0.04, 0.04, IR));

  return finish('toms-restaurant', parts);
}
