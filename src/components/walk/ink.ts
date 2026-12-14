/**
 * Ink outlines, after Messenger: the scene renders to a colour target, the
 * solid objects render again as normals + depth, and the composite draws a
 * clean, even-weight dark line wherever depth or normal jumps. Lines thin
 * and fade with distance so the horizon stays soft. No noise: the line is
 * drawn, not dithered.
 *
 * Tree crowns: foliage instances (aBend.w > 0, see render.ts) write the
 * crown's normal instead of each clump's, at half length, so the composite
 * can tell foliage from solids. Between two foliage pixels only a real depth
 * gap (another tree, a limb through the crown) inks; the seams between the
 * clumps of one crown do not, so a tree is drawn as one silhouette.
 */
import { GROUND_RADIUS, NEAR_FADE_GLSL } from './fade';
import type * as THREE_NS from 'three';
import { BEND_GLSL } from './render';

type Three = typeof THREE_NS;

export const INK_LAYER = 1;

/**
 * Edge thresholds and fade distances (metres). `leafLength` is the length a
 * foliage normal is stored at (solids store unit normals) and `leafSplit`
 * the decoded length below which a pixel counts as foliage. `leafGap` is
 * the absolute depth gap (m) over which an edge between two foliage pixels
 * ramps in. `skyDepth`: a colour-target depth at or above this is empty sky.
 */
export const INK = {
  depthEdge: 0.012,
  normalEdge: 0.35,
  leafLength: 0.5,
  leafSplit: 0.75,
  leafGap: [1.5, 3.0],
  skyDepth: 0.99999,
  fadeNear: 60,
  fadeFar: 200,
  fadeFloor: 0.3,
  opacity: 1.0,
} as const;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Depth edge strength between two view depths (m), as the composite computes it. */
export function depthEdge(a: number, b: number, leaves: boolean): number {
  const gap = Math.abs(a - b);
  const e = smooth(INK.depthEdge * 0.7, INK.depthEdge * 1.4, gap / Math.max(Math.min(a, b), 1e-3));
  return leaves ? e * smooth(INK.leafGap[0], INK.leafGap[1], gap) : e;
}

/** Does a stored normal of this decoded length belong to foliage? */
export const isLeaf = (length: number) => length < INK.leafSplit;

/** Is this colour-target depth (0–1) empty sky, which keeps its own colour? */
export const isSky = (depth: number, hasGeometry: boolean) => !hasGeometry && depth >= INK.skyDepth;

const f = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : String(x));

export const NORMAL_VERTEX = /* glsl */ `
${BEND_GLSL}
varying vec3 vViewN;
varying float vDepth;
varying float vLeaf;
varying float vHeight;
void main() {
  vec3 p = position;
  vec3 n = normal;
  vec3 seed = vec3(0.0);
  #ifdef USE_INSTANCING
    seed = bendSeed(instanceMatrix);
  #endif
  if (aBend.w > 0.0) p = foliageJitter(p, normal, seed);
  vec4 local = vec4(p, 1.0);
  #ifdef USE_INSTANCING
    local = instanceMatrix * local;
    n = mat3(instanceMatrix) * n;
  #endif
  vec4 view = modelViewMatrix * local;
  vViewN = normalize(mat3(viewMatrix) * mat3(modelMatrix) * n);
  vLeaf = 0.0;
  if (aBend.w > 0.0) {
    // The crown's normal: no seams between its clumps.
    vec3 world = (modelMatrix * local).xyz;
    vViewN = normalize(mat3(viewMatrix) * (world - aBend.xyz));
    vLeaf = 1.0;
  }
  vDepth = -view.z;
  vHeight = length((modelMatrix * local).xyz) - ${GROUND_RADIUS.toFixed(1)};
  gl_Position = projectionMatrix * view;
}
`;

export const NORMAL_FRAGMENT = /* glsl */ `
varying vec3 vViewN;
varying float vDepth;
varying float vLeaf;
varying float vHeight;
${NEAR_FADE_GLSL}
void main() {
  if (nearFaded(vDepth, vHeight)) discard; // matches the colour pass: no outline of what dissolved
  float len = vLeaf > 0.5 ? ${f(INK.leafLength)} : 1.0;
  gl_FragColor = vec4(normalize(vViewN) * len * 0.5 + 0.5, vDepth);
}
`;

const QUAD_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export const COMPOSITE_FRAGMENT = /* glsl */ `
uniform sampler2D uColor;
uniform sampler2D uNormal;
uniform sampler2D uDepth;
uniform vec2 uTexel;
uniform vec3 uInk;
uniform float uWidth;
varying vec2 vUv;

float edgeAt(vec4 c, vec2 o) {
  vec4 s = texture2D(uNormal, vUv + o * uTexel * uWidth);
  if ((c.a > 0.0) != (s.a > 0.0)) return 1.0;            // silhouette against the sky
  if (c.a <= 0.0) return 0.0;
  float near = min(c.a, s.a);
  float gap = abs(c.a - s.a);
  float dd = gap / max(near, 1e-3);
  // Soft thresholds: the normal target has no MSAA, so hard steps would alias.
  float de = smoothstep(${INK.depthEdge} * 0.7, ${INK.depthEdge} * 1.4, dd);
  vec3 cn = c.xyz * 2.0 - 1.0;
  vec3 sn = s.xyz * 2.0 - 1.0;
  float cl = length(cn);
  float sl = length(sn);
  // Two foliage pixels: one crown, unless a real depth gap parts them.
  if (cl < ${f(INK.leafSplit)} && sl < ${f(INK.leafSplit)}) return de * smoothstep(${f(INK.leafGap[0])}, ${f(INK.leafGap[1])}, gap);
  float nd = 1.0 - dot(cn / max(cl, 1e-4), sn / max(sl, 1e-4));
  return max(de, smoothstep(${INK.normalEdge} * 0.7, ${INK.normalEdge} * 1.4, nd));
}

float uW;
float edgeAtW(vec4 c, vec2 o) { return edgeAt(c, o * uW); }

/* A gentle grade: a touch less saturation, shadows lifted toward teal, highlights warmed. */
vec3 grade(vec3 c) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 0.88);
  return mix(c * vec3(0.86, 0.97, 1.0) + vec3(0.02, 0.04, 0.05), c * vec3(1.03, 1.0, 0.95), smoothstep(0.15, 0.7, l));
}

void main() {
  vec4 color = texture2D(uColor, vUv);
  vec4 c = texture2D(uNormal, vUv);
  // Lines are heavier up close and settle to the base width with distance.
  float near = c.a > 0.0 ? c.a : 1e4;
  uW = mix(1.9, 1.0, smoothstep(8.0, 60.0, near));
  float e = 0.0;
  e = max(e, edgeAtW(c, vec2(1.0, 0.0)));
  e = max(e, edgeAtW(c, vec2(-1.0, 0.0)));
  e = max(e, edgeAtW(c, vec2(0.0, 1.0)));
  e = max(e, edgeAtW(c, vec2(0.0, -1.0)));
  // Lines thin toward the horizon but never vanish (landmarks stay drawn).
  float fade = max(${INK.fadeFloor.toFixed(2)}, 1.0 - smoothstep(${INK.fadeNear.toFixed(1)}, ${INK.fadeFar.toFixed(1)}, near));
  // The painted sky keeps its saturation: only geometry is graded.
  bool sky = c.a <= 0.0 && texture2D(uDepth, vUv).r >= ${INK.skyDepth};
  vec3 base = sky ? color.rgb : grade(color.rgb);
  gl_FragColor = vec4(mix(base, uInk, e * fade * ${INK.opacity.toFixed(2)}), 1.0);
  #include <colorspace_fragment>
}
`;

/** The normals + depth override material. */
export function createNormalMaterial(THREE: Three) {
  const mat = new THREE.ShaderMaterial({ vertexShader: NORMAL_VERTEX, fragmentShader: NORMAL_FRAGMENT });
  // Meshes without the attributes (ground, lion, life) must read as solid and
  // plain: an unbound attribute reads (0, 0, 0, 1) in WebGL, and w > 0 means foliage.
  // three types the field as its three built-ins, but reads any attribute name from it.
  const defaults: Record<string, number[]> = { ...mat.defaultAttributeValues, aBend: [0, 0, 0, 0], aMat: [0] };
  Object.assign(mat, { defaultAttributeValues: defaults });
  return mat;
}

export function createInk(THREE: Three, ink: THREE_NS.Color, samples: number) {
  // The colour target keeps its depth so the composite can find the sky (the sky dome writes none).
  const depth = new THREE.DepthTexture(1, 1);
  const color = new THREE.WebGLRenderTarget(1, 1, { samples, type: THREE.HalfFloatType, depthTexture: depth });
  const normal = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const normalMat = createNormalMaterial(THREE);
  const texel = new THREE.Vector2();
  const width = { value: 1 };
  const composite = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERTEX,
    fragmentShader: COMPOSITE_FRAGMENT,
    uniforms: { uColor: { value: color.texture }, uNormal: { value: normal.texture }, uDepth: { value: depth }, uTexel: { value: texel }, uInk: { value: ink }, uWidth: width },
    depthTest: false,
    depthWrite: false,
  });
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(tri, composite);
  quad.frustumCulled = false;
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const clear = new THREE.Color(0, 0, 0);

  return {
    setSize(w: number, h: number, pixel: number) {
      const W = Math.max(1, Math.round(w * pixel)), H = Math.max(1, Math.round(h * pixel));
      color.setSize(W, H);
      normal.setSize(W, H);
      texel.set(1 / W, 1 / H);
      width.value = Math.max(1, pixel * 0.9); // ~1 CSS px line
    },
    render(renderer: THREE_NS.WebGLRenderer, scene: THREE_NS.Scene, camera: THREE_NS.Camera) {
      renderer.setRenderTarget(color);
      renderer.render(scene, camera);
      const mask = camera.layers.mask;
      const bg = scene.background, fog = scene.fog;
      camera.layers.set(INK_LAYER);
      scene.overrideMaterial = normalMat;
      scene.background = null;
      scene.fog = null;
      renderer.setRenderTarget(normal);
      renderer.setClearColor(clear, 0);
      renderer.clear();
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
      scene.background = bg;
      scene.fog = fog;
      camera.layers.mask = mask;
      renderer.setRenderTarget(null);
      renderer.render(quad, ortho);
    },
    dispose() {
      [color, normal].forEach((t) => t.dispose());
      depth.dispose();
      [normalMat, composite].forEach((m) => m.dispose());
      tri.dispose();
    },
  };
}
