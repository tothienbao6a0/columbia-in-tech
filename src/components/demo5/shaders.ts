/*
 * One low sun and a clear sky on pale stone. The shadows are the people
 * themselves, laid down the sun's rays onto the ground: the map keeps, for
 * every point of ground, how high up the ray first met somebody. That one
 * number gives the ground its shadow, tells how soft its edge is (a hat's is
 * softer than a shoe's), and tells a coat whether somebody else is in its sun.
 */
import { COS, SHADOW, SIN, SUN } from './view';

const f = (n: number) => (Number.isInteger(n) ? `${n}.` : `${n}`);
const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

const LIGHT = `
const vec3 SUN = vec3(${f(SUN.x)}, ${f(SUN.y)}, ${f(SUN.z)});
const vec2 FALL = vec2(${f(SHADOW.x)}, ${f(SHADOW.z)});
const float TOP = 2.4;
const vec3 SUNLIGHT = vec3(1., .915, .80) * 1.84;
const vec3 SKY = vec3(.70, .735, .80) * .285;
const vec3 STONE = vec3(.845, .822, .782);
vec3 film(vec3 c) {
  c = c * 1.02 + .006;
  c = mix(c, 1. - exp(-c * 1.9), smoothstep(.55, 1.4, c) * .55); // the brightest cloth keeps its folds
  return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
}
`;

const PLACE = `
uniform vec4 uView;   // left, top, width, height of the picture, in page pixels
uniform float uScale; // pixels to a metre
vec2 page(vec3 p) { return vec2(p.x, p.z * ${f(SIN)} - p.y * ${f(COS)}) * uScale; }
vec2 clip(vec2 px) { vec2 t = (px - uView.xy) / uView.zw; return vec2(t.x * 2. - 1., 1. - t.y * 2.); }
`;

/** Shared by the two passes that draw people. */
const person = (figure: string) => `
in vec4 iPlace; // x, z, heading, size (negative: mirrored)
in vec4 iPose;  // clip, phase, clip, phase
in vec2 iMore;  // mix, row of the wardrobe
uniform int uVariant;
${figure}
void posed(out vec3 p, out vec3 n) {
  figure(uVariant, int(iPose.x), iPose.y, int(iPose.z), iPose.w, iMore.x, p, n);
  p.x *= sign(iPlace.w);
  n.x *= sign(iPlace.w);
  p *= abs(iPlace.w);
  float s = sin(iPlace.z), c = cos(iPlace.z);
  p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s) + iPlace.xy;
  n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s);
}
`;

export const shadowVertex = (figure: string) => `${HEAD}${LIGHT}${PLACE}${person(figure)}
out float vHeight;
void main() {
  vec3 p, n;
  posed(p, n);
  float y = max(p.y, 0.);
  vHeight = y / TOP + .004;
  gl_Position = vec4(clip(page(vec3(p.x + FALL.x * y, 0., p.z + FALL.y * y))), 0., 1.);
}`;
export const shadowFragment = `${HEAD}
in float vHeight;
out vec4 color;
void main() { color = vec4(vHeight, 0., 1., 1.); } // how high, and that there is anyone at all`;

/** Where feet meet the ground, the sky is hidden too. */
export const contactVertex = `${HEAD}${PLACE}
in vec4 iPlace;
out vec2 vAt;
void main() {
  vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  gl_Position = vec4(clip(page(vec3(iPlace.x + vAt.x * .85, 0., iPlace.y + vAt.y * .85))), 0., 1.);
}`;
export const contactFragment = `${HEAD}
in vec2 vAt;
out vec4 color;
void main() {
  float r = length(vAt), k = max(0., 1. - r);
  color = vec4(0., .30 * k * k + .34 * smoothstep(.34, .0, r), 0., 1.);
}`;

export const personVertex = (figure: string) => `${HEAD}${LIGHT}${PLACE}${person(figure)}
uniform sampler2D uWardrobe;
out vec3 vNormal, vColor;
out vec4 vAt; // where its shadow lands, its height, AO
flat out int vPart;
void main() {
  vec3 p, n;
  posed(p, n);
  vNormal = n;
  vPart = figurePart();
  vColor = texelFetch(uWardrobe, ivec2(vPart, int(iMore.y)), 0).rgb * figureTone();
  vec2 t = (page(vec3(p.x + FALL.x * p.y, 0., p.z + FALL.y * p.y)) - uView.xy) / uView.zw;
  vAt = vec4(t.x, 1. - t.y, p.y, figureAo());
  gl_Position = vec4(clip(page(p)), -(p.y * ${f(SIN)} + (p.z - uView.y / (uScale * ${f(SIN)})) * ${f(COS)}) * .008 + .3, 1.);
}`;
export const personFragment = `${HEAD}${LIGHT}
uniform sampler2D uShadow;
in vec3 vNormal, vColor;
in vec4 vAt;
flat in int vPart;
out vec4 color;
void main() {
  vec3 n = normalize(vNormal);
  vec2 one = 1. / vec2(textureSize(uShadow, 0));
  float lit = 0.;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i & 1, i >> 1) * 2. - 1.;
    lit += .25 * (1. - smoothstep(.05, .11, textureLod(uShadow, vAt.xy + o * one * 1.1, 0.).r * TOP - vAt.z));
  }
  float sun = max(dot(n, SUN), 0.) * lit, up = n.y * .5 + .5;
  float open = vAt.w * mix(.62, 1., smoothstep(.0, 1.1, vAt.z)); // legs stand among their own shade
  vec3 bounce = STONE * (SUNLIGHT * SUN.y * .55 + SKY) * .34;
  vec3 light = SUNLIGHT * sun + (SKY * 1.15 * up + bounce * (1. - up)) * open;
  float edge = pow(1. - abs(n.y * ${f(SIN)} + n.z * ${f(COS)}), 3.);
  vec3 c = vColor * light + edge * (SKY * .05 + SUNLIGHT * sun * .03); // cloth catches light at a glancing angle
  color = vec4(film(c), 1.);
}`;

export const groundVertex = `${HEAD}
out vec2 vAt;
void main() {
  vAt = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(vAt * 2. - 1., 0.999, 1.);
}`;
export const groundFragment = `${HEAD}${LIGHT}
uniform sampler2D uShadow;
uniform vec4 uView;
uniform float uScale, uRatio;
in vec2 vAt;
out vec4 color;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), u = p - i; u = u * u * (3. - 2. * u);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), u.x), u.y);
}
/** A joint between slabs: hardly there. */
float joint(float x, float every, float px) { float d = abs(fract(x / every + .5) - .5) * every; return 1. - smoothstep(.0, max(.012, px), d); }
void main() {
  vec2 at = uView.xy + vec2(vAt.x, 1. - vAt.y) * uView.zw;
  vec2 g = vec2(at.x, at.y / ${f(SIN)}) / uScale; // metres

  // How high up the ray is whoever stands in this ground's sun?
  vec2 one = uRatio / vec2(textureSize(uShadow, 0));
  float sum = 0., hits = 0.;
  // Most ground is bare: one look at the small copy of the map settles it.
  bool bare = textureLod(uShadow, vAt, 4.).r <= 0. && textureLod(uShadow, vAt, 5.).r <= 0.;
  for (int i = 0; i < 8 && !bare; i++) {
    float a = float(i) * 2.39996, r = sqrt((float(i) + .3) / 8.) * 6.;
    // Shadows lie over each other at different heights: a small copy of the map tells the lie of them, not every crossing.
    vec4 m = textureLod(uShadow, vAt + vec2(cos(a), sin(a)) * r * one, 3.);
    sum += m.r;
    hits += m.b;
  }
  float shade = 0.;
  if (hits > 0.) {
    float soft = .5 + (sum / hits) * TOP * 2.3;
    for (int i = 0; i < 24; i++) {
      float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 24.) * soft;
      shade += smoothstep(.0, .004, textureLod(uShadow, vAt + vec2(cos(a), sin(a)) * r * one, 0.).r);
    }
    shade = min(1., shade / 18.); // a hair of light between two shadows closes
    shade = mix(shade, shade * shade * (3. - 2. * shade), .5);
    shade *= 1. - .34 * smoothstep(.3, 1.7, (sum / hits) * TOP); // far from the feet the sky fills in
  }
  float close = min(1., textureLod(uShadow, vAt, 0.).g);

  // Pale concrete, poured in wide bays that do not run with the page, worn by years of feet.
  vec2 q = vec2(g.x * ${f(Math.cos(0.3))} + g.y * ${f(Math.sin(0.3))}, g.y * ${f(Math.cos(0.3))} - g.x * ${f(Math.sin(0.3))}) + vec2(1.3, 2.1);
  vec2 bay = floor(q / 4.2);
  float px = .8 / (uScale * uRatio);
  float line = max(joint(q.x, 4.2, px), joint(q.y, 4.2, px));
  float worn = noise(g * .07) * .5 + noise(g * .23 + 9.) * .3 + noise(g * .9 + 5.) * .2 - .5;
  float grain = hash(floor(at * uRatio)) - .5, fleck = noise(g * 19.) * .6 + noise(g * 47.) * .4 - .5;
  vec3 stone = STONE * (1. + (hash(bay) - .5) * .016 + worn * .075 + fleck * .035 + grain * .03) * (1. - line * .085);
  vec3 c = stone * (SUNLIGHT * SUN.y * (1. - shade) + SKY * (1. - close * .75));
  color = vec4(film(c), 1.);
}`;
