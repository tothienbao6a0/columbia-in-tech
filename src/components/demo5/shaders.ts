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
uniform vec2 uFlip;        // -1 turns the recording left to right, or upside down
uniform float uShift;      // how far along the sheet the middle of the screen is
uniform float uTime;
uniform vec4 uTouch;       // where the hand is, how hard, how wide
uniform vec2 uDrag;        // which way it moves
uniform vec3 uEye;
uniform mat4 uView;        // to the screen
uniform mat4 uLamp;        // to the shadow
// The folds of the sheet beneath may stand higher than the sheet drawn over them. Seen from the lamp it is moved straight back, so
// that it never throws its shadow up onto the one above.
#define BEHIND .1
uniform float uBehind;
`;

/** Where the cloth is, at a point of its own surface, and which way its threads run there. */
const CLOTH = /* glsl */ `
uniform sampler2D uShape;
uniform sampler2D uRest;
uniform float uLift;       // clear of the sheet beneath
uniform float uIdle;
uniform sampler2D uLie;     // the folds it rests in: height, its slope both ways, light in the hollows
uniform vec2 uField;       // how much of the table that covers, each way from the middle
uniform float uLain;       // how much of them is left
vec4 lie(vec2 p) { return textureLod(uLie, p / uField * .5 + .5, 0.); }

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
  if (uTouch.z <= 0.) return m;
  vec2 q = p - uTouch.xy - uDrag; // from the fingertip
  float r = length(q) / uTouch.w, press = exp(-r * r * 2.2) * uTouch.z, pull = min(1., length(uDrag) * 13.);
  m.xy += uDrag * press;
  // A shallow dimple under it.
  m.z -= uTouch.z * .012 * exp(-r * r * 6.);
  // Ahead of it the cloth is pushed up into a low swell, with one fold behind that; after it, drawn tight, run a few long
  // creases, never evenly spaced.
  vec2 way = uDrag / max(length(uDrag), 1e-4);
  float along = dot(q, way) / uTouch.w, off = dot(q, vec2(-way.y, way.x)) / uTouch.w;
  float front = along - .34 + off * off * .42, fall = exp(-off * off * 1.1);
  m.z += pull * uTouch.z * fall * (.02 * exp(-front * front * 26.) + .011 * exp(-(front - .42) * (front - .42) * 30.));
  float back = max(-along, 0.), fan = off / (.3 + back * .75);
  float tight = smoothstep(.05, .5, back) * exp(-back * 1.15) * exp(-fan * fan * 1.6);
  m.z += pull * uTouch.z * tight * .0085 * (sin(fan * 5.3 + 1.1 + sin(fan * 2.7) * .8) + .45 * sin(fan * 11.7 + 2. + back * 1.3));
  return m;
}
void cloth(vec2 at, out vec4 p, out vec3 du, out vec3 dv) {
  surface(uShape, mix(1. - at, at, step(0., uFlip)), p, du, dv);
  p.xy = (p.xy - vec2(uShift, 0)) * uFlip; du *= vec3(uFlip, 1.) * uFlip.x; dv *= vec3(uFlip, 1.) * uFlip.y;
  vec3 here = stir(p.xy), e = vec3(.004, 0, 0);
  vec3 sx = (stir(p.xy + e.xy) - here) / e.x, sy = (stir(p.xy + e.yx) - here) / e.x;
  du += sx * du.x + sy * du.y;
  dv += sx * dv.x + sy * dv.y;
  p.xyz += here;
  p.z += uLift;
}
/** Raised by its folds. Cloth turned over loses them, and passes above the folds of the cloth it is thrown across. */
vec3 raise(vec3 n, float high) { return uLain * (n * high * smoothstep(.1, .8, n.z) + vec3(0, 0, .11) * smoothstep(.35, -.45, n.z)); }
/** The point of the table this point of the cloth rests over, and how that changes across the cloth. */
void resting(vec2 at, out vec3 p, out vec2 du, out vec2 dv) {
  vec4 q; vec3 a, b;
  surface(uRest, mix(1. - at, at, step(0., uFlip)), q, a, b);
  p = vec3((q.xy - vec2(uShift, 0)) * uFlip, q.z); du = a.xy * uFlip * uFlip.x; dv = b.xy * uFlip * uFlip.y;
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
out vec2 vRest;
out vec2 vRu;
out vec2 vRv;
void main() {
  vec4 p; vec3 rest;
  cloth(aAt, p, vDu, vDv);
  resting(aAt, rest, vRu, vRv);
  vRest = rest.xy;
  float raised = lie(rest.xy).x;
  vP = p.xyz + raise(normalize(mix(normalize(cross(vDu, vDv)), vec3(0, 0, 1), uCalm)), raised); vOpen = p.w; vAt = aAt;
  // The words were printed on it as it lay: seen from above, they were straight. While it lies they stay so, sharp,
  // each dot of them on a dot of the screen, and only the light breathes.
  rest += breath(rest.xy) * uCalm + vec3(0, 0, raised);
  vec4 s = uView * vec4(rest, 1.);
  vPrint = s.xy / s.w * .5 + .5;
  gl_Position = uView * vec4(vP, 1.);
}`;

export const SHADOW_VERTEX = COMMON + CLOTH + /* glsl */ `
in vec2 aAt;
void main() { vec4 p; vec3 a, b; cloth(aAt, p, a, b);
  vec3 rest; vec2 ru, rv; resting(aAt, rest, ru, rv);
  gl_Position = uLamp * vec4(p.xyz + raise(normalize(cross(a, b)), lie(rest.xy).x), 1.); gl_Position.z += uBehind * 2.; }`;
export const SHADOW_FRAGMENT = `#version 300 es
precision mediump float;
void main() {}`;

/** The dark that gathers where the hem lies on the sheet beneath: a band round the whole edge, on the table, wider and fainter
    where the hem hangs higher. A point past the edge (`aAt` outside 0 to 1) is the far side of the band. */
export const CONTACT_VERTEX = COMMON + CLOTH + /* glsl */ `
in vec2 aAt;
out float vDark;
void main() {
  vec2 at = clamp(aAt, 0., 1.), past = aAt - at;
  vec4 p; vec3 a, b; cloth(at, p, a, b);
  vec2 away = normalize(a.xy) * past.x + normalize(b.xy) * past.y;
  float high = max(p.z, 0.);
  vDark = (past == vec2(0) ? 1. : 0.) * exp(-high * 9.);
  // It starts at the hem itself, however high that hangs, so no light shows between.
  gl_Position = uView * (past == vec2(0) ? vec4(p.xyz, 1.) : vec4(p.xy + vec2(.35, -.35) * high + away * (.02 + high * .4), 0., 1.));
}`;
export const CONTACT_FRAGMENT = `#version 300 es
precision mediump float;
in float vDark;
out vec4 colour;
void main() { colour = vec4(0, 0, 0, vDark * vDark * .62); }`;

export const SHEET_FRAGMENT = COMMON + /* glsl */ `
uniform vec3 uDye;         // the cloth's own colour, linear
uniform vec3 uInk;
uniform sampler2D uPrint;
uniform sampler2D uShade;  // depth from the lamp
uniform sampler2D uFloor;  // light left on the sheet beneath
uniform vec2 uUnder;       // how the sheet above is turned; 0 for the top one
uniform float uOver;       // that sheet's own uShift
uniform int uTaps;
uniform sampler2D uStudio;
uniform float uCalm;       // how still it lies
uniform vec4 uQuiet[5];    // where the words are: middle and half size, in print coordinates
uniform vec2 uSheen;       // how white its shine is, and how strong
uniform float uHush;       // how calm it must be there
uniform vec2 uBack;        // a thrown sheet: 1 if its reverse is to be seen, and how hard it is pulled
uniform vec2 uSize;        // cloth, in screen heights
uniform vec2 uPixels;
in vec3 vP;
in vec3 vDu;
in vec3 vDv;
in vec2 vAt;
in vec2 vPrint;
in float vOpen;
in vec2 vRest;
in vec2 vRu;
in vec2 vRv;
uniform sampler2D uLie;
uniform vec2 uField;
uniform float uLain;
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
  vec4 q = uLamp * vec4(p + n * .006, 1.); vec3 s = q.xyz * .5 + .5; s.z += uBehind;
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, deep = 0., found = 0.;
  mat2 r = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  for (int i = 0; i < 6; i++) { float k = (float(i) + .5) / 6., a = float(i) * 2.4; float d = texture(uShade, s.xy + r * vec2(cos(a), sin(a)) * sqrt(k) * .035).r; if (d < s.z - .003) { float gap = s.z - d; deep += gap > BEHIND * .7 ? max(0., gap - BEHIND) : gap; found++; } }
  if (found < 1.) return 1.;
  float wide = clamp(deep / found * .34, .0015, .07), lit = 0.;
  for (int i = 0; i < uTaps; i++) { float k = (float(i) + .5) / float(uTaps), a = float(i) * 2.4; lit += step(s.z - .003 - wide * .02, texture(uShade, s.xy + r * vec2(cos(a), sin(a)) * sqrt(k) * wide).r); }
  return lit / float(uTaps);
}
/** The folds of cloth hauled away by one corner, seen from behind: they run out from the hand and widen as they go. Height, and
    how open to the light. q is on the cloth, from that corner. */
vec2 hauled(vec2 q) {
  float r = length(q), a = atan(q.y, q.x) + .035 * sin(r * 2.3 + 1.) + .012 * sin(r * 6.1);
  vec2 sum = vec2(0, 1);
  for (int k = 0; k < 2; k++) {
    float many = k == 0 ? 5. : 12., x = a * many + float(k) * 3.7;
    x += .42 * sin(x * 1.7 + 1.3) + .2 * sin(x * .73 + 4.);
    float id = floor(x), f = x - id, own = fract(sin(id * 91.7 + float(k) * 17.3) * 4375.85);
    // Each lasts its own length, rises slowly on the side to the light and rolls over on the other.
    float last = (k == 0 ? 1. : .42) * (1. - smoothstep(1.7 + own * 1.5, 2.7 + own * 1.5, r)) * smoothstep(.25, .8, r) * (.45 + .75 * own);
    const float TOP = .68;
    float up = f < TOP ? pow(f / TOP, 1.7) : 1. - smoothstep(0., 1., (f - TOP) / (1. - TOP));
    sum.x += up * last * r / many * .27;
    sum.y *= 1. - last * (k == 0 ? .5 : .22) * (smoothstep(TOP + .02, .96, f) + (1. - smoothstep(0., .34, f)) * (1. - step(TOP, f)));
  }
  return sum;
}
vec3 tone(vec3 c) { c *= 1.02; return clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.); }

void main() {
  vec4 fold = textureLod(uLie, vRest / uField * .5 + .5, 0.);
  vec3 flat_ = normalize(cross(vDu, vDv)); float kept = uLain * smoothstep(.1, .8, flat_.z);
  vec3 du = vDu + flat_ * dot(fold.yz, vRu) * kept, dv = vDv + flat_ * dot(fold.yz, vRv) * kept;
  vec3 n = normalize(cross(du, dv)), v = normalize(uEye - vP), t = normalize(du);
  bool front = dot(n, v) > 0.;
  float hollow = 1.;
  if (!front) {
    if (uBack.y > 0.) {
      vec2 q = (vAt - vec2(1, 0)) * vec2(-1, 1) * uSize, e = vec2(.004, 0), h = hauled(q);
      vec2 up = vec2(hauled(q + e.xy).x - h.x, hauled(q + e.yx).x - h.x) / e.x * uBack.y;
      // It stands toward the eye, which is behind the cloth.
      n = normalize(cross(normalize(du) + n * up.x, normalize(dv) - n * up.y));
      hollow = mix(1., h.y, uBack.y);
    }
    n = -n;
  }

  // A rolled hem: the last few millimetres are turned under into a thin cord, which takes the light as a rod does,
  // and presses a groove into the cloth behind it.
  vec2 edge = min(vAt, 1. - vAt) * uSize; float hem = min(edge.x, edge.y);
  vec3 out_ = edge.x < edge.y ? normalize(vDu) * sign(vAt.x - .5) : normalize(vDv) * sign(vAt.y - .5);
  float across = hem / .0062, cord = 1. - smoothstep(.92, 1.08, across), bent = mix(1.35, -.95, clamp(across, 0., 1.));
  float groove = smoothstep(.75, 1.05, across) * (1. - smoothstep(1.05, 2.6, across));
  n = normalize(mix(n, n * cos(bent) + out_ * sin(bent), cord) - out_ * groove * .3 * (1. - cord));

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

  // The weave: threads run across the sheet, never quite even.
  vec2 cm = vAt * uSize * 900.;
  float slub = noise(vec2(cm.x * .02, cm.y * .9)) - .5, fine = noise(vec2(cm.x * .16, cm.y * 1.7) + 40.) - .5;
  t = normalize(t - n * dot(n, t));
  vec3 b = cross(n, t);
  n = normalize(n + b * (slub * .014 + fine * .036) + t * fine * .01);
  t = normalize(t - n * dot(n, t)); b = cross(n, t);

  float open = mix(vOpen, 1., quiet) * mix(1., fold.w, kept) * hollow, sun = mix(lamp(vP, n), 1., uUnder.x != 0. ? 0. : quiet * .85);
  if (uUnder.x != 0.) { vec2 f = (vP.xy * uUnder + vec2(uOver, 0) - vec2(-1.4, -.8)) / vec2(2.8, 1.6); open *= texture(uFloor, f).r; }

  // The dye sits in the thread: light comes out of it coloured, and again more so where cloth faces cloth.
  float wrap = max(0., (dot(n, KEY) + .35) / 1.35);
  vec3 dye = front ? uDye : mix(uDye, vec3(dot(uDye, vec3(.3, .55, .15))), .18) * 1.15;
  // The reverse of satin is the same dye without the float of threads over it: deeper, and duller.
  if (!front) dye = mix(dye, mix(pow(uDye, vec3(1.32)), vec3(dot(uDye, vec3(.3, .55, .15))), .2) * .8, uBack.x);
  vec3 deep = pow(vec3(open), 1. - dye * .75 + .35);
  vec3 body = dye * (wrap * wrap * .95 * mix(.12, 1., sun) + (.25 + .57 * uDye.g * uDye.g) * deep * (.7 + .3 * n.y)) ;
  vec3 warp = threads(n, t, v, front ? .42 : 1., 3), weft = threads(n, b, v, .9, 2);
  float graze = pow(1. - max(dot(n, v), 0.), 4.);
  vec3 tint = mix(dye / max(max(dye.r, dye.g), dye.b), vec3(1), uSheen.x);
  float gloss = ((front ? .27 : .12) + .4 * graze) * uSheen.y;
  vec3 shine = (warp * tint * gloss + weft * dye * (front ? .55 : .7)) * deep * mix(.14, 1., sun) * (1. - .7 * quiet) * (front ? 1. : 1. - .42 * uBack.x);
  // Each thread shines a little on its own, so a highlight frays along them at its edge.
  shine *= 1. + (fine * .34 + slub * .14) * (1. - quiet);
  vec3 c = body + shine;
  c *= 1. - groove * .3;
  c *= 1. + fine * .05;

  // The words: ink in the same threads, so it takes the light, but never gives up its colour.
  float ink = texture(uPrint, vec2(vPrint.x, 1. - vPrint.y), -.15).r * float(front);
  float light = mix(smoothstep(.0, 1., deep.g * mix(.45, 1., sun) * (wrap + .25)), 1., near);
  c = tone(c);
  // However the light falls, cloth behind words stays far enough from their ink to read: 4.5 to 1, and a little over.
  float bright = dot(c, vec3(.2126, .7152, .0722)), words = dot(uInk, vec3(.2126, .7152, .0722));
  if (words > .4) {
    float most = (words + .05) / 5.5 - .05, knee = most * .45;
    float held = bright < knee ? bright : knee + (most - knee) * (1. - exp(-(bright - knee) / (most - knee)));
    float share = held / max(bright, 1e-4);
    // Held back, a highlight sinks into the dye instead of going grey.
    vec3 rich = uDye / dot(uDye, vec3(.2126, .7152, .0722)) * held;
    c = mix(c, mix(rich, c * share, share), near);
  } else c = mix(c, max(c, uDye * .55), near);
  c = pow(c, vec3(1. / 2.2));
  c = mix(c, pow(uInk, vec3(1. / 2.2)) * mix(mix(pow(dye, vec3(.2)), vec3(1), .35), vec3(1), light) + pow(shine, vec3(.8)) * .12 * (1. - near), ink);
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


/** The folds of one sheet at rest, as heights. */
export const LIE_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vAt;
uniform vec2 uField;
uniform vec4 uFold[54];    // three for each: see lie.ts
uniform int uFolds;
out vec4 height;
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f);
  vec4 h = fract(sin(vec4(0, 1, 57, 58) + dot(i, vec2(1, 57))) * 43758.5453);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
float ease(float t) { t = clamp(t, 0., 1.); return t * t * t * (t * (t * 6. - 15.) + 10.); }
void main() {
  vec2 p = (vAt * 2. - 1.) * uField;
  float z = 0.;
  for (int i = 0; i < uFolds; i++) {
    vec4 a = uFold[i * 3], b = uFold[i * 3 + 1], c = uFold[i * 3 + 2];
    vec2 q = p - a.xy, d = vec2(cos(a.z), sin(a.z));
    float u = dot(q, d), v = d.x * q.y - d.y * q.x;
    v -= a.w * u * u + .02 * sin(u * 3.1 + c.z) + .006 * sin(u * 9. + c.z * 2.);
    v /= sqrt(1. + 4. * a.w * a.w * u * u);
    float sink = 1. - ease((u - c.x) / (c.y - c.x)), wide = (b.x + b.y * max(u, 0.)) * mix(2.2, 1., sink);
    // The side to the light rises slowly; the other drops.
    float side = -v * c.w / wide, t = side < 0. ? 1. + side / 1.5 : 1. - side / mix(1.2, b.w, sink);
    // Along the gentle side run the fine creases of cloth that has been pulled.
    float fine = noise(vec2(side * 3.2 + c.z * 9., u * 1.1 + c.z)) + .5 * noise(vec2(side * 8. + c.z * 5., u * 1.7));
    // Up toward the light more and more steeply, then over in a tight roll: that is where satin catches it.
    t = clamp(t, 0., 1.);
    float rise = side < 0. ? pow(t, 1.8) * (1. + .257 * (1. - pow(t, 7.))) : ease(t);
    float h = b.z * sink * rise * (1. + .13 * (fine - .75));
    // Where two folds meet, the higher lies over the lower, and a crease is left between.
    float k = .0025, e = clamp(.5 + .5 * (h - z) / k, 0., 1.);
    z = mix(z, h, e) + k * e * (1. - e);
  }
  vec2 out_ = abs(vAt * 2. - 1.);
  z *= 1. - ease((max(out_.x, out_.y) - .76) / .24); // past the screen it runs out flat
  // In two parts: one half-size number is too coarse, and its steps would show in the shine.
  float most = floor(z * 512.) / 512.;
  height = vec4(most, z - most, 0, 1);
}`;

/** Its slopes, and how much light each hollow gets. */
export const SLOPE_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vAt;
uniform sampler2D uPicture;
uniform vec2 uField;
uniform vec4 uQuiet[5];
uniform vec2 uHalf;        // the screen, each way from its middle
uniform float uHush;
out vec4 colour;
float at(vec2 p) { vec2 h = texture(uPicture, p).rg; return h.x + h.y; }
void main() {
  // Under the words the light lies calmer, line by line, so that no edge shows where it does.
  vec2 p = (vAt * 2. - 1.) * uField;
  float loud = 1.;
  for (int i = 0; i < 5; i++) {
    if (uQuiet[i].z <= 0.) continue;
    vec2 q = max(abs(p - (uQuiet[i].xy * 2. - 1.) * uHalf) - uQuiet[i].zw * 2. * uHalf, 0.);
    loud *= 1. - (1. - smoothstep(-.02, .32, length(q))) * smoothstep(.015, .06, uQuiet[i].w);
  }
  loud = mix(1., loud, uHush);
  vec2 one = 1. / vec2(textureSize(uPicture, 0)), each = 2. * uField * one;
  float z = at(vAt);
  vec2 slope = vec2(at(vAt + vec2(one.x, 0)) - at(vAt - vec2(one.x, 0)),
                    at(vAt + vec2(0, one.y)) - at(vAt - vec2(0, one.y))) / (2. * each);
  float shut = 0., all = 0.;
  for (int i = 0; i < 40; i++) {
    float r = .004 + .09 * pow((float(i) + .5) / 40., 1.5), a = float(i) * 2.39996;
    vec2 o = vec2(cos(a), sin(a)) * r;
    float up = (at(vAt + o / uField * .5) - z - dot(slope, o) * .5) / r;
    shut += clamp(up, 0., 1.2); all++;
  }
  colour = vec4(z, slope * loud, mix(1., exp(-shut / all * 2.4), loud));
}`;
