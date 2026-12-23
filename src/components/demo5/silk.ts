/* Draws the sheets. Raw WebGL2: two sheets at most, a shadow, and nothing else in the world. */
import { type Cloth, floorAt, shapeAt } from './cloth';
import { SHADOW_FRAGMENT, SHADOW_VERTEX, SHEET_FRAGMENT, SHEET_VERTEX, SHOW_FRAGMENT, STUDIO_FRAGMENT, WHOLE_VERTEX } from './shaders';
import { eyeFor, lampView, type View } from './view';

export type Sheet = { dye: [number, number, number]; ink: [number, number, number]; flip: boolean; hush: number; sheen: [white: number, strength: number] };
export type Quiet = [x: number, y: number, w: number, h: number][];
export type Moment = {
  top: number;
  /** Which moment of the recording the top sheet is at. */
  key: number;
  /** 1 lying still, 0 on the move. */
  calm: number;
  /** 1 while there is a sheet over the next one, falling to 0 as it clears. */
  above: number;
  /** Share of the full resolution, and samples of shadow. */
  scale: number;
  taps: number;
  time: number;
  idle: number;
  touch: { x: number; y: number; press: number; dx: number; dy: number };
};

const FINE = 5; // drawn points for each recorded one
const SHADE = 1536;

export type Silk = NonNullable<ReturnType<typeof createSilk>>;

export function createSilk(canvas: HTMLCanvasElement, cloth: Cloth, sheets: Sheet[]) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const build = (vertex: string, fragment: string) => {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
    }
    gl.bindAttribLocation(program, 0, 'aAt');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program) ?? 'program');
    const at: Record<string, WebGLUniformLocation> = {};
    for (let i = 0, n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) ?? 0; i < n; i++) {
      const name = gl.getActiveUniform(program, i)!.name;
      at[name] = gl.getUniformLocation(program, name)!;
    }
    return { program, at };
  };
  const sheet = build(SHEET_VERTEX, SHEET_FRAGMENT), shadow = build(SHADOW_VERTEX, SHADOW_FRAGMENT), studio = build(WHOLE_VERTEX, STUDIO_FRAGMENT), show = build(WHOLE_VERTEX, SHOW_FRAGMENT);

  const { nu, nv } = cloth, w = (nu - 1) * FINE + 1, h = (nv - 1) * FINE + 1;
  const spots = new Float32Array(w * h * 2), faces = new Uint32Array((w - 1) * (h - 1) * 6);
  for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++) { spots[o++] = i / (w - 1); spots[o++] = j / (h - 1); }
  for (let j = 0, o = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; faces.set([a, a + 1, a + w, a + 1, a + w + 1, a + w], o); o += 6; }
  gl.bindVertexArray(gl.createVertexArray());
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, spots, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);

  const texture = (filter: number) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k!, v!);
    return t;
  };
  const now = new Float32Array(nu * nv * 4), ground = new Uint8Array(cloth.gu * cloth.gv);
  const rest = texture(gl.NEAREST);
  shapeAt(cloth, 0, now);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, nu, nv, 0, gl.RGBA, gl.FLOAT, now);
  const shape = texture(gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, nu, nv, 0, gl.RGBA, gl.FLOAT, now);
  const floor = texture(gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cloth.gu, cloth.gv, 0, gl.RED, gl.UNSIGNED_BYTE, null);
  const shade = texture(gl.NEAREST);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADE, SHADE);
  const dark = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, dark);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shade, 0);
  gl.drawBuffers([gl.NONE]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const lights = texture(gl.LINEAR), room = gl.createFramebuffer();
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 256, 256);
  gl.bindFramebuffer(gl.FRAMEBUFFER, room);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, lights, 0);
  gl.viewport(0, 0, 256, 256);
  gl.useProgram(studio.program);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  // The picture is drawn aside, with smooth edges, as finely as the machine keeps up with; then shown full size.
  const picture = gl.createFramebuffer(), flat = gl.createFramebuffer(), colours = gl.createRenderbuffer(), depths = gl.createRenderbuffer();
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
  let seen: WebGLTexture | null = null;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const prints = sheets.map(() => {
    const t = texture(gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(1));
    gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  });
  const quiets: Quiet[] = sheets.map(() => []);
  let view: View = eyeFor(1), wide = 1, high = 1;

  const put = (p: typeof sheet, i: number, m: Moment, under: boolean) => {
    const { at } = p, s = sheets[i]!;
    gl.uniform2f(at.uGrid!, nu, nv);
    gl.uniform1f(at.uFlip!, s.flip ? -1 : 1);
    gl.uniform1f(at.uShift!, view.shift);
    gl.uniform1f(at.uTime!, m.time + i * 11);
    gl.uniform1f(at.uIdle!, m.idle);
    gl.uniform1f(at.uLift!, under ? -0.03 * m.above : 0);
    gl.uniform4f(at.uTouch!, m.touch.x, m.touch.y, m.touch.press * (under ? 0 : 1), 0.17);
    gl.uniform2f(at.uDrag!, m.touch.dx, m.touch.dy);
    gl.uniformMatrix4fv(at.uLamp!, false, lampView);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, under ? rest : shape);
    gl.uniform1i(at.uShape!, 0);
    if (p !== sheet) return;
    gl.uniformMatrix4fv(at.uView!, false, view.matrix);
    gl.uniform3fv(at.uEye!, view.eye);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, rest);
    gl.uniform1i(at.uRest!, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, prints[i]!);
    gl.uniform1i(at.uPrint!, 2);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, shade);
    gl.uniform1i(at.uShade!, 3);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, floor);
    gl.uniform1i(at.uFloor!, 4);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, lights);
    gl.uniform1i(at.uStudio!, 5);
    gl.uniform1i(at.uTaps!, m.taps);
    gl.uniform1f(at.uOver!, view.shift);
    gl.uniform3fv(at.uDye!, s.dye);
    gl.uniform3fv(at.uInk!, s.ink);
    gl.uniform1f(at.uUnder!, under ? (sheets[m.top]!.flip ? -1 : 1) : 0);
    gl.uniform1f(at.uCalm!, under ? 1 : m.calm);
    const q = new Float32Array(20);
    quiets[i]!.slice(0, 5).forEach((r, k) => q.set(r, k * 4));
    gl.uniform4fv(at['uQuiet[0]']!, q);
    gl.uniform1f(at.uHush!, s.hush);
    gl.uniform2fv(at.uSheen!, s.sheen);
    gl.uniform2fv(at.uSize!, cloth.size);
    gl.uniform2f(at.uPixels!, canvas.width, canvas.height);
  };
  const cover = () => gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_INT, 0);

  return {
    resize(width: number, height: number, ratio: number) {
      view = eyeFor(width / height);
      const w = Math.max(1, Math.round(width * ratio)), h = Math.max(1, Math.round(height * ratio));
      if (w === wide && h === high && seen) return;
      canvas.width = wide = w; canvas.height = high = h;
      gl.deleteTexture(seen);
      gl.activeTexture(gl.TEXTURE0);
      seen = texture(gl.LINEAR);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, flat);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, seen, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, picture);
      gl.bindRenderbuffer(gl.RENDERBUFFER, colours);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colours);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depths);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH24_STENCIL8, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, depths);
    },
    /** The words of a sheet, white on nothing, as large as the screen or larger; and where to lie calm under them. */
    print(i: number, words: HTMLCanvasElement, quiet: Quiet) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, prints[i]!);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, words);
      gl.generateMipmap(gl.TEXTURE_2D);
      quiets[i] = quiet;
    },
    dye(i: number, dye: Sheet['dye'], ink: Sheet['ink']) { sheets[i]!.dye = dye; sheets[i]!.ink = ink; },
    draw(m: Moment) {
      if (gl.isContextLost()) return false;
      const moving = m.key > 0 && m.top + 1 < sheets.length;
      // The two sheets are recorded facing the same way; the lamp and the floor follow the top one.
      shapeAt(cloth, m.key, now);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, shape);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, nu, nv, gl.RGBA, gl.FLOAT, now);
      floorAt(cloth, m.key, ground);
      gl.bindTexture(gl.TEXTURE_2D, floor);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cloth.gu, cloth.gv, gl.RED, gl.UNSIGNED_BYTE, ground);
      gl.enable(gl.DEPTH_TEST);

      gl.bindFramebuffer(gl.FRAMEBUFFER, dark);
      gl.viewport(0, 0, SHADE, SHADE);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(shadow.program);
      if (moving) { put(shadow, m.top + 1, m, true); cover(); }
      put(shadow, m.top, m, false);
      cover();

      const w = Math.max(1, Math.round(wide * m.scale)), h = Math.max(1, Math.round(high * m.scale));
      gl.bindFramebuffer(gl.FRAMEBUFFER, picture);
      gl.viewport(0, 0, w, h);
      const g = sheets[m.top]!.dye.map((c) => Math.pow(c, 1 / 2.2)) as [number, number, number];
      gl.clearColor(...g, 1);
      gl.clearStencil(0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      gl.useProgram(sheet.program);
      // The top sheet first, marking where it is, so that no light is worked out for cloth nobody sees.
      gl.enable(gl.STENCIL_TEST);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      gl.stencilFunc(gl.ALWAYS, 1, 1);
      put(sheet, m.top, m, false);
      cover();
      if (moving) {
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.stencilFunc(gl.EQUAL, 0, 1);
        put(sheet, m.top + 1, m, true);
        cover();
      }
      gl.disable(gl.STENCIL_TEST);
      gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, picture);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, wide, high);
      gl.useProgram(show.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, seen);
      gl.uniform1i(show.at.uPicture!, 0);
      gl.uniform2f(show.at.uUsed!, w / wide, h / high);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    },
  };
}
