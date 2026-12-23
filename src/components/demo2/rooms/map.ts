/** The table the shader reads its rooms from: where each wall and card sits in the atlas, and where it stands. */

export interface Placed {
  /** Left and top of its picture in the room's square, in texels. */
  at: number[];
  /** Texels for a metre. */
  k: number;
  /** The rectangle it was photographed on: left, bottom, right, top, in metres of its own frame. */
  rect: number[];
}
export interface Card extends Placed {
  name: string;
  /** Nearest and farthest it reaches, along its own line of sight. */
  w: number[];
  /** How far the camera looked down on it, degrees. */
  pitch: number;
  flat: boolean;
  thick: number;
  /** Slow life: how far it moves (metres) and how (1 hangs, 2 breathes); 0, 0 for still things. */
  sway: number[];
}
export interface BakedRoom {
  file: string;
  /** Changes when its pictures do, so no cache mixes two bakes. */
  v: string;
  kind: string;
  hero: boolean;
  /** Somebody is in it. */
  people: boolean;
  /** Its rectangle on the layer: width, height. */
  size: number[];
  /** The opening: width, height, height of its sill above the floor; metres. */
  open: number[];
  layer: number;
  x: number;
  y: number;
  glow: number[];
  /** Left wall, right wall, depth, height. */
  box: number[];
  faces: Record<string, Placed>;
  cards: Card[];
}
export interface Atlas {
  layer: number;
  layers: number;
  lit: number;
  sky: number;
  rooms: BakedRoom[];
}

export const MAP_WIDTH = 160;
export const HEAD = 10;
export const PER_CARD = 5;
export const MAX_ROOMS = 20;
const TILT = (26 * Math.PI) / 180;
const YAW = (31 * Math.PI) / 180;
export const FACES = ['back', 'floor', 'ceil', 'left', 'right'] as const;
export type Face = (typeof FACES)[number];

/** uv = [ou + su * a, ov + sv * b], where (a, b) are a wall's own metres: x and z, x and y, or y and z. */
export function faceTransform(face: Face, room: BakedRoom, layer: number): number[] {
  const [x0, x1, , H] = room.box;
  const { at, k, rect } = room.faces[face];
  const X = room.x + at[0];
  const Y = room.y + at[1];
  // picture = u right, v up, each a + b * metre
  const u =
    face === 'left' ? [x0 * Math.cos(YAW), Math.sin(YAW)] : face === 'right' ? [x1 * Math.cos(YAW), -Math.sin(YAW)] : [0, 1];
  const v = face === 'floor' ? [0, Math.sin(TILT)] : face === 'ceil' ? [H * Math.cos(TILT), -Math.sin(TILT)] : [0, 1];
  return [(X + (u[0] - rect[0]) * k) / layer, (Y + (rect[3] - v[0]) * k) / layer, (u[1] * k) / layer, (-v[1] * k) / layer];
}

export function cardTexels(card: Card, room: BakedRoom, layer: number): number[] {
  const { at, k, rect, w } = card;
  const a = (card.pitch * Math.PI) / 180;
  return [
    ...rect,
    (room.x + at[0] - rect[0] * k) / layer,
    (room.y + at[1] + rect[3] * k) / layer,
    k / layer,
    -k / layer,
    w[0],
    w[1],
    Math.cos(a),
    Math.sin(a),
    k,
    card.flat ? 0 : 1,
    card.thick / Math.max(w[1] - w[0], 1e-3),
    (w[0] + w[1]) / 2,
    ...card.sway,
    0,
    0,
  ];
}

export function mapData(atlas: Atlas): Float32Array {
  const out = new Float32Array(MAP_WIDTH * MAX_ROOMS * 4);
  atlas.rooms.forEach((r, i) => {
    const row = i * MAP_WIDTH * 4;
    out.set(r.box, row);
    out.set([r.cards.length, r.layer, atlas.lit, atlas.sky], row + 4);
    FACES.forEach((f, j) => out.set(faceTransform(f, r, atlas.layer), row + 8 + j * 4));
    out.set(FACES.slice(0, 4).map((f) => r.faces[f].k), row + 28);
    out.set([r.faces.right.k, ...r.open], row + 32);
    out.set(r.glow, row + 36);
    r.cards.forEach((c, j) => out.set(cardTexels(c, r, atlas.layer), row + (HEAD + j * PER_CARD) * 4));
  });
  return out;
}
