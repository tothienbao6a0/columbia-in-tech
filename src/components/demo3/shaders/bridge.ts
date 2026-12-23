/**
 * The Golden Gate, worked out per pixel: each tower a stack of boxes, the
 * cables and hangers as lines in two upright planes. 1 unit is 160 m, drawn
 * SCALE times its size so it stands over the cloud as it does in photographs.
 */
export const BRIDGE = /* glsl */ `
uniform vec4 uBridge;
const float SPAN = 8.0, SCALE = 1.85, SUNK = 0.30;
const vec3 ORANGE = vec3(0.74, 0.115, 0.045);

float box(vec3 from, vec3 inverse, vec3 centre, vec3 size, inout vec3 normal, float best) {
  vec3 m = inverse * (centre - from), k = abs(inverse) * size, a = m - k, b = m + k;
  float near = max(max(a.x, a.y), a.z), far = min(min(b.x, b.y), b.z);
  if (near > far || far < 0.0 || near > best) return best;
  normal = step(vec3(near), a) * -sign(inverse);
  return near;
}
float bridgeTower(vec3 from, vec3 dir, float s, out vec3 n) {
  vec3 inv = 1.0 / dir, skip = vec3(0.0);
  float t = 1e5;
  n = vec3(0.0);
  if (box(from, inv, vec3(s, 0.8, 0.0), vec3(0.09, 0.85, 0.16), skip, 1e5) > 9e4) return t;
  for (int side = -1; side < 2; side += 2) { // two legs, narrowing as they rise
    float z = float(side) * 0.088;
    t = box(from, inv, vec3(s, 0.36, z), vec3(0.052, 0.36, 0.031), n, t);
    t = box(from, inv, vec3(s, 0.86, z), vec3(0.044, 0.16, 0.027), n, t);
    t = box(from, inv, vec3(s, 1.13, z), vec3(0.037, 0.14, 0.0235), n, t);
    t = box(from, inv, vec3(s, 1.345, z), vec3(0.030, 0.095, 0.020), n, t);
    t = box(from, inv, vec3(s, 1.452, z), vec3(0.022, 0.014, 0.015), n, t);
  }
  t = box(from, inv, vec3(s, 1.395, 0.0), vec3(0.024, 0.034, 0.08), n, t);
  t = box(from, inv, vec3(s, 1.215, 0.0), vec3(0.027, 0.034, 0.08), n, t);
  t = box(from, inv, vec3(s, 0.985, 0.0), vec3(0.031, 0.038, 0.08), n, t);
  return box(from, inv, vec3(s, 0.70, 0.0), vec3(0.035, 0.042, 0.08), n, t);
}
/* A line "width" wide seen at "px" units a pixel: thinner than a pixel, it fades instead of breaking up. */
float line(float d, float width, float px) { return clamp((width * 0.5 + px * 0.5 - abs(d)) / px, 0.0, 1.0) * min(1.0, width / px); }

vec4 bridge(vec3 dir, float height, out float far) {
  vec3 along = vec3(uBridge.z, 0.0, uBridge.w), across = vec3(-uBridge.w, 0.0, uBridge.z), rel = uEye - vec3(uBridge.x, 0.0, uBridge.y);
  vec3 from = vec3(dot(rel, along), uEye.y + SUNK, dot(rel, across)) / SCALE, sun = vec3(dot(uSun, along), uSun.y, dot(uSun, across));
  vec3 d0 = vec3(dot(dir, along), dir.y, dot(dir, across)), dx = dFdx(d0), dy = dFdy(d0);
  vec4 sum = vec4(0.0);
  far = 8.0;
  for (int k = 0; k < 8; k++) {
    vec2 o = vec2(float(k) + 0.5, fract(float(k) * 0.6180339 + 0.31) * 8.0) / 8.0 - 0.5;
    vec3 d = d0 + dx * o.x + dy * o.y, n, n2;
    float t = bridgeTower(from, d, 0.0, n), t2 = bridgeTower(from, d, SPAN, n2);
    if (t2 < t) { t = t2; n = n2; }
    if (t < 9e4) {
      far = t;
      sum += vec4(ORANGE * (uSunlight * 0.30 * max(dot(n, sun), 0.0) + uShade * (1.45 + 0.5 * n.y) + uSunlight * 0.018 * (1.0 + dot(n, sun))), 1.0);
    }
  }
  sum /= 8.0;
  if (sum.a > 0.0) {
    // The towers are fluted plate, and stand in the cloud's thin upper edge.
    vec3 p = from + d0 * far;
    float px = far * uFov.y * 2.0 / height, flute = abs(fract((p.x + p.z) / 0.0125) - 0.5) * 2.0, seam = abs(fract(p.y / 0.055) - 0.5) * 2.0;
    float close = 1.0 - smoothstep(0.004, 0.011, px);
    sum.rgb *= 1.0 - close * (0.24 * smoothstep(0.45, 0.8, flute) + 0.16 * smoothstep(0.9, 0.97, seam));
    float over = p.y * SCALE - SUNK - 0.72;
    sum.rgb = mix(sum.rgb, (uSunlight * 0.10 + uShade * 0.8) * sum.a, 0.62 * exp(-max(over, 0.0) * 3.4));
  }
  float road = (0.425 - from.y) / d0.y;
  if (road > 0.0) {
    vec3 p = from + d0 * road;
    float w = max(road * uFov.y * 2.0 / height, 1e-4) / max(abs(d0.y), 0.02) * 0.5;
    float cover = clamp((0.088 - abs(p.z)) / w + 0.5, 0.0, 1.0) * step(-4.0, p.x) * step(p.x, SPAN + 4.0);
    sum += (1.0 - sum.a) * vec4(vec3(0.34, 0.15, 0.10) * (uShade * 1.6 + uSunlight * 0.05), 1.0) * cover;
    if (cover > 0.5 && sum.a > 0.9 && far > 7.9) far = road;
  }
  for (int side = 0; side < 2; side++) {
    float t = ((side == 0 ? 0.088 : -0.088) - from.z) / d0.z;
    if (t < 0.0) continue;
    vec3 p = from + d0 * t;
    float px = t * uFov.y * 2.0 / height, cable, slope;
    if (p.x > 0.0 && p.x < SPAN) {
      float u = 2.0 * p.x / SPAN - 1.0;
      cable = 1.45 - 0.90 * (1.0 - u * u);
      slope = 0.90 * 2.0 * u * 2.0 / SPAN;
    } else {
      float e = p.x < 0.0 ? -p.x : p.x - SPAN;
      cable = 1.45 - e * 0.50 + e * e * 0.045;
      slope = 0.4;
      if (e > 4.0) continue;
    }
    float cover = line((p.y - cable) / sqrt(1.0 + slope * slope), 0.0085, px);
    if (p.y < cable && p.y > 0.42) { // the hangers
      const float WIDTH = 0.0035, EVERY = 0.095;
      float w = px / max(abs(d0.z) / length(d0.xz), 0.12), f = EVERY * 0.5 - abs(fract(p.x / EVERY) - 0.5) * EVERY;
      float hanger = w > EVERY * 0.5 ? WIDTH / EVERY : clamp((WIDTH * 0.5 + w * 0.5 - f) / w, 0.0, 1.0) * min(1.0, WIDTH / w);
      cover = max(cover, hanger * 0.8);
    }
    cover = max(cover, line(p.y - 0.42, 0.05, px));
    sum += (1.0 - sum.a) * vec4(ORANGE * (uShade * 1.3 + uSunlight * 0.05), 1.0) * cover;
    if (sum.a < 0.5) far = t;
  }
  far *= SCALE;
  return sum;
}`;
