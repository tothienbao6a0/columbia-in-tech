import { FALL, STRETCH, SUN, TILT } from './light';

const f = (n: number) => n.toFixed(5);
const HEAD = `#version 300 es
precision highp float;
`;

export const SCREEN = `${HEAD}
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`;

/** One repeat of the linen: plain weave, every thread its own width, tone and wander. Slopes in rg, light between threads in b, tone in a. */
export const WEAVE = `${HEAD}
uniform float uSize; out vec4 o;
const float N = 256.;
float h1(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float wander(float id, float t, float n) { t *= n; float i = floor(t), k = fract(t); k = k * k * (3. - 2. * k); return mix(h1(vec2(id, mod(i, n))), h1(vec2(id, mod(i + 1., n))), k) - .5; }
// One set of threads: x across them, y along.
vec2 thread(vec2 p, float set, out float tone) {
  float id = floor(p.x), best = -1.; tone = 0.;
  for (float k = -1.; k <= 1.; k++) {
    float i = mod(id + k, N), y = p.y / N;
    float mid = id + k + .5 + .50 * wander(i + set, y, 17.) + .26 * wander(i + set + 9., y, 61.);
    float slub = smoothstep(.27, .5, wander(i + set + 40., y, 9.));
    float wide = .47 + .26 * (h1(vec2(i, set)) - .5) + .16 * wander(i + set + 77., y, 37.) + .30 * slub;
    float x = (p.x - mid) / wide, dome = sqrt(max(0., 1. - x * x));
    float over = .5 + .5 * cos(3.14159265 * (p.y + i + set / 100.));
    float z = dome * (.55 + .45 * slub) + over * (.34 + .3 * h1(vec2(i, set + 21.))) - (1. - step(abs(x), 1.)) * 1.2;
    // the twist of the yarn
    z += .07 * sin((p.y * 2.2 + x * 1.6 + h1(vec2(i, 3.)) * 6.) * 3.14159) * dome;
    if (z > best) { best = z; tone = (h1(vec2(i, set + 5.)) - .5) * 1.1 + wander(i + set + 13., y, 13.) * .8 + slub * .4; }
  }
  return vec2(best, tone);
}
float cloth(vec2 p, out float tone) { float a, b; vec2 w = thread(p, 0., a), v = thread(p.yx, 100., b); tone = w.x > v.x ? a : b; return max(w.x, v.x); }
void main() {
  vec2 p = gl_FragCoord.xy / uSize * N; float e = N / uSize, t, x; float z = cloth(p, t);
  vec2 slope = vec2(cloth(p + vec2(e, 0), x) - cloth(p - vec2(e, 0), x), cloth(p + vec2(0, e), x) - cloth(p - vec2(0, e), x)) / (2. * e);
  o = vec4(clamp(slope * .16 + .5, 0., 1.), clamp(z / 1.3, 0., 1.), clamp(t * .5 + .5, 0., 1.));
}`;

/** The window: panes of sun on the table, in cm, before the leaves. */
export const PANES = `${HEAD}
uniform vec4 uGobo; uniform vec4 uPane[16]; uniform int uPanes; uniform vec2 uGoboPx; out vec4 o;
void main() {
  vec2 p = uGobo.xy + gl_FragCoord.xy / uGoboPx * uGobo.zw;
  vec2 q = vec2(${f(-Math.cos(SUN.azimuth) / STRETCH)} * p.x + ${f(Math.sin(SUN.azimuth) / STRETCH)} * p.y, ${f(-Math.sin(SUN.azimuth))} * p.x - ${f(Math.cos(SUN.azimuth))} * p.y);
  float s = 0.;
  for (int i = 0; i < uPanes; i++) { vec2 d = uPane[i].zw - abs(q - uPane[i].xy); vec2 e = smoothstep(-.75, .75, d); s = max(s, e.x * e.y); }
  o = vec4(s);
}`;

export const LEAF_V = `${HEAD}
layout(location = 0) in vec3 aAt; layout(location = 1) in vec3 aSize; uniform vec4 uGobo; out vec2 vP; flat out vec3 vS;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vP = c * (aSize.xy + aSize.z * 1.3); vS = aSize;
  float s = sin(aAt.z), k = cos(aAt.z); vec2 q = aAt.xy + vec2(vP.x * k - vP.y * s, vP.x * s + vP.y * k);
  vec2 p = vec2(${f(-Math.cos(SUN.azimuth) * STRETCH)} * q.x - ${f(Math.sin(SUN.azimuth))} * q.y, ${f(Math.sin(SUN.azimuth) * STRETCH)} * q.x - ${f(Math.cos(SUN.azimuth))} * q.y);
  gl_Position = vec4((p - uGobo.xy) / uGobo.zw * 2. - 1., 0., 1.);
}`;
/** A leaf is two arcs. What it lets through is multiplied in. */
export const LEAF_F = `${HEAD}
in vec2 vP; flat in vec3 vS; out vec4 o;
void main() {
  float h = vS.x, w = min(vS.y, h * .98), d = .5 * (h * h - w * w) / w; vec2 p = abs(vP);
  float s = (p.x - h) * d > p.y * h ? length(p - vec2(h, 0.)) : length(p + vec2(0., d)) - d - w;
  o = vec4(1. - .97 * smoothstep(vS.z, -vS.z, s));
}`;

const TABLE = `
uniform vec2 uBandPx; uniform float uTop, uCm, uTime; uniform vec4 uGobo;
uniform sampler2D uWeave, uCloth, uLight;
const vec2 FALL = vec2(${f(FALL[0])}, ${f(FALL[1])});
const vec3 SKY = vec3(.245, .275, .325), DAY = vec3(.735, .648, .53), GOLD = vec3(.80, .625, .43);
uniform vec2 uLate;
/** The sun's colour here: it has moved on, lower and warmer, where the story is told. */
vec3 sunlight(vec2 p) { float d = (p.y - uLate.x) / uLate.y; return mix(DAY, GOLD, exp(-d * d)); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), k = fract(p); k = k * k * (3. - 2. * k); return mix(mix(hash(i), hash(i + vec2(1, 0)), k.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), k.x), k.y); }
/** The sun that reaches a point this high above the table, seen at p. */
float sunAt(vec2 p, float high) { p += high * (vec2(0., ${f(Math.tan(TILT))}) + FALL); return texture(uLight, (p - uGobo.xy) / uGobo.zw).r; }
/** How much more or less light a slope takes, against lying flat. */
float facing(vec2 slope) { return max(0., 1. + dot(slope, FALL)); }
/** The linen's own share of sky and sun. */
void linen(vec2 p, out vec3 sky, out vec3 sun) {
  vec2 q = p / 62.;
  vec4 c = texture(uCloth, q + vec2(.13, .31));
  vec2 slope = (c.rg - .5) * .4;
  vec4 w = texture(uWeave, (p + slope * .3) / 25.6);
  vec2 fine = (w.rg - .5) * 1.15;
  float tone = 1. + (w.a - .5) * .10 + (noise(p * .11) - .5) * .02;
  float gaps = mix(.80, 1.05, smoothstep(.1, .75, w.b));
  vec3 yarn = mix(vec3(.985, .955, .90), vec3(1.01, 1.005, 1.), clamp(w.a * 1.5 - .1, 0., 1.));
  sky = yarn * tone * gaps * (1. + dot(slope, FALL) * .42 + dot(fine, FALL) * .10);
  sun = yarn * tone * mix(gaps, 1., .25) * facing(slope) * (1. + dot(fine, FALL) * .34);
}
vec3 tone(vec3 c) {
  c = mix(c, .6 + .4 * (1. - exp(-(c - .6) / .4)), step(.6, c));
  return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
}
vec3 develop(vec3 c, vec2 px) { return tone(c) + (hash(px + fract(uTime) * 61.) - .5) * .012;
}
`;
const AT = `
uniform vec2 uView; uniform float uBandTop, uScale;
vec4 onPage(vec2 cm) { vec2 px = cm * uScale - vec2(0., uBandTop); return vec4(px.x / uView.x * 2. - 1., 1. - px.y / uView.y * 2., 0., 1.); }`;

export const GROUND_V = `${HEAD}${AT}
out vec2 vP; void main() { vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; vP = (c * uView + vec2(0., uBandTop)) / uScale; gl_Position = onPage(vP); }`;
export const GROUND_F = `${HEAD}${TABLE}
in vec2 vP; out vec4 o;
void main() { vec3 sky, sun; linen(vP, sky, sun); o = vec4(develop(sky * SKY + sun * sunlight(vP) * sunAt(vP, 0.), gl_FragCoord.xy), 1.); }`;

/** A still life: rendered once under the sky alone and once under the sun alone, each as a share of bare linen in the same light. */
export const STILL_V = `${HEAD}${AT}
uniform vec4 uRect; out vec2 vP, vUv;
void main() { vUv = vec2(gl_VertexID & 1, gl_VertexID >> 1); vP = uRect.xy + vUv * uRect.zw; gl_Position = onPage(vP); }`;
export const STILL_F = `${HEAD}${TABLE}
in vec2 vP, vUv; uniform sampler2D uSkyPart, uSunPart, uShape; uniform vec2 uMost; out vec4 o;
void main() {
  vec3 sky, sun; linen(vP, sky, sun);
  vec3 a = texture(uSkyPart, vUv).rgb, b = texture(uSunPart, vUv).rgb, s = texture(uShape, vUv).rgb;
  a *= a * uMost.x; b *= b * uMost.y;
  vec2 e = smoothstep(vec2(0.), vec2(.05), vUv) * smoothstep(vec2(0.), vec2(.05), 1. - vUv); float in_ = e.x * e.y;
  a = mix(vec3(1.), a, in_); b = mix(vec3(1.), b, in_);
  float solid = s.r * (1. - s.b * .45);
  sky = mix(sky, vec3(1.), solid) * a; sun = mix(sun, vec3(1.), solid) * b;
  // At an edge the light falls at two heights, the thing's and what is behind it: each by its share of the pixel.
  vec2 e1 = 1.5 / vec2(textureSize(uShape, 0)); float lo = s.g, hi = s.g;
  for (int n = 0; n < 8; n++) { float k = float(n) * .7853982, g = texture(uShape, vUv + e1 * vec2(cos(k), sin(k))).g; lo = min(lo, g); hi = max(hi, g); }
  float lit = hi - lo < .02 ? sunAt(vP, s.g * 12.) : mix(sunAt(vP, lo * 12.), sunAt(vP, hi * 12.), clamp((s.g - lo) / (hi - lo), 0., 1.));
  o = vec4(develop(sky * SKY + sun * sunlight(vP) * lit, gl_FragCoord.xy), 1.);
}`;

/**
 * Place cards, folded and standing. Four were rendered, 8 cm wide, one above
 * the other; the ends and what they shade keep their shape and only the plain
 * middle stretches to the width a name needs.
 */
export const CARD_V = `${HEAD}${AT}
layout(location = 0) in vec4 aBox; layout(location = 1) in vec2 aHow; out vec2 vP, vL; flat out vec3 vCard;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); float k = aBox.w / 2.15, half_ = aBox.z / k;
  vL = mix(vec2(-half_ - 3.5, -3.57), vec2(half_ + 1.5, 3.43), c);
  float s = sin(aHow.x), t = cos(aHow.x); vP = aBox.xy + k * vec2(vL.x * t - vL.y * s, vL.x * s + vL.y * t);
  vCard = vec3(half_, aHow.y, k); gl_Position = onPage(vP);
}`;
export const CARD_F = `${HEAD}${TABLE}
in vec2 vP, vL; flat in vec3 vCard; uniform bool uShadow; uniform vec2 uMost; uniform sampler2D uSkyPart, uSunPart, uShape; out vec4 o;
void main() {
  float flat_ = vCard.x - 1., x = abs(vL.x) < flat_ ? vL.x * 3. / flat_ : vL.x - sign(vL.x) * (vCard.x - 4.);
  vec2 uv = vec2((x + 7.5) / 13., 1. - (.43 - vL.y + 3. + 7. * vCard.y) / 28.);
  vec3 a = texture(uSkyPart, uv).rgb, b = texture(uSunPart, uv).rgb, s = texture(uShape, uv).rgb; a *= a * uMost.x; b *= b * uMost.y;
  vec3 ray = sunlight(vP);
  if (uShadow) {
    // Shadows are laid before any paper, so close cards never cut into each other's.
    vec2 e = smoothstep(vec2(0.), vec2(.9), vec2(min(vL.x + vCard.x + 3.5, vCard.x + 1.5 - vL.x), min(vL.y + 3.57, 3.43 - vL.y))); float in_ = e.x * e.y;
    vec3 sky, sun; linen(vP, sky, sun); sun *= ray * sunAt(vP, 0.); sky *= SKY;
    o = vec4(tone(sky * mix(vec3(1.), a, in_) + sun * mix(vec3(1.), b, in_)) / tone(sky + sun), 1.);
  } else {
    b = mix(b, vec3(1.02, .985, .90), .42 * step(b.g, 1.02)) * .935; a *= .935;
    o = vec4(develop(a * SKY * vec3(1.03, 1., .95) + b * ray * sunAt(vP, s.g * 12. * vCard.z), gl_FragCoord.xy), s.r);
  }
}`;
