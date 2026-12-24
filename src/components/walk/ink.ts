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
 *
 * The ground writes its normal at a third length (`groundLength`) so the
 * composite can leave the planet's own limb uninked: the eye is so close to
 * so small a planet that its horizon is ~20 m off, and inked it read as a
 * heavy bar under the sky, the edge of a table. The ground melts into the
 * street layer there instead (ground.ts, horizon.ts). Objects standing on
 * the ground keep every line. The street layer itself (a backdrop ~200 m
 * off, beyond anything on the planet) gets a light outline: thinner and
 * paler than anything nearer.
 */
import { GROUND_RADIUS, NEAR_FADE_GLSL } from './fade';
import type * as THREE_NS from 'three';
import { BEND_GLSL, createCall, type Call } from './render';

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
  /**
   * Stored normal lengths past the solids' 1: the ground's, and the street
   * backdrop's; a decoded length above `groundSplit` is ground, above
   * `backdropSplit` backdrop. Only unfiltered texels are classified.
   */
  groundLength: 1.5,
  groundSplit: 1.25,
  backdropLength: 2.0,
  backdropSplit: 1.75,
  /** A vertex inks as ground within this many metres of the planet's radius, its normal pointing out of it. */
  groundHeight: 0.05,
  groundRadial: 0.995,
  /**
   * A vertex this many metres above the planet's radius is the street
   * backdrop (horizon.ts STREET rides ~90 m up, 200 m out); nothing standing
   * on the planet is half as tall.
   */
  backdropHeight: 50,
  /** The backdrop's line opacity (nearer lines run to 1; the sky side of any silhouette has `fadeFloor`). */
  backdropAlpha: 0.5,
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

/** Does a vertex `height` m above the planet's radius, its unit normal `radial` along the outward radius, ink as ground? */
export const inksAsGround = (height: number, radial: number) => Math.abs(height) < INK.groundHeight && radial > INK.groundRadial;

/** Does a stored normal of this decoded length belong to the ground? */
export const isGround = (length: number) => length > INK.groundSplit && length <= INK.backdropSplit;

/** Does a stored normal of this decoded length belong to the street backdrop? */
export const isBackdrop = (length: number) => length > INK.backdropSplit;

/** A normal-pass texel as the composite reads it: view depth (0 = nothing drawn) and decoded normal length. */
export type Texel = { depth: number; length: number };

/**
 * The opacity of an edge already found between a pixel `c` and its
 * neighbour `s`, as the composite weighs it: none where the nearer side is
 * the ground (its limb against the sky, the street or anything beyond; or
 * ground against ground, which only parts at grazing depth jumps), the
 * backdrop's light line where the nearer side is the street backdrop, and
 * the pixel's own distance fade otherwise. Objects standing on the ground
 * are the nearer side, so they keep their lines.
 */
export function lineAlpha(c: Texel, s: Texel, fade: number): number {
  const cFront = c.depth > 0 && (s.depth <= 0 || c.depth <= s.depth);
  const ground = (t: Texel) => t.depth > 0 && isGround(t.length);
  if (!cFront && ground(c)) return s.depth > 0 && s.depth < c.depth && !ground(s) ? fade : 0;
  const front = cFront ? c : s;
  if (ground(front)) return 0;
  return front.depth > 0 && isBackdrop(front.length) ? INK.backdropAlpha : fade;
}

/**
 * The composite's grade, for geometry only (the painted sky keeps its
 * colour): a touch more saturation, shadows pushed toward teal (weighted by
 * darkness, so highlights stay warm), highlights warmed. Linear colour.
 */
export const GRADE = {
  saturation: 1.04,
  shadowMul: [0.78, 0.95, 1.04],
  shadowLift: [0.0, 0.05, 0.07],
  /** Linear luminance over which the shadow push fades out. */
  shadow: [0.04, 0.32],
  warm: [1.03, 1.0, 0.95],
  /** Linear luminance over which the warmth fades in. */
  highlight: [0.35, 0.8],
} as const;
const LUMA = [0.2126, 0.7152, 0.0722] as const;

/** The grade on one linear colour, as the composite applies it. */
export function grade(rgb: readonly [number, number, number]): [number, number, number] {
  const l0 = rgb[0] * LUMA[0] + rgb[1] * LUMA[1] + rgb[2] * LUMA[2];
  const c = rgb.map((v) => l0 + (v - l0) * GRADE.saturation);
  const dark = 1 - smooth(GRADE.shadow[0], GRADE.shadow[1], l0);
  const warm = smooth(GRADE.highlight[0], GRADE.highlight[1], l0);
  return c.map((v, k) => {
    const shaded = v + (v * GRADE.shadowMul[k] + GRADE.shadowLift[k] - v) * dark;
    return shaded + (shaded * GRADE.warm[k] - shaded) * warm;
  }) as [number, number, number];
}

const f = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : String(x));
const v3 = (a: readonly number[]) => `vec3(${a.map(f).join(', ')})`;

export const NORMAL_VERTEX = /* glsl */ `
${BEND_GLSL}
#include <skinning_pars_vertex>
varying float vSolid;
varying vec3 vViewN;
varying float vDepth;
varying float vLeaf;
varying float vHeight;
varying float vGround;
varying float vBackdrop;
void main() {
  vec3 p = position;
  vec3 n = normal;
  vSolid = 0.0;
  #ifdef USE_SKINNING
    // The lion: its colour never dissolves at the lens, so neither do its lines (what hides behind it would be drawn over it).
    vSolid = 1.0;
    #include <skinbase_vertex>
    vec3 objectNormal = n;
    vec3 transformed = p;
    #include <skinnormal_vertex>
    #include <skinning_vertex>
    n = objectNormal;
    p = transformed;
  #endif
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
  vec3 wpos = (modelMatrix * local).xyz;
  vHeight = length(wpos) - ${GROUND_RADIUS.toFixed(1)};
  // The planet's surface: on its radius, facing out of it (props' low faces stand off it or face sideways).
  vGround = abs(vHeight) < ${f(INK.groundHeight)} && dot(normalize(mat3(modelMatrix) * n), normalize(wpos)) > ${f(INK.groundRadial)} ? 1.0 : 0.0;
  vBackdrop = vHeight > ${f(INK.backdropHeight)} ? 1.0 : 0.0;
  gl_Position = projectionMatrix * view;
}
`;

export const NORMAL_FRAGMENT = /* glsl */ `
varying float vSolid;
varying vec3 vViewN;
varying float vDepth;
varying float vLeaf;
varying float vHeight;
varying float vGround;
varying float vBackdrop;
${NEAR_FADE_GLSL}
void main() {
  if (vSolid < 0.5 && !nearInked(vDepth, vHeight)) discard; // what the colour pass dithers draws no line (fade.ts): no screen door of edges
  float len = vLeaf > 0.5 ? ${f(INK.leafLength)} : vGround > 0.5 ? ${f(INK.groundLength)} : vBackdrop > 0.5 ? ${f(INK.backdropLength)} : 1.0;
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
uniform float uSkyAlpha; // 0: the sky is the page (the hero's orb), 1: painted sky
varying vec2 vUv;

float gFade; // this pixel's line opacity, from its own distance

/* What an unfiltered texel is, by its stored normal's length (isGround, isBackdrop in ink.ts). */
float len2(vec4 t) { vec3 n = t.xyz * 2.0 - 1.0; return dot(n, n); }
bool groundAt(vec4 t) { float l = len2(t); return t.a > 0.0 && l > ${f(INK.groundSplit ** 2)} && l <= ${f(INK.backdropSplit ** 2)}; }
bool backdropAt(vec4 t) { return t.a > 0.0 && len2(t) > ${f(INK.backdropSplit ** 2)}; }

float rawEdge(vec4 c, vec4 s) {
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

/**
 * The edge toward the neighbour k texels along dir, times its line's opacity (lineAlpha in ink.ts):
 * none where the nearer side is the ground, light where it is the street backdrop.
 */
float edgeAt(vec4 c, vec2 dir, float k) {
  vec4 s = texture2D(uNormal, vUv + dir * uTexel * k);
  float e = rawEdge(c, s);
  if (e <= 0.0) return 0.0;
  vec4 fr = c;
  if (!(c.a > 0.0 && (s.a <= 0.0 || c.a <= s.a))) {
    // The neighbour reads nearer. The tap blends two texels (and the sky's clear value with them),
    // so look at it unfiltered: the texel at the tap's far end, where a neighbouring region lies.
    fr = texture2D(uNormal, (floor(vUv / uTexel + dir * ceil(k - 0.01)) + 0.5) * uTexel);
    // Over the ground, only something truly nearer that is not ground (an object standing on it) inks.
    if (groundAt(c)) return fr.a > 0.0 && fr.a < c.a && !groundAt(fr) ? e * gFade : 0.0;
  }
  if (groundAt(fr)) return 0.0; // the planet's own limb
  return e * (backdropAt(fr) ? ${f(INK.backdropAlpha)} : gFade);
}

/* The grade (grade() in ink.ts): a touch more saturation, shadows pushed toward teal, highlights warmed. */
vec3 grade(vec3 c) {
  float l = dot(c, ${v3(LUMA)});
  c = mix(vec3(l), c, ${f(GRADE.saturation)});
  c = mix(c, c * ${v3(GRADE.shadowMul)} + ${v3(GRADE.shadowLift)}, 1.0 - smoothstep(${f(GRADE.shadow[0])}, ${f(GRADE.shadow[1])}, l));
  return mix(c, c * ${v3(GRADE.warm)}, smoothstep(${f(GRADE.highlight[0])}, ${f(GRADE.highlight[1])}, l));
}

void main() {
  vec4 color = texture2D(uColor, vUv);
  vec4 c = texture2D(uNormal, vUv);
  // Lines are heavier up close and settle to the base width with distance; the backdrop and the sky take the base.
  float near = c.a > 0.0 && !backdropAt(c) ? c.a : 1e4;
  float k = mix(1.4, 0.8, smoothstep(8.0, 60.0, near)) * uWidth; // finer pen: was 1.9 → 1.0
  // Lines thin toward the horizon but never vanish (landmarks stay drawn).
  gFade = max(${INK.fadeFloor.toFixed(2)}, 1.0 - smoothstep(${INK.fadeNear.toFixed(1)}, ${INK.fadeFar.toFixed(1)}, near));
  float e = 0.0;
  e = max(e, edgeAt(c, vec2(1.0, 0.0), k));
  e = max(e, edgeAt(c, vec2(-1.0, 0.0), k));
  e = max(e, edgeAt(c, vec2(0.0, 1.0), k));
  e = max(e, edgeAt(c, vec2(0.0, -1.0), k));
  // The painted sky keeps its saturation: only geometry is graded.
  bool sky = c.a <= 0.0 && texture2D(uDepth, vUv).r >= ${INK.skyDepth};
  vec3 base = sky ? color.rgb : grade(color.rgb);
  float ia = e * ${INK.opacity.toFixed(2)};
  // Over the sky the canvas can be see-through (straight alpha): the planet floats on the page, its outline still drawn.
  float sa = sky ? uSkyAlpha : 1.0;
  float a = sa + ia * (1.0 - sa);
  vec3 rgb = (base * sa * (1.0 - ia) + uInk * ia) / max(a, 1e-4);
  gl_FragColor = vec4(rgb, a);
  #include <colorspace_fragment>
}
`;

/**
 * By night all is shade, which the grade would push to teal; and dark lines on dark stone are specks
 * once they are small, so they let go sooner with distance.
 */
export const NIGHT_COMPOSITE_FRAGMENT = COMPOSITE_FRAGMENT.replace('grade(color.rgb)', 'color.rgb').replace('float ia = e *', 'float ia = e * mix(0.9, 0.25, smoothstep(8.0, 34.0, near)) *');

/** The normals + depth override material; with `PLAYED` defined, the one whose crowns make way for him (render.ts). */
export function createNormalMaterial(THREE: Three, defines: Record<string, string> = {}) {
  const mat = new THREE.ShaderMaterial({ vertexShader: NORMAL_VERTEX, fragmentShader: NORMAL_FRAGMENT, defines });
  // Meshes without the attributes (ground, lion, life) must read as solid and
  // plain: an unbound attribute reads (0, 0, 0, 1) in WebGL, and w > 0 means foliage.
  // three types the field as its three built-ins, but reads any attribute name from it.
  const defaults: Record<string, number[]> = { ...mat.defaultAttributeValues, aBend: [0, 0, 0, 0], aMat: [0] };
  Object.assign(mat, { defaultAttributeValues: defaults });
  return mat;
}

/** `call`: what the parts' material is told of the lion (render.ts), so the lines bend with the leaves. */
export function createInk(THREE: Three, ink: THREE_NS.Color, samples: number, call: Call = createCall(THREE), graded = true) {
  // The colour target keeps its depth so the composite can find the sky (the sky dome writes none).
  const depth = new THREE.DepthTexture(1, 1);
  const color = new THREE.WebGLRenderTarget(1, 1, { samples, type: THREE.HalfFloatType, depthTexture: depth });
  const normal = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const normalMat = createNormalMaterial(THREE), playedMat = createNormalMaterial(THREE, { PLAYED: '' });
  Object.assign(playedMat.uniforms, { uPrey: call.uPrey, uPreyEye: call.uPreyEye });
  const texel = new THREE.Vector2();
  const width = { value: 1 };
  const skyAlpha = { value: 1 };
  const composite = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERTEX,
    fragmentShader: graded ? COMPOSITE_FRAGMENT : NIGHT_COMPOSITE_FRAGMENT,
    uniforms: { uColor: { value: color.texture }, uNormal: { value: normal.texture }, uDepth: { value: depth }, uTexel: { value: texel }, uInk: { value: ink }, uWidth: width, uSkyAlpha: skyAlpha },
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
    /** How much of the painted sky shows (0 = the page shows through around the world). */
    setSkyAlpha(a: number) {
      skyAlpha.value = Math.min(1, Math.max(0, a));
    },
    setSize(w: number, h: number, pixel: number) {
      const W = Math.max(1, Math.round(w * pixel)), H = Math.max(1, Math.round(h * pixel));
      color.setSize(W, H);
      normal.setSize(W, H);
      texel.set(1 / W, 1 / H);
      width.value = Math.max(1, pixel * 0.8); // a little under 1 CSS px
    },
    /**
     * Have the driver compile every program `render` will need, off the main thread; resolves when they are ready.
     * A program depends on the target it draws to, the fog, the lights the camera's layers see, and how a mesh is instanced.
     */
    async compile(renderer: THREE_NS.WebGLRenderer, scene: THREE_NS.Scene, looks?: { play(on: boolean): void }) {
      const camera = new THREE.PerspectiveCamera();
      renderer.setRenderTarget(color);
      const ready = [renderer.compileAsync(scene, camera)];
      looks?.play(true); // the parts he plays among, ready before anyone does
      if (looks) ready.push(renderer.compileAsync(scene, camera));
      looks?.play(false);
      const inked: [THREE_NS.Mesh, THREE_NS.Material | THREE_NS.Material[]][] = [];
      camera.layers.set(INK_LAYER);
      scene.traverse((o) => {
        const mesh = o as THREE_NS.Mesh;
        if (mesh.isMesh && mesh.layers.test(camera.layers)) inked.push([mesh, mesh.material]);
      });
      const fog = scene.fog;
      scene.fog = null;
      renderer.setRenderTarget(normal);
      for (const look of [normalMat, playedMat]) {
        for (const [mesh] of inked) mesh.material = look;
        for (const [mesh] of inked) ready.push(renderer.compileAsync(mesh, camera, scene));
      }
      for (const [mesh, material] of inked) mesh.material = material;
      scene.fog = fog;
      renderer.setRenderTarget(null);
      ready.push(renderer.compileAsync(quad, ortho));
      await Promise.all(ready);
      // three asks a program for its uniforms the first time it draws with it, and the answer waits for every frame the
      // GPU has queued: over 100 ms in the middle of a run, when a letter or a speed line first shows. Ask now.
      for (const p of renderer.info.programs ?? []) {
        p.getUniforms();
        p.getAttributes();
      }
    },
    render(renderer: THREE_NS.WebGLRenderer, scene: THREE_NS.Scene, camera: THREE_NS.Camera) {
      renderer.setRenderTarget(color);
      renderer.render(scene, camera);
      const mask = camera.layers.mask;
      const bg = scene.background, fog = scene.fog;
      camera.layers.set(INK_LAYER);
      scene.overrideMaterial = call.uPrey.value.w > 0 ? playedMat : normalMat;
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
      [normalMat, playedMat, composite].forEach((m) => m.dispose());
      tri.dispose();
    },
  };
}
