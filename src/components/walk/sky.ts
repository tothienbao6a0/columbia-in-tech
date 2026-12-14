/**
 * Painted sky for "Morning on Morningside".
 *
 * Sky: a dome around the camera, graded by height relative to the local up
 * (the planet is small, so "up" changes as you walk). Clouds after
 * Messenger's: a few big flat white masses with clean edges and a cooler
 * underside band, over a fainter layer of darker teal shapes further back,
 * drifting slowly. No outline: the sky is painted, the world is inked.
 *
 * The cloud masks are the GLSL below; `cloudField` and `cloudMasks` are the
 * same maths in TypeScript so the shapes can be checked without a GPU
 * (sky.test.ts): how much of the sky they cover, and that they are masses,
 * not speckle.
 */
import type * as THREE_NS from 'three';


type Three = typeof THREE_NS;

export const NOISE = /* glsl */ `
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
`;

/**
 * The clouds' shapes. The old sky cut a five-octave field at its edge and
 * wobbled the threshold with noise at 18× scale: every cloud came out
 * pin-holed and fringed with islands, ringed by a wide pale-teal halo (a
 * "rim" taken between two nearby thresholds of a shallow field). Three
 * octaves give masses; the edge wobble is low and slow.
 */
export const SKY = {
  /** Octaves of the shape field (normalised to 0–1). */
  octaves: 3,
  /** The front clouds' edge, and how far (in field units) it wanders, at what scale. */
  edge: 0.56,
  wobble: 0.02,
  wobbleScale: 4,
  /** How far below (in the field's own space) a point must still be cloud to be lit: the underside band. */
  under: 0.32,
  /** The back layer: its edge, scale relative to the front, offset into the field, and how strongly it tints. */
  backEdge: 0.58,
  backScale: 0.8,
  backOffset: [5.3, 1.7, 9.1],
  backTint: 0.75,
} as const;

/* ── The same maths in TypeScript (tests only; the GPU runs the GLSL) ── */

type P3 = readonly [number, number, number];
const fract = (x: number) => x - Math.floor(x);
function h3(x: number, y: number, z: number) {
  x = fract(x * 0.3183099 + 0.1) * 17;
  y = fract(y * 0.3183099 + 0.1) * 17;
  z = fract(z * 0.3183099 + 0.1) * 17;
  return fract(x * y * z * (x + y + z));
}
function n3(x: number, y: number, z: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  fz = fz * fz * (3 - 2 * fz);
  const m = (a: number, b: number, t: number) => a + (b - a) * t;
  return m(
    m(m(h3(ix, iy, iz), h3(ix + 1, iy, iz), fx), m(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), fx), fy),
    m(m(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), fx), m(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), fx), fy),
    fz,
  );
}
/** Normalised fBm: `octaves` octaves, 0–1. */
function fbmN(p: P3, octaves: number) {
  let s = 0, a = 0.5, n = 0, [x, y, z] = p;
  for (let i = 0; i < octaves; i++) {
    s += a * n3(x, y, z);
    n += a;
    x = x * 2.03 + 7.1;
    y = y * 2.03 + 7.1;
    z = z * 2.03 + 7.1;
    a *= 0.5;
  }
  return s / n;
}

/** The cloud field at a sky direction `d` (unit) for local up = +y: the shader's q, warp and front field. */
export function cloudField(d: P3, octaves: number = SKY.octaves, wobble: number = SKY.wobble, wobbleScale: number = SKY.wobbleScale) {
  const h = d[1];
  const q: P3 = [d[0] * 2.4, h * 4.0, d[2] * 2.4];
  const at = (o: number): P3 => [q[0] * 1.3 + o, q[1] * 1.3 + o, q[2] * 1.3 + o];
  const w: P3 = [fbmN(at(3.1), octaves) - 0.5, fbmN(at(7.7), octaves) - 0.5, fbmN(at(1.9), octaves) - 0.5];
  const f = fbmN([q[0] + w[0] * 0.9, q[1] + w[1] * 0.9, q[2] + w[2] * 0.9], octaves);
  return f + (n3(q[0] * wobbleScale, q[1] * wobbleScale, q[2] * wobbleScale) - 0.5) * wobble;
}

/** The band of sky clouds live in, by height h (dot with up), as the shader fades it. */
export function cloudBand(h: number) {
  const s = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  return s(0.02, 0.2, h) * (1 - s(0.62, 0.9, h));
}

/**
 * A grid of the front clouds' mask over the band (azimuth × elevation), for
 * measuring: 1 where cloud. `edge`, `octaves`, `wobble` and `wobbleScale` default to SKY's.
 */
export function cloudMasks(cols: number, rows: number, opts: { edge?: number; octaves?: number; wobble?: number; wobbleScale?: number } = {}) {
  const edge = opts.edge ?? SKY.edge;
  const mask = new Uint8Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    const el = 0.12 + (0.55 * j) / (rows - 1); // h from ~0.12 to ~0.6, inside the band
    for (let i = 0; i < cols; i++) {
      const az = (i / cols) * Math.PI * 2;
      const c = Math.cos(Math.asin(el));
      const f = cloudField([Math.cos(az) * c, el, Math.sin(az) * c], opts.octaves, opts.wobble, opts.wobbleScale);
      mask[j * cols + i] = f > edge ? 1 : 0;
    }
  }
  return mask;
}

/** Connected regions (4-neighbour) of `value` in a grid, as their sizes; azimuth wraps. */
export function regions(mask: Uint8Array, cols: number, rows: number, value: 0 | 1): number[] {
  const seen = new Uint8Array(mask.length);
  const sizes: number[] = [];
  const stack: number[] = [];
  for (let k = 0; k < mask.length; k++) {
    if (seen[k] || mask[k] !== value) continue;
    let n = 0;
    stack.push(k);
    seen[k] = 1;
    while (stack.length) {
      const c = stack.pop()!;
      n++;
      const i = c % cols, j = (c - i) / cols;
      const next = [j * cols + ((i + 1) % cols), j * cols + ((i - 1 + cols) % cols), j > 0 ? c - cols : -1, j < rows - 1 ? c + cols : -1];
      for (const m of next) if (m >= 0 && !seen[m] && mask[m] === value) (seen[m] = 1), stack.push(m);
    }
    sizes.push(n);
  }
  return sizes;
}

const f = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : String(x));

export function createSky(THREE: Three, colors: { top: THREE_NS.Color; horizon: THREE_NS.Color; cloud: THREE_NS.Color; cloudShade: THREE_NS.Color }) {
  const uniforms = {
    uUp: { value: new THREE.Vector3(0, 1, 0) },
    uTime: { value: 0 },
    uTop: { value: colors.top },
    uHorizon: { value: colors.horizon },
    uCloud: { value: colors.cloud },
    uCloudShade: { value: colors.cloudShade },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww; // always at the far plane
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uUp, uTop, uHorizon, uCloud, uCloudShade;
      uniform float uTime;
      varying vec3 vDir;
      ${NOISE}
      // Hard-edged band, anti-aliased: painted, not airbrushed.
      float ink(float e, float x) { float w = fwidth(x) * 1.2; return smoothstep(e - w, e + w, x); }
      float fbmN(vec3 p) { float s = 0.0, a = 0.5, n = 0.0; for (int i = 0; i < ${SKY.octaves}; i++) { s += a * n3(p); n += a; p = p * 2.03 + 7.1; a *= 0.5; } return s / n; }
      void main() {
        vec3 d = normalize(vDir);
        vec3 up = normalize(uUp);
        float h = dot(d, up);
        // Sky: deep at the zenith, pale toward a warm-white horizon.
        vec3 c = mix(uHorizon, uTop, pow(smoothstep(-0.02, 0.45, h), 0.6));
        vec3 drift = vec3(uTime * 0.004, 0.0, uTime * 0.003);
        // Clouds lie in horizontal masses: squash the domain along the local up.
        vec3 across = d - up * h; // ("flat" is a reserved word in GLSL)
        vec3 q = across * 2.4 + up * h * 4.0 + drift;
        vec3 warp = vec3(fbmN(q * 1.3 + 3.1), fbmN(q * 1.3 + 7.7), fbmN(q * 1.3 + 1.9)) - 0.5;
        float band = smoothstep(0.02, 0.2, h) * (1.0 - smoothstep(0.62, 0.9, h));
        // Far back: fainter shapes a shade darker than the sky (Messenger's second layer).
        float fb = fbmN(q * ${f(SKY.backScale)} + vec3(${SKY.backOffset.map(f).join(', ')}) + warp * 0.6);
        float back = ink(${f(SKY.backEdge)}, fb) * band;
        c = mix(c, c * vec3(0.84, 0.94, 0.97), back * ${f(SKY.backTint)});
        // Wisps: long thin streaks low in the sky, stretched across it, not up it.
        float streak = ink(0.62, fbm(across * 1.4 + up * h * 14.0 + drift * 2.0)) * smoothstep(0.0, 0.08, h) * (1.0 - smoothstep(0.18, 0.3, h));
        c = mix(c, mix(uHorizon, uCloud, 0.8), streak * 0.7);
        // Front: big masses with a clean edge that wanders a little.
        float f = fbmN(q + warp * 0.9) + (n3(q * ${f(SKY.wobbleScale)}) - 0.5) * ${f(SKY.wobble)};
        float body = ink(${f(SKY.edge)}, f) * band;
        // Lit from above: where the cloud goes on below this point it is white; its underside is a cooler band.
        float below = fbmN(q - up * ${f(SKY.under)} + warp * 0.9);
        vec3 cloud = mix(uCloudShade, uCloud, ink(${f(SKY.edge)}, below));
        c = mix(c, cloud, body);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const geo = new THREE.SphereGeometry(300, 48, 24);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms, dispose: () => (geo.dispose(), mat.dispose()) };
}

