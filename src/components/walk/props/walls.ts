/**
 * What hangs on the walls nobody designed: the sides and backs of the city's
 * buildings. Windows with frames, sills and heads, rear fire escapes,
 * downpipes, service doors, louvres, meters, lamps. Shared by the New York
 * and San Francisco props, and by both ends of a party wall.
 *
 * Every piece is a few bold boxes, each layer at its own depth (frame < glass
 * < rail < head < sill), so nothing flickers and the ink pass has clean edges
 * to draw instead of a tangle. Plain data in metres (see ../kit.ts).
 */
import { box, type Part, type Tone } from '../kit';

/**
 * A facade: a vertical wall plane. `axis` is the axis its normal runs along,
 * `plane` the wall's coordinate on that axis, `sign` which way is outward.
 * `u` runs along the wall (x for a z-facade, z for an x-facade).
 */
export type Face = { axis: 'x' | 'z'; plane: number; sign: 1 | -1 };

/** A box centred `out` metres in front of the wall, `d` deep along the normal. */
export function fbox(f: Face, u: number, y: number, out: number, w: number, h: number, d: number, tone: Tone): Part {
  const n = f.plane + f.sign * out;
  return f.axis === 'z' ? box(u, y, n, w, h, d, tone) : box(n, y, u, d, h, w, tone);
}

/** A box laid on the wall, standing `protrude` metres proud of it (and tucked 4 cm in). */
export function onFace(f: Face, u: number, y: number, w: number, h: number, protrude: number, tone: Tone): Part {
  return fbox(f, u, y, (protrude - 0.04) / 2, w, h, protrude + 0.04, tone);
}

/** A point `out` metres in front of the wall at `u`, as [x, z]. */
export function facePoint(f: Face, u: number, out: number): [number, number] {
  const n = f.plane + f.sign * out;
  return f.axis === 'z' ? [u, n] : [n, u];
}

/**
 * A thin bar between two points in a plane x = const (it slopes along z).
 * `w` is its size across (x), `t` its thickness.
 */
export function barYZ(x: number, y0: number, z0: number, y1: number, z1: number, w: number, t: number, tone: Tone): Part {
  if (z1 < z0) [y0, z0, y1, z1] = [y1, z1, y0, z0];
  const dy = y1 - y0, dz = z1 - z0;
  return { shape: 'box', at: [x, (y0 + y1) / 2 - t / 2, (z0 + z1) / 2], size: [w, t, Math.hypot(dy, dz)], rot: [-Math.atan2(dy, dz), 0, 0], tone };
}

/** A thin bar between two points in a plane z = const (it slopes along x). */
export function barXY(z: number, x0: number, y0: number, x1: number, y1: number, d: number, t: number, tone: Tone): Part {
  if (x1 < x0) [x0, y0, x1, y1] = [x1, y1, x0, y0];
  const dx = x1 - x0, dy = y1 - y0;
  return { shape: 'box', at: [(x0 + x1) / 2, (y0 + y1) / 2 - t / 2, z], size: [Math.hypot(dx, dy), t, d], rot: [0, 0, Math.atan2(dy, dx)], tone };
}

/** A sloping bar on a wall from (u0, y0) to (u1, y1), its centre line `out` metres off it, `d` deep and `t` thick. */
export function barOn(f: Face, u0: number, y0: number, u1: number, y1: number, out: number, d: number, t: number, tone: Tone): Part {
  const n = f.plane + f.sign * out;
  return f.axis === 'z' ? barXY(n, u0, y0, u1, y1, d, t, tone) : barYZ(n, y0, u0, y1, u1, d, t, tone);
}

export type WallWindow = {
  /** Sill and head. */
  trim: Tone;
  /** Sash and casing (default cream). */
  frame?: Tone;
  /** 'flat' a plain lintel; 'jack' one with a raised key; 'none' where a course runs over it. */
  head?: 'flat' | 'jack' | 'none';
  sill?: boolean;
  /** The meeting rail of a double-hung sash (default true). */
  rail?: boolean;
  /** An air conditioner in the lower sash, or three iron bars over the lot. */
  extra?: 'ac' | 'bars';
};

/** A window in a wall: frame, glass, meeting rail, head and sill. */
export function wallWindow(f: Face, u: number, y: number, w: number, h: number, o: WallWindow): Part[] {
  const frame = o.frame ?? 'cream';
  const out = [onFace(f, u, y, w, h, 0.06, frame), onFace(f, u, y + 0.09, w - 0.2, h - 0.18, 0.09, 'glass')];
  if (o.rail ?? true) out.push(onFace(f, u, y + h * 0.5 - 0.05, w - 0.06, 0.1, 0.12, frame));
  if (o.sill ?? true) out.push(onFace(f, u, y - 0.16, w + 0.3, 0.16, 0.22, o.trim));
  if (o.head !== 'none') out.push(onFace(f, u, y + h, w + 0.34, 0.26, 0.17, o.trim));
  if (o.head === 'jack') out.push(onFace(f, u, y + h - 0.02, 0.28, 0.42, 0.21, o.trim));
  if (o.extra === 'ac') out.push(onFace(f, u, y + 0.02, w * 0.62, 0.46, 0.32, 'cream'), onFace(f, u, y + 0.12, w * 0.46, 0.24, 0.34, 'granite'));
  if (o.extra === 'bars') for (const k of [-0.28, 0, 0.28]) out.push(onFace(f, u + k * w, y + 0.02, 0.06, h - 0.04, 0.16, 'iron'));
  return out;
}

/** A rainwater pipe from a hopper at y1 down to a shoe at y0. */
export const downpipe = (f: Face, u: number, y0: number, y1: number, tone: Tone = 'iron'): Part[] => [
  onFace(f, u, y0, 0.15, y1 - y0, 0.2, tone), onFace(f, u, y1 - 0.1, 0.42, 0.4, 0.28, tone), onFace(f, u, y0, 0.26, 0.22, 0.26, tone),
];

/** A back door: surround, a leaf with a lite, a step, and a lamp under a hood. */
export function serviceDoor(f: Face, u: number, w: number, h: number, leaf: Tone, trim: Tone, y = 0): Part[] {
  return [
    onFace(f, u, y, w + 0.36, h + 0.2, 0.08, trim), onFace(f, u, y + 0.1, w, h - 0.1, 0.12, leaf), onFace(f, u, y + h * 0.56, w * 0.5, h * 0.28, 0.15, 'glass'),
    onFace(f, u, y, w + 0.5, 0.12, 0.3, 'granite'), onFace(f, u, y + h + 0.26, w + 0.6, 0.12, 0.3, 'iron'),
  ];
}

/** A roll-down freight door on a back lane: jambs and head, ribbed curtain, bumpers. */
export function freightDoor(f: Face, u: number, w: number, h: number, trim: Tone, curtain: Tone = 'granite'): Part[] {
  return [
    onFace(f, u, 0, w + 0.5, h + 0.35, 0.09, trim), onFace(f, u, 0.08, w, h - 0.08, 0.12, curtain),
    ...[0.25, 0.5, 0.75].map((k) => onFace(f, u, h * k, w - 0.08, 0.09, 0.16, 'iron')),
    onFace(f, u, h - 0.1, w + 0.2, 0.38, 0.3, 'iron'),
  ];
}

/** A louvred intake: frame, dark field, two blades. */
export const louvre = (f: Face, u: number, y: number, w: number, h: number, frame: Tone = 'granite'): Part[] => [
  onFace(f, u, y, w, h, 0.07, frame), onFace(f, u, y + 0.1, w - 0.2, h - 0.2, 0.1, 'iron'),
  ...[0.36, 0.64].map((k) => onFace(f, u, y + h * k - 0.05, w - 0.12, 0.1, 0.14, frame)),
];

/** A wall lantern: a stubby arm, a cream lamp, an iron cap. */
export const wallLamp = (f: Face, u: number, y: number): Part[] => [onFace(f, u, y + 0.12, 0.12, 0.12, 0.18, 'iron'), fbox(f, u, y - 0.2, 0.2, 0.2, 0.3, 0.18, 'cream'), fbox(f, u, y + 0.1, 0.2, 0.3, 0.08, 0.28, 'iron')];

/** Meters and their conduit, as a back wall wears them. */
export const meters = (f: Face, u: number, y: number, rise: number): Part[] => [onFace(f, u, y, 0.5, 0.7, 0.22, 'granite'), onFace(f, u + 0.62, y + 0.1, 0.42, 0.5, 0.18, 'iron'), onFace(f, u, y + 0.7, 0.1, rise, 0.1, 'iron')];

/**
 * The scar of a building that stood here and came down: its roofline tarred
 * on the wall as a gable from y at the eaves, and the flue that served it.
 */
export function partyGhost(f: Face, u: number, w: number, y: number, rise: number, flue: Tone): Part[] {
  return [
    barOn(f, u - w / 2, y, u, y + rise, 0.03, 0.12, 0.26, 'iron'), barOn(f, u, y + rise, u + w / 2, y, 0.03, 0.12, 0.26, 'iron'),
    onFace(f, u + w * 0.22, 0, 0.9, y + rise * 0.5 - 0.3, 0.14, flue),
  ];
}

/**
 * A fire escape in few, bold pieces: a solid landing with one rail and two
 * posts at each of `ys`, a single wide flight between them running opposite
 * ways, and a drop ladder. `reach` is how far it stands off the wall.
 */
export function fireEscape(f: Face, u: number, ys: readonly number[], w: number, reach = 1.1): Part[] {
  const out: Part[] = [];
  for (const [k, y] of ys.entries()) {
    out.push(fbox(f, u, y, reach / 2, w, 0.12, reach, 'iron'), fbox(f, u, y + 0.92, reach - 0.05, w, 0.09, 0.09, 'iron'));
    for (const s of [-1, 1]) out.push(fbox(f, u + s * (w / 2 - 0.05), y + 0.12, reach - 0.05, 0.09, 0.8, 0.09, 'iron'), fbox(f, u + s * (w / 2 - 0.05), y + 0.92, (reach - 0.1) / 2, 0.08, 0.08, reach - 0.1, 'iron'));
    const next = ys[k + 1];
    if (next === undefined) continue;
    const s = k % 2 ? -1 : 1;
    out.push(barOn(f, u - s * (w / 2 - 0.5), y + 0.12, u + s * (w / 2 - 0.7), next + 0.08, reach * 0.55, 0.55, 0.13, 'iron'));
  }
  const foot = ys[0]!;
  for (const s of [-0.2, 0.2]) out.push(fbox(f, u + w / 2 - 0.6 + s, foot - 2, reach - 0.2, 0.08, 2, 0.08, 'iron'));
  for (const k of [0.4, 1.0, 1.6]) out.push(fbox(f, u + w / 2 - 0.6, foot - k, reach - 0.2, 0.4, 0.08, 0.06, 'iron'));
  return out;
}
