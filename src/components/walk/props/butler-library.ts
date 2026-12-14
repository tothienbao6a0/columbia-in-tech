/**
 * Butler Library (James Gamble Rogers, 1934), the long limestone block that
 * closes South Field: a granite base, a giant Ionic colonnade of fourteen
 * columns across the centre under an entablature whose frieze carries the
 * names, tall windows in regular bays on the wings, a dentilled cornice, an
 * attic band and a flat roof behind its parapet.
 *
 * 88 m wide, centred on its origin in depth so its ends stay within 45 m of
 * the origin. Authored in the flat prop frame (placed rigidly by the engine).
 */
import { box, rowX, type Part, type Prop, type Tone } from '../kit';
import { cornice, flight, frontWindow, inscription, ionicColumn, lantern, pilaster, place, slab } from './low-library';

const LS: Tone = 'limestone';
const GR: Tone = 'granite';
const BZ: Tone = 'bronze';
const GL: Tone = 'glass';
const IR: Tone = 'iron';

/** The names over the colonnade, west to east. */
const NAMES = ['HOMER', 'HERODOTUS', 'SOPHOCLES', 'PLATO', 'ARISTOTLE', 'DEMOSTHENES', 'CICERO', 'VERGIL'];

export function butlerLibrary(): Prop {
  const p: Part[] = [];
  const X = 44; // half-width
  const zF = -8, zBack = 8; // front and back faces
  const yB = 1.4; // top of the granite base
  const yS = 6.4; // ground-storey string course
  const yE = 15.4; // column tops: architrave base
  const yFr = yE + 0.8; // frieze base
  const yC = yFr + 1.3; // cornice base (17.5)
  const yA = yC + 1.02; // attic base
  const yR = yA + 1.8; // roof / attic top (20.32)

  // Granite base course, the limestone block, the attic band.
  p.push(...slab(-X - 0.3, X + 0.3, 0, yB, zF - 0.35, zBack, GR));
  p.push(...slab(-X - 0.35, X + 0.35, yB, 0.3, zF - 0.4, zBack - 0.5, GR)); // base moulding
  p.push(...slab(-X, X, yB, yC - yB, zF, zBack, LS));
  p.push(...slab(-X + 0.2, X - 0.2, yA, yR - yA, zF + 0.3, zBack - 0.3, LS));
  p.push(...slab(-X, X, yR, 0.3, zF + 0.15, zF + 1.2, LS)); // parapet coping, front
  p.push(...slab(-X, X, yS, 0.5, zF - 0.25, zF + 0.5, LS)); // string course over the ground storey

  // ── The colonnade ────────────────────────────────────────────────
  const C = 22; // half-width of the colonnaded centre
  const zCol = -9.6, D = 1.5, pitch = 3.2;
  const zSty = -11; // stylobate front
  p.push(...slab(-C, C, 0, yB, zSty, zF, GR));
  p.push(...flight(-C, C, 0, zSty - 7 * 0.4, 7, 0.2, 0.4, GR));
  p.push(...rowX(14, -6.5 * pitch, 6.5 * pitch, (x) => ionicColumn(x, yB, zCol, yE - yB, D)));
  // Pilaster responds where the colonnade meets the wings.
  for (const s of [-1, 1]) p.push(...pilaster(s * (C + 0.7), yB, zF, yE - yB, 1.4));

  // Entablature broken forward over the columns: two-fascia architrave, the names frieze, dentilled cornice.
  const zE = -10.4;
  p.push(...slab(-C, C, yE, 0.4, zE + 0.1, zF, LS), ...slab(-C, C, yE + 0.4, 0.4, zE, zF, LS));
  p.push(...slab(-C, C, yFr, yC - yFr, zE + 0.05, zF, LS));
  NAMES.forEach((name, i) => p.push(...inscription(name, -18.2 + 5.2 * i, yFr + 0.38, zE + 0.05, 0.42, 0.55)));
  p.push(...cornice(-C - 0.2, C + 0.2, yC, zE));
  // Attic over the colonnade, broken forward with the entablature, panelled per bay.
  p.push(...slab(-C, C, yA, yR - yA, zE + 0.4, zF + 0.5, LS), ...slab(-C - 0.15, C + 0.15, yR, 0.3, zE + 0.25, zF + 0.5, LS));
  p.push(...rowX(13, -6 * pitch, 6 * pitch, (x) => [box(x, yA + 0.35, zE + 0.36, 2.3, 1.05, 0.1, LS)]));

  // Behind the columns: three bronze doors in the middle, windows in the other ground bays, tall glazing above.
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * pitch;
    if (Math.abs(i - 6) <= 1) {
      p.push(
        box(x, yB, zF - 0.06, 1.9, 3.9, 0.14, BZ),
        box(x, yB, zF - 0.14, 0.06, 3.9, 0.06, IR),
        box(x - 1.2, yB, zF - 0.18, 0.5, 4.1, 0.36, LS),
        box(x + 1.2, yB, zF - 0.18, 0.5, 4.1, 0.36, LS),
        box(x, yB + 3.9, zF - 0.18, 2.9, 0.5, 0.36, LS),
        box(x, yB + 4.4, zF - 0.3, 3.1, 0.18, 0.6, LS),
      );
    } else {
      p.push(...frontWindow(x, yB + 1.3, zF, 1.5, 2.6));
    }
    p.push(...frontWindow(x, yS + 0.9, zF, 1.7, 7.6));
    p.push(box(x, yS + 4.4, zF - 0.1, 1.7, 0.7, 0.14, LS)); // spandrel between the storeys
  }

  // ── The wings ────────────────────────────────────────────────────
  const zW = zF; // wing face
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-X, -C] : [C, X];
    // Wing entablature at the wall face: architrave, plain frieze, cornice, attic coping.
    p.push(...slab(a, b, yE, 0.4, zW - 0.12, zW + 0.5, LS), ...slab(a, b, yE + 0.4, 0.4, zW - 0.2, zW + 0.5, LS));
    p.push(...slab(a, b, yFr, yC - yFr, zW - 0.15, zW + 0.5, LS));
    p.push(...cornice(a, b, yC, zW));
    // Corner pilaster.
    p.push(...pilaster(s * (X - 0.7), yB, zW, yE - yB, 1.4));
    // Five bays: a pedimented ground window with keystone, a tall upper window with a transom.
    for (const k of [0, 1, 2, 3, 4]) {
      const x = s * (C + 3.4 + 3.6 * k);
      p.push(...frontWindow(x, yB + 1.2, zW, 1.6, 2.9, 'cornice'));
      p.push(box(x, yB + 3.9, zW - 0.36, 0.5, 0.62, 0.2, LS)); // keystone
      p.push(...frontWindow(x, yS + 1.0, zW, 1.9, 7.2, 'cornice'));
      p.push(box(x, yS + 5.6, zW - 0.12, 1.9, 0.2, 0.16, LS)); // transom
      p.push(box(x, yA + 0.35, zW + 0.26, 2.4, 1.05, 0.1, LS)); // attic panel
      p.push(box(x, yFr + 0.25, zW - 0.19, 2.2, 0.8, 0.06, LS)); // frieze panel
    }
    // A lamp standard each side of the steps.
    p.push(...lantern(s * (C + 1.6), 0, zSty - 2.2, 3.0));
  }

  // ── The ends (x = ±44), seen obliquely along the walk ─────────────
  for (const s of [-1, 1]) {
    const end: Part[] = [
      ...slab(-8, 8, yS, 0.5, -0.25, 0.5, LS),
      ...slab(-8, 8, yE, 0.8, -0.15, 0.5, LS),
      ...slab(-8, 8, yFr, yC - yFr, -0.15, 0.5, LS),
      ...cornice(-8, 8, yC, 0, false),
      ...slab(-8, 8, yR, 0.3, 0.15, 1.2, LS),
    ];
    for (const zb of [-4, 0, 4]) end.push(...frontWindow(zb, yB + 1.2, 0, 1.6, 2.9, 'cornice'), ...frontWindow(zb, yS + 1.0, 0, 1.9, 7.2, 'cornice'));
    p.push(...place(end, s * X, 0, s < 0 ? Math.PI / 2 : -Math.PI / 2));
  }
  p.push(...place(cornice(-X, X, yC, 0, false), 0, zBack, Math.PI));

  return { name: 'butler-library', parts: p, footprint: [45, 14] };
}
