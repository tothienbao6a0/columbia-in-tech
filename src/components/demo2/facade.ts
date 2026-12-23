/* Draws the wall: the building's numbers in, one full-screen pass out. No arithmetic worth testing lives here. */
import type { Building } from './building';
import type { Tenant } from './lights';
import { ROOMS, ROOM_GLSL, loadRooms } from './rooms/rooms';
import { KIND, MAX_BANDS, VERT, frag } from './shader';

export type Frame = {
  top: number; // page y of the canvas's first row
  eye: [number, number, number];
  time: number;
  lamps: number[];
};

export type Facade = ReturnType<typeof createFacade>;

export function createFacade(canvas: HTMLCanvasElement, redraw: () => void, { first, small }: { first: number[]; small: boolean }) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  };
  const program = gl.createProgram()!;
  const vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, frag(ROOM_GLSL));
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost())
    throw new Error(`demo 2 shader: ${gl.getShaderInfoLog(fs) || gl.getShaderInfoLog(vs) || gl.getProgramInfoLog(program)}`);
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());
  const at = (name: string) => gl.getUniformLocation(program, name);
  const u = Object.fromEntries(['uSize', 'uScale', 'uTop', 'uEye', 'uWall', 'uTime', 'uFoot', 'uBands', 'uBand', 'uMore', 'uDoor', 'uLobby', 'uCrown'].map((n) => [n, at(n)]));

  /* The baked light and the grain of the stone. The wall waits for all three. */
  let waiting = 0;
  const picture = (unit: number, name: string, src: string, repeat: boolean) => {
    const texture = gl.createTexture(), image = new Image();
    waiting++;
    gl.uniform1i(at(name), unit);
    image.onload = () => {
      if (gl.isContextLost()) return;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
      const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      if (repeat) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, repeat ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      waiting--;
      redraw();
    };
    image.src = src;
  };
  picture(0, 'uReveal', '/demo-2/reveal.png', false);
  picture(1, 'uGrain', '/demo-2/grain.webp', true);
  picture(2, 'uPool', '/demo-2/pool.png', false);

  const windows = gl.createTexture();
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, windows);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.uniform1i(at('uWindows'), 3);

  gl.uniform4fv(at('uRoomIs'), ROOMS.length ? ROOMS.flatMap((r) => [...r.glow, r.opening[0] / r.opening[1]]) : [0, 0, 0, 0.75]);
  const rooms = loadRooms(gl, { unit: 4, scale: small ? 0.5 : 1, first });
  rooms.onChange(redraw);

  let building: Building, tenants: Tenant[], table = new Float32Array(), cols = 1;
  return {
    get ready() { return waiting === 0; },
    /** When each room's picture came, so its lamp can come up from there. */
    arrived: rooms.arrived,
    set(b: Building, t: Tenant[]) {
      building = b;
      tenants = t;
      cols = Math.max(...b.bands.map((x) => x.cols));
      table = new Float32Array(cols * b.bands.length * 4);
    },
    size(w: number, h: number) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    },
    draw({ top, eye, time, lamps }: Frame, scale: number) {
      if (waiting || gl.isContextLost()) return false;
      const { width, height } = canvas, foot = top + height / scale;
      gl.viewport(0, 0, width, height);
      gl.useProgram(program);
      tenants.forEach((t, i) => table.set([t.room, lamps[i]!, t.warmth, (t.flip ? 1 : 0) + 0.5 + t.stand], (t.band * cols + t.col) * 4));
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, windows);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, cols, building.bands.length, 0, gl.RGBA, gl.FLOAT, table);

      const band = new Float32Array(MAX_BANDS * 4), more = new Float32Array(MAX_BANDS * 4);
      let n = 0;
      building.bands.forEach((b, i) => {
        if (b.y + b.h < top || b.y > foot || n === MAX_BANDS) return;
        band.set([b.y, b.h, b.open, b.cols], n * 4);
        more.set([b.x, b.win, i, KIND[b.kind]], n * 4);
        n++;
      });
      gl.uniform4fv(u.uBand!, band);
      gl.uniform4fv(u.uMore!, more);
      gl.uniform1i(u.uBands!, n);
      gl.uniform2f(u.uSize!, width, height);
      gl.uniform1f(u.uScale!, scale);
      gl.uniform1f(u.uTop!, top);
      gl.uniform3f(u.uEye!, ...eye);
      gl.uniform4f(u.uWall!, building.bar, building.roof, building.ground, building.view.w);
      const crown = building.bands.find((x) => x.open > 0)!;
      gl.uniform4f(u.uCrown!, crown.x, crown.win, crown.cols, crown.y);
      const door = building.bands.at(-1)!, i = tenants.length - 1; // the lobby is the last of both
      gl.uniform4f(u.uDoor!, door.x, door.y, door.win, door.open);
      gl.uniform2f(u.uLobby!, tenants[i]!.room, lamps[i]!);
      gl.uniform1f(u.uTime!, time);
      gl.uniform1f(u.uFoot!, building.height);
      rooms.bind(program);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    },
    dispose() {
      rooms.dispose();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
