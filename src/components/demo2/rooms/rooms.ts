/** The rooms behind the windows: what there is, how the shader draws one, and how the pictures reach the GPU. */
import baked from './atlas.json';
import { MAP_WIDTH, MAX_ROOMS, mapData, type Atlas } from './map';

export { ROOM_GLSL } from './glsl';

const atlas = baked as Atlas;

export interface Room {
  id: number;
  file: string;
  kind: string;
  /** Baked at full size, for the large windows. */
  hero: boolean;
  /** Somebody is in it, so its lamp should be on. */
  people: boolean;
  /** Average linear light leaving the window with the lamp at 1. */
  glow: [number, number, number];
  /** The opening it was made for, metres. */
  opening: [number, number];
}
export const ROOMS: Room[] = atlas.rooms.map((r, id) => ({ id, file: r.file, kind: r.kind, hero: r.hero, people: r.people, glow: [r.glow[0], r.glow[1], r.glow[2]], opening: [r.open[0], r.open[1]] }));
const WIDE_FILES = ['gathering', 'lobby'] as const;
/** The two made for wide openings; -1 when one is not baked. */
export const WIDE = Object.fromEntries(WIDE_FILES.map((f) => [f, ROOMS.findIndex((r) => r.file === f)])) as Record<(typeof WIDE_FILES)[number], number>;
/** Ordinary windows' rooms; the first are baked at full size, for the large ones. */
export const SINGLES = ROOMS.filter((r) => !Object.values(WIDE).includes(r.id)).map((r) => r.id);
export const HEROES = SINGLES.filter((id) => ROOMS[id].hero);

export interface RoomsOptions {
  base?: string;
  /** First of four texture units. */
  unit?: number;
  /** 0.5 keeps a quarter of the memory, for phones. */
  scale?: 1 | 0.5;
  /** Which rooms to fetch first. */
  first?: number[];
}

export interface Rooms {
  /** Call after useProgram; again on every frame, or after onChange. */
  bind(program: WebGLProgram): void;
  /** When each room's picture arrived (performance.now()), 0 until then: bring its lamp up from here. */
  arrived: Float64Array;
  /** Resolves when every room has arrived or failed. */
  done: Promise<void>;
  onChange(cb: (id: number) => void): () => void;
  dispose(): void;
}

export function loadRooms(gl: WebGL2RenderingContext, { base = '/demo-2/rooms/', unit = 4, scale = 1, first = [] }: RoomsOptions = {}): Rooms {
  const S = atlas.layer * scale;
  const levels = 5;
  const array = (format: number, size: number, mips: number, filter: number) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, mips, format, size, size, atlas.layers);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const lit = array(gl.RGBA8, S, levels, gl.LINEAR);
  const sky = array(gl.R8, S / 2, levels - 1, gl.LINEAR);
  const depth = array(gl.RG8, S, 1, gl.NEAREST);
  const map = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit + 3);
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, MAP_WIDTH, MAX_ROOMS);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MAP_WIDTH, MAX_ROOMS, gl.RGBA, gl.FLOAT, mapData(atlas));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  const ready = new Float32Array(MAX_ROOMS);
  const arrived = new Float64Array(MAX_ROOMS);
  const listeners = new Set<(id: number) => void>();
  const stop = new AbortController();

  const picture = async (name: string, w: number, h: number, pixelated = false) => {
    const r = await fetch(base + name, { signal: stop.signal });
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    return createImageBitmap(await r.blob(), {
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
      ...(scale < 1 && { resizeWidth: w, resizeHeight: h, resizeQuality: pixelated ? 'pixelated' : 'high' }),
    });
  };
  const put = (t: WebGLTexture | null, image: ImageBitmap, x: number, y: number, z: number, format: number, mips: boolean) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, x, y, z, image.width, image.height, 1, format, gl.UNSIGNED_BYTE, image);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    image.close();
  };
  const load = async (id: number) => {
    const r = atlas.rooms[id];
    const [w, h] = r.size.map((n) => n * scale);
    try {
      const [a, b, c] = await Promise.all([picture(`${r.file}.avif?v=${r.v}`, w, h), picture(`${r.file}-s.avif?v=${r.v}`, w / 2, h / 2), picture(`${r.file}-d.webp?v=${r.v}`, w, h, true)]);
      if (stop.signal.aborted || gl.isContextLost()) return;
      const x = r.x * scale;
      const y = r.y * scale;
      put(lit, a, x, y, r.layer, gl.RGBA, true);
      put(sky, b, x / 2, y / 2, r.layer, gl.RED, true);
      put(depth, c, x, y, r.layer, gl.RG, false);
      ready[id] = 1;
      arrived[id] = performance.now();
      listeners.forEach((f) => f(id));
    } catch {
      // The room keeps its plain dusk walls.
    }
  };
  const order = [...new Set([...first, ...HEROES, ...ROOMS.map((r) => r.id)])];
  // Three at a time, in order, so the rooms in view come first.
  const next = async (): Promise<void> => {
    const id = order.shift();
    if (id === undefined || stop.signal.aborted) return;
    await load(id);
    return next();
  };
  const done = Promise.all([next(), next(), next()]).then(() => undefined);

  const places = new WeakMap<WebGLProgram, (WebGLUniformLocation | null)[]>();
  return {
    arrived,
    done,
    bind(program) {
      let at = places.get(program);
      if (!at) {
        at = ['uRoomLit', 'uRoomSky', 'uRoomDepth', 'uRoomMap', 'uRoomReady'].map((n) => gl.getUniformLocation(program, n));
        places.set(program, at);
      }
      [lit, sky, depth].forEach((t, i) => {
        gl.activeTexture(gl.TEXTURE0 + unit + i);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
        gl.uniform1i(at[i], unit + i);
      });
      gl.activeTexture(gl.TEXTURE0 + unit + 3);
      gl.bindTexture(gl.TEXTURE_2D, map);
      gl.uniform1i(at[3], unit + 3);
      gl.uniform1fv(at[4], ready);
    },
    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    dispose() {
      stop.abort();
      listeners.clear();
      [lit, sky, depth, map].forEach((t) => gl.deleteTexture(t));
    },
  };
}
