/**
 * Low Memorial Library (McKim, Mead & White, 1895), modelled like an
 * architect's presentation model: a limestone Greek-cross block on a granite
 * terrace, the three-flight Low Steps with Alma Mater on the middle landing,
 * a ten-column Ionic portico under an inscribed entablature, corner
 * pavilions, an octagonal drum and a shallow granite dome with a lantern.
 *
 * Authored in the flat prop frame: the engine places road-facing buildings
 * rigidly and adds a hidden plinth beneath them.
 *
 * The generic architectural pieces (columns, windows, cornices, balustrades)
 * are exported for the other campus buildings.
 */
import { box, cylinder, dome, pyramid, rowX, sphere, torus, type Part, type Prop, type Tone } from '../kit';

const LS: Tone = 'limestone';
const GR: Tone = 'granite';
const BZ: Tone = 'bronze';
const GL: Tone = 'glass';
const IR: Tone = 'iron';

/** A box spanning x0..x1 and z0..z1 (optionally cut into chunks no longer than `max`). */
export function slab(x0: number, x1: number, y: number, h: number, z0: number, z1: number, tone: Tone, max = Infinity): Part[] {
  const nx = Math.max(1, Math.ceil((x1 - x0) / max - 1e-9));
  const nz = Math.max(1, Math.ceil((z1 - z0) / max - 1e-9));
  const w = (x1 - x0) / nx, d = (z1 - z0) / nz;
  const out: Part[] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) out.push(box(x0 + w * (i + 0.5), y, z0 + d * (j + 0.5), w, h, d, tone));
  return out;
}

/** A flight of n steps rising toward +z from zStart, each tread a slab to the back of the flight. */
export function flight(x0: number, x1: number, y: number, zStart: number, n: number, rise: number, run: number, tone: Tone): Part[] {
  const zEnd = zStart + n * run;
  return Array.from({ length: n }, (_, i) => slab(x0, x1, y + i * rise, rise, zStart + i * run, zEnd, tone)).flat();
}

/**
 * Move a group built facing −z at the origin to (x, z), turned by `a` about
 * y (a = π faces +z, −π/2 faces +x, π/2 faces −x). Parts already turned
 * about x (volutes lying along z) are re-expressed so their axis turns too.
 */
export function place(parts: Part[], x: number, z: number, a: number): Part[] {
  const c = Math.cos(a), s = Math.sin(a);
  return parts.map((p) => {
    const [px, py, pz] = p.at;
    const at: [number, number, number] = [x + px * c + pz * s, py, z - px * s + pz * c];
    const [rx, ry, rz] = p.rot ?? [0, 0, 0];
    // Rx(π/2)·Rz(−a) carries local y to (sin a, 0, cos a): the turned z axis.
    const rot: [number, number, number] = rx ? [rx, 0, rz - a] : [0, ry + a, rz];
    return { ...p, at, rot };
  });
}

/* ── Classical pieces (all built facing −z) ──────────────────────── */

/** A cylinder lying along z from z0 for `len`, centred on (x, y): a volute, a roll. */
export function roll(x: number, y: number, z0: number, diameter: number, len: number, tone: Tone): Part {
  return { shape: 'cylinder', at: [x, y, z0], size: [diameter, len, diameter], rot: [Math.PI / 2, 0, 0], tone };
}

/** An Ionic column: square plinth, two tori and a scotia, shaft, astragal, echinus, bolster with volutes, abacus. */
export function ionicColumn(x: number, y: number, z: number, H: number, D: number, tone: Tone = LS): Part[] {
  const plinthH = 0.22 * D, baseH = 0.3 * D, capH = 0.62 * D;
  const ys = y + plinthH + baseH;
  const yc = y + H - capH;
  return [
    box(x, y, z, 1.42 * D, plinthH, 1.42 * D, tone),
    torus(x, y + plinthH + 0.08 * D, z, 1.34 * D, 0.16 * D, tone),
    cylinder(x, y + plinthH, z, 1.14 * D, baseH, tone),
    torus(x, ys - 0.05 * D, z, 1.2 * D, 0.1 * D, tone),
    cylinder(x, ys, z, D, yc - ys, tone),
    torus(x, yc - 0.08 * D, z, 1.1 * D, 0.08 * D, tone),
    cylinder(x, yc, z, 1.1 * D, 0.16 * D, tone),
    box(x, yc + 0.12 * D, z, 1.48 * D, 0.32 * D, 0.82 * D, tone),
    roll(x - 0.66 * D, yc + 0.24 * D, z - 0.44 * D, 0.46 * D, 0.88 * D, tone),
    roll(x + 0.66 * D, yc + 0.24 * D, z - 0.44 * D, 0.46 * D, 0.88 * D, tone),
    box(x, yc + 0.44 * D, z, 1.34 * D, 0.18 * D, 1.34 * D, tone),
  ];
}

/** A pilaster standing proud of a wall face at zFace: base, shaft, Ionic capital (volutes optional). */
export function pilaster(x: number, y: number, zFace: number, H: number, W: number, proj = 0.35, tone: Tone = LS, volutes = true): Part[] {
  const out = [
    box(x, y, zFace - (proj + 0.12) / 2, W + 0.3, 0.45, proj + 0.12, tone),
    box(x, y + 0.45, zFace - proj / 2, W, H - 0.45 - 0.62, proj, tone),
    box(x, y + H - 0.62, zFace - (proj + 0.08) / 2, W + 0.22, 0.36, proj + 0.08, tone),
    box(x, y + H - 0.26, zFace - (proj + 0.16) / 2, W + 0.36, 0.26, proj + 0.16, tone),
  ];
  if (volutes) for (const s of [-1, 1]) out.push(roll(x + s * (W / 2 + 0.04), y + H - 0.44, zFace - proj - 0.1, 0.3, proj + 0.1, tone));
  return out;
}

/** A triangular pediment facing −z: two ramps meeting at the apex over x. */
export function pediment(x: number, y: number, zc: number, W: number, rise: number, depth: number, tone: Tone = LS): Part[] {
  return [
    { shape: 'wedge', at: [x - W / 4, y, zc], size: [depth, rise, W / 2], rot: [0, Math.PI / 2, 0], tone },
    { shape: 'wedge', at: [x + W / 4, y, zc], size: [depth, rise, W / 2], rot: [0, -Math.PI / 2, 0], tone },
  ];
}

/**
 * A window opening in a wall whose face is at zFace: glass set back behind a
 * stone surround (jambs, lintel, sill), with an optional cornice hood or a
 * pediment over it.
 */
export function frontWindow(x: number, y: number, zFace: number, w: number, h: number, hood: 'none' | 'cornice' | 'pediment' = 'none', tone: Tone = LS): Part[] {
  const out = [
    box(x, y, zFace - 0.04, w, h, 0.12, GL),
    box(x - w / 2 - 0.17, y - 0.04, zFace - 0.14, 0.34, h + 0.08, 0.28, tone),
    box(x + w / 2 + 0.17, y - 0.04, zFace - 0.14, 0.34, h + 0.08, 0.28, tone),
    box(x, y + h, zFace - 0.15, w + 0.84, 0.42, 0.3, tone),
    box(x, y - 0.2, zFace - 0.2, w + 0.7, 0.2, 0.4, tone),
  ];
  if (hood !== 'none') out.push(box(x, y + h + 0.42, zFace - 0.26, w + 1.2, 0.16, 0.52, tone));
  if (hood === 'pediment') out.push(...pediment(x, y + h + 0.58, zFace - 0.22, w + 1.1, 0.75, 0.44, tone));
  return out;
}

/**
 * A cornice along a wall face at zFace from x0 to x1, 1.02 m tall: bed
 * moulding with a row of dentils, the projecting corona, a cyma cap.
 */
export function cornice(x0: number, x1: number, y: number, zFace: number, dentils = true, tone: Tone = LS): Part[] {
  const back = zFace + 0.5;
  const out = slab(x0 + 0.1, x1 - 0.1, y, 0.54, zFace - 0.2, back, tone);
  if (dentils) {
    const n = Math.max(2, Math.round((x1 - x0 - 0.6) / 0.6) + 1);
    out.push(...rowX(n, x0 + 0.3, x1 - 0.3, (x) => [box(x, y + 0.28, zFace - 0.2, 0.26, 0.26, 0.4, tone)]));
  }
  out.push(...slab(x0, x1, y + 0.54, 0.34, zFace - 0.72, back, tone), ...slab(x0 - 0.05, x1 + 0.05, y + 0.88, 0.14, zFace - 0.82, back, tone));
  return out;
}

/** A balustrade along x on a line z: plinth rail, dado posts every ~4 m, turned balusters, top rail. */
export function balustrade(x0: number, x1: number, y: number, z: number, h = 1.0, tone: Tone = LS): Part[] {
  const out = [...slab(x0, x1, y, 0.18, z - 0.3, z + 0.3, tone), ...slab(x0 - 0.05, x1 + 0.05, y + h - 0.18, 0.18, z - 0.36, z + 0.36, tone)];
  const panels = Math.max(1, Math.round((x1 - x0) / 4.2));
  const pw = (x1 - x0) / panels;
  for (let i = 0; i <= panels; i++) out.push(box(x0 + i * pw, y, z, 0.5, h - 0.18, 0.5, tone));
  for (let i = 0; i < panels; i++) {
    const a = x0 + i * pw + 0.5, b = x0 + (i + 1) * pw - 0.5;
    const m = Math.max(2, Math.floor((b - a) / 0.5) + 1);
    out.push(...rowX(m, a, b, (x) => [cylinder(x, y + 0.18, z, 0.2, h - 0.36, tone)]));
  }
  return out;
}

/** A campus lamp standard on a granite block: iron post, cream lamp in an iron cage, pyramid cap, finial. */
export function lantern(x: number, y: number, z: number, postH = 3.0): Part[] {
  const top = y + 1.0 + postH;
  return [
    box(x, y, z, 0.8, 0.85, 0.8, GR),
    box(x, y + 0.85, z, 0.95, 0.15, 0.95, GR),
    cylinder(x, y + 1.0, z, 0.36, 0.35, IR),
    cylinder(x, y + 1.0, z, 0.15, postH, IR),
    box(x, top - 0.06, z, 0.62, 0.08, 0.62, IR),
    box(x, top, z, 0.5, 0.72, 0.5, 'cream'),
    pyramid(x, top + 0.72, z, 0.68, 0.38, 0.68, IR),
    sphere(x, top + 1.06, z, 0.16, IR),
  ];
}

/** Incised letters along a frieze face: one small inset block per character, centred on cx. */
export function inscription(text: string, cx: number, y: number, zFace: number, pitch: number, h: number, tone: Tone = GR): Part[] {
  const x0 = cx - (text.length * pitch) / 2 + pitch / 2;
  return [...text].flatMap((ch, i) => (ch === ' ' ? [] : [box(x0 + i * pitch, y, zFace - 0.03, pitch * 0.62, h, 0.06, tone)]));
}

/** A regular octagon (apothem a, faces at multiples of 45°) as four crossed bands. */
export function octagon(x: number, y: number, z: number, a: number, h: number, tone: Tone): Part[] {
  const s = 2 * a * Math.tan(Math.PI / 8);
  return [0, 1, 2, 3].map((k) => box(x, y, z, 2 * a, h, s, tone, (k * Math.PI) / 4));
}

/* ── Alma Mater ──────────────────────────────────────────────────── */

/** Daniel Chester French's seated bronze (1903) on its granite pedestal: throne, drapery, open arms, sceptre and crown. */
function almaMater(x: number, y: number, z: number): Part[] {
  const out: Part[] = [
    box(x, y, z, 3.4, 0.35, 3.4, GR),
    box(x, y + 0.35, z, 3.0, 0.25, 3.0, GR),
    box(x, y + 0.6, z, 2.6, 1.05, 2.6, GR),
    box(x, y + 1.65, z, 2.9, 0.2, 2.9, GR),
    box(x, y + 1.85, z, 2.7, 0.15, 2.7, GR),
    box(x, y + 0.95, z - 1.32, 1.1, 0.45, 0.06, BZ), // plaque
  ];
  const b = y + 2.0;
  out.push(
    box(x, b, z + 0.1, 2.3, 0.12, 2.0, BZ), // throne plinth
    box(x, b + 0.12, z + 0.25, 2.1, 0.95, 1.6, BZ), // seat
    box(x, b + 0.12, z + 0.95, 2.2, 2.7, 0.35, BZ), // back
    box(x, b + 2.82, z + 0.95, 2.45, 0.18, 0.45, BZ), // cresting
  );
  for (const s of [-1, 1]) {
    out.push(box(x + s * 1.0, b + 1.07, z + 0.25, 0.28, 0.5, 1.5, BZ), sphere(x + s * 1.0, b + 1.38, z - 0.55, 0.36, BZ));
    out.push(box(x + s * 0.3, b + 0.12, z - 1.36, 0.32, 0.18, 0.42, BZ)); // feet under the hem
  }
  out.push(
    box(x, b + 1.07, z - 0.1, 1.35, 0.45, 1.35, BZ), // lap
    { shape: 'wedge', at: [x, b + 0.12, z - 0.95], size: [1.5, 1.4, 0.6], tone: BZ }, // drapery over the knees
    { shape: 'cylinder', at: [x, b + 1.5, z + 0.2], size: [1.05, 1.35, 0.72], tone: BZ }, // draped torso
    box(x, b + 1.6, z + 0.56, 1.35, 1.3, 0.25, BZ), // mantle down the back
    box(x, b + 2.6, z + 0.2, 1.3, 0.3, 0.62, BZ), // shoulders
    cylinder(x, b + 2.9, z + 0.2, 0.3, 0.22, BZ),
    sphere(x, b + 3.08, z + 0.18, 0.56, BZ), // head
    sphere(x, b + 3.2, z + 0.4, 0.4, BZ), // hair knot
    torus(x, b + 3.48, z + 0.18, 0.6, 0.09, BZ), // laurel crown
    box(x - 0.15, b + 1.52, z - 0.45, 0.72, 0.08, 0.52, BZ), // open book on the lap
    sphere(x - 0.62, b + 0.72, z - 1.0, 0.24, BZ), // the owl hidden in the folds
  );
  // Arms open in welcome: upper arm out and up, forearm raised.
  const up = 1.15, fore = 0.7;
  for (const s of [-1, 1]) {
    const sx = x + s * 0.62, sy = b + 2.72, zc = z + 0.15;
    const ex = sx + s * 0.85 * Math.sin(up), ey = sy + 0.85 * Math.cos(up);
    const hx = ex + s * 0.75 * Math.sin(fore), hy = ey + 0.75 * Math.cos(fore);
    out.push(
      { shape: 'box', at: [sx, sy, zc], size: [0.27, 0.85, 0.3], rot: [0, 0, -s * up], tone: BZ },
      { shape: 'box', at: [sx + s * 0.25, sy - 0.55, zc], size: [0.42, 0.7, 0.16], rot: [0, 0, -s * up * 0.6], tone: BZ }, // hanging sleeve
      { shape: 'box', at: [ex, ey, zc], size: [0.22, 0.75, 0.24], rot: [0, 0, -s * fore], tone: BZ },
      sphere(hx, hy - 0.11, zc, 0.22, BZ),
    );
    if (s === 1) {
      // Sceptre in the right hand, topped with King's College's crown.
      out.push(cylinder(hx, hy - 0.9, zc, 0.09, 1.5, BZ), torus(hx, hy + 0.63, zc, 0.32, 0.07, BZ), cylinder(hx, hy + 0.6, zc, 0.24, 0.18, BZ), sphere(hx, hy + 0.75, zc, 0.13, BZ));
    }
  }
  return out;
}

/* ── The building ────────────────────────────────────────────────── */

/** Opening words of the frieze inscription over the portico. */
const FRIEZE = "KING'S COLLEGE FOUNDED IN THE PROVINCE OF NEW YORK BY ROYAL CHARTER";

export function lowLibrary(): Prop {
  const p: Part[] = [];

  // Levels of the Low Steps: three flights of six, two landings, the plaza.
  const n = 6, rise = 0.21, run = 0.5;
  const L1 = n * rise, L2 = 2 * L1, T = 3 * L1; // 1.26, 2.52, 3.78
  const P = T + 1.4; // portico floor and building plinth top
  const W = 25; // half-width of the steps
  const zF1 = -33, zF2 = -23, zF3 = -17, zSt = -11.95, zSty = -9.5;

  // Steps and landings (landings paved, treads limestone).
  p.push(...flight(-W, W, 0, zF1, n, rise, run, LS), ...flight(-W, W, L1, zF2, n, rise, run, LS), ...flight(-W, W, L2, zF3, n, rise, run, LS));
  p.push(...slab(-W, W, 0, L1, zF1 + n * run, zSty, 'paving'), ...slab(-W, W, L1, L1, zF2 + n * run, zSty, 'paving'), ...slab(-W, W, L2, L1, zF3 + n * run, zSty, 'paving'));

  // Cheek walls stepping up beside each flight, granite-capped, with a lamp standard at the head of each.
  for (const s of [-1, 1]) {
    const wx = s * (W + 0.8);
    const segs: [number, number, number][] = [
      [zF1 - 0.3, zF2, L1 + 0.85],
      [zF2, zF3, L2 + 0.85],
      [zF3, zSty, T + 0.85],
    ];
    for (const [z0, z1, top] of segs) {
      p.push(...slab(wx - 0.8, wx + 0.8, 0, top, z0, z1, LS), ...slab(wx - 0.9, wx + 0.9, top, 0.18, z0 - 0.1, z1, GR));
      p.push(...lantern(wx, top + 0.18, z0 + 0.6, 2.6));
    }
  }

  // Alma Mater, centred on the middle landing.
  p.push(...almaMater(0, L1, (zF1 + n * run + zF2) / 2));

  // The granite terrace the building stands on, and the steps up to the portico.
  p.push(...slab(-27.7, 27.7, 0, P, zSty, 24.3, GR));
  p.push(...slab(-27.8, 27.8, P - 0.4, 0.4, zSty - 0.12, zSty + 0.4, LS)); // limestone water table
  p.push(...flight(-17.6, 17.6, T, zSt, 7, 0.2, 0.35, LS));

  const top = P + 13; // wall head: frieze top, cornice base (18.18)

  // Corner pavilions.
  const zPav = -9.2;
  for (const s of [-1, 1]) {
    const x0 = 17, x1 = 27.5, cx = s * 22.25;
    const [a, b] = s < 0 ? [-x1, -x0] : [x0, x1];
    p.push(...slab(a, b, P, 13, zPav, -2, LS));
    p.push(...slab(a - 0.1, b + 0.1, P, 0.5, zPav - 0.2, zPav + 0.3, LS)); // base course
    p.push(...slab(a - 0.05, b + 0.05, P + 6.6, 0.35, zPav - 0.22, zPav + 0.3, LS)); // string course
    p.push(...pilaster(a + 0.75, P + 0.5, zPav, 12.5, 1.3), ...pilaster(b - 0.75, P + 0.5, zPav, 12.5, 1.3));
    p.push(...frontWindow(cx, P + 1.2, zPav, 2.3, 4.4, 'cornice'), ...frontWindow(cx, P + 7.8, zPav, 2.3, 3.2, 'pediment'));
    p.push(...cornice(a - 0.2, b + 0.2, top, zPav));
    p.push(...slab(a + 0.3, b - 0.3, top + 1.02, 1.6, zPav + 0.3, -2.3, LS)); // attic
    p.push(...slab(a + 0.15, b - 0.15, top + 2.62, 0.25, zPav + 0.15, -2.15, LS)); // attic cap
    p.push(box(cx, top + 1.37, zPav + 0.25, 5.2, 0.9, 0.12, LS)); // attic panel
    // Outer side of the pavilion: window pair and the returned cornice.
    const side = s < 0 ? Math.PI / 2 : -Math.PI / 2;
    p.push(...place([...frontWindow(0, P + 1.2, 0, 2.0, 4.0, 'cornice'), ...frontWindow(0, P + 7.8, 0, 2.0, 3.0)], s * 27.5, -5.6, side));
    p.push(...place(cornice(-3.8, 3.8, top, 0, false), s * 27.5, -5.6, side));
  }

  // Main block of the cross behind the portico.
  p.push(...slab(-27, 27, P, 13, -4.5, 24, LS));
  // Its long sides (x = ±27), seen from z = −2 back to 24, built facing −z and turned to face out.
  for (const s of [-1, 1]) {
    const wing: Part[] = [
      ...slab(-13, 13, P, 0.5, -0.2, 0.3, LS), // base course
      ...slab(-13, 13, P + 6.6, 0.35, -0.22, 0.3, LS), // string course
      ...cornice(-13, 13, top, 0, false),
    ];
    for (const zb of [-9.75, -3.25, 3.25, 9.75]) wing.push(...frontWindow(zb, P + 1.2, 0, 2.2, 3.6, 'cornice'), ...frontWindow(zb, P + 7.6, 0, 2.2, 3.0));
    p.push(...place(wing, s * 27, 11, s < 0 ? Math.PI / 2 : -Math.PI / 2));
  }
  p.push(...place(cornice(-27, 27, top, 0, false), 0, 24, Math.PI));

  // The portico: ten Ionic columns on the stylobate.
  const zCol = -8.6, Hc = 11, Dc = 1.25;
  p.push(...rowX(10, -15.75, 15.75, (x) => ionicColumn(x, P, zCol, Hc, Dc)));
  // Pilasters (antae) on the back wall behind each column.
  p.push(...rowX(10, -15.75, 15.75, (x) => [box(x, P, -4.5 - 0.15, 1.1, Hc - 0.5, 0.3, LS), box(x, P + Hc - 0.5, -4.5 - 0.2, 1.3, 0.5, 0.4, LS)]));
  // Entablature: two-fascia architrave, inscribed frieze, dentilled cornice, balustrade.
  const zE = -9.3;
  p.push(...slab(-17.4, 17.4, P + Hc, 0.45, zE + 0.1, -4.5, LS), ...slab(-17.4, 17.4, P + Hc + 0.45, 0.45, zE, -4.5, LS));
  p.push(...slab(-17.4, 17.4, P + Hc + 0.9, 1.1, zE + 0.06, -4.5, LS));
  p.push(...inscription(FRIEZE, 0, P + Hc + 1.2, zE + 0.06, 0.46, 0.5));
  p.push(...cornice(-17.4, 17.4, top, zE));
  p.push(...balustrade(-16.7, 16.7, top + 1.02, zE + 0.3, 1.1));

  // Back wall of the portico: the bronze doors and windows between the columns.
  const zB = -4.5;
  p.push(
    box(0, P, zB - 0.06, 3.0, 5.4, 0.14, BZ),
    box(0, P, zB - 0.14, 0.08, 5.4, 0.06, IR),
    box(-1.75, P, zB - 0.18, 0.5, 5.6, 0.36, LS),
    box(1.75, P, zB - 0.18, 0.5, 5.6, 0.36, LS),
    box(0, P + 5.4, zB - 0.18, 4.0, 0.6, 0.36, LS),
    box(0, P + 6.0, zB - 0.04, 3.0, 1.9, 0.1, GL),
    box(0, P + 7.9, zB - 0.15, 3.6, 0.3, 0.3, LS),
    box(0, P + 8.2, zB - 0.3, 4.6, 0.22, 0.6, LS),
  );
  for (const x of [-14, -10.5, -7, -3.5, 3.5, 7, 10.5, 14]) {
    p.push(...frontWindow(x, P + 1.0, zB, 1.9, 4.2, 'cornice'));
    p.push(box(x, P + 7.4, zB - 0.04, 1.7, 1.9, 0.1, GL), box(x, P + 7.2, zB - 0.18, 2.2, 0.2, 0.36, LS));
  }

  // Drum and dome, set back over the crossing.
  const zc = 11;
  const yA = 16.5, yD = 21.5, hD = 4.8;
  p.push(...octagon(0, yA, zc, 13, yD - yA - 0.3, LS), ...octagon(0, yD - 0.3, zc, 13.3, 0.3, LS));
  p.push(...octagon(0, yD, zc, 12, hD, LS));
  for (let k = 0; k < 8; k++) {
    const phi = (k * Math.PI) / 4;
    p.push(...place(frontWindow(0, yD + 0.9, 0, 2.6, 3.0), 12 * Math.sin(phi), zc + 12 * Math.cos(phi), phi + Math.PI));
    // A pilaster on each corner of the octagon, set in so it straddles the arris.
    const v = phi + Math.PI / 8, rv = 12 / Math.cos(Math.PI / 8) - 0.3;
    p.push(...place(pilaster(0, yD, 0, hD, 1.3, 0.5, LS, false), rv * Math.sin(v), zc + rv * Math.cos(v), v + Math.PI));
  }
  const yC = yD + hD;
  p.push(...octagon(0, yC, zc, 12.55, 0.45, LS), ...octagon(0, yC + 0.45, zc, 12.8, 0.2, LS));
  const yR = yC + 0.65;
  p.push(cylinder(0, yR, zc, 25, 0.6, GR), cylinder(0, yR + 0.6, zc, 23.8, 0.6, GR));
  const yDome = yR + 1.2;
  p.push(dome(0, yDome, zc, 23, GR, 0.335));
  // Lantern: drum of colonnettes round a glazed core, cornice, cap, finial.
  const yL = yDome + 0.5 * 23 * 0.335 - 0.3;
  p.push(cylinder(0, yL, zc, 3.2, 0.5, GR), cylinder(0, yL + 0.5, zc, 1.9, 1.5, GL));
  for (let k = 0; k < 8; k++) p.push(cylinder(1.25 * Math.sin((k * Math.PI) / 4), yL + 0.5, zc + 1.25 * Math.cos((k * Math.PI) / 4), 0.2, 1.5, LS));
  p.push(cylinder(0, yL + 2.0, zc, 3.0, 0.25, LS), dome(0, yL + 2.25, zc, 2.7, GR, 0.55), sphere(0, yL + 2.85, zc, 0.36, BZ), cylinder(0, yL + 3.15, zc, 0.12, 0.6, BZ));

  // Centre the whole thing on its origin in depth.
  const shift = 4.5;
  const parts = p.map((q) => ({ ...q, at: [q.at[0], q.at[1], q.at[2] + shift] as [number, number, number] }));
  return { name: 'low-library', parts, footprint: [28.5, 30] };
}
