/**
 * Painted sky for "Morning on Morningside".
 *
 * Sky: a dome around the camera, graded by height relative to the local up
 * (the planet is small, so "up" changes as you walk), with flat, brushy
 * cloud shapes and a cooler underside, drifting slowly.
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
      void main() {
        vec3 d = normalize(vDir);
        vec3 up = normalize(uUp);
        float h = dot(d, up);
        // Sky: deep at the zenith, pale toward a warm-white horizon.
        vec3 c = mix(uHorizon, uTop, pow(smoothstep(-0.02, 0.45, h), 0.6));
        // Big cumulus: domain-warped low-frequency noise, cut with a crisp edge.
        vec3 drift = vec3(uTime * 0.004, 0.0, uTime * 0.003);
        // Clouds lie in horizontal masses: squash the domain along the local up.
        vec3 across = d - up * h; // ("flat" is a reserved word in GLSL)
        vec3 q = across * 2.4 + up * h * 4.0 + drift;
        vec3 warp = vec3(fbm(q * 1.3 + 3.1), fbm(q * 1.3 + 7.7), fbm(q * 1.3 + 1.9)) - 0.5;
        float f = fbm(q + warp * 0.9);
        float band = smoothstep(0.02, 0.2, h) * (1.0 - smoothstep(0.62, 0.9, h));
        // A dry-brush edge: the threshold wanders a little along the outline.
        float edge = 0.585 + (n3(q * 18.0) - 0.5) * 0.07;
        float body = ink(edge, f) * band;
        // A drawn rim: a thin darker teal line just inside each cloud's edge.
        float rim = (body - ink(edge + 0.022, f) * band);
        // Light from above: the top of each cloud bright, a flat cooler underside.
        float fu = fbm(q + up * 0.045 + warp * 0.9);
        float lit = ink(0.6, fu);
        vec3 cloud = mix(uCloudShade, uCloud, lit);
        // Wisps: long thin streaks low in the sky.
        // Wisps: stretched across the sky, not up it.
        float streak = ink(0.62, fbm(across * 1.4 + up * h * 14.0 + drift * 2.0)) * smoothstep(0.0, 0.08, h) * (1.0 - smoothstep(0.18, 0.3, h));
        c = mix(c, mix(uHorizon, uCloud, 0.8), streak * 0.7);
        c = mix(c, cloud, body);
        c = mix(c, uCloudShade * 0.82, clamp(rim, 0.0, 1.0) * 0.75);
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

