/** The wall, the opening and the light: one full-screen fragment shader. No library. */
import { C_PATH, MARK } from '@/components/Logo';
import { DOOR, type Framing, approach, signedDistance, soften } from './field';

const SIZE = 768; // texels per side of the C's distance field
const SPAN = 1.6; // its side in mark heights

const FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 uRes, uLook, uEye;
uniform float uScale, uTime, uIn, uWarm, uNight;
uniform vec2 uLit;
uniform sampler2D uC;
out vec4 o;

float sdC(vec2 p) { return texture(uC, p / ${SPAN.toFixed(1)} + 0.5).r; }
float sdBar(vec2 p) {
  vec2 q = abs(p - vec2(${DOOR.x.toFixed(5)}, ${DOOR.y.toFixed(5)})) - vec2(${DOOR.hw.toFixed(5)}, ${DOOR.hh.toFixed(5)}) + ${DOOR.r.toFixed(5)};
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - ${DOOR.r.toFixed(5)};
}
float sd(vec2 p) { return min(sdC(p), sdBar(p)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

/* The light behind the wall: a field with no edges and nothing in it to focus on. s is the screen, -1..1. */
vec3 field(vec2 s) {
  float a = uTime * 0.07;
  float y = s.y * 0.5 + 0.5;
  y += 0.10 * sin(s.x * 1.3 + a * 2.0) + 0.07 * sin(s.x * 0.7 - a * 3.1 + 1.7);
  vec3 deep = mix(vec3(0.10, 0.34, 0.82), vec3(0.93, 0.36, 0.16), uWarm);
  vec3 mid  = mix(vec3(0.42, 0.68, 0.95), vec3(0.98, 0.62, 0.40), uWarm);
  vec3 pale = mix(vec3(0.90, 0.95, 0.985), vec3(1.00, 0.88, 0.76), uWarm);
  // Standing inside it, the eye adapts: the field pales so words can be read on it.
  deep = mix(deep, mid * 0.55 + pale * 0.45, uIn);
  mid = mix(mid, pale * 0.8 + mid * 0.2, uIn);
  vec3 c = mix(deep, mid, smoothstep(0.0, 0.55, y));
  return mix(c, pale, smoothstep(0.35, 1.1, y));
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 s = (px / uRes) * 2.0 - 1.0;
  vec2 p = uLook + (px - uRes * 0.5) / uScale;
  float e = 1.0 / uScale;
  float d = sd(p);
  // The bar lights before the C; between them the two glows meet softly.
  float uOpen = mix(uLit.y, uLit.x, smoothstep(-0.06, 0.06, sdC(p) - sdBar(p)));
  // At rest the whole sky of it shows within the mark; inside, it fills the view.
  vec3 light = mix(vec3(0.90), field(mix(vec2(p.x, p.y * 2.0), s, smoothstep(0.15, 0.85, uIn))), uOpen);

  /* The wall: white plaster in soft daylight. What leaves the opening lands on it wide and faint, never as a halo. */
  float day0 = 0.955 - 0.030 * s.y - 0.012 * s.x - 0.02 * dot(s, s) * 0.5;
  vec3 wall = vec3(1.0, 0.998, 0.99) * day0;
  float dw = max(d, 0.0);
  float spill = (0.20 * exp(-dw * 9.0) + 0.17 * exp(-dw * 2.6)) * uOpen;
  wall *= mix(vec3(1.0), light * 0.62 + 0.42, spill);
  // By night the same wall is nearly black, and what leaves the opening is all there is to see it by.
  vec3 dark = vec3(0.030, 0.036, 0.055) * day0 + light * vec3(1.0, 0.86, 0.80) * (0.30 * exp(-dw * 11.0) + 0.17 * exp(-dw * 3.6) + 0.05 * exp(-dw * 1.1));
  wall = mix(wall, dark, uNight);

  /* The opening: look through it to the reveal (the thickness of the wall) or past it to the light. */
  const float DEPTH = 0.115;
  float eyeH = 1.9 * (0.5 * uRes.y) / uScale;
  vec2 slope = (p - uLook - uEye * eyeH) / eyeH;
  float t = 0.006; // clear of the near edge, or its last pixels read as wall
  float k = 1.0 / max(length(slope), 1e-3);
  for (int i = 0; i < 48; i++) {
    float q = -sd(p + slope * t);
    if (q < 0.0002) break;
    t += max(q * k * 0.9, 0.0002);
    if (t > DEPTH) break;
  }
  // The far edge of the opening, measured rather than marched, so it is as clean as the near one.
  float far = smoothstep(-0.75 * e, 0.75 * e, sd(p + slope * DEPTH));
  vec3 inside = light;
  if (max(far, t < DEPTH * 0.97 ? 1.0 : 0.0) > 0.0) {
    float g = min(t / DEPTH, 1.0);
    vec2 n = vec2(sd(p + slope * t + vec2(0.004, 0.0)) - sd(p + slope * t - vec2(0.004, 0.0)), sd(p + slope * t + vec2(0.0, 0.004)) - sd(p + slope * t - vec2(0.0, 0.004)));
    n = -normalize(n + 1e-6);
    float day = 0.5 + 0.5 * dot(n, normalize(vec2(-0.45, -0.9)));
    vec3 near = vec3(0.97, 0.972, 0.97) * mix(0.87, 1.03, day);
    near = mix(near, light * mix(0.30, 0.55, day), uNight);
    inside = mix(light, mix(near, light * 0.9 + 0.13 * (1.0 - uNight), smoothstep(0.0, 1.0, g) * 0.92 * uOpen), max(far, t < DEPTH * 0.97 ? 1.0 : 0.0));
  }
  vec3 c = mix(inside, wall, smoothstep(-0.75 * e, 0.75 * e, d));
  // Passing through: the wall goes out of focus and then is light too, before it can flatten into stripes.
  c = mix(c, light, smoothstep(0.30, 0.56, uIn));
  // Fine noise: a gradient this slow would band without it.
  c += (hash(px + fract(uTime) * 61.0) - 0.5) * 0.014;
  o = vec4(c, 1.0);
}`;

const VERT = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

export type View = {
  /** 0 before the wall, 1 through it. */
  t: number;
  /** 0 morning blue, 1 evening. */
  warm: number;
  /** How lit the bar and the C are, 0 off, 1 on. */
  lit: readonly [bar: number, c: number];
  /** The way back out: the wall by night. */
  night: boolean;
  /** Where the mark rests on the screen. */
  frame: Framing;
  /** Reduced motion: the camera stays where it is, and the wall dissolves into the light and back. */
  still: boolean;
  time: number;
  /** The eye, −1…1 from straight ahead. */
  eye: readonly [number, number];
};
export type Light = { draw(v: View): void; resize(): void; dispose(): void };

/** The C, drawn once and measured. */
function measureC(): Float32Array {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const k = SIZE / SPAN / MARK.height;
  g.setTransform(k, 0, 0, k, SIZE / 2 - (MARK.width / 2) * k, SIZE / 2 - (MARK.height / 2) * k);
  g.fill(new Path2D(C_PATH));
  const px = g.getImageData(0, 0, SIZE, SIZE).data;
  const cover = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < cover.length; i++) cover[i] = px[i * 4 + 3]! / 255;
  return soften(signedDistance(cover, SIZE, SIZE), SIZE, SIZE).map((v) => (v * SPAN) / SIZE);
}

/** Null where there is no WebGL2. */
export function createLight(canvas: HTMLCanvasElement): Light | null {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(program, s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const at = (n: string) => gl.getUniformLocation(program, n);
  const u = { res: at('uRes'), look: at('uLook'), eye: at('uEye'), scale: at('uScale'), time: at('uTime'), in: at('uIn'), warm: at('uWarm'), lit: at('uLit'), night: at('uNight') };

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  // Half floats filter everywhere; full floats do not.
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, SIZE, SIZE, 0, gl.RED, gl.FLOAT, measureC());
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);

  let ratio = 1;
  const resize = () => {
    ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  resize();
  return {
    resize,
    draw(v) {
      const { width: w, height: h } = canvas;
      const c = approach(v.still ? 0 : v.t, w, h, v.frame);
      gl.uniform2f(u.res, w, h);
      gl.uniform2f(u.look, c.x, c.y);
      gl.uniform1f(u.scale, c.scale);
      gl.uniform2f(u.eye, v.eye[0], v.eye[1]);
      gl.uniform1f(u.time, v.time);
      gl.uniform1f(u.in, v.t);
      gl.uniform1f(u.warm, v.warm);
      gl.uniform2f(u.lit, v.lit[0], v.lit[1]);
      gl.uniform1f(u.night, v.night ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteTexture(tex);
      gl.deleteProgram(program);
    },
  };
}
