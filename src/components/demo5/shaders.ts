/*
 * The silk. Positions come from the recorded cloth, smoothed between its points; the light is a studio of soft
 * boxes, reflected the way satin does it: long threads lie side by side, so a highlight is narrow along them and
 * wide across them.
 */

const COMMON = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec2 uGrid;        // points across and up
uniform float uFlip;       // -1 turns the recording left to right
uniform float uShift;      // how far along the sheet the middle of the screen is
uniform float uTime;
uniform vec4 uTouch;       // where the hand is, how hard, how wide
uniform vec2 uDrag;        // which way it moves
uniform vec3 uEye;
uniform mat4 uView;        // to the screen
uniform mat4 uLamp;        // to the shadow
`;

/** Where the cloth is, at a point of its own surface, and which way its threads run there. */
const CLOTH = /* glsl */ `
uniform sampler2D uShape;
uniform sampler2D uRest;
uniform float uLift;       // clear of the sheet beneath
uniform float uIdle;

void weights(float f, out vec4 w, out vec4 d) {
  float g = 1. - f, f2 = f * f;
  w = vec4(g * g * g, 3. * f2 * f - 6. * f2 + 4., -3. * f2 * f + 3. * f2 + 3. * f + 1., f2 * f) / 6.;
  d = vec4(-g * g, 3. * f2 - 4. * f, -3. * f2 + 2. * f + 1., f2) / 2.;
}
void surface(sampler2D shape, vec2 at, out vec4 p, out vec3 du, out vec3 dv) {
  vec2 x = at * (uGrid - 1.), b = min(floor(x), uGrid - 2.), f = x - b;
  vec4 wx, dx, wy, dy;
  weights(f.x, wx, dx);
  weights(f.y, wy, dy);
  p = vec4(0); du = dv = vec3(0);
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
    // Past the edge the cloth carries on in a straight line, so its hem is not drawn in.
    vec2 c = b + vec2(i - 1, j - 1), in_ = clamp(c, vec2(0), uGrid - 1.);
    vec4 q = texelFetch(shape, ivec2(in_), 0);
    if (c != in_) { vec2 m = clamp(2. * in_ - c, vec2(0), uGrid - 1.); q.xyz = 2. * q.xyz - texelFetch(shape, ivec2(m), 0).xyz; }
    p += q * wx[i] * wy[j];
    du += q.xyz * dx[i] * wy[j];
    dv += q.xyz * wx[i] * dy[j];
  }
}
/** What moves it besides the recording: air under it, and a hand. */
vec3 breath(vec2 p) {
  float a = uTime * .22;
  float h = sin(p.x * 2.1 - p.y * 1.3 + a * 2.) * sin(p.x * .9 + p.y * 2.3 - a * 1.4 + 1.) * .011
          + sin(p.x * 4.3 + p.y * 1.9 + sin(p.y * 2.2 + a) * 1.2 - a * 2.6) * .0032;
  return vec3(0, 0, h * uIdle);
}
vec3 stir(vec2 p) {
  vec3 m = breath(p);
  vec2 q = p - uTouch.xy;
  float r2 = dot(q, q) / (uTouch.w * uTouch.w), press = exp(-r2 * 2.2) * uTouch.z;
  float along = dot(q, normalize(uDrag + vec2(1e-5, 0)));
  m.xy += uDrag * press;
  m.z += (-.035 + .05 * smoothstep(.0, uTouch.w, along) * min(1., length(uDrag) * 14.)) * press;
  return m;
}
void cloth(vec2 at, out vec4 p, out vec3 du, out vec3 dv) {
  vec2 from = vec2(uFlip < 0. ? 1. - at.x : at.x, at.y);
  surface(uShape, from, p, du, dv);
  p.x = (p.x - uShift) * uFlip; du *= vec3(1., uFlip, uFlip); dv.x *= uFlip;
  vec3 here = stir(p.xy), e = vec3(.004, 0, 0);
  vec3 sx = (stir(p.xy + e.xy) - here) / e.x, sy = (stir(p.xy + e.yx) - here) / e.x;
  du += sx * du.x + sy * du.y;
  dv += sx * dv.x + sy * dv.y;
  p.xyz += here;
  p.z += uLift;
}
`;

export const SHEET_VERTEX = COMMON + CLOTH + /* glsl */ `
uniform float uCalm;       // how still it lies
in vec2 aAt;
out vec3 vP;
out vec3 vDu;
out vec3 vDv;
out vec2 vAt;
out vec2 vPrint;
out float vOpen;
void main() {
  vec4 p, rest; vec3 a, b;
  cloth(aAt, p, vDu, vDv);
  vP = p.xyz; vOpen = p.w; vAt = aAt;
  // The words were printed on it as it lay: seen from above, they were straight. While it lies they stay so, sharp,
  // each dot of them on a dot of the screen, and only the light breathes.
  vec2 from = vec2(uFlip < 0. ? 1. - aAt.x : aAt.x, aAt.y);
  surface(uRest, from, rest, a, b);
  rest.x = (rest.x - uShift) * uFlip;
  rest.xyz += breath(rest.xy) * uCalm;
  vec4 s = uView * vec4(rest.xyz, 1.);
  vPrint = s.xy / s.w * .5 + .5;
  gl_Position = uView * vec4(vP, 1.);
}`;

export const SHADOW_VERTEX = COMMON + CLOTH + /* glsl */ `
in vec2 aAt;
void main() { vec4 p; vec3 a, b; cloth(aAt, p, a, b); gl_Position = uLamp * vec4(p.xyz, 1.); }`;
export const SHADOW_FRAGMENT = `#version 300 es
precision mediump float;
void main() {}`;

export const SHEET_FRAGMENT = COMMON + /* glsl */ `
uniform vec3 uDye;         // the cloth's own colour, linear
uniform vec3 uInk;
uniform sampler2D uPrint;
uniform sampler2D uShade;  // depth from the lamp
uniform sampler2D uFloor;  // light left on the sheet beneath
uniform float uUnder;      // 1 for the sheet beneath
uniform float uOver;       // that sheet's own uShift
uniform int uTaps;
uniform sampler2D uStudio;
uniform float uCalm;       // how still it lies
uniform vec4 uQuiet[5];    // where the words are: middle and half size, in print coordinates
uniform vec2 uSheen;       // how white its shine is, and how strong
uniform float uHush;       // how calm it must be there
uniform vec2 uSize;        // cloth, in screen heights
uniform vec2 uPixels;
in vec3 vP;
in vec3 vDu;
in vec3 vDv;
in vec2 vAt;
in vec2 vPrint;
in float vOpen;
out vec4 colour;

const vec3 KEY = normalize(vec3(-.74, .56, .52));

float noise(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f);
  vec4 h = fract(sin(vec4(0, 1, 57, 58) + dot(i, vec2(1, 57))) * 43758.5453);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
/** The studio, seen in a direction: drawn once, all round, and looked up. */
vec3 studio(vec3 d) {
  d /= abs(d.x) + abs(d.y) + abs(d.z);
  vec2 q = d.z >= 0. ? d.xy : (1. - abs(d.yx)) * vec2(d.x < 0. ? -1. : 1., d.y < 0. ? -1. : 1.);
  vec3 c = textureLod(uStudio, q * .5 + .5, 0.).rgb;
  return c * c * 5.;
}
/** Threads reflect like a bundle of glass rods: sharp along, spread around. */
vec3 threads(vec3 n, vec3 t, vec3 v, float spread, int each) {
  vec3 b = cross(n, t), sum = vec3(0); float all = 0.;
  for (int i = -each; i <= each; i++) {
    float a = float(i) / float(each), w = exp(-a * a * 1.6); a *= spread;
    vec3 m = n * cos(a) + b * sin(a);
    float f = max(dot(m, v), 0.);
    vec3 r = reflect(-v, m);
    sum += studio(r) * w * smoothstep(-.1, .25, dot(r, n)); all += w;
  }
  return sum / all;
}
float lamp(vec3 p, vec3 n) {
  vec4 q = uLamp * vec4(p + n * .006, 1.); vec3 s = q.xyz * .5 + .5;
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, deep = 0., found = 0.;
  mat2 r = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  for (int i = 0; i < 6; i++) { float k = (float(i) + .5) / 6., a = float(i) * 2.4; float d = texture(uShade, s.xy + r * vec2(cos(a), sin(a)) * sqrt(k) * .035).r; if (d < s.z - .003) { deep += s.z - d; found++; } }
  if (found < 1.) return 1.;
  float wide = clamp(deep / found * .34, .0015, .07), lit = 0.;
  for (int i = 0; i < uTaps; i++) { float k = (float(i) + .5) / float(uTaps), a = float(i) * 2.4; lit += step(s.z - .003 - wide * .02, texture(uShade, s.xy + r * vec2(cos(a), sin(a)) * sqrt(k) * wide).r); }
  return lit / float(uTaps);
}
vec3 tone(vec3 c) { c *= 1.02; return clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.); }

void main() {
  vec3 n = normalize(cross(vDu, vDv)), v = normalize(uEye - vP), t = normalize(vDu);
  bool front = dot(n, v) > 0.;
  if (!front) n = -n;

  // A rolled hem: the last few millimetres turn over, with a line of stitches behind them.
  vec2 edge = min(vAt, 1. - vAt) * uSize; float hem = min(edge.x, edge.y);
  vec3 out_ = edge.x < edge.y ? normalize(vDu) * sign(vAt.x - .5) : normalize(vDv) * sign(vAt.y - .5);
  float roll = 1. - smoothstep(0., .0055, hem);
  float seam = smoothstep(.012, .0135, hem) * (1. - smoothstep(.0135, .016, hem));
  n = normalize(n + out_ * roll * roll * .8 - out_ * seam * .14);

  // Under the words it lies calm.
  float quiet = 0., still_ = 0.;
  for (int i = 0; i < 5; i++) {
    if (uQuiet[i].z <= 0.) continue;
    vec2 q = max(abs(vPrint - uQuiet[i].xy) - uQuiet[i].zw, 0.) * vec2(uPixels.x / uPixels.y, 1.);
    float in_ = 1. - smoothstep(.0, clamp(uQuiet[i].w * 4., .16, .22), length(q));
    quiet = max(quiet, in_);
    // A line as small as the header's needs the light held back, not the folds taken away.
    still_ = max(still_, in_ * smoothstep(.015, .06, uQuiet[i].w));
  }
  float near = quiet * uCalm;
  quiet = still_ * uCalm * uHush;
  n = normalize(mix(n, vec3(0, 0, 1), quiet * .92));

  // The weave: threads run across the sheet, never quite even.
  vec2 cm = vAt * uSize * 900.;
  float slub = noise(vec2(cm.x * .02, cm.y * .9)) - .5, fine = noise(vec2(cm.x * .16, cm.y * 1.7) + 40.) - .5;
  t = normalize(t - n * dot(n, t));
  vec3 b = cross(n, t);
  n = normalize(n + b * (slub * .02 + fine * .03) + t * fine * .01);
  t = normalize(t - n * dot(n, t)); b = cross(n, t);

  float open = mix(vOpen, 1., quiet), sun = mix(lamp(vP, n), 1., uUnder != 0. ? 0. : quiet * .85);
  if (uUnder != 0.) { vec2 f = (vP.xy * vec2(uUnder, 1.) + vec2(uOver, 0) - vec2(-1.4, -.8)) / vec2(2.8, 1.6); open *= texture(uFloor, f).r; }

  // The dye sits in the thread: light comes out of it coloured, and again more so where cloth faces cloth.
  float wrap = max(0., (dot(n, KEY) + .35) / 1.35);
  vec3 dye = front ? uDye : mix(uDye, vec3(dot(uDye, vec3(.3, .55, .15))), .18) * 1.15;
  vec3 deep = pow(vec3(open), 1. - dye * .75 + .35);
  vec3 body = dye * (wrap * wrap * .95 * mix(.12, 1., sun) + (.25 + .57 * uDye.g * uDye.g) * deep * (.7 + .3 * n.y)) ;
  vec3 warp = threads(n, t, v, front ? .42 : 1., 3), weft = threads(n, b, v, .9, 2);
  float graze = pow(1. - max(dot(n, v), 0.), 4.);
  vec3 tint = mix(dye / max(max(dye.r, dye.g), dye.b), vec3(1), uSheen.x);
  float gloss = ((front ? .27 : .12) + .4 * graze) * uSheen.y;
  vec3 shine = (warp * tint * gloss + weft * dye * (front ? .55 : .7)) * deep * mix(.14, 1., sun) * (1. - .7 * quiet);
  vec3 c = body + shine;
  c *= 1. - seam * .1;
  c *= 1. + fine * .035;

  // The words: ink in the same threads, so it takes the light, but never gives up its colour.
  float ink = texture(uPrint, vec2(vPrint.x, 1. - vPrint.y), -.15).r * float(front);
  float light = mix(smoothstep(.0, 1., deep.g * mix(.45, 1., sun) * (wrap + .25)), 1., quiet);
  c = tone(c);
  // However the light falls, cloth behind words stays far enough from their ink to read: 4.5 to 1, and a little over.
  float bright = dot(c, vec3(.2126, .7152, .0722)), words = dot(uInk, vec3(.2126, .7152, .0722));
  if (words > .4) {
    float most = (words + .05) / 5.5 - .05, knee = most * .45;
    float held = bright < knee ? bright : knee + (most - knee) * (1. - exp(-(bright - knee) / (most - knee)));
    float kept = held / max(bright, 1e-4);
    // Held back, a highlight sinks into the dye instead of going grey.
    vec3 rich = uDye / dot(uDye, vec3(.2126, .7152, .0722)) * held;
    c = mix(c, mix(rich, c * kept, kept), near);
  } else c = mix(c, max(c, uDye * .55), near);
  c = pow(c, vec3(1. / 2.2));
  c = mix(c, pow(uInk, vec3(1. / 2.2)) * mix(mix(pow(dye, vec3(.2)), vec3(1), .35), vec3(1), light) + pow(shine, vec3(.8)) * .12 * (1. - quiet), ink);
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 160.;
  colour = vec4(c, 1.);
}`;


/** One triangle over everything. */
export const WHOLE_VERTEX = `#version 300 es
out vec2 vAt;
void main() { vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(vAt * 2. - 1., 0., 1.); }`;

/** Two soft boxes and a dim room, unfolded onto a square. */
export const STUDIO_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vAt;
out vec4 colour;
/** A soft box in the studio, seen in a direction. */
float box(vec3 d, vec3 c, vec3 side, vec2 size, float soft) {
  float z = dot(d, c); vec3 up = cross(c, side); vec2 q = abs(vec2(dot(d, side), dot(d, up)) / max(z, .05));
  vec2 e = 1. - smoothstep(size - soft, size + soft, q);
  return e.x * e.y * step(.05, z);
}
vec3 lights(vec3 d) {
  vec3 a = normalize(vec3(-.74, .56, .52)), c = normalize(vec3(.12, .93, .34));
  float key = box(d, a, normalize(cross(vec3(.35, .94, 0), a)), vec2(.24, .85), .15);
  float far = box(d, c, vec3(1, 0, 0), vec2(1.2, .16), .2);
  float room = .02 + .07 * smoothstep(-.2, 1., d.y * .5 + d.z * .5);
  return vec3(1.0, .97, .93) * key * 3.6 + vec3(1.) * far * .5 + room;
}
void main() {
  vec2 q = vAt * 2. - 1.;
  vec3 d = vec3(q, 1. - abs(q.x) - abs(q.y));
  if (d.z < 0.) d.xy = (1. - abs(d.yx)) * vec2(d.x < 0. ? -1. : 1., d.y < 0. ? -1. : 1.);
  colour = vec4(sqrt(lights(normalize(d)) / 5.), 1.);
}`;

export const SHOW_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vAt;
uniform sampler2D uPicture;
uniform vec2 uUsed;
out vec4 colour;
void main() { colour = vec4(texture(uPicture, vAt * uUsed).rgb, 1.); }`;
