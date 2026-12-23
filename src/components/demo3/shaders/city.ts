import { SHARED } from './atmosphere';
import { CLOUD_TOP } from './clouds';

export const CITY_VERTEX = /* glsl */ `
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aAlong;
layout(location = 3) in vec2 aMade;
uniform mat3 uView, uCityTurn;
uniform vec2 uFov;
uniform vec3 uEye, uCityMove;
uniform vec2 uCity; // where the Empire State Building stands
out vec3 vAt, vNormal, vShadow;
out vec2 vAlong;
flat out vec2 vMade;
void main() {
  vAt = aAt + vec3(uCity.x, 0.0, uCity.y);
  vNormal = aNormal;
  vAlong = aAlong;
  vMade = aMade;
  vShadow = (uCityTurn * aAt + uCityMove) * 0.5 + 0.5;
  vec3 q = transpose(uView) * (vAt - uEye);
  const float NEAR = 0.12, FAR = 80.0;
  gl_Position = vec4(q.xy / uFov, (q.z * (FAR + NEAR) - 2.0 * FAR * NEAR) / (FAR - NEAR), q.z);
}`;

/** For the cloud: only how far off each building is. */
export const CITY_DEPTH = /* glsl */ `
in vec3 vAt;
uniform vec3 uEye;
out vec4 o;
void main() { o = vec4(distance(vAt, uEye)); }`;

/** The city from the sun, once: what it cannot see is in shadow. */
export const SHADOW_VERTEX = /* glsl */ `
layout(location = 0) in vec3 aAt;
uniform mat3 uCityTurn;
uniform vec3 uCityMove;
void main() { gl_Position = vec4(uCityTurn * aAt + uCityMove, 1.0); }`;
export const SHADOW = /* glsl */ `void main() {}`;

export const CITY = /* glsl */ `
precision highp sampler2DShadow;
${SHARED}
${CLOUD_TOP}
uniform sampler2DShadow uShadow;
uniform vec3 uCitySun;
in vec3 vAt, vNormal, vShadow;
in vec2 vAlong;
flat in vec2 vMade;
out vec4 o;

/* The share of a pixel covered by stripes "part" wide every "period" metres: exact, so far-off windows even out instead of shimmering. */
float stripes(float x, float period, float part) {
  float w = max(fwidth(x), 1e-4) / period, a = x / period - w * 0.5, b = a + w;
  return clamp((floor(b) * part + min(fract(b), part) - floor(a) * part - min(fract(a), part)) / w, 0.0, 1.0);
}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  vec3 dir = normalize(vAt - uEye), n = normalize(vNormal);
  if (dot(n, dir) > 0.0) n = -n;
  int made = int(vMade.x + 0.5);
  float u = vAlong.x, y = vAlong.y, roof = step(y, -0.5), shade = fract(vMade.y);
  bool between = vMade.y >= 1.0; // one of the many, not a landmark

  // How the wall is divided: bays and floors in metres, the share that is glass, and how much it shines.
  vec2 bay = vec2(3.6, 3.9), open = vec2(0.5, 0.6);
  vec3 wall;
  float shine = 0.1, plant = 0.0, busy = 0.16, pier = 0.0;
  if (made == 0) { // limestone and brick: piers running up, a dark band where the plant floors are
    wall = mix(vec3(0.56, 0.52, 0.46), vec3(0.42, 0.31, 0.25), shade * shade);
    bay = vec2(2.7, 3.7);
    open = vec2(0.5, 0.6);
    pier = 0.42;
    plant = stripes(y + 9.0, 62.0, 0.05);
  } else if (made == 1) { // curtain wall: thin mullions, a sill at each floor
    wall = mix(vec3(0.30, 0.36, 0.41), vec3(0.20, 0.27, 0.33), shade);
    bay = vec2(3.0, 4.2);
    open = vec2(0.90, 0.80);
    plant = stripes(y + 5.0, 74.0, 0.06);
    shine = 1.0;
    busy = 0.10;
  } else if (made == 2) { // concrete frame: a grid of square windows, open floors every twelve
    wall = mix(vec3(0.66, 0.65, 0.62), vec3(0.50, 0.47, 0.43), shade);
    bay = vec2(4.75);
    open = vec2(0.62);
    plant = stripes(y + 12.0, 66.0, 0.09);
    shine = 0.55;
  } else if (made == 3) { // steel crowns and spires
    wall = vec3(0.52, 0.54, 0.56);
    open = vec2(0.3, 1.0);
    shine = 0.6;
    busy = 0.0;
  } else if (made == 5) { // the Chrysler's crown: steel, and arch within arch, a fan of tall triangles in each
    wall = vec3(0.24, 0.26, 0.29);
    shine = 0.9;
    busy = 0.5;
  } else { // the dark slabs of the sixties
    wall = mix(vec3(0.10, 0.085, 0.075), vec3(0.16, 0.17, 0.18), shade);
    bay = vec2(2.6, 3.8);
    open = vec2(0.62, 0.66);
    shine = 0.7;
    busy = 0.2;
  }
  if (between) {
    // No two of the many are built alike: their bays, their openings, and how the windows are gathered.
    float a = hash(vec2(shade * 91.0, 3.0)), b = hash(vec2(shade * 57.0, 11.0)), kind = hash(vec2(shade * 23.0, 29.0)), side = hash(vec2(shade * 71.0, abs(n.x) > abs(n.z) ? 5.0 : 9.0));
    bay.x *= 0.85 + 1.25 * a * a;
    open.x = clamp(open.x * (0.75 + 0.6 * b), 0.2, 0.92);
    if (made == 0 || made == 2) {
      vec3 brick = a < 0.25 ? vec3(0.36, 0.185, 0.135) : a < 0.5 ? vec3(0.50, 0.40, 0.29) : a < 0.72 ? vec3(0.60, 0.58, 0.54) : vec3(0.31, 0.27, 0.245);
      wall = mix(wall, brick, 0.75);
      if (kind < 0.22) { open = vec2(0.94, 0.42); pier = 0.0; } // ribbons
      else if (kind < 0.42) { open.y = 0.9; pier = 0.55; }      // strips running up
      else if (kind < 0.62) bay.y *= 1.45;                       // tall loft floors
    } else if (kind < 0.35) bay *= vec2(1.6, 1.0);
    // A party wall: nothing in it but brick.
    if (made == 0 && side < 0.30) open.x *= 0.0;
    wall *= 0.90;
    busy *= 0.35;
  }
  if (made == 6) { wall = vec3(0.115, 0.085, 0.065) * (0.8 + 0.4 * step(0.5, fract(vAt.y * 220.0))); shine = 0.0; }
  // One window at a time while they can be told apart, their average beyond that.
  vec2 size = vec2(fwidth(u), fwidth(y)) / bay, cell = floor(vec2(u, y) / bay) + floor(shade * 997.0);
  float apart = 1.0 - smoothstep(0.3, 0.9, max(size.x, size.y));
  float window = stripes(u, bay.x, open.x) * stripes(y, bay.y, open.y);
  if (made == 5) { // u runs from -1 to 1 across the face, y from 0 to 1 up it
    float out_ = length(vec2(u, y)), fan = abs(fract(atan(y, u) / 3.14159265 * 7.0) - 0.5) * 2.0, soft = max(fwidth(out_), 0.02) * 1.5;
    window = smoothstep(soft * 3.0, -soft * 3.0, fan - 0.8 + (out_ - 0.5) * 2.2) * smoothstep(0.5 - soft, 0.5 + soft, out_);
    wall *= mix(1.0, 0.55, smoothstep(0.93, 0.93 + soft, out_)) * (1.0 + 0.35 * smoothstep(soft, 0.0, abs(out_ - 0.89) - 0.03));
    cell = floor(vec2(atan(y, u) / 3.14159265 * 7.0, shade * 997.0));
  }
  window *= 1.0 - roof;
  plant *= 1.0 - roof;
  float each = mix(0.5, hash(cell), apart), floor_ = hash(vec2(cell.y, shade * 313.0));
  // Stained stone, bay by bay and down from every ledge.
  // Between one window and the one above it the wall is set back and darker: piers run up.
  wall *= 1.0 - pier * stripes(u, bay.x, open.x) * (1.0 - roof);
  wall *= 0.86 + 0.28 * mix(0.5, hash(vec2(cell.x, 7.0)), 0.6 * apart) - 0.05 * sin(y * 0.11 + shade * 40.0);
  if (roof > 0.5 && made != 6) wall = mix(wall, vec3(0.30, 0.27, 0.25), 0.7);
  vec3 glass = mix(vec3(0.035, 0.045, 0.06), vec3(0.24, 0.22, 0.20), each * each * each * (made == 1 ? 0.4 : 1.0));
  vec3 base = mix(mix(wall, glass, window), vec3(0.04), plant * 0.8);

  // Sun, with the shadow of every other tower in it.
  float facing = max(dot(n, uCitySun), 0.0), lit = 0.0;
  if (facing > 0.0) {
    vec3 s = vShadow - vec3(0.0, 0.0, 0.0011 + 0.0016 * (1.0 - facing));
    for (int i = 0; i < 4; i++) lit += texture(uShadow, s + vec3(vec2(i & 1, i >> 1) - 0.5, 0.0) * 0.00075);
    lit *= 0.25 * facing;
  }
  float high = top(vAt.xz, 2.0), over = vAt.y - high;
  // Down between the towers there is less sky; just over the cloud its brightness comes up from beneath.
  float sky = mix(0.30, 1.0, smoothstep(-0.2, 1.5, over)), below = exp(-max(over, 0.0) * 2.6);
  vec3 light = uSunlight * 0.42 * lit + uShade * vec3(0.86, 1.0, 1.16) * sky * (0.74 + 0.4 * n.y) + uSunlight * 0.022 * below;
  vec3 c = base * light;

  // Each pane hangs a little out of true, so no two give back quite the same sky.
  vec3 tilt = (vec3(each, hash(cell + 71.0), hash(cell + 133.0)) - 0.5) * 0.09 * apart * window;
  vec3 r = reflect(dir, normalize(n + tilt));
  float fresnel = 0.07 + 0.93 * pow(1.0 - abs(dot(dir, n)), 5.0);
  float mirror = shine * mix(made == 3 || made == 5 ? 0.6 : 0.06, 1.0, window) * (1.0 - plant);
  vec3 seen = r.y > -0.02 ? skyAt(normalize(vec3(r.x, r.y + 0.05, r.z))) : uSunlight * 0.05 + uShade;
  c += seen * mirror * (fresnel + 0.10) * mix(0.35, 1.0, sky);
  c += uSunlight * mirror * smoothstep(0.93, 1.0, dot(r, uCitySun)) * (lit > 0.0 ? 0.9 : 0.0);

  // Somebody is in already.
  float night = window * (1.0 - plant) * (1.0 - smoothstep(0.02, 0.3, lit));
  float on = mix(busy, step(1.0 - busy * (floor_ > 0.8 ? 3.5 : 0.7), hash(cell + 19.0)), apart);
  c += vec3(1.0, 0.56, 0.22) * (0.5 + 0.8 * each) * on * night * 0.55;

  float far = distance(vAt, uEye);
  // The cloud is thin at its edge: it climbs each wall before it lets go of it.
  float mist = 1.0 - exp(-exp(-over * 5.5) * 0.55);
  c = mix(c, uSunlight * 0.075 + uShade * 0.9, clamp(mist, 0.0, 1.0));
  float haze = 1.0 - exp(-pow(far / 23.0, 1.7));
  // Bluer than the sky behind: what is in shadow is seen through lit air.
  o = vec4(mix(c, hazeAt(dir) * vec3(0.84, 0.94, 1.14), haze), 1.0);
}`;
