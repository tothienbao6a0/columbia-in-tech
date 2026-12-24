/* The people of the crowd: their bodies (made by bake/build.py), how they move (motion.ts) and what they wear (outfit.ts). */
import { BONES, CLIP, CLIPS, CLIP_SECONDS, FRAMES, ROW, ROWS, bake, type Rig } from './motion';

export { CLIP, CLIP_SECONDS };
export { dressed, outfit, PARTS } from './outfit';

export interface Lod { baseVertex: number; firstIndex: number; indexCount: number }
export interface Variant { name: string; /** metres */ height: number; /** Metres walked in one cycle, at scale 1. */ stride: number; /** Metres a second they like to walk. */ pace: number; /** How many of them to have beside the others' 1. */ share: number; lods: Lod[]; rig: Rig;
  /** Whose moves it has: bodies of the same measure share them. */ moves: number;
  /** Somebody in particular (bake/alumni.py). */ who?: Who }
/** What makes a figurine somebody: `wear` in the order of PARTS, the rest for the shader's paint. */
export interface Who { slug: string; wear: string[]; beard: number; glasses: number; pattern: number; smile: number }
export interface Attribute { name: string; size: number; type: 'SHORT' | 'BYTE' | 'UNSIGNED_BYTE'; normalized: boolean; offset: number }
export interface Figures {
  /** Every body, one after the other, `stride` bytes a vertex. */
  vertices: Uint8Array<ArrayBuffer>; stride: number; attributes: Attribute[];
  /** Triangles; each variant's count from its own `baseVertex`. */
  indices: Uint16Array<ArrayBuffer>; variants: Variant[];
  /** RGBA32F, read with texelFetch only: a row a frame, three texels a bone. */
  bones: { data: Float32Array<ArrayBuffer>; width: number; height: number };
}

export const STRIDE = 20;
export const ATTRIBUTES: Attribute[] = [
  { name: 'fPos', size: 3, type: 'SHORT', normalized: true, offset: 0 },
  { name: 'fPartAo', size: 2, type: 'UNSIGNED_BYTE', normalized: false, offset: 6 },
  { name: 'fNrm', size: 3, type: 'BYTE', normalized: true, offset: 8 },
  { name: 'fTone', size: 1, type: 'UNSIGNED_BYTE', normalized: true, offset: 11 },
  { name: 'fBones', size: 4, type: 'UNSIGNED_BYTE', normalized: false, offset: 12 },
  { name: 'fWeight', size: 4, type: 'UNSIGNED_BYTE', normalized: true, offset: 16 },
];
/** Dressed for the street: not at a party. */
const OUTDOORS = /^long coat|puffer|scarf, coffee|cap$/;
/** Bodies' moves side by side in the texture. */
const ACROSS = 4;
/** How many metres the largest whole number stands for. bake/build.py writes the same. */
export const SPAN = 2.5;

/** The unpacked file: a header's length, the header, the vertices, the indices. */
export const parse = (file: ArrayBuffer): Figures => {
  const long = new DataView(file).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long))) as { span: number; vertices: number; indices: number; people: { rig: Rig; lods: Lod[]; who?: Who }[] };
  if (head.span !== SPAN) throw new Error('figures.bin was made to another scale');
  const start = 4 + long, end = start + head.vertices * STRIDE, rigs: Rig[] = [], known = new Map<string, number>();
  const moves = head.people.map(({ rig }) => {
    const { name: _, share: __, pace: ___, ...body } = rig, key = JSON.stringify(body);
    if (!known.has(key)) known.set(key, rigs.push(rig) - 1);
    return known.get(key)!;
  });
  // Side by side as well as one under another, or the texture is taller than a phone allows.
  const tall = Math.ceil(rigs.length / ACROSS) * ROWS, bones = new Float32Array(ACROSS * ROW * tall), one = new Float32Array(ROWS * ROW);
  rigs.forEach((rig, i) => {
    bake(rig, one);
    for (let r = 0; r < ROWS; r++) bones.set(one.subarray(r * ROW, (r + 1) * ROW), ((Math.floor(i / ACROSS) * ROWS + r) * ACROSS + (i % ACROSS)) * ROW);
  });
  return {
    vertices: new Uint8Array(file, start, head.vertices * STRIDE), stride: STRIDE, attributes: ATTRIBUTES,
    indices: new Uint16Array(file.slice(end, end + head.indices * 2)),
    variants: head.people.map(({ rig, lods, who }, i) => ({ who, moves: moves[i]!, name: rig.name, height: rig.height, stride: rig.stride, pace: rig.pace, share: OUTDOORS.test(rig.name) ? 0 : rig.share, lods, rig })),
    bones: { data: bones, width: ACROSS * BONES * 3, height: tall },
  };
};
