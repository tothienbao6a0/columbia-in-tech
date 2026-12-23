/*
 * The picture: linen, the window's light with leaves in it, the still lifes
 * and the cards. WebGL2, no library. It is told where everything is and draws;
 * light.ts and layout.ts decide.
 */
import { type Branch, LEAF, leaves } from './light';
import { CARD_F, CARD_V, GROUND_F, GROUND_V, LEAF_F, LEAF_V, PANES, SCREEN, STILL_F, STILL_V, WEAVE } from './shaders';

/** A still life, rendered under the sky alone, under the sun alone, and as a shape: what is solid, how high, what is glass. */
export type Still = { sky: string; sun: string; shape: string };
/** Everything in cm on the page. */
export type Scene = {
  /** Panes of sunlight: middle and half size across the light (light.ts, uncast). */
  panes: [a: number, b: number, halfA: number, halfB: number][];
  branches: Branch[];
  /** Where each still life lies, in the order they were loaded; null when it is put away. */
  stills: ({ x: number; y: number; w: number; h: number } | null)[];
  /** Per card: middle, half size, turn, and which of the four it is. */
  cards: Float32Array;
  /** Where on the page the sun is low and gold, and how far around. */
  late: [y: number, reach: number];
};
export type Frame = { bandTop: number; bandHeight: number; width: number; cm: number; time: number; ratio: number };
export const CARD = 6;
/** What a full-strength pixel stands for in the still lifes' two pictures (bake). */
export const MOST = { sky: 2, sun: 4 };
const ROOM = 16; // cm of light kept around the band, for tall things
const FINE = 9; // light texels per cm

export type Table = ReturnType<typeof createTable>;

export function createTable(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const program = (vertex: string, fragment: string) => {
    const p = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    }
    gl.linkProgram(p);
    const at = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (name: string) => (at.has(name) || at.set(name, gl.getUniformLocation(p, name)), at.get(name)!) };
  };
  type Program = ReturnType<typeof program>;

  const empty = gl.createVertexArray();
  const texture = (unit: number, filter: number, wrap: number) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  };
  const instances = (size: number, layout: number[]) => {
    const vao = gl.createVertexArray(), buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    layout.reduce((offset, n, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, size * 4, offset * 4);
      gl.vertexAttribDivisor(i, 1);
      return offset + n;
    }, 0);
    gl.bindVertexArray(null);
    return { vao, buffer };
  };

  const ground = program(GROUND_V, GROUND_F), still = program(STILL_V, STILL_F), card = program(CARD_V, CARD_F);
  const panes = program(SCREEN, PANES), leaf = program(LEAF_V, LEAF_F);
  const leafBuffer = instances(LEAF, [3, 3]), cardBuffer = instances(CARD, [4, 2]);
  const leafData = new Float32Array(LEAF * 900);

  // Unit 0: the weave, drawn once.
  const size = 2048, target = gl.createFramebuffer();
  const weaveTexture = texture(0, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT);
  gl.texStorage2D(gl.TEXTURE_2D, 12, gl.RGBA8, size, size);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharp) gl.texParameteri(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  {
    const weave = program(SCREEN, WEAVE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, weaveTexture, 0);
    gl.viewport(0, 0, size, size);
    gl.useProgram(weave.p);
    gl.uniform1f(weave.u('uSize'), size);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.deleteProgram(weave.p);
  }
  // Unit 2: the light on the table, drawn every frame.
  const lightTexture = texture(2, gl.LINEAR, gl.CLAMP_TO_EDGE);
  let lightSize = [0, 0];
  // Units 1 and 3 to 5: pictures. A set appears once all three of it are here.
  const pictures: WebGLTexture[] = [], sets: (WebGLTexture[] | undefined)[] = [];
  let cloth = false, gone = false;
  const picture = async (unit: number, src: string, wrap: number) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    if (gone || gl.isContextLost()) throw new DOMException('The table was cleared', 'AbortError');
    const t = texture(unit, gl.LINEAR_MIPMAP_LINEAR, wrap);
    pictures.push(t);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  };

  return {
    async loadCloth(src: string) {
      await picture(1, src, gl.REPEAT);
      cloth = true;
    },
    /** The still lifes in the scene's order, and the cards last. */
    async loadSet(i: number, { sky, sun, shape }: Still) {
      sets[i] = await Promise.all([sky, sun, shape].map((src, k) => picture(3 + k, src, gl.CLAMP_TO_EDGE)));
    },
    draw(scene: Scene, frame: Frame) {
      if (!cloth || !sets[0] || gl.isContextLost()) return false;
      const { cm } = frame, w = Math.round(frame.width * frame.ratio), h = Math.round(frame.bandHeight * frame.ratio);
      if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
      const light = [-ROOM, frame.bandTop / cm - ROOM, frame.width / cm + 2 * ROOM, frame.bandHeight / cm + 2 * ROOM] as const;
      const texels = [Math.ceil(light[2] * FINE / 32) * 32, Math.ceil(light[3] * FINE / 32) * 32];

      /* The light */
      gl.activeTexture(gl.TEXTURE2);
      if (texels[0] !== lightSize[0] || texels[1] !== lightSize[1]) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, texels[0]!, texels[1]!, 0, gl.RED, gl.UNSIGNED_BYTE, null);
        lightSize = texels;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, lightTexture, 0);
      gl.viewport(0, 0, texels[0]!, texels[1]!);
      gl.useProgram(panes.p);
      gl.uniform4f(panes.u('uGobo'), ...light);
      gl.uniform2f(panes.u('uGoboPx'), texels[0]!, texels[1]!);
      gl.uniform1i(panes.u('uPanes'), scene.panes.length);
      if (scene.panes.length) gl.uniform4fv(panes.u('uPane'), scene.panes.flat());
      gl.bindVertexArray(empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const n = leaves(scene.branches, frame.time, leafData);
      gl.useProgram(leaf.p);
      gl.uniform4f(leaf.u('uGobo'), ...light);
      gl.bindVertexArray(leafBuffer.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, leafBuffer.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, leafData, gl.DYNAMIC_DRAW, 0, n * LEAF);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      gl.disable(gl.BLEND);

      /* The table */
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      const use = ({ p, u }: Program) => {
        gl.useProgram(p);
        gl.uniform2f(u('uView'), frame.width, frame.bandHeight);
        gl.uniform1f(u('uBandTop'), frame.bandTop);
        gl.uniform1f(u('uScale'), cm);
        gl.uniform1f(u('uCm'), cm * frame.ratio);
        gl.uniform1f(u('uTime'), frame.time);
        gl.uniform4f(u('uGobo'), ...light);
        gl.uniform1i(u('uWeave'), 0);
        gl.uniform1i(u('uCloth'), 1);
        gl.uniform1i(u('uLight'), 2);
        gl.uniform2f(u('uLate'), ...scene.late);
        gl.uniform2f(u('uMost'), MOST.sky, MOST.sun);
        for (const [k, part] of ['uSkyPart', 'uSunPart', 'uShape'].entries()) gl.uniform1i(u(part), 3 + k);
      };
      const lay = (set: WebGLTexture[]) => set.forEach((t, k) => { gl.activeTexture(gl.TEXTURE3 + k); gl.bindTexture(gl.TEXTURE_2D, t); });
      use(ground);
      gl.bindVertexArray(empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      scene.stills.forEach((s, i) => {
        if (!s || !sets[i] || (s.y + s.h) * cm < frame.bandTop || s.y * cm > frame.bandTop + frame.bandHeight) return;
        lay(sets[i]);
        use(still);
        gl.uniform4f(still.u('uRect'), s.x, s.y, s.w, s.h);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      });
      const paper = sets[scene.stills.length];
      if (scene.cards.length && paper) {
        lay(paper);
        use(card);
        gl.bindVertexArray(cardBuffer.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, cardBuffer.buffer);
        gl.bufferData(gl.ARRAY_BUFFER, scene.cards, gl.DYNAMIC_DRAW);
        gl.enable(gl.BLEND);
        for (const shadow of [1, 0]) {
          gl.uniform1i(card.u('uShadow'), shadow);
          if (shadow) gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
          else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, scene.cards.length / CARD);
        }
        gl.disable(gl.BLEND);
      }
      return true;
    },
    dispose() {
      gone = true;
      for (const { p } of [ground, still, card, panes, leaf]) gl.deleteProgram(p);
      for (const t of [weaveTexture, lightTexture, ...pictures]) gl.deleteTexture(t);
      for (const { vao, buffer } of [leafBuffer, cardBuffer]) (gl.deleteVertexArray(vao), gl.deleteBuffer(buffer));
      gl.deleteVertexArray(empty);
      gl.deleteFramebuffer(target);
    },
  };
}
