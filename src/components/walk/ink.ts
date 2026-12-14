/**
 * Ink outlines, after Messenger: the scene renders to a colour target, the
 * solid objects render again as normals + depth, and the composite draws a
 * clean, even-weight dark line wherever depth or normal jumps. Lines thin
 * and fade with distance so the horizon stays soft. No noise: the line is
 * drawn, not dithered.
 */
import type * as THREE_NS from 'three';

type Three = typeof THREE_NS;

export const INK_LAYER = 1;

/** Edge thresholds and fade distances (metres). */
export const INK = { depthEdge: 0.012, normalEdge: 0.35, fadeNear: 60, fadeFar: 200, fadeFloor: 0.3, opacity: 1.0 } as const;

const NORMAL_VERTEX = /* glsl */ `
varying vec3 vViewN;
varying float vDepth;
void main() {
  vec4 local = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    local = instanceMatrix * local;
    n = mat3(instanceMatrix) * n;
  #endif
  vec4 view = modelViewMatrix * local;
  vViewN = normalize(mat3(viewMatrix) * mat3(modelMatrix) * n);
  vDepth = -view.z;
  gl_Position = projectionMatrix * view;
}
`;

const NORMAL_FRAGMENT = /* glsl */ `
varying vec3 vViewN;
varying float vDepth;
void main() { gl_FragColor = vec4(normalize(vViewN) * 0.5 + 0.5, vDepth); }
`;

const QUAD_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const COMPOSITE_FRAGMENT = /* glsl */ `
uniform sampler2D uColor;
uniform sampler2D uNormal;
uniform vec2 uTexel;
uniform vec3 uInk;
uniform float uWidth;
varying vec2 vUv;

float edgeAt(vec4 c, vec2 o) {
  vec4 s = texture2D(uNormal, vUv + o * uTexel * uWidth);
  if ((c.a > 0.0) != (s.a > 0.0)) return 1.0;            // silhouette against the sky
  if (c.a <= 0.0) return 0.0;
  float near = min(c.a, s.a);
  float dd = abs(c.a - s.a) / max(near, 1e-3);
  float nd = 1.0 - dot(c.xyz * 2.0 - 1.0, s.xyz * 2.0 - 1.0);
  // Soft thresholds: the normal target has no MSAA, so hard steps would alias.
  return max(smoothstep(${INK.depthEdge} * 0.7, ${INK.depthEdge} * 1.4, dd), smoothstep(${INK.normalEdge} * 0.7, ${INK.normalEdge} * 1.4, nd));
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
  gl_FragColor = vec4(mix(grade(color.rgb), uInk, e * fade * ${INK.opacity.toFixed(2)}), 1.0);
  #include <colorspace_fragment>
}
`;

export function createInk(THREE: Three, ink: THREE_NS.Color, samples: number) {
  const color = new THREE.WebGLRenderTarget(1, 1, { samples, type: THREE.HalfFloatType });
  const normal = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const normalMat = new THREE.ShaderMaterial({ vertexShader: NORMAL_VERTEX, fragmentShader: NORMAL_FRAGMENT });
  const texel = new THREE.Vector2();
  const width = { value: 1 };
  const composite = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERTEX,
    fragmentShader: COMPOSITE_FRAGMENT,
    uniforms: { uColor: { value: color.texture }, uNormal: { value: normal.texture }, uTexel: { value: texel }, uInk: { value: ink }, uWidth: width },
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
      [normalMat, composite].forEach((m) => m.dispose());
      tri.dispose();
    },
  };
}
