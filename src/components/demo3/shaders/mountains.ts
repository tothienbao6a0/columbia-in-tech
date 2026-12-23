import { SHARED } from './atmosphere';
import { CLOUD_TOP } from './clouds';
import { HASHED } from './noise';

/**
 * The Rockies, halfway across: the only other thing tall enough to stand out
 * of the cloud. A range drawn once from above as a map of heights (LAND), a
 * net of points hung over it, and rock and snow by how steep it is.
 */

/** What the map covers, in sky units: from x, from z (after LANDFALL), width, depth. */
export const LAND_BOX = [-11, 0, 22, 16] as const;
/** The net's points across and along. */
export const NET = [560, 408] as const;

const BOX = `const vec4 BOX = vec4(${LAND_BOX.map((n) => n.toFixed(1)).join(', ')});`;

export const LAND = /* glsl */ `
in vec2 v;
out vec4 o;
${HASHED}
${BOX}
/* Peaks: x, z, height, and how wide the foot is. The way through is along x = 0. */
const int PEAKS = 13;
const vec4 PEAK[PEAKS] = vec4[](
  vec4(4.3, 7.2, 3.6, 4.6), vec4(-4.2, 8.3, 3.15, 4.4), vec4(-6.9, 5.4, 2.9, 4.0), vec4(6.6, 9.6, 3.0, 4.2), vec4(1.7, 11.6, 2.75, 3.8),
  vec4(-2.0, 13.2, 3.0, 4.0), vec4(8.4, 5.6, 2.7, 3.8), vec4(-8.8, 10.6, 3.4, 4.6), vec4(4.9, 13.4, 3.5, 4.4), vec4(-5.6, 13.6, 3.5, 4.4),
  vec4(-2.7, 5.0, 1.75, 2.4), vec4(5.6, 3.0, 2.0, 2.8), vec4(9.0, 13.0, 3.2, 4.2));

float rough(vec2 p) {
  float sum = 0.0, size = 0.5;
  vec3 q = vec3(p / 32.0, 0.21);
  for (int i = 0; i < 5; i++) { sum += (0.5 - abs(perlin(q, 16 << i, 40 + i))) * size * 2.0; size *= 0.47; }
  return sum;
}
float shape(vec2 p) {
  vec2 bent = p + vec2(perlin(vec3(p / 32.0, 0.6), 24, 51), perlin(vec3(p / 32.0, 0.6), 24, 52)) * 1.1;
  float high = 0.0;
  for (int i = 0; i < PEAKS; i++) {
    vec2 d = bent - PEAK[i].xy;
    float r = length(d) / PEAK[i].w, turn = atan(d.y, d.x) + float(i) * 1.7;
    // Three or four ridges run down from each summit, with hollows between them.
    float arms = 0.5 + 0.5 * cos(turn * (3.0 + float(i & 1)));
    r *= mix(1.42, 0.86, arms * arms);
    float h = PEAK[i].z * pow(max(1.0 - r, 0.0), 1.35);
    high = max(high, h) + 0.10 * min(high, h);
  }
  // The cloud lies over the valleys and the lower hills: only the high country is ours to see.
  return high * 1.12 - 0.85 + (rough(p) - 0.55) * mix(0.25, 0.95, smoothstep(0.1, 2.2, high));
}
vec2 fall(vec2 p) {
  const vec2 E = vec2(0.03, 0.0);
  return vec2(shape(p + E.xy) - shape(p - E.xy), shape(p + E.yx) - shape(p - E.yx)) / (2.0 * E.x);
}
/* Furrows that run downhill: waves laid across the slope, turned cell by cell. Returns the wave and its own slope. */
vec3 furrows(vec2 p, vec2 down, int seed) {
  vec2 cell = floor(p), q = fract(p), across = vec2(-down.y, down.x);
  vec3 sum = vec3(0.0);
  float all = 0.0;
  for (int x = -1; x < 3; x++) for (int y = -1; y < 3; y++) {
    vec2 c = vec2(x, y), d = q - c + (hash3(ivec3(cell + c, seed), 4096, seed).xy - 0.5) * 0.9;
    float w = exp(-dot(d, d) * 2.2), a = dot(d, across) * 6.2831853;
    sum += vec3(cos(a), -sin(a) * across) * w;
    all += w;
  }
  return sum / all;
}
void main() {
  vec2 p = BOX.xy + v * BOX.zw;
  float base = shape(p), h = base, size = 0.135, often = 1.7, worn = 0.0;
  vec2 slope = fall(p);
  float steep = smoothstep(0.05, 0.9, length(slope)) * smoothstep(0.15, 0.8, base);
  for (int i = 0; i < 5; i++) { // a sixth would be finer than the map's own points
    vec3 f = furrows(p * often, normalize(slope + 1e-5) * min(1.0, 0.45 + length(slope)), 60 + i);
    h += f.x * size * steep;
    worn += f.x * size * steep;
    slope += f.yz * often * 6.2831853 * size * 0.55 * steep;
    size *= 0.47;
    often *= 1.95;
  }
  // Crags: the same broken ground, on down to what three points of the map can hold.
  vec3 q = vec3(p / 32.0, 0.21);
  h += ((0.5 - abs(perlin(q, 256, 45))) * 0.022 + (0.5 - abs(perlin(q, 512, 46))) * 0.020 + (0.5 - abs(perlin(q, 1024, 47))) * 0.013) * 2.0 * steep;
  // Beds of hard and soft rock, tilted a little: the hard ones stand out as ledges.
  float bed = (h + 0.10 * p.x + 0.05 * p.y + 0.10 * perlin(vec3(p / 32.0, 0.8), 40, 71)) / 0.19, step_ = floor(bed) + smoothstep(0.25, 0.85, fract(bed));
  h += (step_ - bed) * 0.19 * 0.36 * steep * smoothstep(-0.15, 0.3, perlin(vec3(p / 5.0, 0.3), 40, 72));
  // Clear of the way through, whatever the noise says.
  h = min(h, mix(0.45, 9.0, smoothstep(0.5, 2.1, abs(p.x))) + 3.0 * smoothstep(9.0, 12.0, p.y));
  vec2 edge = min(v, 1.0 - v);
  h *= smoothstep(0.0, 0.05, min(edge.x, edge.y));
  o = vec4(h, worn, 0.0, 1.0);
}`;

const GROUND = /* glsl */ `
uniform sampler2D uLand;
uniform float uLandAt; // where the map begins, on the way west
${BOX}
vec2 mapOf(vec2 xz) { return (xz - BOX.xy - vec2(0.0, uLandAt)) / BOX.zw; }
`;

export const MOUNTAIN_VERTEX = /* glsl */ `
uniform mat3 uView;
uniform vec2 uFov;
uniform vec3 uEye;
${GROUND}
out vec3 vAt;
void main() {
  vec2 at = vec2(gl_VertexID % ${NET[0]}, gl_VertexID / ${NET[0]}) / vec2(${NET[0] - 1}.0, ${NET[1] - 1}.0);
  vAt = vec3(BOX.x + at.x * BOX.z, textureLod(uLand, at, 0.0).r, uLandAt + BOX.y + at.y * BOX.w);
  vec3 q = transpose(uView) * (vAt - uEye);
  const float NEAR = 0.12, FAR = 80.0;
  gl_Position = vec4(q.xy / uFov, (q.z * (FAR + NEAR) - 2.0 * FAR * NEAR) / (FAR - NEAR), q.z);
}`;

export const MOUNTAIN_DEPTH = /* glsl */ `
in vec3 vAt;
uniform vec3 uEye;
out vec4 o;
void main() { o = vec4(distance(vAt, uEye)); }`;

export const MOUNTAIN = /* glsl */ `
precision highp sampler3D;
${SHARED}
${CLOUD_TOP}
${GROUND}
uniform sampler3D uVolume;
uniform vec3 uRangeSun;
in vec3 vAt;
out vec4 o;
float land(vec2 xz) { return textureLod(uLand, mapOf(xz), 0.0).r; }
float stone(float bed) { return fract(sin(bed * 78.233) * 43758.547); }
/* How far the broken face stands out or in, in sky units. Each finer layer is blurred to what one pixel covers, and gone before it is two pixels wide. */
float crag(vec3 p, float px) {
  float sum = 0.0, size = 0.42, deep = 0.11;
  for (int i = 0; i < 4; i++) {
    float show = 1.0 - smoothstep(size * 0.02, size * 0.06, px);
    if (show <= 0.0) break;
    // Wider than they are high, as beds of rock break.
    vec4 t = textureLod(uVolume, p * vec3(0.85, 1.15, 0.85) / size + float(i) * 0.37, max(0.0, log2(px / size * 1.15 * float(textureSize(uVolume, 0).x)) + 0.4));
    sum += ((t.b - 0.5) * 0.7 + (t.g - 0.6) * 0.45) * deep * show;
    size *= 0.36;
    deep *= 0.36;
  }
  return sum;
}
/* Which way the ground faces, seen over this width of it. */
vec3 facing(vec2 xz, float wide) {
  vec2 e = vec2(wide, 0.0);
  return normalize(vec3(land(xz - e.xy) - land(xz + e.xy), 2.0 * wide, land(xz - e.yx) - land(xz + e.yx)));
}

void main() {
  vec3 dir = normalize(vAt - uEye);
  float texel = BOX.z / float(textureSize(uLand, 0).x), far = distance(vAt, uEye);
  // What one pixel covers of the face: more the further off, and the more edge-on, it is.
  float px = far * max(length(dFdx(dir)), length(dFdy(dir)));
  vec3 whole = facing(vAt.xz, max(texel * 3.5, px * 4.0));
  px /= clamp(-dot(whole, dir) * 1.4, 0.3, 1.0);
  vec3 n = normalize(mix(facing(vAt.xz, max(texel * 1.3, px * 1.6)), whole, 0.15));
  float worn = textureLod(uLand, mapOf(vAt.xz), 0.0).g;

  // Finer than the map can hold: cracks and thin beds, down to what a pixel can show.
  vec2 d = vec2(max(0.006, px * 1.5), 0.0);
  float here = crag(vAt, px);
  vec3 lean = (vec3(crag(vAt + d.xyy, px), crag(vAt + d.yxy, px), crag(vAt + d.yyx, px)) - here) / d.x;
  lean -= n * dot(lean, n);

  // Beds of different stone, one over another, tilted as the ledges are.
  float bed = (vAt.y + 0.10 * vAt.x + 0.05 * (vAt.z - uLandAt) + (textureLod(uVolume, vAt * 0.33, 1.5).b - 0.5) * 0.24) / 0.19;

  // Snow lies where it can rest: on slopes that are not too steep, on ledges, down the gullies; higher up, on more.
  // It goes by the large shapes, so it lies in fields; its edge is never harder than a pixel.
  float drift = textureLod(uVolume, vAt * 0.21, 1.0).b - 0.5;
  float broad = facing(vAt.xz, 0.16).y;
  float rest = broad + (whole.y - broad) * 0.55 + (n.y - whole.y) * 0.32 - worn * 0.75 + 0.08 * (vAt.y - 1.7) + drift * 0.10;
  float soft = max(0.030, fwidth(rest) * 1.1);
  float snow = smoothstep(0.455 - soft, 0.455 + soft, rest);
  // On the rock itself a dusting is left wherever there is a ledge to hold it.
  snow = max(snow, 0.42 * smoothstep(0.30, 0.62, n.y + here * 0.6) * smoothstep(0.20, 0.42, rest));
  n = normalize(n - lean * mix(0.55, 0.08, snow));

  // Each bed runs into the next over at least a pixel, and the thin ones are gone before they are two wide.
  float step1 = smoothstep(0.5 - max(0.12, px * 8.0), 0.5 + max(0.12, px * 8.0), fract(bed)), step3 = smoothstep(0.2, 0.8, fract(bed * 3.0));
  float thick = mix(stone(floor(bed)), stone(floor(bed) + 1.0), step1), thin = mix(stone(floor(bed * 3.0) + 40.0), stone(floor(bed * 3.0) + 41.0), step3);
  vec3 rock = mix(vec3(0.070, 0.074, 0.090), vec3(0.150, 0.146, 0.158), 0.55 * thick + 0.45 * mix(thin, 0.5, smoothstep(0.008, 0.024, px)));
  rock *= clamp(1.0 + here * 1.6, 0.6, 1.35);
  vec3 base = mix(rock, vec3(0.86, 0.89, 0.94), snow);

  // The range's own shadow, softer the further off what throws it is.
  float lit = max(dot(n, uRangeSun), 0.0), clear_ = 1.0, way = 0.03;
  vec3 from = vec3(vAt.x, max(vAt.y, land(vAt.xz)) + 0.012, vAt.z);
  if (lit > 0.0)
    for (int i = 0; i < 16; i++) {
      vec3 q = from + uRangeSun * way;
      if (q.y > 3.6) break;
      clear_ = min(clear_, 0.5 + (q.y - land(q.xz)) / (way * 0.07 + 0.012));
      if (clear_ < 0.0) break;
      way *= 1.4;
    }
  lit *= smoothstep(0.0, 1.0, clear_);
  float high = top(vAt.xz, 2.0), over = vAt.y - high, hollow = clamp(0.75 + worn * 3.2, 0.35, 1.0);
  vec3 light = uSunlight * 0.40 * lit + uShade * (0.62 + 0.42 * n.y) * hollow + uSunlight * 0.016 * exp(-max(over, 0.0) * 1.8);
  // Snow turned from the sun still glows a little at a ridge the light comes over.
  light += uSunlight * 0.035 * snow * pow(max(dot(dir, uSun), 0.0), 6.0);
  vec3 c = base * light;

  float mist = 1.0 - exp(-exp(-over * 4.2) * 0.6);
  c = mix(c, uSunlight * 0.055 + uShade * 0.9, clamp(mist, 0.0, 1.0));
  // Each ridge a little paler than the one before it, and more so low down, where the air is damp.
  float haze = 1.0 - exp(-pow(far / 17.0, 1.35) * (0.75 + 0.55 * exp(-max(over, 0.0) * 1.6)));
  o = vec4(mix(c, hazeAt(dir) * vec3(0.78, 0.92, 1.22), haze), 1.0);
}`;
