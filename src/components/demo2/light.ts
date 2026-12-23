/**
 * The wall, the opening and the room: one full-screen fragment shader. No library.
 * Direct sun, shadows, haze and reflections are worked out per pixel; light that
 * has bounced comes from room.bin (bake/bake.ts).
 */
import { C_PATH, MARK } from '@/components/Logo';
import { DOOR, type Shot, outline, sharpen, signedDistance, soften } from './field';
import { MAP, ROOM, SOURCES, SURFACES, WALL, sunMix, sunSlope } from './room';

const SIZE = 768; // texels per side of the C's distance field
const SPAN = 1.6; // its side in mark heights

const n = (x: number) => x.toFixed(5);
const { stair } = ROOM;

const FRAG = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform vec2 uRes, uShift, uLit, uSlope, uEdge;
uniform vec3 uCam, uLamp, uSky, uSun;
uniform vec4 uSunA;
uniform vec2 uSunB;
uniform float uWarm, uNight, uCloud, uFocus;
uniform sampler2D uC;
uniform sampler2DArray uMap;
out vec4 o;

const float WALL = ${n(WALL)}, X = ${n(ROOM.x)}, TOP = ${n(ROOM.top)}, FLOOR = ${n(ROOM.floor)}, END = ${n(ROOM.end)}, WELL = ${n(ROOM.well.z)}, LAMPS = ${n(ROOM.top - ROOM.well.up)};
const float STAIR = ${n(stair.z)}, RUN = ${n(stair.run)}, RISE = ${n(stair.rise)}, LANDING = ${n(ROOM.floor - stair.n * stair.rise)};

float sdC(vec2 p) { return textureLod(uC, p / ${SPAN.toFixed(1)} + 0.5, 0.0).r; }
float sdBar(vec2 p) {
  vec2 q = abs(p - vec2(${n(DOOR.x)}, ${n(DOOR.y)})) - vec2(${n(DOOR.hw)}, ${n(DOOR.hh)}) + ${n(DOOR.r)};
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - ${n(DOOR.r)};
}
float sd(vec2 p) { return min(sdC(p), sdBar(p)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y) - 0.5;
}
/* Trowelled plaster, at whatever scale a pixel can show: e is a pixel's width. */
float plaster(vec2 p, float e) {
  float s = 0.0, a = 0.5, f = 26.0;
  for (int i = 0; i < 6; i++) {
    s += a * noise(p * f) * (1.0 - smoothstep(0.15, 0.6, f * e));
    p = mat2(0.8, 0.6, -0.6, 0.8) * p + 3.7; f *= 2.3; a *= 0.72;
  }
  return s;
}

/* How much of the sun reaches a point behind the wall: is the way back to it through the mark, front and back?
   The further from the wall, the softer the edge. */
float sunlit(vec3 p, float soft) {
  vec2 q = p.xy - uSlope * p.z;
  float w = 0.0015 + (0.0075 + 0.03 * uCloud) * p.z + soft;
  return (1.0 - smoothstep(-w, w, max(sd(q), sd(q + uSlope * WALL))));
}

/* What the baker found at a texel, each source in its own colour. */
vec3 baked(float surface, vec2 uv) {
  uv = clamp(uv, vec2(${n(0.5 / MAP.w)}, ${n(0.5 / MAP.h)}), vec2(${n(1 - 0.5 / MAP.w)}, ${n(1 - 0.5 / MAP.h)}));
  vec4 a = texture(uMap, vec3(uv, surface * 2.0)), b = texture(uMap, vec3(uv, surface * 2.0 + 1.0));
  a = a * a * a; b = b * b * b;
  return uLamp * a.r + uSky * a.g + uSun * (dot(uSunA, vec4(a.ba, b.rg)) + dot(uSunB, b.ba));
}
float row(float z) { return 1.0 - pow(max(1.0 - (z - WALL) / (END - WALL), 0.0), ${n(1 / 1.6)}); }

/* A ray from inside the room to what it meets, and the light leaving there toward it. */
struct Hit { vec3 p, n, c; };
Hit room(vec3 r, vec3 d, float e, float soft) {
  float roof = d.y < 0.0 && r.z + d.z * (TOP - r.y) / d.y > WELL ? LAMPS : TOP;
  float tx = ((d.x < 0.0 ? -X : X) - r.x) / (abs(d.x) < 1e-5 ? (d.x < 0.0 ? -1e-5 : 1e-5) : d.x);
  float ty = ((d.y < 0.0 ? roof : FLOOR) - r.y) / (abs(d.y) < 1e-5 ? (d.y < 0.0 ? -1e-5 : 1e-5) : d.y);
  float tz = (END - r.z) / max(d.z, 1e-4);
  float t = min(tx, min(ty, tz));
  vec3 n = t == tz ? vec3(0, 0, -1) : t == ty ? vec3(0, d.y < 0.0 ? 1 : -1, 0) : vec3(d.x < 0.0 ? 1 : -1, 0, 0);
  if (r.z + d.z * t > STAIR && r.y + d.y * t > LANDING - 0.001) {
    // Up the stair, a step at a time: its face, then its top.
    for (int i = 0; i < ${stair.n}; i++) {
      float z0 = STAIR + float(i) * RUN, y0 = FLOOR - float(i + 1) * RISE;
      float a = (z0 - r.z) / d.z, y = r.y + d.y * a;
      if (y >= y0 && a > 0.0 && a < t) { t = a; n = vec3(0, 0, -1); break; }
      float b = (y0 - r.y) / d.y, z = r.z + d.z * b;
      if (d.y > 0.0 && b < t && z >= z0 && (z < z0 + RUN || i == ${stair.n - 1})) { t = b; n = vec3(0, -1, 0); break; }
    }
  }
  vec3 p = r + d * t;
  float px = e * t / max(abs(dot(n, d)), 0.05);
  vec3 c; float tone = 1.0, u = p.x / (2.0 * X) + 0.5, high = (p.y - TOP) / (FLOOR - TOP);
  if (n.z < 0.0) {
    c = baked(4.0, vec2(u, (p.y - LAMPS) / (FLOOR - LAMPS)));
    tone += 0.03 * plaster(p.xy, px);
  } else if (n.y != 0.0) {
    c = baked(n.y < 0.0 ? 0.0 : 1.0, vec2(u, row(p.z)));
    tone += 0.045 * plaster(p.xz + 7.0, px);
  } else {
    c = baked(d.x < 0.0 ? 2.0 : 3.0, vec2(high, row(p.z)));
    tone += 0.045 * plaster(p.zy + 3.0, px);
  }
  float facing = max(-dot(n, normalize(vec3(uSlope, 1.0))), 0.0);
  // In the floor, only the end wall's sun: the stair's, mirrored at its own foot, muddles the mark.
  if (soft > 0.0 && p.z < END - 0.001) facing *= 0.15;
  c += uSun * facing * sunlit(p, soft);
  return Hit(p, n, c * tone);
}

/* Everything seen from a point just behind the wall, haze included. */
vec3 inside(vec3 r, vec3 d, float e, vec2 px) {
  float l = length(d); d /= l;
  if (r.z < WALL + 0.001) r += d * ((WALL + 0.001 - r.z) / d.z);
  Hit h = room(r, d, e, 0.0);
  vec3 c = h.c;
  if (h.n.y < 0.0 && h.p.z < STAIR) {
    // A polished floor: the further off, the more of the room is in it.
    vec3 m = vec3(d.x, -d.y, d.z);
    m.xy += 0.004 * vec2(noise(h.p.xz * 9.0), noise(h.p.xz * 9.0 + 40.0));
    float f = 0.015 + 0.8 * pow(1.0 - clamp(d.y, 0.0, 1.0), 4.5);
    c = mix(c, room(h.p - vec3(0, 0.0005, 0), m, e * 4.0, 0.02).c, f);
  }
  // Haze: it holds the sun where the sun passes, and the lamps' colour with distance.
  float len = distance(r, h.p), jitter = fract(52.9829189 * fract(dot(px, vec2(0.06711056, 0.00583715)))), beam = 0.0;
  const int N = 18;
  for (int i = 0; i < N; i++) {
    vec3 q = r + d * len * (float(i) + jitter) / float(N);
    beam += sunlit(q, 0.012) * exp(-0.35 * q.z);
  }
  c *= exp(-0.05 * len);
  c += uSun * 0.09 * beam * len / float(N) + uLamp * 0.0022 * len;
  return c;
}
vec3 develop(vec3 c) { return pow(1.0 - exp(-c), vec3(0.53)); }

/* The glow the mark gives the wall round it, by height: what the old light behind it was, all of it. */
vec3 glow(float y) {
  vec3 deep = mix(vec3(0.10, 0.34, 0.82), vec3(0.93, 0.36, 0.16), uWarm);
  vec3 mid  = mix(vec3(0.42, 0.68, 0.95), vec3(0.98, 0.62, 0.40), uWarm);
  vec3 pale = mix(vec3(0.90, 0.95, 0.985), vec3(1.00, 0.88, 0.76), uWarm);
  return mix(mix(deep, mid, smoothstep(0.0, 0.55, y)), pale, smoothstep(0.35, 1.1, y));
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float e = 1.0 / (uFocus * uRes.y);
  // Straight ahead always, and the lens shifted, not tilted: what is upright stays upright.
  vec3 d = vec3((px - uRes * 0.5) * e - uShift, 1.0);
  vec3 c = vec3(0.0);
  float wallward = 0.0;

  if (uCam.z < 0.0) {
    vec2 p = uCam.xy - d.xy * uCam.z;
    float w = -uCam.z * e, dist = sd(p);
    wallward = smoothstep(-0.75 * w, 0.75 * w, dist);
    if (wallward > 0.0) {
      /* The wall: white plaster, the sun raking down it, the shade of a roof we never see. */
      float open = mix(uLit.y, uLit.x, smoothstep(-0.06, 0.06, sdC(p) - sdBar(p)));
      vec3 light = mix(vec3(0.90), glow(p.y + 0.5), open);
      float rough = plaster(p, w), lean = plaster(p + vec2(0.0035, 0.006), w) - rough;
      float edge = dot(p, normalize(vec2(1.0, 0.52))) - uEdge.x;
      float shade = smoothstep(-uEdge.y, uEdge.y, edge + 0.006 * rough);
      vec3 lit = vec3(1.0, 0.988, 0.962) * (0.965 - 0.05 * length(p - vec2(0.2, -0.2)) + 0.012 * rough - 0.09 * lean);
      vec3 cool = vec3(0.66, 0.735, 0.83) * (1.0 + 0.10 * p.y + 0.02 * rough);
      vec3 wall = mix(cool, lit, shade);
      float dw = max(dist, 0.0);
      wall *= mix(vec3(1.0), light * 0.62 + 0.42, (0.24 * exp(-dw * 11.0) + 0.15 * exp(-dw * 2.6)) * open);
      // By night the same wall is nearly black, and what leaves the opening is all there is to see it by.
      vec3 dark = vec3(0.030, 0.036, 0.055) + light * vec3(1.0, 0.86, 0.80) * (0.42 * exp(-dw * 12.0) + 0.22 * exp(-dw * 3.8) + 0.055 * exp(-dw * 1.1)) * (1.0 + 0.08 * rough - 0.22 * lean);
      c = mix(wall, dark, uNight);
    }
  }
  if (wallward < 1.0) {
    /* Through the opening: the thickness of the wall, or past it the room. */
    vec3 r = uCam.z < 0.0 ? uCam - d * uCam.z : uCam;
    float t = r.z < WALL ? 0.0 : WALL * 2.0, k = 1.0 / max(length(d.xy), 1e-3), left = WALL - r.z, near = 1.0;
    if (uCam.z < 0.0) t = 0.004;
    for (int i = 0; i < 56 && t < left; i++) {
      float q = -sd(r.xy + d.xy * t);
      if (q < 0.0002) break;
      t += max(q * k * 0.92, 0.0002);
    }
    vec2 back = r.xy + d.xy * left;
    // The far edge is measured rather than marched, so it is as clean as the near one.
    float w = max(WALL - uCam.z, 0.02) * e;
    float side = r.z >= WALL ? 0.0 : max(smoothstep(-0.75 * w, 0.75 * w, sd(back)), step(t, left * 0.98));
    vec3 through = vec3(0.0);
    if (side < 1.0) through = develop(inside(uCam.z < 0.0 ? r : uCam, d, e, px) * mix(uLit.y, uLit.x, smoothstep(-0.06, 0.06, sdC(r.xy) - sdBar(r.xy))));
    if (side > 0.0) {
      vec3 q = r + d * min(t, left);
      float g = clamp(q.z / WALL, 0.0, 1.0);
      vec2 m = -normalize(vec2(sd(q.xy + vec2(0.004, 0.0)) - sd(q.xy - vec2(0.004, 0.0)), sd(q.xy + vec2(0.0, 0.004)) - sd(q.xy - vec2(0.0, 0.004))) + 1e-6);
      float pw = max(q.z - uCam.z, 0.01) * e;
      float grain = plaster(vec2(q.x * abs(m.y) + q.y * abs(m.x), q.z) * 2.2, pw * 2.2);
      // Daylight from the front, the room's own light from the back, and the sun on whatever faces it.
      vec3 own = uLamp * (0.012 + 0.075 * g * g) + uSky * 0.02 + uSun * 0.03;
      vec3 day = mix(vec3(0.62, 0.70, 0.82), vec3(0.035), uNight) * pow(1.0 - g, 1.6) * 0.95;
      float face = max(dot(m, -normalize(vec3(uSlope, 1.0)).xy), 0.0);
      vec2 from = q.xy + m * 0.003 - uSlope * q.z;
      vec3 sun = 0.3 * uSun * face * (1.0 - smoothstep(-0.002, 0.004, sd(from))) * (1.0 - uNight);
      vec3 s = develop((own * uLit.x + day + sun) * (1.0 + 0.10 * grain));
      through = mix(through, s, side);
    }
    c = mix(through, c, wallward);
  }
  // Fine noise: a gradient this slow would band without it.
  c += (hash(px) - 0.5) * 0.012;
  o = vec4(c, 1.0);
}`;

const VERT = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

export type View = {
  shot: Shot;
  /** 0 morning blue, 1 evening. */
  warm: number;
  /** The sun's place on its way down (sunSlope) and its strength. */
  sun: readonly [place: number, strength: number];
  /** How strong the hidden lamps are, 1 by day. */
  lamps: number;
  /** A cloud over the sun: its light weaker and its edges softer, 0 to 1. */
  cloud: number;
  /** How lit the bar and the C are, 0 off, 1 on. */
  lit: readonly [bar: number, c: number];
  /** The wall by night. */
  night: boolean;
  /** The roof's shadow on the wall outside: where its edge falls. */
  shade: number;
};
export type Light = { /** Draws one picture, `w` by `h` CSS pixels. */ draw(v: View, w: number, h: number): void; /** Fewer pixels from now on. */ ease(): void; dispose(): void };

/** The light, red, green and blue, as strong as it leaves each source. */
const MORNING = { lamp: [2.9, 8.6, 27], sky: [3, 5.5, 10], sun: [4.2, 3.9, 3.5] };
const EVENING = { lamp: [27, 6, 2.4], sky: [11, 6, 4.5], sun: [6.5, 3.1, 1.3] };

export type Baked = { scale: Float32Array; maps: Uint8Array };
/** room.bin, unzipped: a scale for each source, then the pictures. */
export const unpack = (file: ArrayBuffer): Baked => {
  const head = SOURCES * 4;
  if (file.byteLength !== head + SURFACES.length * SOURCES * MAP.w * MAP.h) throw new Error('Not the room');
  return { scale: new Float32Array(file, 0, SOURCES), maps: new Uint8Array(file, head) };
};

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
  const line = outline(C_PATH).map(([x, y]) => [SIZE / 2 + (x - MARK.width / 2) * k, SIZE / 2 + (y - MARK.height / 2) * k] as const);
  return sharpen(soften(signedDistance(cover, SIZE, SIZE), SIZE, SIZE), SIZE, SIZE, line).map((v) => (v * SPAN) / SIZE);
}

/** Null where there is no WebGL2. */
export function createLight(canvas: HTMLCanvasElement, baked: Baked): Light | null {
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
  const at = (name: string) => gl.getUniformLocation(program, name);
  const u = { res: at('uRes'), shift: at('uShift'), cam: at('uCam'), warm: at('uWarm'), lit: at('uLit'), night: at('uNight'), cloud: at('uCloud'), focus: at('uFocus'), slope: at('uSlope'), edge: at('uEdge'), lamp: at('uLamp'), sky: at('uSky'), sun: at('uSun'), sunA: at('uSunA'), sunB: at('uSunB') };
  gl.uniform1i(at('uC'), 0);
  gl.uniform1i(at('uMap'), 1);

  const map = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, map);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, MAP.w, MAP.h, (SURFACES.length * SOURCES) / 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, baked.maps);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v);
  gl.activeTexture(gl.TEXTURE0);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  // Half floats filter everywhere; full floats do not.
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, SIZE, SIZE, 0, gl.RED, gl.FLOAT, measureC());
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);

  let ratio = 1, most = 2;
  return {
    ease() {
      most = Math.max(0.6, ratio * 0.78);
    },
    draw(v, w, h) {
      ratio = Math.min(devicePixelRatio || 1, most);
      const [wide, high] = [Math.max(1, Math.round(w * ratio)), Math.max(1, Math.round(h * ratio))];
      if (canvas.width !== wide || canvas.height !== high) {
        canvas.width = wide;
        canvas.height = high;
        gl.viewport(0, 0, wide, high);
      }
      // Blue goes first, so the turn from morning to evening is by way of coral, not candy pink.
      const mix = (a: readonly number[], b: readonly number[], k: number) => a.map((x, i) => (x + (b[i]! - x) * (i === 2 ? 1 - (1 - v.warm) ** 2.2 : v.warm)) * k) as [number, number, number];
      const [i, part] = sunMix(v.sun[0]);
      const suns = Array.from({ length: SOURCES - 2 }, (_, k) => (k === i ? 1 - part : k === i + 1 ? part : 0) * baked.scale[k + 2]!);
      // Each map is a fraction of its source's brightest texel; the scales in the file undo that.
      const [lamp, sky] = [mix(MORNING.lamp, EVENING.lamp, v.lamps), mix(MORNING.sky, EVENING.sky, 1)];
      gl.uniform2f(u.res, canvas.width, canvas.height);
      gl.uniform2f(u.shift, v.shot.shift[0], v.shot.shift[1]);
      gl.uniform3f(u.cam, v.shot.x, v.shot.y, v.shot.z);
      gl.uniform1f(u.warm, v.warm);
      gl.uniform2f(u.lit, v.lit[0], v.lit[1]);
      gl.uniform1f(u.night, v.night ? 1 : 0);
      gl.uniform1f(u.focus, v.shot.focus);
      gl.uniform1f(u.cloud, v.cloud);
      gl.uniform2fv(u.slope, sunSlope(v.sun[0]));
      gl.uniform2f(u.edge, v.shade, 0.012);
      gl.uniform3fv(u.lamp, lamp.map((x) => x * baked.scale[0]!));
      gl.uniform3fv(u.sky, sky.map((x) => x * baked.scale[1]!));
      gl.uniform3fv(u.sun, mix(MORNING.sun, EVENING.sun, v.sun[1]));
      gl.uniform4f(u.sunA, suns[0]!, suns[1]!, suns[2]!, suns[3]!);
      gl.uniform2f(u.sunB, suns[4]!, suns[5]!);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteTexture(tex);
      gl.deleteTexture(map);
      gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
