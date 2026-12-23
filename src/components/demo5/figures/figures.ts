/* The people of the crowd: their bodies (made by bake/build.py), how they move (motion.ts) and what they wear (outfit.ts). */
import { BONES, CLIP, CLIPS, CLIP_SECONDS, FRAMES, ROW, ROWS, bake, type Rig } from './motion';

export { CLIP, CLIP_SECONDS };
export { outfit, PARTS } from './outfit';

export interface Lod { baseVertex: number; firstIndex: number; indexCount: number }
export interface Variant { name: string; /** metres */ height: number; /** Metres walked in one cycle, at scale 1. */ stride: number; /** Metres a second they like to walk. */ pace: number; /** How many of them to have beside the others' 1. */ share: number; lods: Lod[]; rig: Rig }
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
/** How many metres the largest whole number stands for. bake/build.py writes the same. */
const SPAN = 2.5;

/** The unpacked file: a header's length, the header, the vertices, the indices. */
export const parse = (file: ArrayBuffer): Figures => {
  const long = new DataView(file).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long))) as { span: number; vertices: number; indices: number; people: { rig: Rig; lods: Lod[] }[] };
  if (head.span !== SPAN) throw new Error('figures.bin was made to another scale');
  const start = 4 + long, end = start + head.vertices * STRIDE, bones = new Float32Array(head.people.length * ROWS * ROW);
  head.people.forEach(({ rig }, i) => bake(rig, bones, i * ROWS * ROW));
  return {
    vertices: new Uint8Array(file, start, head.vertices * STRIDE), stride: STRIDE, attributes: ATTRIBUTES,
    indices: new Uint16Array(file.slice(end, end + head.indices * 2)),
    variants: head.people.map(({ rig, lods }) => ({ name: rig.name, height: rig.height, stride: rig.stride, pace: rig.pace, share: rig.share, lods, rig })),
    bones: { data: bones, width: BONES * 3, height: head.people.length * ROWS },
  };
};

export const loadFigures = async (): Promise<Figures> => {
  const got = await fetch('/demo-5/figures/figures.bin');
  if (!got.ok || !got.body) throw new Error(`figures.bin: ${got.status}`);
  return parse(await new Response(got.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
};

/** For the vertex shader. Bind `ATTRIBUTES` by name and the bones to `uFigureBones`.
    `mix` 0 is the first clip alone, and then the second costs nothing. */
export const FIGURE_GLSL = /* glsl */ `
in vec3 fPos; in vec2 fPartAo; in vec3 fNrm; in float fTone; in vec4 fBones; in vec4 fWeight;
uniform highp sampler2D uFigureBones;
int figurePart() { return int(fPartAo.x + 0.5); }
float figureAo() { return fPartAo.y / 255.0; }
/* Multiply the part's colour by this: partings, stubble, eyes, washed knees. About 1. */
float figureTone() { return fTone * 2.0; }
void figureClip(int variant, int clip, float phase, float share, inout vec4 a, inout vec4 b, inout vec4 c) {
  float f = fract(phase) * ${FRAMES}.0; int f0 = int(f) % ${FRAMES}, f1 = (f0 + 1) % ${FRAMES}, row = (variant * ${CLIPS} + clip) * ${FRAMES}; float t = fract(f);
  for (int i = 0; i < 4; i++) {
    float w = fWeight[i] * share; if (w <= 0.0) break;
    int x = int(fBones[i] + 0.5) * 3; ivec2 p = ivec2(x, row + f0), q = ivec2(x, row + f1);
    a += w * mix(texelFetch(uFigureBones, p, 0), texelFetch(uFigureBones, q, 0), t);
    b += w * mix(texelFetch(uFigureBones, p + ivec2(1, 0), 0), texelFetch(uFigureBones, q + ivec2(1, 0), 0), t);
    c += w * mix(texelFetch(uFigureBones, p + ivec2(2, 0), 0), texelFetch(uFigureBones, q + ivec2(2, 0), 0), t);
  }
}
void figure(int variant, int clip, float phase, int clipB, float phaseB, float mixB, out vec3 pos, out vec3 nrm) {
  vec4 a = vec4(0.0), b = vec4(0.0), c = vec4(0.0), p = vec4(fPos * ${SPAN.toFixed(1)}, 1.0);
  figureClip(variant, clip, phase, 1.0 - mixB, a, b, c);
  if (mixB > 0.0) figureClip(variant, clipB, phaseB, mixB, a, b, c);
  pos = vec3(dot(a, p), dot(b, p), dot(c, p));
  nrm = normalize(vec3(dot(a.xyz, fNrm), dot(b.xyz, fNrm), dot(c.xyz, fNrm)));
}
`;
