/*
 * What About's flight has that demo 3's does not, drawn with demo 3's camera,
 * air and cloud. Where one of demo 3's own shaders has to know more, the
 * difference is written here as an edit to it, so that demo 3's own never
 * change; `edit` stops at once if what it looks for is not there.
 */
import { SHARED } from '../demo3/shaders/atmosphere';
import { CLOUD_TOP } from '../demo3/shaders/clouds';

export function edit(source: string, changes: readonly (readonly [from: string, to: string])[]): string {
  return changes.reduce((text, [from, to]) => {
    if (!text.includes(from)) throw new Error(`about: demo 3's shader no longer has: ${from}`);
    return text.split(from).join(to);
  }, source);
}

/**
 * Demo 3's air is seen from one height. Here we leave it: `uDip` is how far
 * the horizon has sunk below where demo 3 has it, and everything that is
 * painted by its height over the horizon goes down with it.
 */
const SINKING: readonly (readonly [string, string])[] = [
  ['uniform float uExposure, uTime;', 'uniform float uExposure, uTime, uDip;'],
  ['float e = asin(clamp(d.y, -1.0, 1.0)) / 1.5707963;', 'float e = min((asin(clamp(d.y, -1.0, 1.0)) + uDip) / 1.5707963, 1.0);'],
  ['vec3(d.x, max(d.y, 0.012), d.z)', 'vec3(d.x, max(d.y, sin(0.012 - uDip)), d.z)'],
];
/** The cloud's top, lower and thinner over the campus: it lies on the plaza and goes round the halls. */
const LOW: readonly (readonly [string, string])[] = [
  ['uniform vec3 uClearing;', 'uniform vec3 uCampus; // x, z, half width\nuniform vec3 uClearing;'],
  ['  if (uWalls > 0.0) {', `  if (uCampus.z > 0.0) {
    vec2 q = abs(xz - uCampus.xy) - vec2(uCampus.z, uCampus.z * 1.25);
    float in_ = 1.0 - smoothstep(0.0, 2.6, max(q.x, q.y));
    y = mix(y, 0.36 + h.x * 0.42 + (0.10 + 0.5 * h.x) * smoothstep(0.9, 2.3, abs(xz.x - uCampus.x)), in_);
  }
  if (uWalls > 0.0) {`],
];
/** One of demo 3's shaders, or a piece of one, for this flight. */
export const ours = (source: string) => {
  const sunk = source.includes('vec3 skyAt(vec3 d)') ? edit(source, SINKING) : source;
  return sunk.includes('float top(vec2 xz') ? edit(sunk, LOW) : sunk;
};

/**
 * The air from any height, up to where there is none: demo 3's, with the ray
 * cut to the part of it that is in the atmosphere, and its steps gathered
 * round where it comes nearest the ground. a: how much of what is behind shows through.
 */
export const AIR = /* glsl */ `
in vec2 v;
uniform float uSunHeight, uHaze, uDip, uAltitude;
out vec4 o;
const float GROUND = 6360.0, TOP = 6460.0;
const vec3 RAYLEIGH = vec3(0.0058, 0.0135, 0.0331);
const int STEPS = 32;

vec3 extinction(float h) {
  return RAYLEIGH * exp(-h / 8.0) + 0.0044 * uHaze * exp(-h / 1.6) + vec3(0.00065, 0.00188, 0.000085) * max(0.0, 1.0 - abs(h - 25.0) / 15.0);
}
vec3 through(vec3 p, vec3 d) {
  float b = dot(p, d), nearest = sqrt(max(0.0, dot(p, p) - b * b));
  float lit = b < 0.0 ? smoothstep(GROUND - 14.0, GROUND + 6.0, nearest) : 1.0;
  float len = -b + sqrt(max(0.0, b * b - dot(p, p) + TOP * TOP));
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 10; i++) {
    float x = (float(i) + 0.5) / 10.0;
    sum += extinction(max(length(p + d * len * x * x) - GROUND, 0.0)) * len * 2.0 * x / 10.0;
  }
  return exp(-sum) * lit;
}
void main() {
  float bearing = v.x * 3.14159265, e = v.y * 2.0 - 1.0;
  e = clamp(sign(e) * e * e * 1.5707963 - uDip, -1.5707963, 1.5707963);
  vec3 d = vec3(sin(bearing) * cos(e), sin(e), cos(bearing) * cos(e));
  vec3 sun = vec3(0.0, sin(uSunHeight), cos(uSunHeight));
  vec3 p = vec3(0.0, GROUND + uAltitude, 0.0);
  // (R + a)^2 - R^2, worked out without taking one great number from another.
  float b = dot(p, d), over = uAltitude * (2.0 * GROUND + uAltitude), roof = b * b - over + (TOP - GROUND) * (TOP + GROUND), floor_ = b * b - over;
  if (roof <= 0.0 || (b > 0.0 && uAltitude > TOP - GROUND)) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float near = max(0.0, -b - sqrt(roof)), far = -b + sqrt(roof);
  bool ground = b < 0.0 && floor_ > 0.0;
  if (ground) far = -b - sqrt(floor_);
  float mu = dot(d, sun), g = 0.76;
  float rayleigh = 0.0597 * (1.0 + mu * mu);
  float mie = 0.1194 * (1.0 - g * g) * (1.0 + mu * mu) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  vec3 left = vec3(1.0), light = vec3(0.0);
  // Half the steps before the nearest point and half after it, or all after it where it is behind us.
  float mid = clamp(-b, near, far), before = near < mid - 0.01 ? (mid < far - 0.01 ? 0.5 : 1.0) : 0.0;
  for (int i = 0; i < STEPS; i++) {
    float x = (float(i) + 0.5) / float(STEPS), dt, t;
    if (x < before) { float k = 1.0 - x / before; t = mix(mid, near, k * k); dt = (mid - near) * 2.0 * k / (before * float(STEPS)); }
    else { float k = (x - before) / (1.0 - before); t = mix(mid, far, k * k); dt = (far - mid) * 2.0 * k / ((1.0 - before) * float(STEPS)); }
    vec3 q = p + d * t;
    float height = max(length(q) - GROUND, 0.0);
    vec3 ext = extinction(height), step1 = exp(-ext * dt), sunlight = through(q, sun);
    vec3 air = RAYLEIGH * exp(-height / 8.0);
    float dust = 0.004 * uHaze * exp(-height / 1.6);
    vec3 again = sunlight * 0.5 + 0.5 * through(vec3(0.0, GROUND + height + 6.0, 0.0), normalize(sun + vec3(0.0, 0.12, 0.0)));
    vec3 scattered = sunlight * (air * rayleigh + dust * mie) + (air + dust) * again * 0.055;
    light += left * scattered * (1.0 - step1) / max(ext, 1e-6);
    left *= step1;
  }
  o = vec4(light, dot(left, vec3(0.35, 0.45, 0.2)));
}`;

/** What is seen where the air has thinned out: the stars, and the Earth under its cloud, going into night. */
const HEAVENS = /* glsl */ `
uniform float uAltitude, uHigh, uCloudy, uRolled;
uniform vec3 uSunward; // sunlight as it is before it comes through any air
uniform highp sampler3D uVolume;
vec4 airAt(vec3 d) {
  float bearing = acos(clamp(dot(normalize(d.xz + 1e-6), normalize(uSun.xz)), -1.0, 1.0)) / 3.14159265;
  float e = min((asin(clamp(d.y, -1.0, 1.0)) + uDip) / 1.5707963, 1.0);
  return textureLod(uSky, vec2(bearing, sign(e) * sqrt(abs(e)) * 0.5 + 0.5), 0.0);
}
vec3 random3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
vec3 stars(vec3 d) {
  vec3 sum = vec3(0.0);
  float px = length(fwidth(d));
  for (int k = 0; k < 2; k++) {
    float many = k == 0 ? 55.0 : 120.0;
    vec3 q = d * many, cell = floor(q), r = random3(cell + float(k) * 71.0);
    if (r.x < 0.90) continue;
    float off = length(q - cell - 0.25 - 0.5 * random3(cell + 13.0)), size = max(px * many * 0.75, 0.03);
    sum += mix(vec3(1.0, 0.86, 0.72), vec3(0.78, 0.88, 1.0), r.y) * exp(-off * off / (size * size)) * (0.05 + pow(r.z, 7.0) * 1.1);
  }
  return sum;
}
float weather(vec3 p, float lod) {
  vec3 bend = textureLod(uVolume, p * 0.55, 1.0).gbr - 0.5;
  p += bend * 0.42;
  float big = textureLod(uVolume, p * 0.7 + 0.13, 0.0).b, mid = textureLod(uVolume, p * 2.6, max(lod - 2.0, 0.0)).r, fine = textureLod(uVolume, p * 9.0, lod).g;
  return smoothstep(0.46, 0.86, big * 0.75 + mid * 0.34 + (fine - 0.5) * 0.30);
}
/* The Earth where this ray meets it. */
vec3 earth(vec3 d, float t) {
  const float R = 6360.0;
  vec3 up = (vec3(0.0, R + uAltitude, 0.0) + d * t) / R;
  float c = cos(uRolled), s = sin(uRolled);
  vec3 p = vec3(up.x, up.y * c - up.z * s, up.y * s + up.z * c) * 5.0, toward = vec3(uSun.x, uSun.y * c - uSun.z * s, uSun.y * s + uSun.z * c);
  float lod = clamp(log2(max(length(dFdx(p)), length(dFdy(p))) * 9.0 * 128.0) - 0.7, 0.0, 6.0);
  float sun = dot(up, uSun), cover = weather(p, lod), behind = weather(p + toward * 0.05, lod);
  // Light that comes in low has come through a great deal of air.
  float air = 1.0 / (max(sun, 0.0) + 0.055);
  vec3 lit = uSunward * exp(-vec3(0.045, 0.115, 0.27) * air) * smoothstep(-0.05, 0.10, sun);
  float relief = clamp(1.0 + (cover - behind) * 1.7, 0.25, 1.9);
  vec3 cloud = lit * (0.10 + 0.9 * max(sun, 0.0)) * relief * 0.62, sea = lit * vec3(0.010, 0.026, 0.055) * (0.2 + max(sun, 0.0));
  vec3 half_ = normalize(uSun - d);
  sea += lit * pow(max(dot(up, half_), 0.0), 260.0) * 0.45;
  float dusk = 1.0 - smoothstep(-0.10, 0.06, sun);
  // Behind the sun's edge, a little blue on the cloud.
  vec3 night = vec3(0.010, 0.016, 0.034) * (0.25 + cover * 1.3 * relief);
  return mix(sea, cloud, cover) + night * dusk;
}
/* Everything behind whatever stands. "open": how much of the sun gets past the air and the Earth. */
vec3 heavens(vec3 d, out float open) {
  vec4 air = airAt(d);
  const float R = 6360.0;
  float b = (R + uAltitude) * d.y, h = b * b - uAltitude * (2.0 * R + uAltitude);
  vec3 c = skyAt(d);
  open = air.a;
  // The edge of the Earth takes up a pixel, no more and no less.
  float edge = smoothstep(-1.0, 1.0, h / max(fwidth(h), 1e-3));
  if (b < 0.0 && edge > 0.0) {
    c += earth(d, -b - sqrt(max(h, 0.0))) * air.a * edge;
    open *= 1.0 - edge;
  } else edge = 0.0;
  c += vec3(0.0035, 0.0055, 0.0135) * (1.0 - edge);
  c += stars(d) * pow(air.a, 3.0) * (1.0 - edge) * smoothstep(0.35, 0.0, dot(c, vec3(0.333)));
  return c;
}`;

/** Demo 3's picture, with the sky of this flight. */
export const picture = (source: string) => edit(ours(source), [
  ['float dither(vec2 p)', `${HEAVENS}\nfloat dither(vec2 p)`],
  ['vec4 cloud = sharp(uCloud, v), front = sharp(uFront, v);', 'vec4 cloud = sharp(uCloud, v), front = sharp(uFront, v);\n  cloud = mix(vec4(0.0, 0.0, 0.0, 1.0), cloud, uCloudy);\n  front = mix(vec4(0.0, 0.0, 0.0, 1.0), front, uCloudy);'],
  ['vec3 sky = skyAt(vec3(dir.x, max(dir.y, -0.02), dir.z));', 'vec3 sky = skyAt(vec3(dir.x, max(dir.y, sin(-0.02 - uDip)), dir.z));\n  float open_ = 1.0;\n  if (uHigh > 0.0) sky = mix(sky, heavens(dir, open_), uHigh);'],
  // Its glare is mostly air: up here there is little but the disc.
  ['vec3 glow = uSunlight * exp(-off * 6.0) * 0.012;', 'vec3 glow = uSunlight * exp(-off * 6.0) * 0.012;\n  sun = mix(sun, uSunlight * (smoothstep(0.0105, 0.004, off) * 2.0 + 0.00004 / (off * off + 0.0003) * exp(-off * 9.0)), uHigh);\n  glow *= 1.0 - uHigh * 0.97;'],
  ['  sun *= clear_;', '  sun *= clear_ * mix(1.0, open_, uHigh);'],
]);

/** Shared by whatever is built: areas of stripes and bands, exact, so far-off detail evens out instead of shimmering. */
const DETAIL = /* glsl */ `
float stripes(float x, float period, float part) {
  float w = max(fwidth(x), 1e-4) / period, a = x / period - w * 0.5, b = a + w;
  return clamp((floor(b) * part + min(fract(b), part) - floor(a) * part - min(fract(a), part)) / w, 0.0, 1.0);
}
float band(float x, float from, float to) {
  float w = max(fwidth(x), 1e-4);
  return clamp((min(x + w * 0.5, to) - max(x - w * 0.5, from)) / w, 0.0, 1.0);
}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}`;

/** The campus: buff limestone, granite, brick and copper, in New York's own light. */
export const CAMPUS = /* glsl */ `
precision highp sampler2DShadow;
${ours(SHARED)}
${ours(CLOUD_TOP)}
uniform sampler2DShadow uShadow;
uniform vec3 uCitySun;
in vec3 vAt, vNormal, vShadow;
in vec2 vAlong;
flat in vec2 vMade;
out vec4 o;
${DETAIL}
/* A row of windows between two heights: x the glass, y the stone round it. */
vec2 row(float u, float y, float bay, float wide, float from, float to) {
  float c = u - (floor(u / bay) + 0.5) * bay;
  float glass = stripes(u + bay * 0.5 - (bay - wide) * 0.5 + bay * 0.5, bay, wide / bay) * band(y, from, to);
  float round_ = stripes(u + bay * 0.5 - (bay - wide - 0.7) * 0.5 + bay * 0.5, bay, (wide + 0.7) / bay) * band(y, from - 0.35, to + 0.6);
  return vec2(glass, max(round_ - glass, 0.0));
}
void main() {
  // A card of leaves: cut into single ones as soon as they could be told apart.
  if (vMade.x == 6.0 && fwidth(vAlong.x) < 0.5) {
    vec2 q = vAlong * 2.6, cell = floor(q), f = fract(q) - 0.5;
    if (length(f + (vec2(hash(cell + vMade.y), hash(cell + 9.0 + vMade.y)) - 0.5) * 0.4) > 0.46) discard;
  }
  vec3 dir = normalize(vAt - uEye), n = normalize(vNormal);
  if (dot(n, dir) > 0.0) n = -n;
  int made = int(vMade.x + 0.5);
  float u = vAlong.x, y = vAlong.y, shade = fract(vMade.y), shut = 1.0 - floor(vMade.y) * 0.1;
  const vec3 LIME = vec3(0.47, 0.42, 0.355);
  vec3 base = LIME;
  float shine = 0.0, warm = 0.0, soft = 0.0;
  // Courses of cut stone, each block a little its own colour, while they can be told apart.
  float apart = 1.0 - smoothstep(0.15, 0.6, fwidth(y) / 0.62), course = floor(y / 0.62);
  float block = hash(vec2(course, floor(u / 1.5 + 0.5 * mod(course, 2.0)))), joint = 1.0 - stripes(y, 0.62, 0.93) * stripes(u + 0.75 * mod(course, 2.0), 1.5, 0.975);
  float wear = 0.93 + 0.07 * sin(vAt.x * 9.0 + vAt.y * 4.0) * sin(vAt.y * 17.0 + vAt.z * 7.0);
  if (made == 0) base *= wear * (1.0 + (block - 0.5) * 0.12 * apart) * (1.0 - 0.22 * joint * apart);
  else if (made == 1) { // the halls: rusticated stone, then brick with stone round every window
    vec3 brick = mix(vec3(0.150, 0.083, 0.069), vec3(0.195, 0.112, 0.092), shade) * (0.92 + 0.16 * mix(0.5, hash(floor(vec2(u, y) * vec2(2.0, 5.0))), apart)) * wear;
    vec2 w = row(u, y, 3.7, 1.5, 1.2, 4.6);
    float foot = band(y, -9.0, 6.3);
    w += row(u, y, 3.7, 1.5, 7.9, 11.4) + row(u, y, 3.7, 1.4, 13.1, 15.4) + row(u, y, 3.7, 1.3, 16.6, 18.3);
    w += row(u, y, 3.7, 1.2, 20.3, 21.7) + row(u, y, 3.7, 1.5, 25.0, 27.4) + row(u, y, 3.7, 1.5, 29.2, 31.4) + row(u, y, 3.7, 1.5, 33.2, 35.4) + row(u, y, 3.7, 1.5, 37.2, 39.4);
    base = mix(brick, LIME * 0.94, clamp(foot + w.y, 0.0, 1.0));
    base *= 1.0 - 0.35 * foot * (1.0 - stripes(y, 0.9, 0.92)) * (1.0 - w.x);
    float each = hash(floor(vec2(u / 3.7, y / 4.2)) + floor(shade * 97.0));
    base = mix(base, mix(vec3(0.03, 0.04, 0.05), vec3(0.20, 0.18, 0.16), each * each * each), w.x);
    // Each sash is two panes over two.
    float c = abs(fract(u / 3.7) - 0.5) * 3.7;
    base = mix(base, LIME * 0.9, w.x * (1.0 - smoothstep(0.02, 0.09, fwidth(u))) * max(band(c, -0.05, 0.05), 1.0 - stripes(y, 0.95, 0.92)));
    shine = w.x;
    warm = w.x * step(0.86, each);
  } else if (made == 2) base = mix(vec3(0.135, 0.185, 0.165), vec3(0.185, 0.235, 0.205), shade) * wear * (1.0 - 0.22 * (1.0 - stripes(u, 0.75, 0.88)));
  else if (made == 3) base = vec3(0.42, 0.385, 0.335) * wear * (0.92 + 0.2 * shade);
  else if (made == 4) base = LIME * 1.03 * wear * (1.0 - 0.34 * (1.0 - stripes(u, 1.0 / 20.0, 0.66)));
  else if (made == 5) { base = vec3(0.03, 0.036, 0.045); shine = 1.0; warm = step(0.62, shade) * 0.8; }
  else if (made == 6) { base = mix(vec3(0.050, 0.078, 0.028), vec3(0.135, 0.128, 0.045), shade * shade); soft = 1.0; }
  else if (made == 7) base = shade > 0.8 ? vec3(0.10, 0.075, 0.055) : vec3(0.10, 0.125, 0.10);
  else if (made == 8) base = mix(vec3(0.20, 0.120, 0.098), vec3(0.42, 0.385, 0.33), 1.0 - stripes(u + 0.5, 5.6, 0.84) * stripes(y + 0.5, 5.6, 0.84)) * wear;
  else if (made == 9) base = vec3(0.12, 0.17, 0.055) * (0.85 + 0.3 * hash(floor(vec2(u, y) * 1.4)));
  else if (made == 10) base = vec3(0.36, 0.305, 0.24) * wear;
  else if (made == 11) base = shade < 0.16 ? vec3(0.05, 0.06, 0.09) : shade < 0.4 ? vec3(0.62, 0.60, 0.56) : shade < 0.58 ? vec3(0.13, 0.20, 0.34) : shade < 0.72 ? vec3(0.34, 0.45, 0.56) : shade < 0.86 ? vec3(0.42, 0.20, 0.14) : vec3(0.48, 0.38, 0.24);
  else base = mix(vec3(0.150, 0.083, 0.069), vec3(0.235, 0.145, 0.115), shade) * wear;

  float facing = max(dot(n, uCitySun), 0.0), lit = 0.0;
  if (soft > 0.5) facing = 0.35 + 0.45 * abs(dot(n, uCitySun)); // light comes through a leaf
  if (facing > 0.0) {
    vec3 s = vShadow - vec3(0.0, 0.0, 0.0008 + 0.0014 * (1.0 - facing));
    for (int i = 0; i < 4; i++) lit += texture(uShadow, s + vec3(vec2(i & 1, i >> 1) - 0.5, 0.0) * 0.0006);
    lit *= 0.25 * facing;
  }
  float over = vAt.y - top(vAt.xz, 2.0), below = exp(-max(over, 0.0) * 3.0);
  vec3 light = uSunlight * 0.43 * lit + uShade * vec3(0.92, 1.0, 1.1) * shut * (0.80 + 0.36 * n.y) + uSunlight * 0.026 * below * shut;
  vec3 c = base * light;
  vec3 r = reflect(dir, n);
  float fresnel = 0.07 + 0.93 * pow(1.0 - abs(dot(dir, n)), 5.0);
  c += (r.y > -0.02 ? skyAt(normalize(vec3(r.x, r.y + 0.05, r.z))) : uSunlight * 0.05 + uShade) * shine * (fresnel + 0.06) * shut;
  c += vec3(1.0, 0.56, 0.22) * warm * 0.42;

  float far = distance(vAt, uEye);
  // The cloud is thin at its edge: it climbs each wall before it lets go of it.
  float mist = 1.0 - exp(-exp(-over * 9.0) * 0.5);
  c = mix(c, uSunlight * 0.075 + uShade * 0.9, clamp(mist, 0.0, 1.0));
  o = vec4(mix(c, hazeAt(dir) * vec3(0.84, 0.94, 1.14), 1.0 - exp(-pow(far / 23.0, 1.7))), 1.0);
}`;

/** The ring's own way onto the screen: demo 3's, and it comes down to where it stays (`uLift`). */
export const RING_VERTEX = (source: string) => edit(source, [
  ['uniform vec3 uEye, uCityMove;', 'uniform vec3 uEye, uCityMove;\nuniform float uLift;'],
  ['vAt = aAt + vec3(uCity.x, 0.0, uCity.y);', 'vAt = aAt + vec3(uCity.x, uLift, uCity.y);'],
]);

/** The ring: hard sunlight, the Earth's own blue light from underneath, and windows with people behind them. */
export const RING = /* glsl */ `
precision highp sampler2DShadow;
${ours(SHARED)}
uniform sampler2DShadow uShadow;
uniform vec3 uCitySun;
in vec3 vAt, vNormal, vShadow;
in vec2 vAlong;
flat in vec2 vMade;
out vec4 o;
${DETAIL}
void main() {
  vec3 ray = vAt - uEye, dir = normalize(ray), n = normalize(vNormal);
  float far = length(ray);
  // What has gone over the horizon the Earth hides; the lines down to the ground, and what runs on them, stand before it.
  float sunk = asin(clamp(dir.y, -1.0, 1.0)) + uDip + 0.026, seen = far > 26.0 && vMade.x != 7.0 && !(vMade.x == 9.0 && vMade.y > 0.5) ? smoothstep(0.0, max(fwidth(sunk), 1e-5), sunk) : 1.0;
  if (seen <= 0.0) discard;
  if (dot(n, dir) > 0.0) n = -n;
  int made = int(vMade.x + 0.5);
  float shade = fract(vMade.y), u = vAlong.x * 85.0, y = vAlong.y * 85.0, side = 1.0 - step(0.75, abs(vNormal.y));
  vec3 base = mix(vec3(0.50, 0.51, 0.52), vec3(0.70, 0.69, 0.67), shade), glow = vec3(0.0);
  float shine = 0.06;
  if (made == 0) base *= 0.88 + 0.12 * stripes(y, 14.0, 0.9) * stripes(u, 11.0, 0.9);
  else if (made == 1 || made == 2) {
    vec2 bay = made == 1 ? vec2(mix(2.6, 5.2, shade), 3.9) : vec2(2.4, 4.4), open = made == 1 ? (shade < 0.4 ? vec2(0.94, 0.46) : vec2(0.62, 0.6)) : vec2(0.92, 0.84);
    vec2 size = vec2(fwidth(u), fwidth(y)) / bay, cell = floor(vec2(u, y) / bay) + floor(shade * 997.0);
    float apart = 1.0 - smoothstep(0.35, 1.0, max(size.x, size.y)), window = stripes(u, bay.x, open.x) * stripes(y, bay.y, open.y) * side;
    float band_ = 1.0 - stripes(y + 11.0, 52.0, 0.95), each = mix(0.5, hash(cell), apart), storey = hash(vec2(cell.y, shade * 313.0));
    base = made == 1 ? mix(vec3(0.46, 0.47, 0.49), vec3(0.27, 0.30, 0.35), shade * shade) : vec3(0.16, 0.20, 0.25);
    base = mix(base, vec3(0.035, 0.045, 0.06), window);
    base = mix(base, vec3(0.05), band_ * side);
    shine = mix(0.05, 1.0, window);
    // From far off the single windows run together, and what is left is which floors are up.
    float on = mix(0.03 + 0.34 * step(0.74, hash(floor(cell / vec2(4.0, 5.0)) + 5.0)), step(0.70 - 0.25 * step(0.7, storey), hash(cell + 19.0)), apart);
    glow = mix(vec3(1.0, 0.62, 0.30), vec3(1.0, 0.84, 0.66), each) * window * on * (0.35 + 0.65 * each) * 0.9;
  } else if (made == 3) base = vec3(0.34, 0.35, 0.37);
  else if (made == 4) base = mix(vec3(0.20, 0.21, 0.23), vec3(0.34, 0.345, 0.35), shade) * (0.85 + 0.15 * stripes(u, 9.0, 0.94) * stripes(y, 9.0, 0.94));
  else if (made == 5) base = mix(vec3(0.045, 0.095, 0.035), vec3(0.11, 0.16, 0.055), shade);
  else if (made == 6) { base = mix(vec3(0.035, 0.05, 0.12), vec3(0.06, 0.075, 0.16), shade) + 0.10 * (1.0 - stripes(u, 7.0, 0.92) * stripes(y, 7.0, 0.92)); shine = 0.7; }
  else if (made == 7) { base = vec3(0.7); seen *= 1.0 - smoothstep(0.35, 1.0, shade); }
  else { base = vec3(0.3); glow = vec3(1.0, 0.78, 0.52) * (0.5 + 0.9 * shade); }

  float facing = max(dot(n, uCitySun), 0.0), lit = 0.0;
  if (facing > 0.0) {
    vec3 s = vShadow - vec3(0.0, 0.0, 0.0004 + 0.0008 * (1.0 - facing));
    for (int i = 0; i < 4; i++) lit += texture(uShadow, s + vec3(vec2(i & 1, i >> 1) - 0.5, 0.0) * 0.00035);
    lit *= 0.25 * facing;
  }
  // There is no sky up here to fill a shadow: only the Earth, from below, and what the walls throw at each other.
  vec3 earth = vec3(0.055, 0.075, 0.125) * (0.75 - 0.55 * n.y) + vec3(0.035, 0.032, 0.032);
  vec3 c = base * (uSunlight * vec3(1.0, 0.93, 0.82) * 0.34 * lit + earth * 1.35) + glow * (1.0 - 0.7 * smoothstep(0.0, 0.4, lit));
  vec3 r = reflect(dir, n);
  float fresnel = 0.05 + 0.95 * pow(1.0 - abs(dot(dir, n)), 5.0);
  c += skyAt(normalize(r)) * shine * fresnel * 0.8 + uSunlight * shine * smoothstep(0.985, 1.0, dot(r, uCitySun)) * step(0.001, lit) * 0.5;
  // The furthest of it stands in the glow along the Earth's edge.
  seen *= 1.0 - smoothstep(34.0, 72.0, far) * 0.9;
  o = vec4(c, 1.0) * seen;
}`;
