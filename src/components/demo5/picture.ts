/*
 * The photograph: shadows onto the ground, everybody, then the ground. Raw
 * WebGL2. It is told where people are; it decides nothing about them.
 */
import { CLIP, CLIP_SECONDS, FIGURE_GLSL, type Figures, PARTS, outfit } from './figures/figures';
import { type Person, STEP, turn, waveAt } from './crowd';
import { contactFragment, contactVertex, groundFragment, groundVertex, personFragment, personVertex, shadowFragment, shadowVertex } from './shaders';
import { COS, SHADOW, SIN, TALL } from './view';

/** A window onto the page, in CSS pixels, and how many device pixels each is drawn with. */
export type Frame = { left: number; top: number; width: number; height: number; ratio: number; scale: number };
export type Picture = {
  /** Draws, and says how many people are in it. */
  draw: (people: Person[], frame: Frame, between: number, time: number) => number;
  dispose: () => void;
};

const FLOATS = 10; // per person: iPlace, iPose, iMore
const AT = 13; // their attributes; the figures' own come first
const ROWS = 256; // different outfits per body

/** A number from 0 to 1 that is always the same for the same person. */
const own = (id: number, salt: number) => {
  let h = Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

export function createPicture(canvas: HTMLCanvasElement, figures: Figures): Picture | null {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  const program = (vertex: string, fragment: string) => {
    const p = gl.createProgram()!, shaders = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([type, source]) => {
      const s = gl.createShader(type as number)!;
      gl.shaderSource(s, source as string);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
    ['iPlace', 'iPose', 'iMore'].forEach((name, i) => gl.bindAttribLocation(p, AT + i, name));
    figures.attributes.forEach((a, i) => gl.bindAttribLocation(p, i, a.name));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(`demo 5: a shader would not build. ${gl.getProgramInfoLog(p)} ${shaders.map((s) => gl.getShaderInfoLog(s)).join(' ')}`);
    }
    shaders.forEach((s) => gl.deleteShader(s));
    const names = new Map<string, WebGLUniformLocation | null>();
    const at = (name: string) => {
      if (!names.has(name)) names.set(name, gl.getUniformLocation(p, name));
      return names.get(name)!;
    };
    return { p, at };
  };
  const shadow = program(shadowVertex(FIGURE_GLSL), shadowFragment);
  const contact = program(contactVertex, contactFragment);
  const ground = program(groundVertex, groundFragment);
  const body = program(personVertex(FIGURE_GLSL), personFragment);

  /* ── What does not change: bodies, poses, clothes ── */
  const texture = (inside: number, w: number, h: number, format: number, type: number, data: Float32Array<ArrayBuffer> | null, filter: number) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, inside, w, h, 0, format, type, data);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    return t;
  };
  const vertices = gl.createBuffer(), indices = gl.createBuffer(), instances = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, figures.vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, figures.indices, gl.STATIC_DRAW);
  const bones = texture(gl.RGBA32F, figures.bones.width, figures.bones.height, gl.RGBA, gl.FLOAT, figures.bones.data, gl.NEAREST);
  const kinds = figures.variants.length, parts = PARTS.length;
  const clothes = new Float32Array(parts * 4 * ROWS * kinds);
  for (let row = 0; row < ROWS * kinds; row++) {
    const c = outfit(row, Math.floor(row / ROWS));
    for (let i = 0; i < parts; i++) clothes.set(c.subarray(i * 3, i * 3 + 3), (row * parts + i) * 4);
  }
  const wardrobe = texture(gl.RGBA32F, parts, ROWS * kinds, gl.RGBA, gl.FLOAT, clothes, gl.NEAREST);

  const each = (first: number, count: number) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    for (let i = 0; i < count; i++) gl.vertexAttribPointer(AT + i, i < 2 ? 4 : 2, gl.FLOAT, false, FLOATS * 4, (first * FLOATS + i * 4) * 4);
  };
  const array = (count: number) => {
    const a = gl.createVertexArray()!;
    gl.bindVertexArray(a);
    for (let i = AT; i < AT + count; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribDivisor(i, 1);
    }
    return a;
  };
  const bodies = figures.variants.map((v) => v.lods.map((lod) => {
    const a = array(3);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    figures.attributes.forEach((t, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, t.size, gl[t.type], t.normalized, figures.stride, lod.baseVertex * figures.stride + t.offset);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    return { array: a, ...lod };
  }));
  const spots = array(1);
  each(0, 1);
  const nothing = array(0);

  /* ── The shadow map, as large as the picture ── */
  let map: WebGLTexture | null = null, w = 0, h = 0;
  const target = gl.createFramebuffer();
  const size = (width: number, height: number) => {
    if (width === w && height === h) return;
    w = canvas.width = width;
    h = canvas.height = height;
    gl.deleteTexture(map);
    map = texture(gl.RGBA8, w, h, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map, 0);
  };
  const use = ({ p, at }: typeof body, frame: Frame) => {
    gl.useProgram(p);
    gl.uniform4f(at('uView'), frame.left, frame.top, frame.width, frame.height);
    gl.uniform1f(at('uScale'), frame.scale);
  };
  const put = (unit: number, t: WebGLTexture | null) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
  };

  // Some bodies are common and some are rare: `share` says how much of the crowd each one is.
  const all = figures.variants.reduce((sum, v) => sum + v.share, 0);
  const chair = figures.variants.findIndex((v) => v.rig.extra === 'chair');
  const cast = (p: Person) => {
    if (p.wheels) return chair;
    if (p.home?.as !== undefined) return p.home.as % kinds;
    // In a street there is one at most; in the gathering, as many as there would be.
    let roll = own(p.look, 1) * (!p.street ? all : all - figures.variants[chair]!.share);
    const k = figures.variants.findIndex((v, i) => (!p.street || i !== chair) && (roll -= v.share) < 0);
    return k < 0 ? 0 : k;
  };
  const lists: Person[][] = figures.variants.map(() => []), firsts: number[] = [];
  let data = new Float32Array(0);
  const everybody = (pass: typeof body, frame: Frame, lod: number) => {
    use(pass, frame);
    gl.uniform1i(pass.at('uFigureBones'), 1);
    gl.uniform1i(pass.at('uWardrobe'), 2);
    lists.forEach((list, k) => {
      if (!list.length) return;
      const b = bodies[k]![Math.min(lod, bodies[k]!.length - 1)]!;
      gl.bindVertexArray(b.array);
      each(firsts[k]!, 3);
      gl.uniform1i(pass.at('uVariant'), k);
      gl.drawElementsInstanced(gl.TRIANGLES, b.indexCount, gl.UNSIGNED_SHORT, b.firstIndex * 2, list.length);
    });
  };

  /** Everyone who shows, or whose shadow does, written out for the graphics card. */
  const gather = (people: Person[], { left, top, width, height, scale }: Frame, between: number, time: number) => {
    const x0 = left / scale - 1, x1 = (left + width) / scale - SHADOW.x * TALL + 0.6;
    const z0 = top / (scale * SIN) - SHADOW.z * TALL - 0.6, z1 = (top + height) / (scale * SIN) + (TALL * COS) / SIN + 0.6;
    let n = 0;
    for (const l of lists) l.length = 0;
    for (const p of people) {
      if (p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1) continue;
      lists[cast(p)]!.push(p);
      n++;
    }
    if (n * FLOATS > data.length) data = new Float32Array(Math.ceil(n * 1.3) * FLOATS);
    let i = 0;
    lists.forEach((list, k) => {
      firsts[k] = i;
      for (const p of list) {
        const id = p.look, size = 0.95 + own(id, 2) * 0.1, beat = own(id, 4), still = p.talk && p.doing !== 'walk' ? 'talk' : 'stand';
        const since = p.hailed > 0 ? p.hailed + between * STEP : 0;
        data.set([
          p.px + (p.x - p.px) * between,
          p.pz + (p.z - p.pz) * between,
          p.ph + turn(p.ph, p.heading) * between,
          own(id, 3) < 0.5 ? -size : size,
          CLIP[still],
          ((time / CLIP_SECONDS[still]) * (0.85 + beat * 0.3) + beat * 17) % 1,
          // Two poses at a time: whoever waves has stopped walking.
          since ? CLIP.wave : CLIP.walk,
          since ? (since / CLIP_SECONDS.wave) % 1 : ((p.pw + (p.walked - p.pw) * between) / (figures.variants[k]!.stride * size) + beat) % 1,
          since ? waveAt(since) : p.pa + (p.stride - p.pa) * between,
          k * ROWS + Math.floor(own(id, 5) * ROWS),
        ], i++ * FLOATS);
      }
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * FLOATS), gl.DYNAMIC_DRAW);
    return n;
  };

  return {
    draw(people, frame, between, time) {
      size(Math.round(frame.width * frame.ratio), Math.round(frame.height * frame.ratio));
      const n = gather(people, frame, between, time);
      put(1, bones);
      put(2, wardrobe);
      put(0, null);

      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, w, h);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.blendEquation(gl.MAX);
      gl.colorMask(true, false, true, false);
      everybody(shadow, frame, 1);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.colorMask(false, true, false, false);
      use(contact, frame);
      gl.bindVertexArray(spots);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      gl.colorMask(true, true, true, true);
      gl.disable(gl.BLEND);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      put(0, map);
      gl.generateMipmap(gl.TEXTURE_2D);
      everybody(body, frame, 0);
      // The ground last: only where nobody stands in front of it.
      use(ground, frame);
      gl.uniform1f(ground.at('uRatio'), frame.ratio);
      gl.bindVertexArray(nothing);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      put(0, null);
      return n;
    },
    dispose() {
      for (const t of [bones, wardrobe, map]) gl.deleteTexture(t);
      for (const b of [vertices, indices, instances]) gl.deleteBuffer(b);
      for (const { p } of [shadow, contact, ground, body]) gl.deleteProgram(p);
      for (const a of [...bodies.flat().map((b) => b.array), spots, nothing]) gl.deleteVertexArray(a);
      gl.deleteFramebuffer(target);
    },
  };
}
