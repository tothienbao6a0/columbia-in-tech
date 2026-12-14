/**
 * Street furniture for "Morning on Morningside": the small, lovingly made
 * objects that fill Broadway and College Walk at eye level. Every prop is
 * plain data in metres, front facing −z (see ../kit.ts).
 *
 * Rotations follow three.js's default Euler order (XYZ), so a part is turned
 * about z first, then y, then x. `lean` and `ring` below encode the two
 * rotations this file needs, so the trigonometry lives in one place.
 */

import { type Part, type Prop, type Shape, type Tone, box, cylinder, cone, dome, mulberry32, sphere, torus } from '../kit';
import type { Canopy, CanopyPart } from '../render';
import { PROUD, type SignedProp } from '../signs-atlas';

const TAU = Math.PI * 2;

/* ── Local helpers ───────────────────────────────────────────────── */

/**
 * A cylinder leaning `t` radians from vertical toward azimuth `psi`
 * (measured in the x–z plane from +x toward +z). t = π/2 lies it flat.
 */
function lean(x: number, y: number, z: number, dia: number, len: number, tone: Tone, t: number, psi: number): Part {
  return { shape: 'cylinder', at: [x, y, z], size: [dia, len, dia], rot: [0, -psi, -t], tone };
}

/** The far end of a `lean` cylinder's axis. */
function tip(x: number, y: number, z: number, len: number, t: number, psi: number): [number, number, number] {
  return [x + len * Math.sin(t) * Math.cos(psi), y + len * Math.cos(t), z + len * Math.sin(t) * Math.sin(psi)];
}

/** A torus standing upright, its plane holding the vertical and azimuth `phi`. */
function ring(x: number, y: number, z: number, dia: number, tube: number, tone: Tone, phi: number): Part {
  return { ...torus(x, y, z, dia, tube, tone), rot: [0, Math.PI / 2 - phi, Math.PI / 2] };
}

/** A thin plate on the surface of a round thing, its thin side facing out along azimuth `theta`. */
function plate(x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone, theta: number): Part {
  return box(x, y, z, w, h, d, tone, Math.PI / 2 - theta);
}

const LOCAL_Y: Record<Shape, [number, number]> = {
  box: [0, 1],
  cylinder: [0, 1],
  cone: [0, 1],
  sphere: [0, 1],
  dome: [0, 0.5],
  pyramid: [0, 1],
  wedge: [0, 1],
  torus: [-0.1, 0.1],
};

/** Half-extents (x, z) of the parts' rotated bounding boxes, for a footprint that is true by construction. */
function reach(parts: Part[]): [number, number] {
  let fx = 0;
  let fz = 0;
  for (const p of parts) {
    const [rx, ry, rz] = p.rot ?? [0, 0, 0];
    const [y0, y1] = LOCAL_Y[p.shape];
    for (const cx of [-0.5, 0.5])
      for (const cy of [y0, y1])
        for (const cz of [-0.5, 0.5]) {
          let x = cx * p.size[0];
          let y = cy * p.size[1];
          let z = cz * p.size[2];
          [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
          [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
          [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
          fx = Math.max(fx, Math.abs(p.at[0] + x));
          fz = Math.max(fz, Math.abs(p.at[2] + z));
        }
  }
  return [Math.ceil(fx * 10) / 10, Math.ceil(fz * 10) / 10];
}

/** A clump of foliage given by its centre rather than its base. */
const clump = (c: [number, number, number], d: number, tone: Tone, squash: number): Part => sphere(c[0], c[1] - (d * squash) / 2, c[2], d, tone, squash);

/** Where a round part's sphere is centred, in the prop frame: a sphere's middle, a dome's flat side. */
function roundCentre(p: Part): [number, number, number] {
  return p.shape === 'dome' ? [...p.at] : [p.at[0], p.at[1] + p.size[1] / 2, p.at[2]];
}

/**
 * The centre a crown shades round: the volume-weighted mean of its clumps'
 * centres, so the big lit clumps pull it more than the small fillers.
 */
export function canopyCentre(clumps: readonly Part[]): [number, number, number] {
  let w = 0;
  const c: [number, number, number] = [0, 0, 0];
  for (const p of clumps) {
    const v = p.size[0] * p.size[1] * p.size[2];
    const at = roundCentre(p);
    for (let i = 0; i < 3; i++) c[i] += at[i] * v;
    w += v;
  }
  return w > 0 ? (c.map((x) => x / w) as [number, number, number]) : c;
}

/** The radius of the sphere round `centre` that holds every clump. */
export function canopyRadius(clumps: readonly Part[], centre: readonly [number, number, number]): number {
  let r = 0;
  for (const p of clumps) {
    const at = roundCentre(p);
    r = Math.max(r, Math.hypot(at[0] - centre[0], at[1] - centre[1], at[2] - centre[2]) + Math.max(...p.size) / 2);
  }
  return r;
}

/** Mark clumps as one crown: every one shades round the same centre and bound (see render.ts, aBend). */
export function crown(clumps: readonly Part[]): CanopyPart[] {
  const centre = canopyCentre(clumps);
  const canopy: Canopy = { centre, radius: canopyRadius(clumps, centre) };
  return clumps.map((p) => ({ ...p, canopy }));
}

/* ── London plane tree ───────────────────────────────────────────── */

/**
 * A London plane, ~11–14 m: a mottled trunk forking into 3–4 crooked limbs,
 * each carrying a lit clump with a shadowed one tucked under it, a crown and
 * filler clumps round a lopsided canopy, all standing in a square tree pit
 * with an iron guard.
 */
export function planeTree(seed: number): Prop {
  const rnd = mulberry32(seed * 9973 + 17);
  const rr = (a: number, b: number) => a + (b - a) * rnd();
  const parts: Part[] = [];

  // Tree pit: mulch, granite kerb, a little groundcover.
  parts.push(box(0, 0, 0, 1.5, 0.04, 1.5, 'brownstone'));
  parts.push(box(0, 0, -0.8, 1.7, 0.09, 0.1, 'granite'), box(0, 0, 0.8, 1.7, 0.09, 0.1, 'granite'));
  parts.push(box(-0.8, 0, 0, 0.1, 0.09, 1.5, 'granite'), box(0.8, 0, 0, 0.1, 0.09, 1.5, 'granite'));
  for (let i = 0; i < 3; i++) {
    const a = rnd() * TAU;
    const r = rr(0.42, 0.52);
    parts.push(dome(r * Math.cos(a), 0.03, r * Math.sin(a), rr(0.22, 0.34), 'leafDeep', 0.7));
  }

  // Iron tree guard: corner posts with ball finials, two rails, pickets.
  const g = 0.68;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    parts.push(cylinder(sx * g, 0.04, sz * g, 0.05, 0.44, 'iron'), sphere(sx * g, 0.45, sz * g, 0.075, 'iron'));
  }
  for (const s of [-1, 1]) {
    for (const y of [0.1, 0.42]) {
      parts.push(box(0, y, s * g, 2 * g, 0.028, 0.028, 'iron'), box(s * g, y, 0, 0.028, 0.028, 2 * g, 'iron'));
    }
    for (let k = 1; k <= 4; k++) {
      const p = -g + (2 * g * k) / 5;
      parts.push(cylinder(p, 0.1, s * g, 0.02, 0.32, 'iron'), cylinder(s * g, 0.1, p, 0.02, 0.32, 'iron'));
    }
  }

  // Trunk: root flare, two tapering drums, a collar where the limbs leave.
  const trunkH = rr(3.0, 3.6);
  const split = trunkH * 0.55;
  parts.push(dome(0, 0.03, 0, 0.95, 'bark', 0.55));
  parts.push(cylinder(0, 0, 0, 0.58, split, 'bark'));
  parts.push(cylinder(0, split - 0.05, 0, 0.5, trunkH - split + 0.3, 'bark'));
  parts.push(sphere(0, trunkH - 0.4, 0, 0.66, 'bark', 0.9));
  const burlA = rnd() * TAU;
  parts.push(sphere(0.26 * Math.cos(burlA), rr(1.2, 2.0), 0.26 * Math.sin(burlA), 0.22, 'bark'));

  // The plane's camouflage bark: pale plates where the old bark flaked off.
  const patchTones: Tone[] = ['limestone', 'limestone', 'paving', 'granite'];
  const nPatches = 7 + Math.floor(rnd() * 4);
  for (let i = 0; i < nPatches; i++) {
    const a = rnd() * TAU;
    const y = rr(0.35, trunkH - 0.2);
    const r = y < split ? 0.29 : 0.25;
    parts.push(plate(r * Math.cos(a), y, r * Math.sin(a), rr(0.12, 0.24), rr(0.18, 0.4), 0.04, patchTones[Math.floor(rnd() * patchTones.length)], a));
  }

  // Canopy frame: a lopsided ellipsoid the clumps sit round.
  const C: [number, number, number] = [rr(-0.5, 0.5), trunkH + rr(5.4, 6.2), rr(-0.5, 0.5)];
  const Rx = rr(3.4, 4.2);
  const Rz = rr(3.4, 4.2);
  const Rv = rr(2.6, 3.1);
  const leaf: Part[] = [];
  const deep: Part[] = [];

  // Limbs: crooked (two segments with a knuckle), each with a side fork.
  const n = rnd() < 0.5 ? 3 : 4;
  const psi0 = rnd() * TAU;
  for (let i = 0; i < n; i++) {
    const psi = psi0 + (i * TAU) / n + rr(-0.35, 0.35);
    const t = rr(0.32, 0.55);
    const L = rr(4.6, 5.6);
    const b: [number, number, number] = [0.1 * Math.cos(psi), trunkH - 0.3, 0.1 * Math.sin(psi)];
    const k = tip(...b, L * 0.55, t, psi);
    const t2 = t + rr(-0.15, 0.2);
    const psi2 = psi + rr(-0.25, 0.25);
    const e = tip(...k, L * 0.5, t2, psi2);
    parts.push(lean(...b, 0.34, L * 0.55, 'bark', t, psi));
    parts.push(sphere(k[0], k[1] - 0.15, k[2], 0.3, 'bark'));
    parts.push(lean(...k, 0.24, L * 0.5, 'bark', t2, psi2));
    const psiF = psi + (i % 2 ? 1 : -1) * rr(0.7, 1.1);
    const tF = t + rr(0.25, 0.45);
    const LF = rr(1.8, 2.6);
    const f = tip(...k, LF, tF, psiF);
    parts.push(lean(...k, 0.18, LF, 'bark', tF, psiF));

    // A lit clump at the limb's end, a shadowed one tucked under and inside it.
    const ox = Math.cos(psi2);
    const oz = Math.sin(psi2);
    const d = rr(2.6, 3.3);
    leaf.push(clump([e[0] + ox * 0.5, e[1] + 0.4, e[2] + oz * 0.5], d, 'leaf', rr(0.78, 0.9)));
    deep.push(clump([e[0] - ox * 0.5, e[1] - 0.9, e[2] - oz * 0.5], d * 0.85, 'leafDeep', 0.8));
    leaf.push(clump([f[0], f[1] + 0.3, f[2]], rr(2.1, 2.7), 'leaf', rr(0.78, 0.9)));
  }
  parts.push(lean(0, trunkH - 0.3, 0, 0.26, rr(4.5, 5.5), 'bark', rr(0.05, 0.15), rnd() * TAU));

  // Crown, then filler clumps between the limbs round the canopy's shell.
  leaf.push(clump([C[0] + rr(-0.4, 0.4), C[1] + Rv * 0.72, C[2] + rr(-0.4, 0.4)], rr(3.0, 3.6), 'leaf', rr(0.8, 0.9)));
  const m = 4 + Math.floor(rnd() * 3);
  for (let j = 0; j < m; j++) {
    const a = psi0 + Math.PI / n + (j * TAU) / m + rr(-0.3, 0.3);
    const u = rr(-0.1, 0.55);
    const s = rr(0.7, 0.85);
    const h = Math.sqrt(1 - u * u) * s;
    leaf.push(clump([C[0] + Rx * h * Math.cos(a), C[1] + Rv * u * s, C[2] + Rz * h * Math.sin(a)], rr(2.4, 3.4), 'leaf', rr(0.75, 0.9)));
  }
  for (let j = 0; j < 2; j++) {
    deep.push(clump([C[0] + rr(-0.6, 0.6), C[1] - Rv * 0.45, C[2] + rr(-0.6, 0.6)], rr(2.6, 3.2), 'leafDeep', 0.8));
  }
  parts.push(...crown([...deep, ...leaf]));

  return { name: 'plane-tree', parts, footprint: reach(parts) };
}

/* ── Hedge ───────────────────────────────────────────────────────── */

/** A clipped boxwood hedge ~1 m tall along x: a body, a lumpy lit top in two staggered rows, bulging flanks, rounded ends. */
export function hedge(length: number): Prop {
  const rnd = mulberry32(Math.round(length * 1000) + 7);
  const rr = (a: number, b: number) => a + (b - a) * rnd();
  const half = length / 2;
  const parts: Part[] = [box(0, 0, 0, length + 0.3, 0.04, 1.0, 'brownstone'), box(0, 0, 0, length, 0.78, 0.8, 'leafDeep')];

  const nTop = Math.max(2, Math.ceil(length / 0.55));
  for (const [row, z] of [[0, -0.18], [1, 0.18]] as const) {
    for (let i = 0; i < nTop; i++) {
      const x = -half + 0.3 + ((length - 0.6) * (i + row * 0.5)) / (nTop - 0.5);
      parts.push(clump([x, 0.78 + rr(-0.03, 0.03), z + rr(-0.04, 0.04)], rr(0.62, 0.74), 'leaf', 0.6));
    }
  }
  const nSide = Math.max(1, Math.ceil(length / 0.7));
  for (const z of [-0.33, 0.33]) {
    for (let i = 0; i < nSide; i++) {
      const x = nSide === 1 ? 0 : -half + 0.35 + ((length - 0.7) * i) / (nSide - 1);
      parts.push(clump([x + rr(-0.08, 0.08), rr(0.4, 0.55), z], rr(0.44, 0.54), 'leafDeep', 1));
    }
  }
  for (const s of [-1, 1]) parts.push(clump([s * (half - 0.1), 0.5, 0], 0.82, 'leafDeep', 1.05));

  return { name: 'hedge', parts, footprint: [half + 0.5, 0.6] };
}

/* ── Lamp post ───────────────────────────────────────────────────── */

/**
 * A campus lamp post, ~4.85 m: fluted iron base, ringed shaft, a scrolled
 * crown, a glass lantern under a cream cap, and a Columbia-blue banner
 * hung toward the road on two arms, so it faces along the street. Both
 * faces of the banner carry the crown picture (signs.ts).
 */
export function lampPost(): SignedProp {
  const parts: Part[] = [];
  // Fluted base on a stepped foot.
  parts.push(cylinder(0, 0, 0, 0.46, 0.06, 'iron'), cylinder(0, 0.06, 0, 0.4, 0.06, 'iron'), cylinder(0, 0.12, 0, 0.32, 1.0, 'iron'));
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    parts.push(plate(0.16 * Math.cos(a), 0.2, 0.16 * Math.sin(a), 0.05, 0.84, 0.05, 'iron', a));
  }
  parts.push(torus(0, 1.12, 0, 0.38, 0.05, 'iron'), cylinder(0, 1.12, 0, 0.26, 0.12, 'iron'), cylinder(0, 1.24, 0, 0.19, 0.15, 'iron'));
  // Shaft with two rings and a collar.
  parts.push(cylinder(0, 1.39, 0, 0.12, 2.18, 'iron'));
  parts.push(torus(0, 2.1, 0, 0.17, 0.035, 'iron'), torus(0, 3.3, 0, 0.17, 0.035, 'iron'), cylinder(0, 3.55, 0, 0.18, 0.1, 'iron'));
  // Crown: a flared cup cradled by four scrolls.
  parts.push({ ...cone(0, 3.98, 0, 0.4, 0.33, 'iron'), rot: [Math.PI, 0, 0] });
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4 + Math.PI / 4;
    parts.push(ring(0.16 * Math.cos(a), 3.82, 0.16 * Math.sin(a), 0.2, 0.035, 'iron', a));
    parts.push(sphere(0.2 * Math.cos(a), 3.9, 0.2 * Math.sin(a), 0.05, 'iron'));
  }
  // Lantern: iron rings, glass drum, four mullions, cream cap and finial.
  parts.push(cylinder(0, 3.98, 0, 0.34, 0.05, 'iron'), cylinder(0, 4.03, 0, 0.3, 0.48, 'glass'));
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4 + Math.PI / 4;
    parts.push(plate(0.15 * Math.cos(a), 4.03, 0.15 * Math.sin(a), 0.03, 0.48, 0.03, 'iron', a));
  }
  parts.push(cylinder(0, 4.51, 0, 0.36, 0.04, 'iron'), dome(0, 4.55, 0, 0.44, 'cream', 0.65), cone(0, 4.66, 0, 0.14, 0.14, 'cream'), sphere(0, 4.78, 0, 0.07, 'iron'));
  // Banner: two arms with ball ends reaching toward the road, the blue banner, a cream hem and a small crown.
  const bz = -0.36, by = 2.28, bw = 0.46, bh = 0.92;
  for (const y of [2.3, 3.2]) parts.push(box(0, y, -0.33, 0.03, 0.03, 0.55, 'iron'), sphere(0, y - 0.02, -0.6, 0.06, 'iron'));
  parts.push(box(0, by, bz, 0.02, bh, bw, 'columbia'));
  parts.push(box(0, 2.36, bz, 0.026, 0.05, bw, 'cream'));
  parts.push(box(0, 2.82, bz, 0.026, 0.08, 0.14, 'cream'));
  for (const dz of [-0.05, 0, 0.05]) parts.push(sphere(0, 2.89, bz + dz, 0.035, 'cream'));
  const face = 0.01 + PROUD; // the banner's face, plus the picture's stand-off (clear of the hem and crown)
  const signs = (['+x', '-x'] as const).map((facing) => ({ cell: 'banner' as const, at: [facing === '+x' ? face : -face, by + bh / 2, bz] as [number, number, number], size: [bw - 0.01, bh - 0.01] as [number, number], facing }));

  return { name: 'lamp-post', parts, footprint: [0.3, 0.7], signs };
}

/* ── Bench ───────────────────────────────────────────────────────── */

/** A park bench, 1.8 m: cast-iron ends with scrolled arms, a centre bracket, four seat slats, three reclined back slats and a memorial plaque. */
export function bench(): Prop {
  const parts: Part[] = [];
  const recline = 0.22;
  const backZ = (y: number) => 0.12 + y * Math.tan(recline);
  for (const sx of [-0.82, 0.82]) {
    parts.push(box(sx, 0, -0.22, 0.07, 0.03, 0.12, 'iron'), box(sx, 0, -0.2, 0.05, 0.62, 0.06, 'iron'));
    parts.push(box(sx, 0, 0.14, 0.07, 0.03, 0.12, 'iron'));
    parts.push({ ...box(sx, 0, 0.12, 0.05, 0.92, 0.06, 'iron'), rot: [recline, 0, 0] });
    parts.push(box(sx, 0.38, -0.04, 0.05, 0.05, 0.42, 'iron'));
    parts.push(box(sx, 0.62, -0.005, 0.06, 0.04, 0.53, 'iron'));
    parts.push(ring(sx, 0.6, -0.28, 0.1, 0.03, 'iron', Math.PI / 2));
    parts.push(ring(sx, 0.08, -0.29, 0.09, 0.025, 'iron', Math.PI / 2));
  }
  parts.push(box(0, 0, -0.02, 0.05, 0.4, 0.05, 'iron'), box(0, 0.38, -0.04, 0.05, 0.05, 0.42, 'iron'));
  for (const z of [-0.19, -0.09, 0.01, 0.11]) parts.push(box(0, 0.43, z, 1.8, 0.035, 0.08, 'bark'));
  for (const y of [0.5, 0.63, 0.76]) parts.push({ ...box(0, y, backZ(y) - 0.04, 1.8, 0.1, 0.03, 'bark'), rot: [recline, 0, 0] });
  parts.push({ ...box(0, 0.785, backZ(0.785) - 0.057, 0.16, 0.045, 0.006, 'bronze'), rot: [recline, 0, 0] });

  return { name: 'bench', parts, footprint: [0.95, 0.4] };
}

/* ── Fire hydrant ────────────────────────────────────────────────── */

/** An NYC fire hydrant, ~0.85 m: bolted flange, red barrel, cream bonnet and nut, two capped side outlets on chains, a front pumper outlet. */
export function hydrant(): Prop {
  const parts: Part[] = [cylinder(0, 0, 0, 0.3, 0.05, 'red'), cylinder(0, 0.05, 0, 0.25, 0.06, 'red')];
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    parts.push(sphere(0.135 * Math.cos(a), 0.04, 0.135 * Math.sin(a), 0.03, 'red'));
  }
  parts.push(cylinder(0, 0.11, 0, 0.2, 0.42, 'red'), torus(0, 0.5, 0, 0.22, 0.03, 'red'), torus(0, 0.16, 0, 0.22, 0.03, 'red'));
  parts.push(cylinder(0, 0.52, 0, 0.25, 0.05, 'red'), dome(0, 0.57, 0, 0.23, 'cream', 0.8), cylinder(0, 0.65, 0, 0.065, 0.055, 'cream'));
  for (const s of [-1, 1]) {
    const psi = s > 0 ? 0 : Math.PI;
    parts.push(lean(s * 0.08, 0.42, 0, 0.09, 0.07, 'red', Math.PI / 2, psi));
    parts.push(lean(s * 0.15, 0.42, 0, 0.11, 0.035, 'cream', Math.PI / 2, psi));
    parts.push(lean(s * 0.185, 0.42, 0, 0.045, 0.02, 'cream', Math.PI / 2, psi));
    // Chain: three links from the cap down to an eye on the barrel.
    for (let k = 0; k < 3; k++) parts.push(ring(s * (0.165 - k * 0.018), 0.36 - k * 0.03, -0.03, 0.035, 0.01, 'iron', k % 2 ? Math.PI / 2 : 0));
  }
  parts.push(lean(0, 0.36, -0.08, 0.12, 0.07, 'red', Math.PI / 2, -Math.PI / 2));
  parts.push(lean(0, 0.36, -0.15, 0.14, 0.035, 'cream', Math.PI / 2, -Math.PI / 2));
  parts.push(lean(0, 0.36, -0.185, 0.05, 0.02, 'cream', Math.PI / 2, -Math.PI / 2));

  return { name: 'hydrant', parts, footprint: [0.3, 0.3] };
}

/* ── Litter basket ───────────────────────────────────────────────── */

/** An NYC wire-mesh litter basket, ~0.9 m: tapering hoops and outward-leaning ribs round a dark liner. */
export function trashCan(): Prop {
  const parts: Part[] = [cylinder(0, 0.02, 0, 0.44, 0.04, 'iron'), cylinder(0, 0.04, 0, 0.42, 0.82, 'asphalt')];
  const hoops = [0.04, 0.25, 0.48, 0.7, 0.9];
  for (const [i, y] of hoops.entries()) {
    const dia = 0.46 + (0.6 - 0.46) * (y / 0.9);
    parts.push(torus(0, y, 0, dia, i === hoops.length - 1 ? 0.045 : 0.025, 'iron'));
  }
  const t = Math.atan2(0.07, 0.86);
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16;
    parts.push(lean(0.23 * Math.cos(a), 0.04, 0.23 * Math.sin(a), 0.02, 0.86 / Math.cos(t), 'iron', t, a));
  }

  return { name: 'trash-can', parts, footprint: [0.35, 0.35] };
}

/* ── Bike rack ───────────────────────────────────────────────────── */

/** A row of `n` inverted-U iron hoops, 0.85 m apart along x, on two flat base bars. */
export function bikeRack(n: number): Prop {
  const count = Math.max(1, Math.floor(n));
  const span = (count - 1) * 0.85;
  const parts: Part[] = [box(0, 0, -0.3, span + 0.3, 0.02, 0.07, 'iron'), box(0, 0, 0.3, span + 0.3, 0.02, 0.07, 'iron')];
  for (let i = 0; i < count; i++) {
    const x = -span / 2 + i * 0.85;
    for (const s of [-1, 1]) {
      parts.push(cylinder(x, 0.02, s * 0.3, 0.1, 0.015, 'iron'), cylinder(x, 0.02, s * 0.3, 0.05, 0.64, 'iron'));
      parts.push(lean(x, 0.66, s * 0.3, 0.05, 0.17, 'iron', Math.PI / 4, s > 0 ? -Math.PI / 2 : Math.PI / 2));
      parts.push(sphere(x, 0.66 - 0.0275, s * 0.3, 0.055, 'iron'), sphere(x, 0.78 - 0.0275, s * 0.18, 0.055, 'iron'));
    }
    parts.push(lean(x, 0.78, -0.18, 0.05, 0.36, 'iron', Math.PI / 2, Math.PI / 2));
  }

  return { name: 'bike-rack', parts, footprint: [span / 2 + 0.45, 0.4] };
}

/* ── Subway entrance ─────────────────────────────────────────────── */

/**
 * The open IRT stair at Broadway & 116th: a dark stair slot (descending
 * toward +z, suggested at ground level by receding step nosings), iron
 * railings with a band of rings on three sides, green globe lamps on the two
 * mouth posts, and a cream station sign with the red 1-train disc.
 */
export function subwayEntrance(): SignedProp {
  const parts: Part[] = [];
  const hx = 0.95; // railing line, each side
  const z0 = -2.0; // mouth
  const z1 = 2.1; // back railing

  // Opening, coping and the first steps.
  parts.push(box(0, 0, 0.05, 1.6, 0.015, 4.1, 'asphalt'));
  parts.push(box(-0.92, 0, 0.05, 0.26, 0.06, 4.3, 'granite'), box(0.92, 0, 0.05, 0.26, 0.06, 4.3, 'granite'), box(0, 0, 2.12, 1.6, 0.06, 0.18, 'granite'));
  parts.push(box(0, 0, -2.04, 1.6, 0.02, 0.1, 'granite'));
  for (let i = 0; i < 8; i++) {
    const z = -1.95 + i * 0.28;
    if (i < 2) parts.push(box(0, 0.015, z + 0.12, 1.56, 0.012, 0.24, 'paving'));
    parts.push(box(0, 0.015, z, 1.56, 0.022, 0.05, i < 4 ? 'granite' : 'slate'));
  }

  // Railings: posts with finials, three rails, pickets, a ring band between the upper rails.
  const posts: [number, number][] = [];
  for (const s of [-1, 1]) for (const z of [-1.0, 0, 1.0, z1]) posts.push([s * hx, z]);
  posts.push([0, z1]);
  for (const [x, z] of posts) parts.push(cylinder(x, 0, z, 0.07, 1.04, 'iron'), sphere(x, 1.03, z, 0.09, 'iron'));
  for (const y of [0.08, 0.84, 0.99]) {
    for (const s of [-1, 1]) parts.push(box(s * hx, y, (z0 + z1) / 2, 0.045, 0.04, z1 - z0, 'iron'));
    parts.push(box(0, y, z1, 2 * hx, 0.04, 0.045, 'iron'));
  }
  for (const s of [-1, 1]) {
    for (let z = z0 + 0.16; z < z1 - 0.08; z += 0.16) parts.push(cylinder(s * hx, 0.1, z, 0.022, 0.75, 'iron'));
    for (let z = z0 + 0.3; z < z1 - 0.1; z += 0.32) parts.push(ring(s * hx, 0.92, z, 0.13, 0.022, 'iron', Math.PI / 2));
  }
  for (let x = -hx + 0.16; x < hx - 0.08; x += 0.16) parts.push(cylinder(x, 0.1, z1, 0.022, 0.75, 'iron'));
  for (let x = -hx + 0.3; x < hx - 0.1; x += 0.32) parts.push(ring(x, 0.92, z1, 0.13, 0.022, 'iron', 0));

  // Green globe lamps on the mouth posts.
  for (const s of [-1, 1]) {
    const x = s * hx;
    parts.push(cylinder(x, 0, z0, 0.24, 0.35, 'iron'), torus(x, 0.35, z0, 0.24, 0.04, 'iron'));
    parts.push(cylinder(x, 0.35, z0, 0.1, 2.2, 'iron'), torus(x, 1.0, z0, 0.14, 0.035, 'iron'), torus(x, 2.4, z0, 0.15, 0.04, 'iron'));
    parts.push(cylinder(x, 2.55, z0, 0.17, 0.08, 'iron'), sphere(x, 2.6, z0, 0.42, 'leaf'));
    parts.push(cone(x, 2.98, z0, 0.12, 0.1, 'iron'), sphere(x, 3.06, z0, 0.05, 'iron'));
  }

  // Station sign on the back railing: iron frame, cream panel, red 1 disc, lettering.
  parts.push(box(-0.4, 1.0, z1, 0.03, 0.08, 0.03, 'iron'), box(0.4, 1.0, z1, 0.03, 0.08, 0.03, 'iron'));
  parts.push(box(0, 1.06, z1 + 0.015, 1.06, 0.34, 0.02, 'iron'), box(0, 1.09, z1, 1.0, 0.28, 0.03, 'cream'));
  parts.push(lean(-0.36, 1.23, z1 - 0.015, 0.16, 0.012, 'red', Math.PI / 2, -Math.PI / 2));
  parts.push(box(0.08, 1.24, z1 - 0.018, 0.55, 0.035, 0.008, 'iron'), box(0.0, 1.15, z1 - 0.018, 0.4, 0.03, 0.008, 'iron'));
  // The station's name on it, both sides (signs.ts): in front of the disc and lettering, behind on the frame.
  const signs: SignedProp['signs'] = [
    { cell: 'subway', at: [0, 1.23, z1 - 0.027 - 0.004], size: [0.99, 0.27], facing: '-z' },
    { cell: 'subway', at: [0, 1.23, z1 + 0.025 + PROUD], size: [0.99, 0.27], facing: '+z' },
  ];

  return { name: 'subway-entrance', parts, footprint: [1.15, 2.3], signs };
}

/* ── Halal cart ──────────────────────────────────────────────────── */

/**
 * A halal food cart: steel box on two wheels with a tow hitch and propane
 * tank, a photo menu and sauce bottles on the customer side (−z), a griddle
 * of chicken and rice and steam pans on top, an awning frame carrying a lit
 * sign, and a red-and-cream striped umbrella with a scalloped valance.
 */
export function halalCart(): Prop {
  const parts: Part[] = [];

  // Running gear: chassis, axle, two wheels with hubs, hitch and jack.
  parts.push(box(0, 0.2, 0, 1.9, 0.1, 0.9, 'iron'), lean(0.25, 0.25, -0.5, 0.06, 1.0, 'iron', Math.PI / 2, Math.PI / 2));
  for (const s of [-1, 1]) {
    const psi = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    parts.push(lean(0.25, 0.25, s * 0.52, 0.5, 0.08, 'asphalt', Math.PI / 2, psi));
    parts.push(lean(0.25, 0.25, s * 0.51, 0.22, 0.1, 'granite', Math.PI / 2, psi));
    parts.push(lean(0.25, 0.25, s * 0.61, 0.06, 0.02, 'cream', Math.PI / 2, psi));
  }
  parts.push(box(-1.2, 0.27, 0, 0.45, 0.06, 0.06, 'iron'), sphere(-1.45, 0.25, 0, 0.1, 'iron'));
  parts.push(cylinder(-1.3, 0.04, 0, 0.05, 0.26, 'iron'), cylinder(-1.3, 0, 0, 0.12, 0.04, 'iron'));
  parts.push(box(1.15, 0.22, 0.2, 0.32, 0.03, 0.4, 'iron'), cylinder(1.15, 0.25, 0.2, 0.28, 0.45, 'limestone'), dome(1.15, 0.7, 0.2, 0.28, 'limestone', 0.6), cylinder(1.15, 0.78, 0.2, 0.06, 0.06, 'iron'));

  // Steel body and the customer side.
  parts.push(box(0, 0.3, 0, 2.0, 0.95, 1.0, 'granite'));
  parts.push(box(0, 1.05, -0.6, 1.9, 0.04, 0.2, 'limestone'));
  for (const x of [-0.8, 0.8]) parts.push(box(x, 0.95, -0.55, 0.04, 0.1, 0.1, 'iron'));
  parts.push(box(0, 0.42, -0.51, 1.5, 0.55, 0.02, 'cream'), box(0, 0.88, -0.515, 1.5, 0.1, 0.03, 'red'));
  const tiles: Tone[] = ['bark', 'leaf', 'brownstone', 'bark', 'brownstone', 'leaf', 'bark', 'red'];
  for (const [i, tone] of tiles.entries()) parts.push(box(-0.54 + (i % 4) * 0.36, i < 4 ? 0.66 : 0.47, -0.52, 0.28, 0.16, 0.03, tone));
  parts.push(cylinder(-0.75, 1.09, -0.62, 0.06, 0.15, 'red'), cone(-0.75, 1.24, -0.62, 0.04, 0.05, 'red'));
  parts.push(cylinder(-0.65, 1.09, -0.62, 0.06, 0.15, 'cream'), cone(-0.65, 1.24, -0.62, 0.04, 0.05, 'cream'));
  parts.push(box(0.75, 1.09, -0.62, 0.12, 0.12, 0.08, 'granite'), box(0.75, 1.21, -0.62, 0.08, 0.04, 0.01, 'cream'));
  // A dark vendor's window on the back.
  parts.push(box(0.2, 0.75, 0.505, 1.1, 0.4, 0.02, 'glass'), box(0.2, 1.15, 0.51, 1.16, 0.04, 0.03, 'iron'));

  // Cooking top: griddle with chicken, onions and rice, guards, three steam pans.
  parts.push(box(-0.2, 1.25, 0.05, 0.9, 0.03, 0.6, 'iron'));
  const bits: [number, number, Tone][] = [[-0.5, -0.1, 'bark'], [-0.35, 0.0, 'bark'], [-0.2, -0.15, 'bark'], [-0.1, 0.05, 'bark'], [0.05, -0.08, 'bark'], [-0.3, 0.18, 'leaf'], [0.1, 0.15, 'leaf']];
  for (const [x, z, tone] of bits) parts.push(box(x, 1.28, z, 0.09, 0.03, 0.07, tone, x * 3));
  parts.push(dome(-0.5, 1.28, 0.18, 0.26, 'cream', 0.45));
  parts.push(box(-0.2, 1.25, 0.38, 0.95, 0.3, 0.04, 'granite'), box(-0.67, 1.25, 0.05, 0.04, 0.2, 0.6, 'granite'), box(0.27, 1.25, 0.05, 0.04, 0.2, 0.6, 'granite'));
  for (const [i, tone] of (['cream', 'red', 'leaf'] as Tone[]).entries()) {
    const x = 0.45 + i * 0.22;
    parts.push(box(x, 1.25, 0.05, 0.2, 0.07, 0.3, 'limestone'), box(x, 1.3, 0.05, 0.16, 0.03, 0.26, tone));
  }

  // Awning frame and its lit sign facing the street.
  for (const [x, z] of [[-0.95, -0.45], [0.95, -0.45], [-0.95, 0.45], [0.95, 0.45]]) parts.push(cylinder(x, 1.25, z, 0.035, 0.8, 'iron'));
  for (const z of [-0.45, 0.45]) parts.push(box(0, 2.03, z, 1.94, 0.035, 0.035, 'iron'));
  for (const x of [-0.95, 0.95]) parts.push(box(x, 2.03, 0, 0.035, 0.035, 0.94, 'iron'));
  parts.push(box(0, 1.72, -0.47, 1.9, 0.3, 0.04, 'cream'), box(0, 1.72, -0.48, 1.9, 0.04, 0.04, 'red'), box(0, 1.98, -0.48, 1.9, 0.04, 0.04, 'red'));
  parts.push(box(0, 1.84, -0.493, 0.9, 0.06, 0.008, 'iron'));

  // Umbrella: pole, red cone, eight cream stripes (inner and outer halves so they taper), valance, finial.
  const yb = 2.3;
  const R = 1.2;
  const H = 0.45;
  const slope = Math.atan2(H, R);
  parts.push(cylinder(0, 1.25, 0, 0.045, yb + H - 1.25, 'iron'), cone(0, yb, 0, 2 * R, H, 'red'));
  for (let k = 0; k < 16; k += 2) {
    const a = ((k + 0.5) * TAU) / 16;
    for (const [r0, r1, w] of [[0.15, 0.6, 0.2], [0.6, R, 0.44]]) {
      const rm = (r0 + r1) / 2;
      const y = yb + H * (1 - rm / R) + 0.004;
      parts.push({ shape: 'box', at: [rm * Math.cos(a), y, rm * Math.sin(a)], size: [(r1 - r0) / Math.cos(slope), 0.02, w], rot: [0, -a, -slope], tone: 'cream' });
    }
  }
  for (let k = 0; k < 16; k++) {
    const a = ((k + 0.5) * TAU) / 16;
    parts.push(plate(R * Math.cos(a), yb - 0.13, R * Math.sin(a), 0.46, 0.13, 0.015, k % 2 ? 'red' : 'cream', a));
  }
  parts.push(sphere(0, yb + H - 0.04, 0, 0.09, 'cream'));

  return { name: 'halal-cart', parts, footprint: [1.55, 1.25] };
}

/* ── Newspaper box ───────────────────────────────────────────────── */

/** A newspaper vending box, ~1.1 m: blue body on four legs, a window showing the day's front page, a handle, a nameplate, and a coin box. */
export function newsBox(): Prop {
  const parts: Part[] = [];
  for (const [x, z] of [[-0.2, -0.17], [0.2, -0.17], [-0.2, 0.17], [0.2, 0.17]]) {
    parts.push(box(x, 0, z, 0.07, 0.015, 0.07, 'iron'), box(x, 0.015, z, 0.04, 0.29, 0.04, 'iron'));
  }
  parts.push(box(0, 0.3, 0, 0.5, 0.68, 0.42, 'columbia'), box(0, 0.98, 0, 0.54, 0.05, 0.46, 'columbia'));
  parts.push(box(0, 0.3, 0, 0.52, 0.03, 0.44, 'iron'));
  // Window with the front page: headline, a photo, columns.
  parts.push(box(0, 0.6, -0.215, 0.4, 0.33, 0.02, 'iron'), box(0, 0.625, -0.222, 0.36, 0.28, 0.012, 'glass'));
  parts.push(box(0, 0.63, -0.2285, 0.28, 0.21, 0.006, 'cream'));
  parts.push(box(0, 0.8, -0.232, 0.22, 0.025, 0.004, 'iron'), box(-0.06, 0.66, -0.232, 0.12, 0.1, 0.004, 'granite'));
  for (const y of [0.7, 0.67, 0.64]) parts.push(box(0.07, y, -0.232, 0.09, 0.012, 0.004, 'iron'));
  // Handle, nameplate, coin box.
  parts.push(box(0, 0.52, -0.245, 0.18, 0.025, 0.025, 'iron'));
  for (const x of [-0.08, 0.08]) parts.push(box(x, 0.52, -0.225, 0.02, 0.025, 0.03, 'iron'));
  parts.push(box(0, 0.36, -0.212, 0.4, 0.09, 0.01, 'cream'), box(0, 0.395, -0.218, 0.26, 0.022, 0.004, 'iron'));
  parts.push(box(0.15, 1.03, -0.1, 0.13, 0.14, 0.12, 'granite'), box(0.15, 1.12, -0.162, 0.05, 0.008, 0.004, 'iron'));
  parts.push(lean(0.15, 1.06, -0.16, 0.025, 0.01, 'iron', Math.PI / 2, -Math.PI / 2));

  return { name: 'news-box', parts, footprint: [0.35, 0.3] };
}
