/**
 * The classical pieces the masonry shares: slabs, pediments, hooded
 * windows, cornices and cut inscriptions, all built facing −z as plain data
 * (see ../kit.ts), and `place` to turn a piece onto another face.
 */
import { box, rowX, type Part, type Tone } from '../kit';

const LS: Tone = 'limestone';
const GR: Tone = 'granite';
const GL: Tone = 'glass';

/** A box spanning x0..x1 and z0..z1 (optionally cut into chunks no longer than `max`). */
export function slab(x0: number, x1: number, y: number, h: number, z0: number, z1: number, tone: Tone, max = Infinity): Part[] {
  const nx = Math.max(1, Math.ceil((x1 - x0) / max - 1e-9));
  const nz = Math.max(1, Math.ceil((z1 - z0) / max - 1e-9));
  const w = (x1 - x0) / nx, d = (z1 - z0) / nz;
  const out: Part[] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) out.push(box(x0 + w * (i + 0.5), y, z0 + d * (j + 0.5), w, h, d, tone));
  return out;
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

/** Incised letters along a frieze face: one small inset block per character, centred on cx. */
export function inscription(text: string, cx: number, y: number, zFace: number, pitch: number, h: number, tone: Tone = GR): Part[] {
  const x0 = cx - (text.length * pitch) / 2 + pitch / 2;
  return [...text].flatMap((ch, i) => (ch === ' ' ? [] : [box(x0 + i * pitch, y, zFace - 0.03, pitch * 0.62, h, 0.06, tone)]));
}
