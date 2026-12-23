import { SHARED } from './atmosphere';

/** How high the cloud stands over a point: for the cloud itself, and for whatever stands in it. */
export const CLOUD_TOP = /* glsl */ `
uniform sampler2D uHeights;
uniform float uSwell;  // the cloud rises around the camera
uniform float uWalls; // 1: a bank of it stands up on both sides of a long hollow with a bend in it
uniform float uBank;  // where that bank begins
uniform float uCalm;   // 1: no towers near the way ahead
uniform vec3 uClearing; // over the city: x, z, half width
const float TILE = 52.0;
float top(vec2 xz, float lod) {
  vec4 h = textureLod(uHeights, xz / TILE, lod);
  float aside = smoothstep(0.6 + uCalm * 3.4, 4.2 + uCalm * 6.0, abs(xz.x));
  float y = h.x * mix(0.70, 1.0, aside) + h.y * mix(0.12, 1.7, aside);
  if (uClearing.z > 0.0) {
    vec2 q = abs(xz - uClearing.xy) - vec2(uClearing.z, 6.0);
    float in_ = 1.0 - smoothstep(0.0, 3.5, max(q.x, q.y));
    y = mix(y, 0.34 + h.x * 0.95, in_);
  }
  if (uWalls > 0.0) {
    float bend = 0.5 * sin(xz.y * 0.55) - 0.5 * sin(uEye.z * 0.55), side = abs(xz.x - bend);
    y = mix(y, 0.25 + h.x * 0.5 + (1.75 + h.x * 0.8) * smoothstep(0.35, 1.7, side), uWalls * smoothstep(-0.4, 1.5, xz.y - uBank - side * 0.25));
  }
  vec2 r = xz - uEye.xz;
  return min(y + uSwell * exp(-dot(r, r) * 0.12), 2.3 + 0.3 * uWalls);
}`;

/**
 * The cloud, marched at a quarter of the picture's pixels. Besides the cloud
 * itself it keeps the part in front of whatever stands in it at that pixel (a
 * building or the bridge), so those can be put in at full sharpness
 * afterwards and still be hidden by what is before them.
 */
export const CLOUDS = /* glsl */ `
precision highp sampler3D;
${SHARED}
uniform sampler3D uVolume;
uniform sampler2D uStanding;
uniform vec2 uSize, uJitter;
uniform float uFrame, uDensity;
uniform vec3 uGlow;
uniform int uThing;    // what stands in the cloud: 0 nothing, 1 the bridge, 2 the city, 3 the mountains
uniform vec4 uBridge;  // x, z, and the way it runs
layout(location = 0) out vec4 oCloud;
layout(location = 1) out vec4 oFront;
layout(location = 2) out vec4 oDepth;
const float CEILING = 2.75, FAR = 90.0;
${CLOUD_TOP}
/* How deep p is in the cloud: the height field, pushed out into billows, then finer ones. */
float inside(vec3 p, float lod, float high, bool fine) {
  float d = high - p.y;
  vec3 q = p + vec3(0.0, -uTime * 0.006, uTime * 0.004);
  float up = clamp(p.y * 0.55, 0.0, 1.0);
  d += (textureLod(uVolume, q / 9.3 + 0.17, max(lod - 1.3, 0.0)).r - 0.60) * mix(0.5, 1.0, up);
  d += (textureLod(uVolume, q / 3.1, lod + 0.25).r - 0.62) * mix(0.55, 0.95, up);
  float body = d;
  if (fine && d > -0.25) {
    vec3 bend = textureLod(uVolume, q / 2.3 + 0.31, lod + 0.7).ggb - 0.5;
    d += (textureLod(uVolume, (q + bend * 0.09) / 0.86, lod + 2.1).g - 0.66) * 0.36;
    if (lod < 1.8 && d > -0.06 && d < 0.22)
      d += (textureLod(uVolume, (q + bend * 0.05) / 0.23, lod + 3.7).g - 0.66) * 0.12 * (1.0 - lod / 1.8);
  }
  return min(d, body + 0.075); // no crumbs floating off the edge
}
float density(float d, float lod) { return smoothstep(0.0, mix(0.05, 0.13, clamp(lod / 1.8, 0.0, 1.0)), d); }
float phase(float mu, float g) { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.0796; }
float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

void main() {
  vec2 pixel = floor(gl_FragCoord.xy) * 2.0 + 1.0 + uJitter, uv = pixel / uSize;
  vec3 dir = normalize(uView * vec3((uv * 2.0 - 1.0) * uFov, 1.0));

  // How far off the thing standing at this pixel is.
  float standing = 1e5;
  if (uThing == 1) {
    vec2 n = vec2(-uBridge.w, uBridge.z);
    float k = dot(uBridge.xy - uEye.xz, n) / dot(dir.xz, n);
    if (k > 0.0) standing = k;
  } else if (uThing > 1) {
    // The nearest round about: a pixel of wall must never be given the cloud behind it.
    // Where there is no wall the map holds the city's distance, below zero.
    ivec2 at = ivec2(gl_FragCoord.xy), last = textureSize(uStanding, 0) - 1;
    float here = texelFetch(uStanding, at, 0).r;
    standing = here > 0.0 ? here : 1e5;
    if (here < 0.0) for (int i = 0; i < 9; i++) {
      float near = texelFetch(uStanding, clamp(at + ivec2(i % 3, i / 3) - 1, ivec2(0), last), 0).r;
      if (near > 0.0) standing = min(standing, near);
    }
    if (standing > 9e4) standing = -here;
  }

  // Only the stretch of the ray that can meet cloud.
  float t = 0.02, end = FAR;
  if (uEye.y > CEILING) {
    if (dir.y >= -1e-4) { oCloud = oFront = vec4(0.0, 0.0, 0.0, 1.0); oDepth = vec4(FAR); return; }
    t = (CEILING - uEye.y) / dir.y;
  }
  end = min(end, dir.y > 0.0 ? (CEILING - uEye.y) / dir.y : (uEye.y + 0.6) / max(-dir.y, 1e-4));

  float shake = fract(dither(floor(gl_FragCoord.xy)) + uFrame * 0.61803399), mu = dot(dir, uSun);
  vec3 phases = vec3(phase(mu, 0.78) * 0.75 + phase(mu, -0.2) * 0.25, phase(mu, 0.42) * 0.8 + phase(mu, -0.1) * 0.2, phase(mu, 0.12));
  vec3 light = vec3(0.0), front = vec3(0.0);
  float left = 1.0, leftFront = 1.0, sumDepth = 0.0, sumWeight = 0.0;
  bool past = false, entered = false;
  float texel = uFov.y * 4.0 / uSize.y;
  t += shake * 0.05;

  for (int i = 0; i < 150; i++) {
    if (t > end || left < 0.012) break;
    vec3 p = uEye + dir * t;
    float lod = max(0.0, log2(t * texel * 128.0 / 3.7) + 0.3);
    float high = top(p.xz, max(0.0, log2(t * texel * 1024.0 / TILE))), above = p.y - high, stride = 0.022 + t * 0.0085;
    if (!past && t > standing) { past = true; front = light; leftFront = left; }
    if (above > 0.62) { t += max(stride, (above - 0.55) * 0.6) * (0.85 + 0.3 * shake); entered = false; continue; }
    float d = inside(p, lod, high, true);
    if (d < 0.0) { t += max(stride * 0.75, -d * 0.42); continue; }
    // Step back into the edge by a different amount each frame, or the steps show as contour lines.
    if (!entered) { entered = true; t -= stride * shake; continue; }

    // Towards the sun: billows close by, only the height of the cloud further off.
    float shade = 0.0, hop = 0.035, way = 0.0;
    for (int j = 0; j < 6; j++) {
      way += hop * (0.82 + 0.36 * shake); // shadows end softly, not at a step
      vec3 q = p + uSun * way;
      float h = top(q.xz, 2.0), deep = j < 4 ? inside(q, lod + float(j) * 0.6, h, j < 2) : h - q.y;
      shade += density(deep, 2.0) * hop * (j < 4 ? 1.0 : 0.55);
      hop *= 2.05;
    }
    shade *= uDensity;

    // Light that has turned once, a few times, many times: each softer and reaching deeper.
    vec3 sun = uSunlight * (phases.x * exp(-shade * 0.8) * 1.2 + phases.y * exp(-shade * 0.24) * 0.7 + phases.z * exp(-shade * 0.07) * 0.42);
    float powder = 1.0 - exp(-(d * 14.0 + shade * 0.35 + 0.12));
    sun *= mix(powder, 1.0, 0.45 + 0.55 * max(mu, 0.0));
    float open = exp(-max(high - p.y + 0.15, 0.0) * 1.5);
    vec3 fill = uShade * (0.42 + 0.58 * open) * mix(0.55, 1.0, exp(-d * 5.0)) + uSunlight * 0.030 * exp(-shade * 0.02) * open;
    vec3 glow = uGlow * exp(-t * 0.55) * (0.62 + 0.6 * pow(max(mu, 0.0), 3.0));

    float a = 1.0 - exp(-density(d, lod) * uDensity * stride);
    light += left * (sun + fill + glow) * a;
    sumDepth += left * a * t;
    sumWeight += left * a;
    left *= 1.0 - a;
    t += stride;
  }
  if (!past) { front = light; leftFront = left; }
  if (left < 0.012) left = 0.0;
  if (leftFront < 0.012) leftFront = 0.0;

  float depth = sumWeight > 0.0 ? sumDepth / sumWeight : end;
  vec3 haze = hazeAt(dir);
  oCloud = vec4(mix(light, haze * (1.0 - left), hazeOver(depth)), left);
  oFront = vec4(mix(front, haze * (1.0 - leftFront), hazeOver(min(depth, standing))), leftFront);
  oDepth = vec4(depth);
}`;

/**
 * Four quarter-size frames, each shifted by a pixel of the full picture, add
 * up to one full-size frame; following each point back to where it was a frame
 * ago lets that go on while the camera moves, and averages the grain away.
 */
export const GATHER = /* glsl */ `
uniform sampler2D uCloud, uFront, uDepth, uCloudBefore, uFrontBefore;
uniform vec2 uSize, uJitter, uFov, uFovBefore;
uniform vec3 uEye, uEyeBefore;
uniform mat3 uView, uViewBefore;
uniform float uReset;
layout(location = 0) out vec4 oCloud;
layout(location = 1) out vec4 oFront;
void main() {
  vec2 at = gl_FragCoord.xy, small = vec2(textureSize(uCloud, 0)), p = (at - uJitter) / 2.0;
  ivec2 cell = ivec2(floor(p));
  float exact = max(0.0, 1.0 - length(at - (vec2(cell) * 2.0 + 1.0 + uJitter)) * 0.9);
  vec4 mean0 = vec4(0.0), square0 = vec4(0.0), mean1 = vec4(0.0), square1 = vec4(0.0);
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) {
    ivec2 q = clamp(cell + ivec2(x, y), ivec2(0), ivec2(small) - 1);
    vec4 a = texelFetch(uCloud, q, 0), b = texelFetch(uFront, q, 0);
    mean0 += a; square0 += a * a; mean1 += b; square1 += b * b;
  }
  mean0 /= 9.0; mean1 /= 9.0;
  vec4 spread0 = sqrt(max(square0 / 9.0 - mean0 * mean0, 0.0)) * 1.6 + 0.004, spread1 = sqrt(max(square1 / 9.0 - mean1 * mean1, 0.0)) * 1.6 + 0.004;
  vec4 now0 = texture(uCloud, p / small), now1 = texture(uFront, p / small);
  vec3 dir = normalize(uView * vec3((at / uSize * 2.0 - 1.0) * uFov, 1.0));
  vec3 q = transpose(uViewBefore) * (uEye + dir * texture(uDepth, p / small).r - uEyeBefore);
  vec2 was = q.xy / q.z / uFovBefore * 0.5 + 0.5;
  float a = mix(0.035, 0.16, exact);
  a = mix(a, max(a, 0.22), clamp(length((was - at / uSize) * uSize) / 24.0, 0.0, 1.0));
  if (uReset > 0.5 || q.z <= 0.0 || any(lessThan(was, vec2(0.0))) || any(greaterThan(was, vec2(1.0)))) a = 1.0;
  oCloud = mix(clamp(texture(uCloudBefore, was), mean0 - spread0, mean0 + spread0), now0, a);
  oFront = mix(clamp(texture(uFrontBefore, was), mean1 - spread1, mean1 + spread1), now1, a);
}`;
