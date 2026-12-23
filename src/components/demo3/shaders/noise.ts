/** Drawn once at the start: a tiling volume of billows, and a map of how high the cloud stands. */
export const HASHED = /* glsl */ `
vec3 hash3(ivec3 c, int period, int seed) {
  c = ((c % period) + period) % period;
  uvec3 v = uvec3(c) + uvec3(seed * 17, seed * 31, seed * 47);
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777215.0;
}

/* Distance to the nearest of a set of scattered points: turned over, a field of round tops. */
float worley(vec3 p, int period, int seed) {
  p *= float(period);
  ivec3 cell = ivec3(floor(p));
  vec3 q = fract(p);
  float d = 9.0;
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) {
    ivec3 o = ivec3(x, y, z);
    vec3 r = vec3(o) + hash3(cell + o, period, seed) - q;
    d = min(d, dot(r, r));
  }
  return sqrt(d);
}

float perlin(vec3 p, int period, int seed) {
  p *= float(period);
  ivec3 cell = ivec3(floor(p));
  vec3 q = fract(p), u = q * q * q * (q * (q * 6.0 - 15.0) + 10.0);
  float sum = 0.0;
  for (int i = 0; i < 8; i++) {
    ivec3 o = ivec3(i & 1, (i >> 1) & 1, i >> 2);
    vec3 g = normalize(hash3(cell + o, period, seed) * 2.0 - 1.0 + 1e-4);
    vec3 w = mix(1.0 - u, u, vec3(o));
    sum += w.x * w.y * w.z * dot(g, q - vec3(o));
  }
  return sum;
}`;

/** One slice of the volume. r: large billows, g: small ones, b: a soft field to bend them with. */
export const VOLUME = /* glsl */ `
in vec2 v;
uniform float uSlice;
out vec4 o;
${HASHED}
float billow(float w) { return 1.0 - min(w * w * 1.35, 1.0); }
void main() {
  vec3 p = vec3(v, uSlice);
  float a = billow(worley(p, 4, 1)), b = billow(worley(p, 8, 2)), c = billow(worley(p, 16, 3)), d = billow(worley(p, 32, 4));
  float soft = perlin(p, 4, 5) + 0.5 * perlin(p, 8, 6) + 0.25 * perlin(p, 16, 7);
  o = vec4(a * 0.62 + b * 0.26 + c * 0.12, b * 0.52 + c * 0.31 + d * 0.17, clamp(soft * 0.75 + 0.5, 0.0, 1.0), 1.0);
}`;

/** The lie of the cloud from above. r: the rolling sea, g: the towers that stand up out of it. */
export const HEIGHTS = /* glsl */ `
in vec2 v;
out vec4 o;
${HASHED}
void main() {
  vec3 p = vec3(v, 0.37);
  float roll = perlin(p, 6, 11) + 0.5 * perlin(p, 12, 12) + 0.25 * perlin(p, 24, 13);
  vec3 bent = p + vec3(perlin(p, 10, 14), perlin(p, 10, 15), 0.0) * 0.03;
  float tower = smoothstep(0.62, 0.0, worley(bent, 11, 16)) * smoothstep(-0.15, 0.45, perlin(p, 5, 17) + 0.12);
  o = vec4(0.42 + roll * 0.5 + (1.0 - min(1.0, worley(bent, 28, 18))) * 0.22, tower, 0.0, 1.0);
}`;
