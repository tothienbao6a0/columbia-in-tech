/**
 * Demo 3's renderer. A frame is: the air (tiny), the city (sharp, and its
 * distance for the cloud), the cloud (a quarter of the pixels), four frames of
 * cloud gathered into one, and the picture. No library.
 */
import { type Camera, type Vec3, pictureSize } from './flight';
import { BANK, CITY_SUN, LANDFALL, RANGE_SUN, bridgeAt, cityAt, cloudAround, lightAt, rockiesAt, thingAt } from './light';
import { ATMOSPHERE } from './shaders/atmosphere';
import { CITY, CITY_DEPTH, CITY_VERTEX, SHADOW, SHADOW_VERTEX } from './shaders/city';
import { CLOUDS, GATHER } from './shaders/clouds';
import { LAND, LAND_BOX, MOUNTAIN, MOUNTAIN_DEPTH, MOUNTAIN_VERTEX, NET } from './shaders/mountains';
import { HEIGHTS, VOLUME } from './shaders/noise';
import { MOST_WORDS, PICTURE } from './shaders/picture';
import { STRIDE, cityMesh, shadowView } from './skyline';

export type Scene = {
  day: number;
  intro: number;
  time: number;
  still: boolean;
  camera: Camera;
  /** The viewer's head, a little off centre. */
  lean: [number, number];
  /** Words over the sky: where each ends, in CSS pixels down, and how far they show. */
  words: { bottom: number; shown: number }[];
  /** Where the footer begins, in CSS pixels down. */
  foot: number;
};
export type Sky = {
  /** False until the first picture is up: shaders build and noise is drawn a step at a time. */
  draw(scene: Scene): boolean;
  resize(): void;
  /** Cloud pixels against full size, for whoever measures. */
  readonly quality: number;
  dispose(): void;
};

const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n';
const SCREEN = `out vec2 v;
void main() { v = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0; gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0); }`;
const SHADOW_SIZE = 2048, VOLUME_SIZE = 128, MAP_SIZE = 1024, LAND_SIZE = [2048, 1490] as const, SLICES = 16;
const AIR: [number, number] = [160, 128];
/** With reduced motion we do not fly there: this is how far off the range stands. */
const STILL_RANGE = 4;
/** The least the cloud may be drawn at before the picture goes soft. */
const LEAST = 0.45;
const JITTER = [[-0.5, -0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, 0.5]] as const;

type Value = number | readonly number[] | Float32Array | WebGLTexture;
type Program = { program: WebGLProgram; uniforms: Map<string, { at: WebGLUniformLocation; type: number }> };

/** Null where there is no WebGL2 that can draw to float textures. */
export function createSky(canvas: HTMLCanvasElement): Sky | null {
  const context = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!context || context.isContextLost() || !context.getExtension('EXT_color_buffer_float')) return null;
  const gl = context;
  const parallel = gl.getExtension('KHR_parallel_shader_compile');

  /* ── Programs: all started at once, finished when the driver is done with them ── */
  const started = Object.entries({
    volume: [SCREEN, VOLUME], heights: [SCREEN, HEIGHTS], air: [SCREEN, ATMOSPHERE], clouds: [SCREEN, CLOUDS], gather: [SCREEN, GATHER],
    picture: [SCREEN, PICTURE], city: [CITY_VERTEX, CITY], cityDepth: [CITY_VERTEX, CITY_DEPTH], shadow: [SHADOW_VERTEX, SHADOW],
    land: [SCREEN, LAND], mountains: [MOUNTAIN_VERTEX, MOUNTAIN], mountainsDepth: [MOUNTAIN_VERTEX, MOUNTAIN_DEPTH],
  }).map(([name, sources]) => {
    const program = gl.createProgram();
    const shaders = sources.map((source, i) => {
      const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!;
      gl.shaderSource(shader, HEAD + source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      return shader;
    });
    gl.linkProgram(program);
    return { name, program, shaders };
  });
  const programs = new Map<string, Program>();
  /** True once every program is linked. Asking a program how it went waits for it, so ask only when it says it is done. */
  const built = () => {
    if (programs.size === started.length) return true;
    if (parallel && started.some(({ program }) => !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR))) return false;
    for (const { name, program, shaders } of started) {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
        throw new Error(`demo 3, ${name}: ${shaders.map((s) => gl.getShaderInfoLog(s)).join('')}${gl.getProgramInfoLog(program)}`);
      }
      shaders.forEach((s) => gl.deleteShader(s));
      const uniforms: Program['uniforms'] = new Map();
      for (let i = 0, n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) ?? 0; i < n; i++) {
        const info = gl.getActiveUniform(program, i)!;
        uniforms.set(info.name.replace('[0]', ''), { at: gl.getUniformLocation(program, info.name)!, type: info.type });
      }
      programs.set(name, { program, uniforms });
    }
    return true;
  };
  /** Selects a program and gives it whichever of these values it asks for. */
  const use = (name: string, values: Record<string, Value>) => {
    const { program, uniforms } = programs.get(name)!;
    gl.useProgram(program);
    let unit = 0;
    for (const [key, { at, type }] of uniforms) {
      const value = values[key];
      if (value === undefined) throw new Error(`demo 3, ${name}: no value for ${key}`);
      if (type === gl.SAMPLER_2D || type === gl.SAMPLER_3D || type === gl.SAMPLER_2D_SHADOW) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(type === gl.SAMPLER_3D ? gl.TEXTURE_3D : gl.TEXTURE_2D, value as WebGLTexture);
        gl.uniform1i(at, unit++);
      } else if (type === gl.INT) gl.uniform1i(at, value as number);
      else if (type === gl.FLOAT) typeof value === 'number' ? gl.uniform1f(at, value) : gl.uniform1fv(at, value as Float32Array);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(at, value as Float32Array);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(at, value as Float32Array);
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(at, value as Float32Array);
      else if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(at, false, value as Float32Array);
    }
  };

  /* ── Things to draw into ── */
  const texture = (w: number, h: number, format: number, filter: number, tiled = false) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, tiled ? Math.log2(w) + 1 : 1, format, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, tiled ? gl.LINEAR_MIPMAP_LINEAR : filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, tiled ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return t;
  };
  const target = (...textures: WebGLTexture[]) => {
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    textures.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return { frame, textures };
  };
  const screen = gl.createVertexArray();
  const fill = (frame: WebGLFramebuffer | null, w: number, h: number) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const volume = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D, volume);
  gl.texStorage3D(gl.TEXTURE_3D, Math.log2(VOLUME_SIZE) + 1, gl.RGBA8, VOLUME_SIZE, VOLUME_SIZE, VOLUME_SIZE);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const slices = gl.createFramebuffer();
  const heights = target(texture(MAP_SIZE, MAP_SIZE, gl.RGBA16F, gl.LINEAR, true));
  const air = target(texture(...AIR, gl.RGBA16F, gl.LINEAR));

  // The city is built when it is first drawn, and let go once we have left it.
  let town: { shape: WebGLVertexArrayObject; points: WebGLBuffer; count: number; shadow: WebGLTexture; turn: number[]; move: number[] } | null = null;
  const buildTown = () => {
    const mesh = cityMesh(), shape = gl.createVertexArray(), points = gl.createBuffer();
    gl.bindVertexArray(shape);
    gl.bindBuffer(gl.ARRAY_BUFFER, points);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    [3, 3, 2, 2].reduce((from, size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRIDE * 4, from * 4);
      return from + size;
    }, 0);
    // The light stands still while we pass, so the shadows are drawn once.
    const { turn, move } = shadowView(mesh, CITY_SUN), count = mesh.length / STRIDE, frame = gl.createFramebuffer();
    const shadow = texture(SHADOW_SIZE, SHADOW_SIZE, gl.DEPTH_COMPONENT24, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadow, 0);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.enable(gl.DEPTH_TEST);
    gl.clearBufferfv(gl.DEPTH, 0, [1]);
    use('shadow', { uCityTurn: turn, uCityMove: move });
    gl.drawArrays(gl.TRIANGLES, 0, count);
    gl.disable(gl.DEPTH_TEST);
    gl.deleteFramebuffer(frame);
    return { shape, points, count, shadow, turn, move };
  };

  // The mountains too: a map of heights, and one long strip of triangles, row after row.
  let range: { map: WebGLTexture; shape: WebGLVertexArrayObject; order: WebGLBuffer; row: number } | null = null;
  const buildRange = () => {
    const [across, along] = NET, row = across * 2 + 2, order = new Uint32Array((along - 1) * row);
    for (let z = 0, i = 0; z + 1 < along; z++) {
      for (let x = 0; x < across; x++) {
        order[i++] = z * across + x;
        order[i++] = (z + 1) * across + x;
      }
      // Over to the next row by triangles with no area.
      order[i++] = (z + 2) * across - 1;
      order[i++] = (z + 1) * across;
    }
    const shape = gl.createVertexArray(), buffer = gl.createBuffer();
    gl.bindVertexArray(shape);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
    const { frame, textures } = target(texture(...LAND_SIZE, gl.RGBA16F, gl.LINEAR));
    gl.bindVertexArray(screen);
    use('land', {});
    fill(frame, ...LAND_SIZE);
    gl.deleteFramebuffer(frame);
    return { map: textures[0]!, shape, order: buffer, row };
  };

  /* ── Sizes ── */
  type Sized = {
    w: number; h: number; // the gathered cloud
    raw: ReturnType<typeof target>; past: ReturnType<typeof target>[];
    city: ReturnType<typeof target>; standing: ReturnType<typeof target>;
    smooth: WebGLFramebuffer; buffers: WebGLRenderbuffer[];
  };
  let sized: Sized | null = null, quality = 1, fresh = true;
  const drop = () => {
    if (!sized) return;
    for (const t of [sized.raw, ...sized.past, sized.city, sized.standing]) {
      gl.deleteFramebuffer(t.frame);
      t.textures.forEach((x) => gl.deleteTexture(x));
    }
    gl.deleteFramebuffer(sized.smooth);
    sized.buffers.forEach((b) => gl.deleteRenderbuffer(b));
    sized = null;
  };
  const resize = () => {
    drop();
    const size = pictureSize({ w: canvas.clientWidth, h: canvas.clientHeight }, devicePixelRatio, quality), w = size.cloudW, h = size.cloudH;
    canvas.width = size.w;
    canvas.height = size.h;
    const half = (filter: number) => texture(w / 2, h / 2, gl.RGBA16F, filter), full = () => texture(w, h, gl.RGBA16F, gl.LINEAR);
    // Buildings are all edges: drawn with four samples a pixel, then folded into a texture.
    const smooth = gl.createFramebuffer(), buffers = [gl.RGBA16F, gl.DEPTH_COMPONENT24].map((format, i) => {
      const buffer = gl.createRenderbuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, smooth);
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, format, canvas.width, canvas.height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, i ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, buffer);
      return buffer;
    });
    const standing = target(texture(w / 2, h / 2, gl.R16F, gl.NEAREST)), depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w / 2, h / 2);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    sized = {
      w, h, standing, smooth, buffers: [...buffers, depth],
      raw: target(half(gl.LINEAR), half(gl.LINEAR), half(gl.NEAREST)),
      past: [target(full(), full()), target(full(), full())],
      city: target(texture(canvas.width, canvas.height, gl.RGBA16F, gl.LINEAR)),
    };
    fresh = true;
  };

  /* ── Getting ready, a little each frame ── */
  let slice = -1;
  const ready = () => {
    if (slice >= VOLUME_SIZE) return true;
    if (!built()) return false;
    gl.bindVertexArray(screen);
    if (slice < 0) {
      use('heights', {});
      fill(heights.frame, MAP_SIZE, MAP_SIZE);
      gl.bindTexture(gl.TEXTURE_2D, heights.textures[0]!);
      gl.generateMipmap(gl.TEXTURE_2D);
      resize();
      slice = 0;
      return false;
    }
    for (const last = slice + SLICES; slice < last; slice++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, slices);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, volume, 0, slice);
      use('volume', { uSlice: (slice + 0.5) / VOLUME_SIZE });
      fill(slices, VOLUME_SIZE, VOLUME_SIZE);
    }
    if (slice < VOLUME_SIZE) return false;
    gl.bindTexture(gl.TEXTURE_3D, volume);
    gl.generateMipmap(gl.TEXTURE_3D);
    return true;
  };

  /* ── Keeping up: if frames come late, draw less cloud ── */
  let gaps: number[] = [], before = 0, frames = 0;
  const pace = () => {
    const now = performance.now(), gap = now - before;
    before = now;
    // A pause (another tab, a long task) says nothing about the graphics card.
    // Nor do the first frames, while the page is still loading.
    if (++frames > 60 && gap < 200) gaps.push(gap);
    if (frames < 120 || gaps.length < 40) return;
    const middle = gaps.sort((a, b) => a - b)[20]!;
    gaps = [];
    if (middle > 19 && quality > LEAST) {
      quality = Math.max(LEAST, quality * 0.85);
      resize();
    }
  };

  const words = new Float32Array(MOST_WORDS), wordsShown = new Float32Array(MOST_WORDS);
  let eyeBefore: Vec3 = [0, 0, 0], viewBefore: number[] = [], fovBefore: [number, number] = [1, 1], turn = 0, count = 0;

  const draw = (scene: Scene): boolean => {
    if (gl.isContextLost() || !ready()) return false;
    const { day, camera, time, still, lean } = scene, { w, h, raw, past, city, standing, smooth } = sized!;
    const css = [canvas.clientWidth, canvas.clientHeight], aspect = css[0]! / css[1]!;
    const light = lightAt(day, camera), around = cloudAround(day, scene.intro, still), thing = thingAt(day);
    const sin = Math.sin(camera.pitch), cos = Math.cos(camera.pitch);
    const tip = Math.sin(camera.roll), level = Math.cos(camera.roll);
    // Right, up, forward: the nose lifted, then the wings tipped.
    const view = [level, -tip * cos, tip * sin, tip, level * cos, -level * sin, 0, sin, cos];
    const drift = time * 0.035;
    const eye: Vec3 = [camera.x + lean[0], camera.y + lean[1], camera.z + drift];
    // We drift towards the city while nobody scrolls, but not all the way into it.
    const town_z = camera.z + Math.max(0, drift - 0.8);
    const town_ = cityAt(day, aspect, still), span = bridgeAt(day, aspect, still);

    wordsShown.fill(0);
    scene.words.slice(0, MOST_WORDS).forEach(({ bottom, shown }, i) => {
      words[i] = bottom;
      wordsShown[i] = shown;
    });

    const jitter = JITTER[count & 3]!;
    const now = past[turn]!, then = past[(turn ^= 1)]!;
    const all: Record<string, Value> = {
      uSky: air.textures[0]!, uVolume: volume, uHeights: heights.textures[0]!, uStanding: standing.textures[0]!, uStood: city.textures[0]!,
      uSun: light.sun, uSunlight: light.sunlight, uShade: light.shade, uSkyLow: light.skyLow, uSkyHigh: light.skyHigh, uHorizon: light.horizon,
      uExposure: light.exposure, uSunHeight: camera.sun.height, uHaze: light.haze, uSaturation: light.saturation, uFilter: light.filter,
      uGlow: (day < 3 ? [0.98, 0.9, 0.86] : [1.25, 0.86, 0.66]).map((x) => x * around.white * 1.25),
      uSwell: around.swell, uWalls: around.walls, uBank: BANK,
      uCalm: 1,
      uEye: eye, uView: view, uFov: camera.fov, uTime: time, uDensity: 30, uFrame: count % 64,
      uSize: [w, h], uJitter: jitter, uCss: css, uPixels: [canvas.width, canvas.height],
      uThing: thing, uThingShown: thing === 2 ? town_.shown : thing === 3 ? rockiesAt(day, still) : span.shown,
      uCity: [town_.x, town_z + town_.ahead], uCitySun: CITY_SUN, uRangeSun: RANGE_SUN,
      uClearing: thing === 2 ? [town_.x + 1.5, town_z + town_.ahead + 2, 11] : [0, 0, 0],
      uBridge: [span.x, eye[2] + span.ahead, ...span.along],
      uFoot: scene.foot, uWords: words, uWordsShown: wordsShown,
      uCloud: raw.textures[0]!, uFront: raw.textures[1]!, uDepth: raw.textures[2]!, uCloudBefore: then.textures[0]!, uFrontBefore: then.textures[1]!,
      uEyeBefore: eyeBefore, uViewBefore: viewBefore.length ? viewBefore : view, uFovBefore: fovBefore, uReset: fresh || !viewBefore.length ? 1 : 0,
    };

    gl.bindVertexArray(screen);
    use('air', all);
    fill(air.frame, ...AIR);

    // Made ready while the opening still plays, so that nothing stops when we get there.
    if (count > 90) range ??= buildRange();
    if (thing !== 1) {
      let draw: () => void, middle: number;
      if (thing === 2) {
        const { shape, count, shadow, turn, move } = (town ??= buildTown());
        Object.assign(all, { uShadow: shadow, uCityTurn: turn, uCityMove: move });
        gl.bindVertexArray(shape);
        draw = () => gl.drawArrays(gl.TRIANGLES, 0, count);
        middle = town_.ahead + 1;
      } else {
        const { shape, map, row } = (range ??= buildRange()), rows = NET[1] - 1;
        const land = camera.z + Math.max(0, drift - 0.8) + (still ? STILL_RANGE : LANDFALL - camera.z);
        Object.assign(all, { uLand: map, uLandAt: land });
        gl.bindVertexArray(shape);
        // Nothing behind us.
        const from = Math.min(rows - 1, Math.max(0, Math.floor(((eye[2] - land - LAND_BOX[1]) / LAND_BOX[3]) * rows)));
        draw = () => gl.drawElements(gl.TRIANGLE_STRIP, (rows - from) * row, gl.UNSIGNED_INT, from * row * 4);
        middle = Math.max(3, land + 6 - eye[2]);
      }
      const name = thing === 2 ? 'city' : 'mountains';
      gl.enable(gl.DEPTH_TEST);
      const pass = (program: string, frame: WebGLFramebuffer, pw: number, ph: number, clear: number[]) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
        gl.viewport(0, 0, pw, ph);
        gl.clearBufferfv(gl.COLOR, 0, clear);
        gl.clearBufferfv(gl.DEPTH, 0, [1]);
        use(program, all);
        draw();
      };
      // Where nothing stands the cloud splits at the usual distance, or a bright line shows around each thing.
      pass(`${name}Depth`, standing.frame, w / 2, h / 2, [-Math.max(1, middle), 0, 0, 1]);
      pass(name, smooth, canvas.width, canvas.height, [0, 0, 0, 0]);
      gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, smooth);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, city.frame);
      gl.blitFramebuffer(0, 0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindVertexArray(screen);
    }

    use('clouds', all);
    fill(raw.frame, w / 2, h / 2);
    use('gather', all);
    fill(now.frame, w, h);
    all.uCloud = now.textures[0]!;
    all.uFront = now.textures[1]!;
    use('picture', all);
    fill(null, canvas.width, canvas.height);
    eyeBefore = eye;
    viewBefore = view;
    fovBefore = camera.fov;
    fresh = false;
    count++;
    pace();
    return true;
  };

  return {
    draw,
    resize: () => void (sized && resize()),
    get quality() {
      return quality;
    },
    dispose() {
      drop();
      for (const t of [heights, air]) {
        gl.deleteFramebuffer(t.frame);
        t.textures.forEach((x) => gl.deleteTexture(x));
      }
      gl.deleteTexture(volume);
      gl.deleteFramebuffer(slices);
      gl.deleteVertexArray(screen);
      if (town) {
        gl.deleteVertexArray(town.shape);
        gl.deleteBuffer(town.points);
        gl.deleteTexture(town.shadow);
      }
      if (range) {
        gl.deleteVertexArray(range.shape);
        gl.deleteBuffer(range.order);
        gl.deleteTexture(range.map);
      }
      started.forEach(({ program }) => gl.deleteProgram(program));
    },
  };
}
