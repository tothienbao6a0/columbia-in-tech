/**
 * More props for "Morning on Morningside": the Thinker outside Philosophy
 * Hall, the College Walk sundial, a flagpole, and the small NYC street kit
 * (mailbox, bus shelter, signs, signal, sidewalk shed, bike dock, café,
 * food truck, planter, steam stack). Plain data in metres, fronts facing −z
 * (see ../kit.ts). Deterministic for their arguments.
 *
 * The palette has no gold or amber, so gilding (the flagpole ball) and the
 * signal's amber lamp use 'cream', the warmest pale tone.
 */

import { type Part, type Prop, type Shape, type Tone, box, cone, cylinder, dome, mulberry32, sphere, torus } from '../kit';

const TAU = Math.PI * 2;
type V3 = [number, number, number];

/* ── Local helpers ───────────────────────────────────────────────── */

/** A cylinder leaning `t` radians from vertical toward azimuth `psi` (x–z plane, from +x toward +z). */
function lean(x: number, y: number, z: number, dia: number, len: number, tone: Tone, t: number, psi: number): Part {
  return { shape: 'cylinder', at: [x, y, z], size: [dia, len, dia], rot: [0, -psi, -t], tone };
}

/** A cylinder from point a to point b. */
function seg(a: V3, b: V3, dia: number, tone: Tone): Part {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const L = Math.hypot(dx, dy, dz);
  return lean(a[0], a[1], a[2], dia, L, tone, Math.acos(dy / L), Math.atan2(dz, dx));
}

/** A short disc whose face looks along azimuth `psi` (a lens, a hub, a wheel). */
const disc = (x: number, y: number, z: number, dia: number, thick: number, tone: Tone, psi: number): Part => lean(x, y, z, dia, thick, tone, Math.PI / 2, psi);

/** A torus standing upright, its plane holding the vertical and azimuth `phi`. */
function ring(x: number, y: number, z: number, dia: number, tube: number, tone: Tone, phi: number): Part {
  return { ...torus(x, y, z, dia, tube, tone), rot: [0, Math.PI / 2 - phi, Math.PI / 2] };
}

/** A thin plate on the surface of a round thing, its thin side facing out along azimuth `theta`. */
function plate(x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone, theta: number): Part {
  return box(x, y, z, w, h, d, tone, Math.PI / 2 - theta);
}

/** A ball given by its centre rather than its base. */
const ball = (c: V3, d: number, tone: Tone, squash = 1): Part => sphere(c[0], c[1] - (d * squash) / 2, c[2], d, tone, squash);

/** A thin bar between two points in a plane x = const (it slopes along z); `w` across (x), `t` thick. */
function barYZ(x: number, y0: number, z0: number, y1: number, z1: number, w: number, t: number, tone: Tone): Part {
  if (z1 < z0) [y0, z0, y1, z1] = [y1, z1, y0, z0];
  const dy = y1 - y0, dz = z1 - z0;
  return { shape: 'box', at: [x, (y0 + y1) / 2 - t / 2, (z0 + z1) / 2], size: [w, t, Math.hypot(dy, dz)], rot: [-Math.atan2(dy, dz), 0, 0], tone };
}

/** A thin bar between two points in a plane z = const (it slopes along x); `d` deep (z), `t` thick. */
function barXY(z: number, x0: number, y0: number, x1: number, y1: number, d: number, t: number, tone: Tone): Part {
  if (x1 < x0) [x0, y0, x1, y1] = [x1, y1, x0, y0];
  const dx = x1 - x0, dy = y1 - y0;
  return { shape: 'box', at: [(x0 + x1) / 2, (y0 + y1) / 2 - t / 2, z], size: [Math.hypot(dx, dy), t, d], rot: [0, 0, Math.atan2(dy, dx)], tone };
}

/**
 * Turn a group of parts by `a` about the vertical through the group's origin,
 * then move it to (cx, cz). Only valid for parts with no x rotation, so the
 * turn composes by adding to the y angle.
 */
function place(parts: Part[], cx: number, cz: number, a: number): Part[] {
  const c = Math.cos(a), s = Math.sin(a);
  return parts.map((p) => {
    const [rx, ry, rz] = p.rot ?? [0, 0, 0];
    if (rx !== 0) throw new Error('place(): part has an x rotation');
    const [x, y, z] = p.at;
    return { ...p, at: [cx + x * c + z * s, y, cz - x * s + z * c], rot: [0, ry + a, rz] };
  });
}

const LOCAL_Y: Record<Shape, [number, number]> = { box: [0, 1], cylinder: [0, 1], cone: [0, 1], sphere: [0, 1], dome: [0, 0.5], pyramid: [0, 1], wedge: [0, 1], torus: [-0.1, 0.1] };

/** Half-extents (x, z) of the parts' rotated bounding boxes, rounded up to 10 cm: a footprint true by construction. */
function reach(parts: Part[]): [number, number] {
  let fx = 0, fz = 0;
  for (const p of parts) {
    const [rx, ry, rz] = p.rot ?? [0, 0, 0];
    const [y0, y1] = LOCAL_Y[p.shape];
    for (const cx of [-0.5, 0.5])
      for (const cy of [y0, y1])
        for (const cz of [-0.5, 0.5]) {
          let x = cx * p.size[0], y = cy * p.size[1], z = cz * p.size[2];
          [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
          [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
          [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
          fx = Math.max(fx, Math.abs(p.at[0] + x));
          fz = Math.max(fz, Math.abs(p.at[2] + z));
        }
  }
  return [Math.ceil(fx * 10) / 10, Math.ceil(fz * 10) / 10];
}

const prop = (name: string, parts: Part[]): Prop => ({ name, parts, footprint: reach(parts) });

/**
 * A row of letter strips across a sign face, centred on `u0`, for words of
 * the given lengths: the lettering read as rhythm, not as glyphs.
 */
function lettering(words: number[], u0: number, span: number, make: (u: number, w: number) => Part, maxPitch = 0.085): Part[] {
  const units = words.reduce((s, n) => s + n, 0) + (words.length - 1) * 0.7;
  const pitch = Math.min(span / units, maxPitch);
  const out: Part[] = [];
  let u = u0 - (units * pitch) / 2;
  for (const n of words) {
    for (let i = 0; i < n; i++) out.push(make(u + (i + 0.5) * pitch, pitch * 0.72));
    u += (n + 0.7) * pitch;
  }
  return out;
}

/* ── The Thinker ─────────────────────────────────────────────────── */

/**
 * Rodin's The Thinker as it sits outside Philosophy Hall: the bronze figure
 * (~1.86 m with its rock) hunched on a rough rock, right elbow on the left
 * knee, chin on the back of the right hand, left forearm on the left thigh
 * with the hand hanging over the knee, on a granite plinth 1.6 m tall.
 */
export function thinker(): Prop {
  const parts: Part[] = [];

  // Plinth: base step, moulded foot, die with a bronze plaque, cornice and cap.
  parts.push(box(0, 0, 0, 1.7, 0.2, 1.9, 'granite'), box(0, 0.2, 0, 1.4, 0.12, 1.6, 'granite'));
  parts.push(box(0, 0.32, 0, 1.2, 1.08, 1.4, 'granite'), box(0, 1.34, 0, 1.26, 0.06, 1.46, 'granite'));
  parts.push(box(0, 1.4, 0, 1.36, 0.1, 1.56, 'granite'), box(0, 1.5, 0, 1.26, 0.1, 1.46, 'granite'));
  parts.push(box(0, 0.72, -0.705, 0.56, 0.32, 0.02, 'bronze'), box(0, 0.74, -0.712, 0.48, 0.24, 0.01, 'bronze'));

  // The bronze, modelled life-size with the rock's foot at y = 0, then scaled.
  const f: Part[] = [];
  // Rock: cast base plate, rough block, the ledge the feet stand on, lumps.
  f.push(box(0, 0, 0, 0.8, 0.05, 0.86, 'bronze'), box(0, 0.05, 0.12, 0.72, 0.39, 0.56, 'bronze'), box(0, 0.05, -0.3, 0.74, 0.07, 0.38, 'bronze'));
  f.push(ball([0.3, 0.38, 0.28], 0.26, 'bronze', 0.7), ball([-0.31, 0.3, 0.25], 0.22, 'bronze', 0.8), ball([0.32, 0.14, -0.12], 0.2, 'bronze', 0.8));
  f.push(ball([-0.3, 0.16, -0.2], 0.18, 'bronze', 0.8), ball([0.04, 0.36, 0.34], 0.3, 'bronze', 0.6));
  // Pelvis and legs: the left knee rides higher, to take the right elbow.
  f.push(ball([0, 0.53, 0.17], 0.36, 'bronze', 0.65));
  f.push(seg([0.1, 0.54, 0.16], [0.12, 0.58, -0.22], 0.18, 'bronze'), seg([-0.1, 0.54, 0.16], [-0.12, 0.62, -0.22], 0.18, 'bronze'));
  f.push(ball([0.12, 0.58, -0.23], 0.15, 'bronze'), ball([-0.12, 0.62, -0.23], 0.15, 'bronze'));
  f.push(seg([0.12, 0.57, -0.24], [0.15, 0.13, -0.2], 0.13, 'bronze'), seg([-0.12, 0.61, -0.24], [-0.13, 0.13, -0.33], 0.13, 'bronze'));
  f.push(ball([0.14, 0.38, -0.19], 0.15, 'bronze', 1.3), ball([-0.125, 0.42, -0.26], 0.15, 'bronze', 1.3));
  f.push(box(0.15, 0.12, -0.27, 0.1, 0.07, 0.24, 'bronze'), box(-0.13, 0.12, -0.38, 0.1, 0.07, 0.24, 'bronze'));
  // Torso, bent forward: abdomen, broad chest, the hunched upper back, shoulders.
  f.push(seg([0, 0.52, 0.14], [0, 0.9, -0.02], 0.3, 'bronze'));
  f.push({ shape: 'sphere', at: [0, 0.76, -0.06], size: [0.42, 0.34, 0.3], tone: 'bronze' });
  f.push(ball([0, 0.98, 0.04], 0.34, 'bronze', 0.85));
  f.push(ball([0.19, 0.98, -0.06], 0.16, 'bronze'), ball([-0.19, 0.97, -0.07], 0.16, 'bronze'));
  // Neck and the bowed head, its chin on the fist.
  f.push(seg([0, 1.0, -0.08], [0, 1.1, -0.18], 0.12, 'bronze'));
  f.push(ball([-0.01, 1.16, -0.24], 0.21, 'bronze', 1.12), ball([-0.01, 1.07, -0.29], 0.1, 'bronze'), ball([-0.01, 1.21, -0.21], 0.19, 'bronze', 0.75));
  // Right arm: across the body, elbow on the left knee, forearm up to the chin.
  f.push(seg([0.19, 0.97, -0.07], [-0.07, 0.7, -0.22], 0.13, 'bronze'), ball([0.07, 0.85, -0.13], 0.15, 'bronze', 1.1));
  f.push(ball([-0.07, 0.7, -0.22], 0.12, 'bronze'), seg([-0.07, 0.7, -0.22], [-0.02, 0.98, -0.3], 0.11, 'bronze'));
  f.push(ball([-0.02, 1.0, -0.31], 0.11, 'bronze', 0.9));
  // Left arm: down to the thigh, forearm along it, the hand hanging over the knee.
  f.push(seg([-0.2, 0.96, -0.08], [-0.25, 0.71, -0.08], 0.13, 'bronze'), ball([-0.25, 0.71, -0.08], 0.12, 'bronze'));
  f.push(seg([-0.25, 0.71, -0.08], [-0.18, 0.7, -0.32], 0.1, 'bronze'), box(-0.17, 0.6, -0.35, 0.07, 0.11, 0.09, 'bronze'));

  const k = 1.45;
  const y0 = 1.6;
  for (const p of f) parts.push({ ...p, at: [p.at[0] * k, y0 + p.at[1] * k, p.at[2] * k], size: [p.size[0] * k, p.size[1] * k, p.size[2] * k] });

  return prop('thinker', parts);
}

/* ── Sundial ─────────────────────────────────────────────────────── */

/**
 * The College Walk sundial: a granite sphere ~2 m across in a cradle on a
 * moulded cylindrical pedestal with its carved motto, two round steps, all
 * in a round paved pad with hour lines and a bronze inscription ring.
 */
export function sundial(): Prop {
  const parts: Part[] = [];

  // Pad: paving disc, granite kerb, twelve hour lines radiating out.
  parts.push(cylinder(0, 0, 0, 7, 0.03, 'paving'), torus(0, 0.03, 0, 7.1, 0.12, 'granite'));
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12;
    parts.push(box(2.55 * Math.cos(a), 0.03, 2.55 * Math.sin(a), 1.7, 0.006, 0.04, 'granite', -a));
  }

  // Bronze inscription ring: two rails, the letters between them, hour plates outside.
  parts.push(torus(0, 0.032, 0, 4.5, 0.06, 'bronze'), torus(0, 0.032, 0, 3.9, 0.04, 'bronze'));
  const words = [5, 7, 6, 3, 8, 5];
  let a = 0.05;
  for (const n of words) {
    for (let i = 0; i < n; i++) {
      parts.push(box(2.1 * Math.cos(a), 0.03, 2.1 * Math.sin(a), 0.07, 0.008, 0.11, 'bronze', -a));
      a += 0.13;
    }
    a += 0.22;
  }
  for (let i = 0; i < 12; i++) {
    const t = ((i + 0.5) * TAU) / 12;
    parts.push(box(2.55 * Math.cos(t), 0.03, 2.55 * Math.sin(t), 0.16, 0.01, 0.16, 'bronze', -t));
  }

  // Steps and pedestal: base mouldings, shaft with carved motto, top mouldings, cap.
  parts.push(cylinder(0, 0.03, 0, 3.0, 0.17, 'granite'), cylinder(0, 0.2, 0, 2.5, 0.15, 'granite'));
  parts.push(cylinder(0, 0.35, 0, 1.75, 0.1, 'granite'), torus(0, 0.48, 0, 1.68, 0.1, 'granite'));
  parts.push(cylinder(0, 0.45, 0, 1.45, 1.15, 'granite'));
  for (let i = 0; i < 18; i++) {
    const t = (i * TAU) / 18 + 0.08;
    if (i % 6 === 5) continue; // word breaks in HORAM EXPECTA VENIET
    parts.push(plate(0.728 * Math.cos(t), 1.22, 0.728 * Math.sin(t), 0.12, 0.11, 0.012, 'slate', t));
  }
  parts.push(torus(0, 1.08, 0, 1.5, 0.03, 'granite'), torus(0, 1.42, 0, 1.5, 0.03, 'granite'));
  parts.push(torus(0, 1.58, 0, 1.6, 0.09, 'granite'), cylinder(0, 1.6, 0, 1.78, 0.12, 'granite'));
  parts.push(cylinder(0, 1.72, 0, 1.1, 0.1, 'granite'), { ...cone(0, 1.93, 0, 1.25, 0.18, 'granite'), rot: [Math.PI, 0, 0] });

  // The sphere, with a faint carved equator and a bronze noon meridian.
  parts.push(sphere(0, 1.8, 0, 2.0, 'granite'));
  parts.push(torus(0, 2.8, 0, 2.01, 0.025, 'granite'), ring(0, 2.8, 0, 2.02, 0.03, 'bronze', Math.PI / 2));

  return prop('sundial', parts);
}

/* ── Flagpole ────────────────────────────────────────────────────── */

/**
 * A ~12.7 m iron flagpole: stepped granite base with a bronze plaque and an
 * ornamented bronze collar, a three-stage tapering shaft with rings, halyard
 * and cleat, truck and gilt ball, and a Columbia-blue flag with a cream
 * crown, rippled in four panels.
 */
export function flagpole(): Prop {
  const parts: Part[] = [];

  // Base.
  parts.push(box(0, 0, 0, 1.8, 0.25, 1.8, 'granite'), box(0, 0.25, 0, 1.4, 0.2, 1.4, 'granite'));
  parts.push(box(0, 0.45, 0, 1.0, 0.9, 1.0, 'granite'), box(0, 1.35, 0, 1.15, 0.12, 1.15, 'granite'));
  parts.push(box(0, 0.75, -0.505, 0.5, 0.32, 0.02, 'bronze'));
  // Bronze collar: drum, two rings, a flared cup with eight leaves.
  parts.push(cylinder(0, 1.47, 0, 0.62, 0.12, 'bronze'), torus(0, 1.59, 0, 0.6, 0.06, 'bronze'));
  parts.push(cylinder(0, 1.59, 0, 0.44, 0.35, 'bronze'), { ...cone(0, 2.1, 0, 0.5, 0.25, 'bronze'), rot: [Math.PI, 0, 0] });
  for (let i = 0; i < 8; i++) {
    const t = (i * TAU) / 8;
    parts.push(plate(0.22 * Math.cos(t), 1.62, 0.22 * Math.sin(t), 0.1, 0.36, 0.04, 'bronze', t));
  }
  parts.push(torus(0, 2.12, 0, 0.42, 0.05, 'bronze'));

  // Shaft in three stages, with rings at the joints.
  parts.push(cylinder(0, 2.1, 0, 0.24, 3.5, 'iron'), torus(0, 5.6, 0, 0.27, 0.04, 'iron'));
  parts.push(cylinder(0, 5.6, 0, 0.19, 3.4, 'iron'), torus(0, 9.0, 0, 0.22, 0.035, 'iron'));
  parts.push(cylinder(0, 9.0, 0, 0.15, 3.3, 'iron'));
  // Truck, gilt ball, halyard and cleat.
  parts.push(cylinder(0, 12.3, 0, 0.22, 0.1, 'iron'), cylinder(0, 12.4, 0, 0.06, 0.06, 'iron'), sphere(0, 12.44, 0, 0.3, 'cream'));
  parts.push(cylinder(0.11, 2.5, 0.02, 0.014, 9.85, 'cream'), box(0.15, 2.4, 0, 0.04, 0.18, 0.04, 'iron'));

  // Flag: four panels in a zigzag ripple, hoisted to the truck.
  const H = 1.5, L = 0.62, top = 12.15;
  const turns = [0.22, -0.32, 0.3, -0.24];
  let px = 0.13, pz = 0.02;
  const panels: { cx: number; cz: number; th: number }[] = [];
  for (const th of turns) {
    const ex = px + L * Math.cos(th), ez = pz + L * Math.sin(th);
    panels.push({ cx: (px + ex) / 2, cz: (pz + ez) / 2, th });
    parts.push(box((px + ex) / 2, top - H, (pz + ez) / 2, L + 0.02, H, 0.03, 'columbia', -th));
    px = ex;
    pz = ez;
  }
  parts.push(box(0.13, top - H, 0.02, 0.05, H, 0.05, 'cream')); // heading
  // The crown, on both faces of the second panel: band, three points with pearls.
  const { cx, cz, th } = panels[1]!;
  const ux = Math.cos(th), uz = Math.sin(th);
  const nx = Math.sin(th), nz = -Math.cos(th);
  const yc = top - H / 2;
  for (const side of [1, -1]) {
    const at = (u: number, out = 0.022) => [cx + u * ux + side * out * nx, cz + u * uz + side * out * nz] as const;
    const [bx, bz] = at(0);
    parts.push(box(bx, yc - 0.2, bz, 0.42, 0.1, 0.012, 'cream', -th));
    for (const [u, h] of [[-0.16, 0.2], [0, 0.26], [0.16, 0.2]] as const) {
      const [qx, qz] = at(u);
      parts.push(box(qx, yc - 0.1, qz, 0.07, h, 0.012, 'cream', -th), sphere(qx, yc - 0.1 + h - 0.02, qz, 0.07, 'cream'));
    }
  }

  return prop('flagpole', parts);
}

/* ── USPS mailbox ────────────────────────────────────────────────── */

/**
 * A USPS collection box, ~1.2 m: slate body on four legs with feet, the
 * domed top, a pull-down chute with handle, a cream collection-times panel,
 * the side lettering and eagle, a lock and the door seam.
 */
export function mailbox(): Prop {
  const parts: Part[] = [];
  for (const [x, z] of [[-0.22, -0.2], [0.22, -0.2], [-0.22, 0.2], [0.22, 0.2]]) {
    parts.push(box(x, 0, z, 0.09, 0.015, 0.09, 'slate'), box(x, 0.015, z, 0.045, 0.18, 0.045, 'slate'));
  }
  parts.push(box(0, 0.18, 0, 0.53, 0.03, 0.5, 'slate'), box(0, 0.2, 0, 0.5, 0.86, 0.48, 'slate'));
  // Domed top: a squashed cylinder lying front to back.
  parts.push({ shape: 'cylinder', at: [0, 1.06, -0.24], size: [0.3, 0.48, 0.5], rot: [0, -Math.PI / 2, -Math.PI / 2], tone: 'slate' });
  parts.push(box(0, 1.04, 0, 0.52, 0.025, 0.5, 'slate'));
  // Chute: the pull-down door, its handle, the slot shadow.
  parts.push(box(0, 0.8, -0.255, 0.42, 0.22, 0.04, 'slate'), box(0, 0.98, -0.265, 0.3, 0.025, 0.02, 'iron'));
  parts.push(box(0, 0.86, -0.28, 0.2, 0.03, 0.03, 'iron'));
  for (const x of [-0.08, 0.08]) parts.push(box(x, 0.86, -0.27, 0.02, 0.03, 0.03, 'iron'));
  // Front: collection-times panel with lines, lock, the lower door seam.
  parts.push(box(0, 0.5, -0.243, 0.3, 0.2, 0.01, 'cream'));
  for (const y of [0.65, 0.61, 0.57, 0.53]) parts.push(box(-0.02, y, -0.249, y > 0.64 ? 0.22 : 0.18, 0.012, 0.004, 'slate'));
  parts.push(box(0, 0.25, -0.243, 0.44, 0.012, 0.008, 'iron'), cylinder(0.17, 0.33, -0.25, 0.03, 0.01, 'cream'));
  // Sides: the eagle mark and the lettering band.
  for (const s of [-1, 1]) {
    const x = s * 0.252;
    parts.push(box(x, 0.84, 0, 0.008, 0.12, 0.3, 'cream'));
    for (const z of [-0.09, 0, 0.09]) parts.push(box(x + s * 0.002, 0.88, z, 0.006, 0.022, 0.07, 'slate'));
    parts.push(box(x, 0.45, 0.02, 0.008, 0.22, 0.22, 'cream'), box(x + s * 0.002, 0.52, 0.02, 0.006, 0.08, 0.12, 'slate'));
    parts.push(box(x + s * 0.002, 0.49, 0.08, 0.006, 0.04, 0.05, 'slate'));
  }
  return prop('mailbox', parts);
}

/* ── Bus shelter ─────────────────────────────────────────────────── */

/**
 * An NYC bus shelter, 4 m: slim iron posts and rails, three glass back
 * panels and a glass half-end, a glass-topped roof with fascia, an
 * illuminated cream ad panel closing one end, a route map inside, a perch
 * bench, and the MTA bus-stop sign on its own pole with the timetable box.
 */
export function busShelter(): Prop {
  const parts: Part[] = [];
  const zb = 0.6, zf = -0.55, hx = 2.0;

  // Posts, rails, back glass.
  for (const x of [-hx, -hx / 3, hx / 3, hx]) parts.push(box(x, 0, zb, 0.08, 2.42, 0.08, 'iron'));
  for (const x of [-hx, hx]) parts.push(box(x, 0, zf, 0.08, 2.42, 0.08, 'iron'));
  parts.push(box(hx, 0, -0.1, 0.06, 2.4, 0.06, 'iron'));
  for (const y of [0.12, 2.28]) parts.push(box(0, y, zb, 2 * hx, 0.05, 0.06, 'iron'));
  for (let i = 0; i < 3; i++) parts.push(box(-hx + (i + 0.5) * ((2 * hx) / 3), 0.17, zb, (2 * hx) / 3 - 0.1, 2.11, 0.02, 'glass'));
  parts.push(box(hx, 0.17, 0.25, 0.02, 2.11, 0.62, 'glass'), box(hx, 0.12, 0.25, 0.05, 0.05, 0.7, 'iron'), box(hx, 2.28, 0.25, 0.05, 0.05, 0.7, 'iron'));

  // Roof: iron frame, glass top, front fascia with a cream strip.
  parts.push(box(0, 2.42, 0, 2 * hx + 0.3, 0.1, 1.6, 'iron'), box(0, 2.52, 0, 2 * hx + 0.1, 0.03, 1.4, 'glass'));
  parts.push(box(0, 2.38, -0.81, 2 * hx + 0.3, 0.16, 0.04, 'iron'), box(0, 2.42, -0.835, 1.2, 0.06, 0.012, 'cream'));
  parts.push(box(0, 2.38, 0.81, 2 * hx + 0.3, 0.16, 0.04, 'iron'));

  // Ad panel closing the −x end: iron frame, lit cream faces, a poster on each face.
  const zc = (zb + zf) / 2, dz = zb - zf;
  parts.push(box(-hx, 0.15, zc, 0.18, 2.05, dz + 0.08, 'iron'), box(-hx, 0.25, zc, 0.2, 1.85, dz - 0.1, 'cream'));
  parts.push(box(-hx, 1.0, zc, 0.21, 0.85, dz - 0.3, 'columbia'), box(-hx, 1.2, zc + 0.12, 0.215, 0.3, 0.3, 'cream'));
  for (const y of [0.7, 0.58]) parts.push(box(-hx, y, zc, 0.21, 0.05, dz - 0.5, 'slate'));
  parts.push(box(-hx, 0.4, zc, 0.21, 0.08, 0.3, 'iron'));

  // Route map inside on the back wall.
  parts.push(box(-0.9, 0.9, zb - 0.025, 0.9, 1.15, 0.02, 'cream'), box(-0.9, 1.92, zb - 0.037, 0.9, 0.13, 0.008, 'columbia'));
  for (const [x, y, w] of [[-1.1, 1.5, 0.3], [-0.8, 1.3, 0.04], [-0.7, 1.1, 0.4], [-1.05, 1.2, 0.04]] as const) parts.push(box(x, y, zb - 0.037, w, w > 0.1 ? 0.02 : 0.4, 0.006, 'slate'));
  for (const y of [1.75, 1.7]) parts.push(box(-0.9, y, zb - 0.037, 0.6, 0.02, 0.006, 'iron'));

  // Perch bench: three seats with armrest dividers on two legs.
  parts.push(box(0.6, 0.44, 0.4, 1.8, 0.05, 0.32, 'iron'));
  for (const x of [-0.3, 0.3, 0.9, 1.5]) parts.push(box(x, 0.49, 0.42, 0.04, 0.16, 0.24, 'iron'));
  for (const x of [-0.1, 1.3]) parts.push(box(x, 0, 0.45, 0.06, 0.44, 0.2, 'iron'));
  for (const x of [0.0, 0.6, 1.2]) parts.push(box(x, 0.49, 0.4, 0.5, 0.012, 0.28, 'granite'));

  // Bus-stop sign on its pole near the kerb.
  const px = 2.55, pz = -0.85;
  parts.push(cylinder(px, 0, pz, 0.14, 0.05, 'iron'), cylinder(px, 0, pz, 0.07, 3.0, 'iron'), sphere(px, 3.0, pz, 0.09, 'iron'));
  parts.push(box(px, 2.35, pz - 0.05, 0.48, 0.55, 0.03, 'columbia'));
  parts.push(box(px, 2.6, pz - 0.068, 0.26, 0.14, 0.006, 'cream'), box(px - 0.04, 2.66, pz - 0.072, 0.12, 0.05, 0.004, 'columbia'));
  for (const dx of [-0.08, 0.08]) parts.push(sphere(px + dx, 2.57, pz - 0.07, 0.05, 'iron'));
  parts.push(box(px, 2.42, pz - 0.068, 0.36, 0.06, 0.006, 'cream'));
  parts.push(box(px, 1.98, pz - 0.05, 0.48, 0.34, 0.03, 'cream'));
  for (const [i, tone] of (['columbia', 'red', 'columbia'] as Tone[]).entries()) parts.push(box(px - 0.13 + i * 0.13, 2.18, pz - 0.068, 0.1, 0.07, 0.006, tone));
  for (const y of [2.07, 2.02]) parts.push(box(px, y, pz - 0.068, 0.36, 0.015, 0.006, 'iron'));
  parts.push(box(px, 1.0, pz - 0.06, 0.28, 0.6, 0.08, 'iron'), box(px, 1.06, pz - 0.103, 0.22, 0.46, 0.008, 'cream'));
  for (const y of [1.4, 1.34, 1.28, 1.22]) parts.push(box(px, y, pz - 0.109, 0.16, 0.012, 0.004, 'slate'));

  return prop('bus-shelter', parts);
}

/* ── Street-name sign ────────────────────────────────────────────── */

const CROSS = [[1, 3, 2], [1, 3, 2], [1, 3, 2], [11, 2]]; // W 116 ST, W 114 ST, W 113 ST, MORNINGSIDE DR
const AVENUE = [[8], [9, 2], [9, 2], [9, 2]]; // BROADWAY, AMSTERDAM AV, CLAREMONT AV, RIVERSIDE DR

/**
 * An NYC street-name post, ~3.3 m: a galvanised pole with a collar and
 * finial, two green blades crossed at the top with cream borders and
 * lettering on both faces, a black-and-white ONE WAY sign, and for some
 * seeds a cream parking-rules plate.
 */
export function streetSign(seed: number): Prop {
  const rnd = mulberry32(seed * 2654435 + 101);
  const parts: Part[] = [];

  parts.push(cylinder(0, 0, 0, 0.14, 0.12, 'granite'), cylinder(0, 0, 0, 0.08, 3.05, 'granite'), torus(0, 0.12, 0, 0.13, 0.03, 'granite'));
  parts.push(box(0, 2.62, 0, 0.11, 0.66, 0.11, 'iron'), cylinder(0, 3.28, 0, 0.08, 0.04, 'iron'), sphere(0, 3.3, 0, 0.08, 'iron'));

  // Upper blade along x (the cross street), lower blade along z (the avenue).
  const blades: { y: number; along: 'x' | 'z'; words: number[] }[] = [
    { y: 3.02, along: 'x', words: CROSS[Math.floor(rnd() * CROSS.length)]! },
    { y: 2.74, along: 'z', words: AVENUE[Math.floor(rnd() * AVENUE.length)]! },
  ];
  for (const b of blades) {
    const L = 0.95;
    parts.push(b.along === 'x' ? box(0, b.y, 0, L, 0.22, 0.02, 'leafDeep') : box(0, b.y, 0, 0.02, 0.22, L, 'leafDeep'));
    for (const s of [-1, 1]) {
      const n = s * 0.0115;
      for (const y of [b.y + 0.015, b.y + 0.193]) parts.push(b.along === 'x' ? box(0, y, n, L - 0.04, 0.012, 0.004, 'cream') : box(n, y, 0, 0.004, 0.012, L - 0.04, 'cream'));
      parts.push(...lettering(b.words, 0, L - 0.12, (u, w) => (b.along === 'x' ? box(s * u, b.y + 0.055, n, w, 0.11, 0.004, 'cream') : box(n, b.y + 0.055, s * u, 0.004, 0.11, w, 'cream'))));
    }
  }

  // ONE WAY: black plate, cream arrow, black letters on the shaft.
  const dir = rnd() < 0.5 ? -1 : 1;
  const zf = -0.055;
  parts.push(box(0, 2.18, zf, 0.76, 0.26, 0.015, 'iron'), box(0, 2.18, zf + 0.012, 0.04, 0.26, 0.02, 'iron'));
  parts.push(box(-dir * 0.07, 2.27, zf - 0.009, 0.48, 0.08, 0.004, 'cream'));
  parts.push({ shape: 'pyramid', at: [dir * 0.17, 2.31, zf - 0.009], size: [0.17, 0.15, 0.004], rot: [0, 0, -dir * (Math.PI / 2)], tone: 'cream' });
  parts.push(...lettering([3, 3], -dir * 0.08, 0.36, (u, w) => box(u, 2.29, zf - 0.012, w, 0.04, 0.003, 'iron')));

  // Parking rules on some posts.
  if (rnd() < 0.6) {
    parts.push(box(0, 1.55, zf, 0.3, 0.46, 0.012, 'cream'), box(0, 1.92, zf - 0.008, 0.24, 0.05, 0.004, 'red'));
    for (const y of [1.82, 1.76, 1.7, 1.62]) parts.push(box(0, y, zf - 0.008, 0.2, 0.018, 0.004, y > 1.75 ? 'red' : 'iron'));
    parts.push(box(dir * 0.06, 1.57, zf - 0.008, 0.1, 0.025, 0.004, 'iron'));
  }

  return prop('street-sign', parts);
}

/* ── Traffic signal ──────────────────────────────────────────────── */

/**
 * An NYC corner signal pole, ~7.6 m: fluted iron foot, galvanised shaft, a
 * mast arm with tie rod carrying a street-name sign and a three-lamp head
 * with visors and backplate, a second head on the pole for the side street,
 * a countdown pedestrian signal, a push button, and a cobra-head street lamp.
 */
export function trafficLight(): Prop {
  const parts: Part[] = [];

  // Pole.
  parts.push(cylinder(0, 0, 0, 0.52, 0.1, 'iron'), cylinder(0, 0.1, 0, 0.42, 0.8, 'iron'));
  for (let i = 0; i < 8; i++) {
    const t = (i * TAU) / 8;
    parts.push(plate(0.2 * Math.cos(t), 0.15, 0.2 * Math.sin(t), 0.06, 0.7, 0.05, 'iron', t));
  }
  parts.push(torus(0, 0.92, 0, 0.42, 0.06, 'iron'), cone(0, 0.92, 0, 0.36, 0.3, 'iron'));
  parts.push(cylinder(0, 0.9, 0, 0.22, 3.2, 'granite'), cylinder(0, 4.1, 0, 0.18, 3.1, 'granite'), dome(0, 7.2, 0, 0.2, 'granite'));

  // Mast arm, clamp and tie rod.
  parts.push(cylinder(0, 5.28, 0, 0.27, 0.3, 'granite'), seg([0, 5.42, 0], [4.25, 5.72, 0], 0.13, 'granite'), seg([0, 6.55, 0], [2.7, 5.62, 0], 0.05, 'granite'));
  parts.push(cylinder(0, 6.48, 0, 0.23, 0.14, 'granite'), dome(4.25, 5.66, 0, 0.13, 'granite'));

  // Street-name sign hung under the arm.
  const sy = 5.08;
  parts.push(box(2.05, sy, 0, 1.5, 0.38, 0.03, 'leafDeep'));
  for (const x of [1.55, 2.55]) parts.push(box(x, sy + 0.38, 0, 0.05, 0.16, 0.05, 'iron'));
  for (const s of [-1, 1]) {
    for (const y of [sy + 0.025, sy + 0.335]) parts.push(box(2.05, y, s * 0.016, 1.44, 0.018, 0.004, 'cream'));
    parts.push(...lettering([1, 3, 2], 2.05, 1.2, (u, w) => box(u, sy + 0.09, s * 0.016, w, 0.2, 0.004, 'cream'), 0.15));
  }

  // Signal heads: housing, backplate, three lenses with visors.
  const lamps: Tone[] = ['red', 'cream', 'leaf'];
  const hx = 3.95, hy = 4.44;
  parts.push(cylinder(hx, 5.42, 0, 0.07, 0.24, 'iron'), box(hx, hy, 0, 0.36, 0.98, 0.32, 'iron'), box(hx, hy - 0.12, 0.17, 0.6, 1.22, 0.03, 'iron'));
  for (const [i, tone] of lamps.entries()) {
    const y = hy + 0.77 - i * 0.29;
    parts.push(disc(hx, y, -0.16, 0.22, 0.03, tone, -Math.PI / 2), box(hx, y + 0.11, -0.25, 0.28, 0.025, 0.18, 'iron'));
  }
  const gy = 3.0;
  parts.push(box(-0.2, gy + 0.2, 0, 0.2, 0.06, 0.06, 'iron'), box(-0.2, gy + 0.75, 0, 0.2, 0.06, 0.06, 'iron'));
  parts.push(box(-0.42, gy, 0, 0.32, 0.98, 0.36, 'iron'), box(-0.25, gy - 0.1, 0, 0.03, 1.18, 0.56, 'iron'));
  for (const [i, tone] of lamps.entries()) {
    const y = gy + 0.77 - i * 0.29;
    parts.push(disc(-0.58, y, 0, 0.22, 0.03, tone, Math.PI), box(-0.67, y + 0.11, 0, 0.18, 0.025, 0.28, 'iron'));
  }

  // Pedestrian signal: hood, dark face, walking figure, countdown digits.
  const py = 2.15, pz = -0.27;
  parts.push(box(0, py + 0.12, -0.12, 0.08, 0.06, 0.08, 'iron'), box(0, py, pz, 0.44, 0.42, 0.24, 'iron'), box(0, py + 0.42, pz - 0.06, 0.46, 0.025, 0.2, 'iron'));
  parts.push(box(0, py + 0.03, pz - 0.12, 0.38, 0.36, 0.01, 'glass'));
  const wx = -0.09, wz = pz - 0.128;
  parts.push(sphere(wx, py + 0.29, wz, 0.045, 'cream'), box(wx, py + 0.17, wz, 0.035, 0.11, 0.004, 'cream'));
  parts.push({ ...box(wx - 0.02, py + 0.07, wz, 0.022, 0.11, 0.004, 'cream'), rot: [0, 0, -0.35] }, { ...box(wx + 0.02, py + 0.07, wz, 0.022, 0.11, 0.004, 'cream'), rot: [0, 0, 0.35] });
  parts.push({ ...box(wx - 0.01, py + 0.18, wz, 0.018, 0.09, 0.004, 'cream'), rot: [0, 0, 0.6] }, { ...box(wx + 0.01, py + 0.18, wz, 0.018, 0.09, 0.004, 'cream'), rot: [0, 0, -0.6] });
  for (const x of [0.06, 0.12]) parts.push(box(x, py + 0.1, wz, 0.04, 0.16, 0.004, 'red'));

  // Push button and its plate.
  parts.push(box(0, 1.05, -0.13, 0.1, 0.24, 0.06, 'iron'), cylinder(0, 1.1, -0.15, 0.05, 0.02, 'cream'), box(0, 1.18, -0.163, 0.08, 0.06, 0.004, 'cream'));

  // Cobra-head street lamp on a davit arm off the top.
  parts.push(seg([0, 7.05, 0], [1.7, 7.48, 0], 0.09, 'granite'), box(1.95, 7.36, 0, 0.72, 0.17, 0.3, 'granite'), box(2.0, 7.33, 0, 0.5, 0.04, 0.22, 'cream'));

  return prop('traffic-light', parts);
}

/* ── Sidewalk shed ───────────────────────────────────────────────── */

/**
 * A green NYC sidewalk shed along x (6–24 m): posts on base plates, headers
 * and longitudinal beams, knee braces at every post, X-bracing on the
 * building side and ends, a deck with a plywood parapet in sheets and its
 * stiffeners, lights hung in every bay on a conduit, and a permit board.
 */
export function sidewalkShed(length: number): Prop {
  const L = Math.min(24, Math.max(6, length));
  const nb = Math.max(3, Math.round(L / 2.4));
  const bay = L / nb;
  const zF = -0.95, zB = 0.95, yb = 2.85;
  const parts: Part[] = [];
  const xs = Array.from({ length: nb + 1 }, (_, i) => -L / 2 + i * bay);

  for (const [i, x] of xs.entries()) {
    for (const z of [zF, zB]) {
      parts.push(box(x, 0, z, 0.26, 0.02, 0.26, 'iron'), box(x, 0.02, z, 0.11, yb - 0.02, 0.11, 'leafDeep'));
      for (const dx of [-0.6, 0.6]) {
        if ((i === 0 && dx < 0) || (i === nb && dx > 0)) continue;
        parts.push(barXY(z, x, yb - 0.6, x + dx, yb, 0.07, 0.07, 'leafDeep'));
      }
    }
    parts.push(box(x, yb, 0, 0.12, 0.2, 2.1, 'leafDeep'));
  }
  for (const z of [zF, zB]) parts.push(box(0, yb, z, L + 0.2, 0.2, 0.13, 'leafDeep'));
  for (let i = 0; i < nb; i += 2) {
    parts.push(barXY(zB + 0.07, xs[i]!, 0.3, xs[i + 1]!, yb - 0.05, 0.05, 0.06, 'leafDeep'));
    parts.push(barXY(zB + 0.07, xs[i]!, yb - 0.05, xs[i + 1]!, 0.3, 0.05, 0.06, 'leafDeep'));
  }
  for (const x of [-L / 2 - 0.07, L / 2 + 0.07]) {
    parts.push(barYZ(x, 2.0, zF, yb - 0.05, zB, 0.05, 0.06, 'leafDeep'), barYZ(x, yb - 0.05, zF, 2.0, zB, 0.05, 0.06, 'leafDeep'));
  }

  // Deck and parapet.
  const yd = yb + 0.2;
  parts.push(box(0, yd, 0, L + 0.3, 0.1, 2.3, 'leafDeep'));
  for (let i = 0; i < nb; i++) parts.push(box((xs[i]! + xs[i + 1]!) / 2, yd + 0.1, -1.13, bay - 0.03, 1.05, 0.03, 'leafDeep'));
  for (const x of xs) parts.push(box(x, yd + 0.1, -1.07, 0.05, 1.05, 0.09, 'leafDeep'));
  for (const s of [-1, 1]) parts.push(box(s * (L / 2 + 0.135), yd + 0.1, 0, 0.03, 1.05, 2.3, 'leafDeep'));
  parts.push(box(0, yd + 1.15, -1.1, L + 0.3, 0.05, 0.12, 'leafDeep'));

  // Lights: a conduit under the deck and a lamp in every bay.
  parts.push(box(0, yd - 0.05, 0.25, L, 0.04, 0.04, 'iron'));
  for (let i = 0; i < nb; i++) {
    const x = (xs[i]! + xs[i + 1]!) / 2;
    parts.push(cylinder(x, yd - 0.3, 0.25, 0.03, 0.27, 'iron'), cylinder(x, yd - 0.42, 0.25, 0.14, 0.13, 'cream'), dome(x, yd - 0.3, 0.25, 0.2, 'iron', 0.5));
  }

  // Permit board on the second front post.
  const px = xs[1]!;
  parts.push(box(px, 1.35, zF - 0.065, 0.62, 0.46, 0.02, 'cream'), box(px, 1.72, zF - 0.077, 0.52, 0.05, 0.004, 'leafDeep'));
  for (const y of [1.62, 1.56, 1.5, 1.44]) parts.push(box(px - 0.04, y, zF - 0.077, 0.44, 0.015, 0.004, 'iron'));

  return prop('sidewalk-shed', parts);
}

/* ── Bike-share dock ─────────────────────────────────────────────── */

/** One bike-share bike in the plane x = x0, front wheel toward +z (into the dock). */
function bike(x0: number, tilt: number): Part[] {
  const out: Part[] = [];
  const F: V3 = [x0, 0.33, 0.12], R: V3 = [x0, 0.33, -0.98];
  const at = (y: number, z: number, dx = 0): V3 => [x0 + dx, y, z];
  for (const h of [F, R]) {
    out.push(ring(h[0], h[1], h[2], 0.66, 0.05, 'iron', Math.PI / 2), ring(h[0], h[1], h[2], 0.56, 0.02, 'granite', Math.PI / 2));
    out.push(disc(x0 - 0.04, h[1], h[2], 0.12, 0.08, 'granite', 0));
  }
  // Fenders: one arc segment over each wheel.
  out.push(barYZ(x0, 0.7, -0.06, 0.6, 0.38, 0.07, 0.02, 'columbia'), barYZ(x0, 0.71, -0.86, 0.58, -1.27, 0.07, 0.02, 'columbia'));
  // Frame: head tube, fork blades, the big step-through tube, seat tube, stays.
  const Hb = at(0.76, 0.0), H = at(0.95, -0.04), BB = at(0.3, -0.42), S = at(0.84, -0.6);
  out.push(seg(Hb, H, 0.07, 'columbia'));
  for (const dx of [-0.045, 0.045]) out.push(seg(at(0.78, 0.0, dx), at(0.33, 0.12, dx), 0.04, 'columbia'));
  out.push(seg(at(0.82, -0.03), BB, 0.09, 'columbia'), seg(BB, S, 0.07, 'columbia'));
  for (const dx of [-0.05, 0.05]) out.push(seg(at(0.3, -0.42, dx), at(0.33, -0.98, dx), 0.035, 'columbia'), seg(at(0.8, -0.58, dx), at(0.33, -0.98, dx), 0.03, 'columbia'));
  out.push(barYZ(x0 + 0.08, 0.3, -0.42, 0.33, -0.95, 0.03, 0.12, 'columbia'), box(x0, 0.27, -0.42, 0.3, 0.06, 0.06, 'iron'));
  // Saddle, stem, bars, front rack with its fairing and lamp.
  out.push(seg(S, at(1.0, -0.65), 0.035, 'iron'), box(x0, 1.0, -0.67, 0.16, 0.06, 0.26, 'iron'));
  out.push(seg(H, at(1.06, -0.02), 0.04, 'iron'), box(x0, 1.06, -0.04, 0.6, 0.03, 0.03, 'iron', tilt));
  out.push(box(x0, 0.92, 0.17, 0.36, 0.03, 0.28, 'iron'), box(x0, 0.74, 0.3, 0.26, 0.18, 0.04, 'columbia'), sphere(x0, 0.78, 0.33, 0.06, 'cream'));
  return out;
}

/**
 * A bike-share station: `n` docks (1–12) on a grey base plate, each post
 * with a status light and a blue bike docked front-first, and a payment
 * kiosk with its screen and solar panel plus a map totem at the +x end.
 */
export function bikeDock(n: number): Prop {
  const count = Math.min(12, Math.max(1, Math.floor(n)));
  const rnd = mulberry32(count * 131 + 9);
  const pitch = 0.85;
  const span = (count - 1) * pitch;
  const parts: Part[] = [];
  const zd = 0.48;

  parts.push(box(0.5, 0, zd, span + 2.2, 0.05, 0.6, 'granite'));
  for (let i = 0; i < count; i++) {
    const x = -span / 2 + i * pitch;
    parts.push(box(x, 0.05, zd, 0.16, 0.85, 0.24, 'granite'), sphere(x, 0.8, zd - 0.13, 0.05, 'leaf'));
    parts.push(...bike(x, (rnd() - 0.5) * 0.3));
  }

  // Kiosk: plinth, blue body, screen, card slot, mast and solar panel.
  const kx = span / 2 + 0.9;
  parts.push(box(kx, 0.05, zd, 0.6, 0.1, 0.45, 'granite'), box(kx, 0.15, zd, 0.5, 1.5, 0.36, 'columbia'));
  parts.push(box(kx, 1.15, zd - 0.185, 0.3, 0.24, 0.02, 'glass'), box(kx, 0.95, zd - 0.19, 0.2, 0.04, 0.02, 'iron'), box(kx, 0.6, zd - 0.185, 0.32, 0.2, 0.01, 'cream'));
  parts.push(box(kx, 1.65, zd, 0.54, 0.05, 0.4, 'iron'), cylinder(kx, 1.7, zd + 0.1, 0.06, 0.55, 'iron'));
  parts.push({ shape: 'box', at: [kx, 2.2, zd + 0.1], size: [0.8, 0.04, 0.55], rot: [-0.45, 0, 0], tone: 'glass' });
  // Map totem.
  const mx = kx + 0.6;
  parts.push(box(mx, 0.05, zd, 0.62, 1.9, 0.1, 'iron'), box(mx, 1.75, zd, 0.62, 0.12, 0.12, 'columbia'));
  for (const s of [-1, 1]) {
    parts.push(box(mx, 0.45, zd + s * 0.052, 0.52, 1.2, 0.008, 'cream'));
    parts.push(box(mx - 0.1, 0.9, zd + s * 0.058, 0.04, 0.6, 0.004, 'leaf'), box(mx + 0.05, 1.1, zd + s * 0.058, 0.36, 0.02, 0.004, 'slate'), box(mx, 0.75, zd + s * 0.058, 0.4, 0.02, 0.004, 'slate'));
  }

  return prop('bike-dock', parts);
}

/* ── Café tables ─────────────────────────────────────────────────── */

/** A Parisian bistro chair facing +x, its back toward −x. */
function chair(): Part[] {
  const out: Part[] = [];
  for (const [x, z] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) out.push(cylinder(x, 0, z, 0.025, 0.45, 'iron'));
  out.push(torus(0, 0.3, 0, 0.36, 0.02, 'iron'), cylinder(0, 0.45, 0, 0.42, 0.04, 'bark'), torus(0, 0.47, 0, 0.43, 0.025, 'iron'));
  for (const z of [-0.14, 0.14]) out.push({ ...cylinder(-0.17, 0.45, z, 0.025, 0.42, 'iron'), rot: [0, 0, 0.15] });
  out.push({ ...box(-0.21, 0.66, 0, 0.035, 0.18, 0.34, 'bark'), rot: [0, 0, 0.15] });
  return out;
}

/** A bistro table: cast base, pedestal, marble top, umbrella with cream canopy and valance. */
function table(): Part[] {
  const out: Part[] = [cylinder(0, 0, 0, 0.42, 0.03, 'iron'), cone(0, 0.03, 0, 0.2, 0.12, 'iron'), cylinder(0, 0.03, 0, 0.06, 0.69, 'iron')];
  out.push(cylinder(0, 0.72, 0, 0.62, 0.03, 'limestone'), torus(0, 0.735, 0, 0.63, 0.02, 'iron'));
  out.push(cylinder(0, 0.75, 0, 0.035, 1.6, 'bark'), cone(0, 2.05, 0, 1.8, 0.32, 'cream'));
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) * TAU) / 8;
    out.push(plate(0.86 * Math.cos(a), 1.95, 0.86 * Math.sin(a), 0.68, 0.1, 0.012, 'cream', a));
  }
  out.push(sphere(0, 2.35, 0, 0.06, 'bark'));
  return out;
}

/**
 * A sidewalk café of `n` bistro tables (1–10), each with two chairs set at
 * slightly careless angles and a small cream umbrella, on a paving pad with
 * a chalkboard A-frame at the front.
 */
export function cafeTables(n: number): Prop {
  const count = Math.min(10, Math.max(1, Math.floor(n)));
  const rnd = mulberry32(count * 977 + 5);
  const rows = count > 4 ? 2 : 1;
  const cols = Math.ceil(count / rows);
  const pitch = 2.1;
  const w = cols * pitch, d = rows * 1.9;
  const parts: Part[] = [box(0, 0, 0, w + 0.4, 0.04, d + 0.4, 'paving')];
  for (let i = 0; i < count; i++) {
    const c = i % cols, r = Math.floor(i / cols);
    const tx = -w / 2 + (c + 0.5) * pitch;
    const tz = rows === 1 ? 0 : -d / 2 + (r + 0.5) * 1.9;
    parts.push(...place(table(), tx, tz, 0).map((p) => ({ ...p, at: [p.at[0], p.at[1] + 0.04, p.at[2]] as V3 })));
    for (const side of [0, Math.PI]) {
      const a = side + (rnd() - 0.5) * 0.6;
      const r0 = 0.55 + rnd() * 0.08;
      // Chair sits at angle a from the table, facing it.
      const cx = tx - r0 * Math.cos(a), cz = tz + r0 * Math.sin(a);
      parts.push(...place(chair(), cx, cz, a + (rnd() - 0.5) * 0.3).map((p) => ({ ...p, at: [p.at[0], p.at[1] + 0.04, p.at[2]] as V3 })));
    }
  }
  // Chalkboard A-frame at the front edge.
  const ax = -w / 2 + 0.4, az = -d / 2 - 0.05;
  for (const s of [-1, 1]) parts.push({ shape: 'box', at: [ax, 0.04, az + s * 0.16], size: [0.5, 0.82, 0.03], rot: [-s * 0.2, 0, 0], tone: 'bark' });
  parts.push({ shape: 'box', at: [ax, 0.18, az - 0.155], size: [0.42, 0.58, 0.01], rot: [0.2, 0, 0], tone: 'iron' });
  for (const [y, wd] of [[0.62, 0.3], [0.5, 0.24], [0.42, 0.26], [0.34, 0.2]] as const) parts.push({ shape: 'box', at: [ax, y, az - 0.163 + (y - 0.18) * 0.2], size: [wd, 0.025, 0.005], rot: [0.2, 0, 0], tone: 'cream' });

  return prop('cafe-tables', parts);
}

/* ── Food truck ──────────────────────────────────────────────────── */

/**
 * A food truck, 6.4 m, cab at +x: cream body with a Columbia-blue stripe
 * all round, a serving window on the −z side with a counter, a striped
 * awning on struts and a name board, a chalk menu, cab glass, wheels with
 * hubs and arches, lights, a roof vent, and a generator on the kerb.
 */
export function foodTruck(): Prop {
  const parts: Part[] = [];
  const hz = 1.1;

  // Chassis, body, cab.
  parts.push(box(0, 0.35, 0, 6.2, 0.25, 1.9, 'iron'));
  parts.push(box(-0.8, 0.6, 0, 4.8, 2.5, 2 * hz, 'cream'), box(1.6 + 0.75, 0.6, 0, 1.5, 1.75, 2 * hz, 'cream'));
  parts.push({ shape: 'wedge', at: [2.35, 2.35, 0], size: [2 * hz, 0.35, 1.5], rot: [0, -Math.PI / 2, 0], tone: 'cream' });
  parts.push(box(3.11, 1.45, 0, 0.02, 0.75, 1.9, 'glass'), box(3.12, 2.22, 0, 0.03, 0.05, 2.0, 'iron'));
  for (const s of [-1, 1]) parts.push(box(2.3, 1.55, s * (hz + 0.005), 0.8, 0.6, 0.02, 'glass'), box(1.75, 0.75, s * (hz + 0.006), 0.03, 1.5, 0.02, 'iron'));
  // Stripe all round, and the roof.
  for (const s of [-1, 1]) parts.push(box(-0.8, 1.0, s * (hz + 0.006), 4.8, 0.22, 0.02, 'columbia'), box(2.35, 1.0, s * (hz + 0.006), 1.5, 0.22, 0.02, 'columbia'));
  parts.push(box(-3.205, 1.0, 0, 0.02, 0.22, 2 * hz, 'columbia'), box(3.105, 1.0, 0, 0.02, 0.22, 2 * hz, 'columbia'));
  parts.push(box(-0.8, 3.1, 0, 4.9, 0.06, 2 * hz + 0.06, 'cream'), box(-1.4, 3.16, 0.2, 0.9, 0.22, 0.8, 'granite'), box(-1.4, 3.38, 0.2, 0.7, 0.03, 0.6, 'iron'));
  parts.push(cylinder(0.6, 3.16, 0.5, 0.25, 0.2, 'granite'));

  // Serving window: dark opening, frame, counter with napkins and bottles.
  const wz = -hz - 0.01;
  parts.push(box(-0.9, 1.45, wz, 2.4, 1.0, 0.02, 'glass'), box(-0.9, 2.45, wz - 0.01, 2.5, 0.06, 0.04, 'iron'), box(-0.9, 1.39, wz - 0.01, 2.5, 0.06, 0.04, 'iron'));
  parts.push(box(-0.9, 1.42, wz - 0.18, 2.5, 0.05, 0.36, 'granite'));
  for (const x of [-1.9, 0.1]) parts.push(barYZ(x, 1.42, wz, 1.25, wz - 0.3, 0.04, 0.04, 'iron'));
  parts.push(box(-1.7, 1.47, wz - 0.15, 0.14, 0.14, 0.1, 'iron'), cylinder(-1.45, 1.47, wz - 0.18, 0.06, 0.16, 'red'), cylinder(-1.35, 1.47, wz - 0.18, 0.06, 0.16, 'cream'));
  // Awning: alternating stripes on a slope, struts, valance.
  const stripes = 8, aw = 2.8;
  for (let i = 0; i < stripes; i++) {
    const x = -0.9 - aw / 2 + (i + 0.5) * (aw / stripes);
    parts.push(barYZ(x, 2.72, wz, 2.42, wz - 0.95, aw / stripes, 0.03, i % 2 ? 'cream' : 'columbia'));
    parts.push(box(x, 2.27, wz - 0.95, aw / stripes, 0.15, 0.012, i % 2 ? 'cream' : 'columbia'));
  }
  for (const x of [-2.2, 0.4]) parts.push(barYZ(x, 2.0, wz, 2.42, wz - 0.92, 0.03, 0.03, 'iron'));
  // Name board above the awning.
  parts.push(box(-0.9, 2.78, wz - 0.01, 2.6, 0.26, 0.03, 'columbia'));
  parts.push(...lettering([5, 6], -0.9, 1.8, (u, w) => box(u, 2.84, wz - 0.03, w, 0.14, 0.006, 'cream')));
  // Chalk menu beside the window.
  parts.push(box(-2.75, 1.3, wz - 0.01, 0.8, 1.1, 0.03, 'iron'), box(-2.75, 2.24, wz - 0.03, 0.6, 0.06, 0.006, 'cream'));
  for (let i = 0; i < 6; i++) parts.push(box(-2.82, 2.08 - i * 0.12, wz - 0.03, 0.45, 0.025, 0.006, 'cream'), box(-2.48, 2.08 - i * 0.12, wz - 0.03, 0.1, 0.025, 0.006, 'cream'));

  // Wheels, arches, bumpers, lights, rear door.
  for (const x of [-2.2, 2.2]) {
    for (const s of [-1, 1]) {
      const psi = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      parts.push(box(x, 0.45, s * (hz - 0.1), 1.05, 0.55, 0.2, 'iron'));
      parts.push(disc(x, 0.45, s * (hz - 0.25), 0.9, 0.3, 'asphalt', psi), disc(x, 0.45, s * (hz + 0.04), 0.42, 0.03, 'granite', psi));
    }
  }
  parts.push(box(3.2, 0.4, 0, 0.18, 0.22, 2.1, 'iron'), box(-3.25, 0.4, 0, 0.12, 0.2, 2.1, 'iron'));
  parts.push(box(3.12, 0.75, 0, 0.04, 0.3, 0.9, 'iron'));
  for (const s of [-1, 1]) parts.push(sphere(3.1, 0.82, s * 0.75, 0.16, 'cream'), box(-3.22, 0.75, s * 0.85, 0.04, 0.22, 0.14, 'red'));
  parts.push(box(-3.215, 0.7, 0, 0.02, 2.1, 0.02, 'iron'), box(-3.23, 1.4, 0.12, 0.03, 0.05, 0.12, 'iron'));
  parts.push(box(-0.9, 0.35, -hz - 0.15, 1.0, 0.04, 0.3, 'iron'));

  // Generator on the kerb, with a cable to the truck.
  const gx = -3.8, gz = -0.9;
  parts.push(box(gx, 0, gz, 0.72, 0.55, 0.5, 'granite'), box(gx, 0.55, gz, 0.5, 0.04, 0.06, 'iron'));
  for (let i = 0; i < 4; i++) parts.push(box(gx - 0.1 + i * 0.07, 0.18, gz - 0.252, 0.035, 0.22, 0.006, 'iron'));
  parts.push(cylinder(gx + 0.25, 0.55, gz + 0.12, 0.05, 0.12, 'iron'), box(gx + 0.25, 0.25, gz - 0.255, 0.1, 0.06, 0.008, 'red'));
  parts.push(box((gx + 0.36 - 3.2) / 2, 0, gz + 0.1, Math.abs(gx + 0.36 + 3.2), 0.025, 0.025, 'iron'));

  return prop('food-truck', parts);
}

/* ── Planter ─────────────────────────────────────────────────────── */

/**
 * A granite planter box with raised panels and a rim round its soil, holding
 * (by seed) a clipped shrub, a bed of red and cream flowers with trailing
 * ivy, or a pair of boxwood topiary balls.
 */
export function planter(seed: number): Prop {
  const rnd = mulberry32(seed * 7919 + 3);
  const rr = (a: number, b: number) => a + (b - a) * rnd();
  const w = rr(0.9, 1.5), d = rr(0.5, 0.7), h = rr(0.48, 0.66);
  const parts: Part[] = [];

  parts.push(box(0, 0, 0, w + 0.06, 0.06, d + 0.06, 'granite'), box(0, 0.06, 0, w, h, d, 'granite'));
  for (const s of [-1, 1]) {
    parts.push(box(0, h + 0.06, s * (d / 2 - 0.02), w + 0.08, 0.06, 0.1, 'granite'));
    parts.push(box(s * (w / 2 - 0.02), h + 0.06, 0, 0.1, 0.06, d + 0.08, 'granite'));
    for (const u of [-w / 4, w / 4]) parts.push(box(u, 0.16, s * (d / 2 + 0.006), w / 2 - 0.14, h - 0.2, 0.012, 'granite'));
  }
  const ys = h + 0.08;
  parts.push(box(0, h + 0.02, 0, w - 0.1, 0.06, d - 0.1, 'brownstone'));

  const kind = Math.floor(rnd() * 3);
  if (kind === 0) {
    // Clipped shrub: a body, a lumpy lit top, shadowed flanks.
    parts.push(box(0, ys, 0, w - 0.22, 0.32, d - 0.2, 'leafDeep'));
    const nTop = Math.max(2, Math.round(w / 0.3));
    for (let i = 0; i < nTop; i++) {
      const x = -(w - 0.4) / 2 + ((w - 0.4) * i) / (nTop - 1);
      parts.push(ball([x, ys + 0.34 + rr(-0.02, 0.02), rr(-0.04, 0.04)], rr(0.32, 0.4), 'leaf', 0.6));
    }
    for (const s of [-1, 1]) parts.push(ball([s * (w / 2 - 0.18), ys + 0.2, 0], 0.36, 'leafDeep'));
  } else if (kind === 1) {
    // Flowers: a leafy mound dotted with red and cream, ivy over the front lip.
    const n = Math.max(3, Math.round(w / 0.25));
    for (let i = 0; i < n; i++) {
      const x = -(w - 0.3) / 2 + ((w - 0.3) * i) / (n - 1);
      parts.push(ball([x, ys + 0.1, rr(-0.08, 0.08)], rr(0.26, 0.34), i % 2 ? 'leaf' : 'leafDeep', 0.7));
    }
    const dots = 10 + Math.floor(rnd() * 7);
    for (let i = 0; i < dots; i++) {
      parts.push(ball([rr(-(w - 0.3) / 2, (w - 0.3) / 2), ys + rr(0.17, 0.24), rr(-d / 2 + 0.12, d / 2 - 0.12)], rr(0.06, 0.09), rnd() < 0.55 ? 'red' : 'cream'));
    }
    for (let i = 0; i < 3; i++) parts.push(ball([rr(-w / 2 + 0.2, w / 2 - 0.2), h + rr(-0.05, 0.05), -d / 2 - 0.02], rr(0.12, 0.18), 'leafDeep', 1.4));
  } else {
    // Topiary: two boxwood balls on short trunks over a groundcover.
    parts.push(box(0, ys - 0.02, 0, w - 0.14, 0.05, d - 0.14, 'leafDeep'));
    for (const s of [-1, 1]) {
      const x = s * (w / 4);
      parts.push(cylinder(x, ys, 0, 0.05, 0.22, 'bark'), ball([x, ys + 0.42, 0], rr(0.38, 0.46), 'leafDeep'), ball([x - 0.05, ys + 0.48, -0.06], 0.26, 'leaf', 0.8));
    }
  }

  return prop('planter', parts);
}

/* ── Con Ed steam stack ──────────────────────────────────────────── */

/**
 * The orange-and-white steam chimney set over a manhole: flared base,
 * tapering stack of alternating red and cream bands, a lipped cap with the
 * dark throat, and a puff of steam drifting off it.
 */
export function steamStack(): Prop {
  const parts: Part[] = [cylinder(0, 0, 0, 1.0, 0.02, 'iron'), torus(0, 0.02, 0, 1.0, 0.04, 'iron')];
  parts.push(cylinder(0, 0.02, 0, 0.9, 0.06, 'red'), cone(0, 0.08, 0, 0.84, 0.3, 'red'));
  const bands = 6, bh = 0.42, y0 = 0.18;
  for (let i = 0; i < bands; i++) {
    const dia = 0.62 - (0.1 * i) / (bands - 1);
    parts.push(cylinder(0, y0 + i * bh, 0, dia, bh, i % 2 ? 'cream' : 'red'));
  }
  const yt = y0 + bands * bh;
  parts.push(torus(0, yt, 0, 0.58, 0.07, 'red'), cylinder(0, yt, 0, 0.56, 0.06, 'red'), cylinder(0, yt + 0.06, 0, 0.42, 0.005, 'iron'));
  parts.push(ball([0.02, yt + 0.3, 0], 0.45, 'cream', 0.85), ball([0.18, yt + 0.68, 0.06], 0.62, 'cream', 0.8), ball([0.42, yt + 1.12, 0.12], 0.76, 'cream', 0.75));
  return prop('steam-stack', parts);
}
