import { SHARED } from './atmosphere';

export const CITY_VERTEX = /* glsl */ `
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aAlong;
layout(location = 3) in vec2 aMade;
uniform mat3 uView;
uniform vec2 uFov;
uniform vec3 uEye;
uniform vec3 uCity; // where the Empire State Building stands, and how far the ground has dropped
out vec3 vAt, vNormal;
out vec2 vAlong;
flat out vec2 vMade;
void main() {
  vAt = aAt + vec3(uCity.x, -uCity.z, uCity.y);
  vNormal = aNormal;
  vAlong = aAlong;
  vMade = aMade;
  vec3 q = transpose(uView) * (vAt - uEye);
  const float NEAR = 0.5, FAR = 80.0;
  gl_Position = vec4(q.xy / uFov, (q.z * (FAR + NEAR) - 2.0 * FAR * NEAR) / (FAR - NEAR), q.z);
}`;

/** For the cloud: only how far off each building is. */
export const CITY_DEPTH = /* glsl */ `
in vec3 vAt;
uniform vec3 uEye;
out vec4 o;
void main() { o = vec4(distance(vAt, uEye)); }`;

export const CITY = /* glsl */ `
${SHARED}
in vec3 vAt, vNormal;
in vec2 vAlong;
flat in vec2 vMade;
out vec4 o;

/* The share of a pixel covered by stripes "part" wide every "period" metres: exact, so far-off windows even out instead of shimmering. */
float stripes(float x, float period, float part) {
  float w = max(fwidth(x), 1e-4) / period, a = x / period - w * 0.5, b = a + w;
  return clamp((floor(b) * part + min(fract(b), part) - floor(a) * part - min(fract(a), part)) / w, 0.0, 1.0);
}

void main() {
  vec3 dir = normalize(vAt - uEye), n = normalize(vNormal);
  if (dot(n, dir) > 0.0) n = -n;
  int made = int(vMade.x + 0.5);
  float u = vAlong.x, y = vAlong.y, roof = step(y, -0.5);
  vec3 stone, glass = vec3(0.10, 0.13, 0.17);
  float window, shine = 0.0;
  if (made == 0) { // limestone and brick: piers running up, a dark band where the plant floors are
    stone = mix(vec3(0.62, 0.54, 0.44), vec3(0.50, 0.41, 0.33), vMade.y);
    window = stripes(u, 7.5, 0.46) * mix(0.62, 1.0, stripes(y, 3.9, 0.6));
    window = max(window, stripes(y + 9.0, 62.0, 0.07) * 0.8);
    shine = 0.15;
  } else if (made == 1) { // curtain wall: floors, with the sky in it
    stone = mix(vec3(0.46, 0.53, 0.58), vec3(0.36, 0.45, 0.52), vMade.y);
    window = 0.45 + 0.4 * stripes(y, 8.4, 0.7);
    window = max(window, stripes(y + 5.0, 74.0, 0.06));
    shine = 0.75;
  } else if (made == 2) { // concrete frame: a grid of square windows, open floors every twelve
    stone = mix(vec3(0.72, 0.69, 0.64), vec3(0.60, 0.56, 0.51), vMade.y);
    window = stripes(u, 4.75, 0.6) * stripes(y, 4.75, 0.6);
    window = max(window, stripes(y + 12.0, 66.0, 0.10));
    shine = 0.25;
  } else if (made == 3) { // steel crowns and spires
    stone = vec3(0.66, 0.68, 0.70);
    window = stripes(u, 6.0, 0.35) * 0.4;
    shine = 0.5;
  } else { // the dark slabs of the sixties
    stone = vec3(0.17, 0.155, 0.15);
    window = stripes(u, 6.0, 0.55);
    shine = 0.4;
  }
  window *= 1.0 - roof;
  vec3 base = mix(stone, glass, window);

  float sun = max(dot(n, uSun), 0.0);
  // The cloud below is the brightest thing there is: it lights the lower floors from beneath.
  float low = exp(-max(vAt.y - 0.9, 0.0) * 1.5);
  vec3 light = uSunlight * 0.40 * sun + uShade * (1.15 + 0.45 * n.y) + uSunlight * 0.030 * low;
  vec3 c = base * light;
  vec3 r = reflect(dir, n);
  float edge = 0.18 + 0.82 * pow(1.0 - abs(dot(dir, n)), 4.0);
  c += skyAt(normalize(vec3(r.x, abs(r.y) + 0.10, r.z))) * shine * edge * mix(0.35, 1.0, window) * 0.62;
  c += uSunlight * shine * pow(max(dot(r, uSun), 0.0), 60.0) * 0.5;

  float far = distance(vAt, uEye);
  float haze = 1.0 - exp(-pow(far / 25.0, 1.7));
  o = vec4(mix(c, hazeAt(dir), haze), 1.0);
}`;
