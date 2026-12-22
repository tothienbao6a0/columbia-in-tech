/**
 * The air: sunlight scattered once through a real atmosphere, plus an even
 * term for the light scattered many times. Drawn small, by bearing from the
 * sun (across) and height (up), and looked up by everything else.
 */
export const ATMOSPHERE = /* glsl */ `
in vec2 v;
uniform float uSunHeight, uHaze;
out vec4 o;
const float GROUND = 6360.0, TOP = 6460.0, EYE = 2.2;
const vec3 RAYLEIGH = vec3(0.0058, 0.0135, 0.0331);

float reach(vec3 p, vec3 d, float r) {
  float b = dot(p, d), h = b * b - dot(p, p) + r * r;
  return h < 0.0 ? -1.0 : -b + sqrt(h);
}
vec3 extinction(float h) {
  return RAYLEIGH * exp(-h / 8.0) + 0.0044 * uHaze * exp(-h / 1.6) + vec3(0.00065, 0.00188, 0.000085) * max(0.0, 1.0 - abs(h - 25.0) / 15.0);
}
/* How much sunlight is left after crossing the air from p towards d. */
vec3 through(vec3 p, vec3 d) {
  float b = dot(p, d), nearest = sqrt(max(0.0, dot(p, p) - b * b));
  float lit = b < 0.0 ? smoothstep(GROUND - 14.0, GROUND + 6.0, nearest) : 1.0;
  float len = reach(p, d, TOP);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 10; i++) {
    float x = (float(i) + 0.5) / 10.0;
    sum += extinction(max(length(p + d * len * x * x) - GROUND, 0.0)) * len * 2.0 * x / 10.0;
  }
  return exp(-sum) * lit;
}
void main() {
  float bearing = v.x * 3.14159265, e = v.y * 2.0 - 1.0;
  e = sign(e) * e * e * 1.5707963;
  vec3 d = vec3(sin(bearing) * cos(e), sin(e), cos(bearing) * cos(e));
  vec3 sun = vec3(0.0, sin(uSunHeight), cos(uSunHeight));
  vec3 p = vec3(0.0, GROUND + EYE, 0.0);
  float len = reach(p, d, TOP), b = dot(p, d), h = b * b - dot(p, p) + GROUND * GROUND;
  if (b < 0.0 && h > 0.0) len = -b - sqrt(h);
  float mu = dot(d, sun), g = 0.76;
  float rayleigh = 0.0597 * (1.0 + mu * mu);
  float mie = 0.1194 * (1.0 - g * g) * (1.0 + mu * mu) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  vec3 left = vec3(1.0), light = vec3(0.0);
  for (int i = 0; i < 28; i++) {
    float x = (float(i) + 0.5) / 28.0, dt = len * 2.0 * x / 28.0;
    vec3 q = p + d * len * x * x;
    float height = max(length(q) - GROUND, 0.0);
    vec3 ext = extinction(height), step1 = exp(-ext * dt), sunlight = through(q, sun);
    vec3 air = RAYLEIGH * exp(-height / 8.0);
    float dust = 0.004 * uHaze * exp(-height / 1.6);
    vec3 again = sunlight * 0.5 + 0.5 * through(vec3(0.0, GROUND + height + 6.0, 0.0), normalize(sun + vec3(0.0, 0.12, 0.0)));
    vec3 scattered = sunlight * (air * rayleigh + dust * mie) + (air + dust) * again * 0.055;
    light += left * scattered * (1.0 - step1) / max(ext, 1e-6);
    left *= step1;
  }
  o = vec4(light, 1.0);
}`;

/** What every pass that looks at the sky shares: the camera, the sun and the sky's colour in a direction. */
export const SHARED = /* glsl */ `
uniform sampler2D uSky;
uniform vec3 uSun, uSunlight, uShade, uEye;
uniform vec3 uSkyLow, uSkyHigh, uHorizon; // grading near the horizon and overhead; light added along the horizon
uniform mat3 uView; // right, up, forward
uniform vec2 uFov;
uniform float uExposure, uTime;

vec3 skyAt(vec3 d) {
  float bearing = acos(clamp(dot(normalize(d.xz + 1e-6), normalize(uSun.xz)), -1.0, 1.0)) / 3.14159265;
  float e = asin(clamp(d.y, -1.0, 1.0)) / 1.5707963;
  e = sign(e) * sqrt(abs(e));
  vec3 air = textureLod(uSky, vec2(bearing, e * 0.5 + 0.5), 0.0).rgb;
  return (air * mix(uSkyLow, uSkyHigh, smoothstep(0.0, 0.62, e)) + uHorizon * exp(-e * e * 26.0)) * uExposure;
}
/* The horizon's colour in the direction of d: what distance fades to. */
vec3 hazeAt(vec3 d) { return skyAt(normalize(vec3(d.x, max(d.y, 0.012), d.z))); }
float hazeOver(float distance) { return 1.0 - exp(-pow(distance / 34.0, 1.35)); }

/* Film: soft in the highlights, a little contrast in the middle. */
vec3 film(vec3 x) {
  x = 1.0 - exp(-x);
  x = mix(x, x * x * (3.0 - 2.0 * x), 0.32);
  return pow(x, vec3(1.0 / 2.2));
}`;
