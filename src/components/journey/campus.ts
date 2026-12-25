/*
 * Morningside Heights, as it is: Low Library to its published measures, with
 * its steps, its ten columns and its granite dome, Alma Mater on the way up,
 * and round it the brick halls with their copper roofs, Earl Hall and St
 * Paul's. In metres: x east of Low's middle, z north of its columns, y over the
 * plaza. No DOM.
 */
import { type P, type Paint, chance, mesher } from './mesh';

/** Drawn larger than New York, which is a good way behind it: sky units in a metre. */
const METRE = 1 / 31;
/** How high the plaza lies in the cloud. */
const PLAZA = 0.52;

/** What a thing is made of (shaders/campus.ts). */
const STONE = 0, HALL = 1, COPPER = 2, GRANITE = 3, COLUMN = 4, PANE = 5, LEAF = 6, BRONZE = 7, PAVING = 8, LAWN = 9, STAIN = 10, CLOTH = 11, BRICK = 12;

/** The brick halls: middle, width (east to west), depth, height to the cornice. */
const HALLS: readonly { name: string; x: number; z: number; w: number; d: number; h: number }[] = [
  { name: 'Dodge', x: -98, z: -48, w: 58, d: 20, h: 22 },
  { name: 'Lewisohn', x: -114, z: 16, w: 22, d: 56, h: 23 },
  { name: 'Mathematics', x: -114, z: 104, w: 22, d: 60, h: 23 },
  { name: 'Havemeyer', x: -92, z: 166, w: 64, d: 24, h: 26 },
  { name: 'Kent', x: 98, z: -48, w: 58, d: 20, h: 24 },
  { name: 'Philosophy', x: 84, z: 6, w: 20, d: 50, h: 24 },
  { name: 'Buell', x: 47, z: 24, w: 15, d: 20, h: 13 },
  { name: 'Avery', x: 80, z: 124, w: 20, d: 46, h: 24 },
  { name: 'Fayerweather', x: 116, z: 112, w: 20, d: 52, h: 24 },
  { name: 'Schermerhorn', x: 88, z: 172, w: 70, d: 22, h: 28 },
];

/** Five dots by seven, for the one line of letters on the front. */
const LETTERS: Record<string, string> = {
  A: '0e11111f111111', B: '1e11111e11111e', C: '0e11101010110e', E: '1f10101e10101f', F: '1f10101e101010', H: '1111111f111111', I: '0e04040404040e',
  L: '1010101010101f', M: '111b1515111111', N: '11191513111111', O: '0e11111111110e', R: '1e11111e141211', S: '0f10100e01011e', T: '1f040404040404', U: '1111111111110e', V: '11111111110a04', Y: '11110a04040404',
};

export function campusMesh(): Float32Array {
  const { face, box, lathe, done } = mesher(([x, y, z]) => [x * METRE, y * METRE + PLAZA, z * METRE]), R = chance(11);
  const stone: Paint = { made: STONE, shade: 0.4 }, stain: Paint = { made: STAIN }, granite: Paint = { made: GRANITE, shade: 0.4 }, pane: Paint = { made: PANE, shade: 0.2 };
  const TERRACE = 5.2, FLOOR = 8.9, COLUMN_TALL = 10.7, ROOF = 26.5, CZ = 29;

  /** Dentils, a dark weathered shelf over them, and the small upright leaves along its edge. */
  const cornice = (x: number, z: number, w: number, d: number, y: number, crest = true) => {
    box(x, z, w + 0.3, d + 0.3, y, y + 0.35, stone);
    for (let i = 0; i <= w / 0.8; i++) box(x - w / 2 + i * 0.8, z - d / 2 - 0.3, 0.42, 0.35, y + 0.35, y + 0.67, stone);
    for (let i = 0; i <= d / 0.8; i++) for (const s of [-1, 1]) box(x + s * (w / 2 + 0.3), z - d / 2 + i * 0.8, 0.35, 0.42, y + 0.35, y + 0.67, stone);
    box(x, z, w + 1.7, d + 1.7, y + 0.67, y + 1.25, stain);
    if (!crest) return;
    const leaf = (px: number, pz: number) => box(px, pz, 0.55, 0.55, y + 1.25, y + 1.95, stain, { taper: 0.3 });
    for (let i = 0; i <= w / 1.25; i++) leaf(x - w / 2 + i * 1.25, z - d / 2 - 0.65);
    for (let i = 1; i <= d / 1.25; i++) for (const s of [-1, 1]) leaf(x + s * (w / 2 + 0.65), z - d / 2 + i * 1.25);
  };
  /** A window in the front of something, with its frame of stone standing out a little. */
  const window = (x: number, z: number, y: number, w: number, h: number, shut = 0) => {
    box(x, z - 0.1, w + 0.8, 0.4, y - 0.3, y + h + 0.45, { ...stone, shut });
    box(x, z - 0.2, w, 0.34, y, y + h, { ...pane, shut, shade: R() * 0.8 });
    box(x, z - 0.3, w + 1.1, 0.5, y - 0.5, y - 0.25, { ...stone, shut });
    box(x, z - 0.36, 0.12, 0.06, y, y + h, { made: STAIN, shut });
    box(x, z - 0.36, w, 0.06, y + h * 0.5, y + h * 0.5 + 0.12, { made: STAIN, shut });
  };

  /* ── The library: a Greek cross with its corners filled ── */
  box(0, CZ, 59, 31, 0, FLOOR, granite);
  box(0, CZ, 58, 30, FLOOR, ROOF - 1.3, stone);
  cornice(0, CZ, 58, 30, ROOF - 1.3);
  box(0, CZ - 1.5, 37, 49, 0, FLOOR, granite);
  box(0, CZ - 1, 35.5, 46, FLOOR, ROOF + 0.4, stone);
  cornice(0, CZ - 1, 35.5, 46, ROOF + 0.4);
  for (const s of [-1, 1]) {
    for (const x of [21, 25.6]) for (const [y, h] of [[10.6, 3.4], [16, 3], [21, 2.2]] as const) window(s * x, CZ - 15, y, 1.7, h);
    for (const y of [14.9, 19.9]) box(s * 23.3, CZ - 15.1, 11.6, 0.5, y, y + 0.35, stone);
    box(s * 16.75, 5.1, 1.5, 1.6, FLOOR, FLOOR + COLUMN_TALL, stone);
    // The sides, as the camera passes them.
    for (const z of [18, 23.5, 29, 34.5, 40]) for (const [y, h] of [[10.6, 3.4], [16, 3], [21, 2.2]] as const) {
      box(s * 29.05, z, 0.3, 2.5, y - 0.3, y + h + 0.45, stone);
      box(s * 29.15, z, 0.3, 1.7, y, y + h, { ...pane, shade: R() * 0.8 });
    }
  }

  /* ── The portico: ten columns, 3.2 m apart ── */
  const column = (x: number, z: number) => {
    const r = 0.68, h = COLUMN_TALL, y = FLOOR;
    box(x, z, 2.7 * r, 2.7 * r, y, y + 0.3, stone);
    lathe(x, z, [[1.32 * r, y + 0.3], [1.34 * r, y + 0.5], [1.12 * r, y + 0.6], [1.02 * r, y + 0.78]], 20, stone);
    lathe(x, z, [[r, y + 0.78], [0.985 * r, y + 3.2], [0.93 * r, y + 6.4], [0.85 * r, y + h - 0.95]], 24, { made: COLUMN });
    lathe(x, z, [[0.9 * r, y + h - 0.95], [1.2 * r, y + h - 0.6]], 20, stone);
    for (const s of [-1, 1]) lathe(x + s * 1.12 * r, y + h - 0.68, [[0, z - 1.2 * r], [0.46 * r, z - 1.2 * r], [0.4 * r, z], [0.46 * r, z + 1.2 * r]], 14, stone, { axis: 'z' });
    box(x, z, 2.9 * r, 2.5 * r, y + h - 0.42, y + h, stone);
  };
  for (let i = 0; i < 10; i++) column(-14.4 + i * 3.2, 0);
  for (const s of [-1, 1]) column(s * 14.4, 3.1);
  const top = FLOOR + COLUMN_TALL;
  box(0, 2.3, 30.6, 6, top, top + 0.85, stone);
  box(0, 2.3, 30.9, 6.3, top + 0.85, top + 0.97, stone);
  box(0, 2.3, 30.5, 5.9, top + 0.97, top + 2.12, stone);
  box(0, 2.3, 31.2, 6.4, top + 2.12, top + 2.42, stone);
  for (let i = 0; i < 40; i++) box(-15.2 + i * 0.78, -0.98, 0.42, 0.3, top + 2.42, top + 2.72, stone);
  box(0, 2.3, 32.8, 8.1, top + 2.72, top + 3.44, stain);
  box(0, 2.6, 30.4, 6, top + 3.44, top + 7.44, stone);
  box(0, 2.6, 31.2, 6.7, top + 7.44, top + 7.89, stain);
  const line = 'THE LIBRARY OF COLUMBIA UNIVERSITY', dot = 0.105, wide = line.length * dot * 5.9;
  [...line].forEach((c, i) => {
    const rows = LETTERS[c];
    if (rows) for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) {
      if (!((parseInt(rows.slice(y * 2, y * 2 + 2), 16) >> (4 - x)) & 1)) continue;
      const px = -wide / 2 + (i * 5.9 + x) * dot, py = top + 1.92 - y * dot;
      face([[px, py, -0.66], [px + dot, py, -0.66], [px + dot, py + dot, -0.66], [px, py + dot, -0.66]], { made: STAIN, shade: 0 }, [[0, 0], [0, 0], [0, 0], [0, 0]]);
    }
  });
  for (let i = 0; i < 9; i++) {
    const x = -12.8 + i * 3.2; // what is behind them, in their shade
    if (i === 4) {
      box(x, 5.9, 3.4, 0.6, FLOOR, FLOOR + 7.4, { ...stone, shut: 4 });
      box(x, 5.6, 2.3, 0.5, FLOOR, FLOOR + 6.2, { ...pane, shut: 4 });
    } else for (const [y, h] of [[1.2, 3.5], [6.6, 2.7]] as const) window(x, 5.9, FLOOR + y, 1.35, h, 4);
  }
  box(0, 6, 31, 0.3, FLOOR, top, { ...stone, shut: 4 });

  /* ── The drum: eight sides, a half-round window in each of four; then the dome, in steps ── */
  const DR = 17.2, TOP = 35.7, corner = 1 / Math.cos(Math.PI / 8), eighth = Math.PI / 8;
  const drum = (r: number, y0: number, y1: number, paint: Paint) => {
    lathe(0, CZ, [[r * corner, y0], [r * corner, y1], [0, y1]], 8, paint, { from: eighth });
  };
  drum(DR, ROOF, TOP - 1.2, stone);
  drum(DR + 0.25, TOP - 1.2, TOP - 0.7, stone);
  drum(DR + 1.05, TOP - 0.7, TOP, stain);
  for (let a = 0; a < 8; a++) {
    const turn = (a * Math.PI) / 4 - Math.PI / 2, side = 2 * (DR + 0.9) * Math.tan(eighth), cos = Math.cos(turn), sin = Math.sin(turn);
    for (let k = 0; k <= 11; k++) {
      const u = (k / 11 - 0.5) * side;
      box((DR + 0.8) * cos - u * sin, CZ + (DR + 0.8) * sin + u * cos, 0.55, 0.55, TOP, TOP + 0.75, stain, { taper: 0.3 });
    }
    if (a % 2) continue;
    // The half-round windows, one to each front.
    const put = (u: number, y: number, out: number): P => [(DR + out) * cos - u * sin, ROOF + 1.6 + y, CZ + (DR + out) * sin + u * cos];
    const N = 20, at = (r: number, i: number) => [r * Math.cos((i / N) * Math.PI), r * Math.sin((i / N) * Math.PI)] as const;
    for (let i = 0; i < N; i++) {
      const [x0, y0] = at(5.6, i), [x1, y1] = at(5.6, i + 1), [X0, Y0] = at(6.5, i), [X1, Y1] = at(6.5, i + 1), none = [[0, 0], [0, 0], [0, 0], [0, 0]] as const;
      face([put(0, 0, 0.06), put(x0, y0, 0.06), put(x1, y1, 0.06)], { made: PANE, shade: 0.35 }, none);
      face([put(x0, y0, 0.35), put(X0, Y0, 0.35), put(X1, Y1, 0.35), put(x1, y1, 0.35)], stone, [[0, y0], [1, Y0], [1, Y1], [0, y1]]);
    }
    for (const u of [-3.6, -1.8, 0, 1.8, 3.6]) {
      const h = Math.sqrt(5.6 ** 2 - u * u), w = Math.abs(u) === 1.8 ? 0.22 : 0.08;
      face([put(u - w, 0, 0.16), put(u - w, h, 0.16), put(u + w, h, 0.16), put(u + w, 0, 0.16)], stone, [[0, 0], [0, h], [1, h], [1, 0]]);
    }
  }
  const rise = 46.3 - TOP - 1.7, half = 15.1, round = (half * half + rise * rise) / (2 * rise), outline: [number, number][] = [[16.6, TOP - 0.2]];
  for (let i = 0; i < 4; i++) outline.push([16.6 - i * 0.42, TOP + 0.42 * (i + 1)], [16.6 - (i + 1) * 0.42, TOP + 0.42 * (i + 1)]);
  for (let i = 0; i <= 17; i++) {
    // Courses, each a hand's step in from the last.
    const a = Math.asin(Math.min(1, 14.8 / round)) * (1 - i / 17), r = round * Math.sin(a), y = 46.3 - round + round * Math.cos(a), before = outline.at(-1)!;
    outline.push([before[0] - 0.02, Math.max(before[1], y - 0.02)], [r, y]);
  }
  lathe(0, CZ, outline, 72, stone);

  /* ── The way up, and who sits on it ── */
  const steps = (w: number, z0: number, z1: number, y0: number, y1: number, n: number) => {
    const d = (z1 - z0) / n, h = (y1 - y0) / n;
    for (let i = 0; i < n; i++) box(0, (z0 + i * d + z1) / 2, w, z1 - z0 - i * d, y0 + i * h, y0 + (i + 1) * h, { ...granite, shade: 0.3 + 0.4 * R() });
  };
  steps(27.5, -9.4, -1.4, TERRACE, FLOOR, 16);
  box(0, 2, 34, 8, 0, FLOOR, granite);
  for (const s of [-1, 1]) {
    box(s * 15.6, -5.6, 3.6, 8.6, 0, FLOOR, granite);
    box(s * 15.6, -5.6, 4, 9, FLOOR - 0.1, FLOOR + 0.2, granite);
    lathe(s * 15.6, -8.2, [[0.85, FLOOR + 0.2], [0.9, FLOOR + 0.5], [0.42, FLOOR + 1.1], [0.34, FLOOR + 1.9], [0.32, FLOOR + 2.9], [0.75, FLOOR + 3.3], [0.95, FLOOR + 3.9], [0.4, FLOOR + 4.5], [0, FLOOR + 4.6]], 12, { made: BRONZE });
  }
  box(0, 14, 110, 47, -2, TERRACE, granite);
  steps(42, -24.5, -17.5, 3.4, TERRACE, 8);
  steps(42, -33.5, -27.5, 1.6, 3.4, 8);
  box(0, -22, 42, 11, 0, 3.4, granite);
  box(0, -22, 100, 23, -1, 1.6, granite);
  steps(100, -38.5, -33.4, 0, 1.6, 7);
  for (const s of [-1, 1]) {
    box(s * 38, -13.2, 34, 8, 1.6, TERRACE + 1, granite);
    lathe(s * 23, -15.8, [[0.7, 6.2], [0.35, 6.8], [0.8, 7.6], [1.15, 8.45], [0.9, 8.5], [0, 8.4]], 14, stone);
  }
  // Alma Mater, enthroned, her arms open.
  const AZ = -24.6, bronze: Paint = { made: BRONZE };
  box(0, AZ, 3.6, 3.6, 3, 3.9, granite);
  box(0, AZ, 2.9, 2.9, 3.9, 5.4, granite);
  box(0, AZ + 0.5, 1.9, 1.5, 5.4, 6.4, bronze);
  box(0, AZ + 0.95, 1.7, 0.3, 5.4, 7.9, bronze);
  box(0, AZ - 0.35, 1.4, 1.5, 5.4, 6.7, bronze, { taper: 0.8 });
  box(0, AZ + 0.25, 1.1, 0.7, 6.4, 7.9, bronze, { taper: 0.7 });
  lathe(0, AZ + 0.12, [[0, 7.8], [0.24, 8], [0.26, 8.3], [0, 8.6]], 10, bronze);
  for (const s of [-1, 1]) {
    box(s * 0.8, AZ - 0.1, 0.9, 0.3, 7, 7.3, bronze, { turn: s * -0.5 });
    box(s * 1.2, AZ - 0.45, 0.22, 0.22, 7.1, s < 0 ? 8.9 : 7.7, bronze);
  }

  /* ── The ground ── */
  const sheet = (x: number, z: number, w: number, d: number, y: number, paint: Paint) => {
    const [a, b, c, e] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
    face([[a, y, c], [b, y, c], [b, y, e], [a, y, e]], paint, [[a, c], [b, c], [b, e], [a, e]]);
  };
  sheet(0, 20, 420, 420, -0.4, { made: LAWN });
  sheet(0, -60, 130, 44, 0, { made: PAVING });
  sheet(0, -90, 230, 16, 0.05, { made: GRANITE });

  /* ── The halls: stone below, brick over it, a hipped copper roof ── */
  for (const { x, z, w, d, h } of HALLS) {
    const shade = R();
    box(x, z, w, d, -1, h, { made: HALL, shade }, { lid: null });
    for (const [y, out, tall] of [[6.3, 0.5, 0.45], [h * 0.8, 0.4, 0.35]] as const) box(x, z, w + out, d + out, y, y + tall, stone);
    box(x, z, w + 1.2, d + 1.2, h, h + 0.4, stone);
    box(x, z, w + 2.2, d + 2.2, h + 0.4, h + 0.8, stain);
    const a = w / 2 + 1, b = d / 2 + 1, k = Math.min(a, b) * 0.62, y0 = h + 0.8, y1 = y0 + k * 0.68;
    const eaves: P[] = [[x - a, y0, z - b], [x + a, y0, z - b], [x + a, y0, z + b], [x - a, y0, z + b]], ridge: P[] = [[x - a + k, y1, z - b + k], [x + a - k, y1, z - b + k], [x + a - k, y1, z + b - k], [x - a + k, y1, z + b - k]];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, long = i % 2 ? 2 * b : 2 * a;
      face([eaves[i]!, ridge[i]!, ridge[j]!, eaves[j]!], { made: COPPER, shade }, [[0, 0], [k, 1], [long - k, 1], [long, 0]]);
    }
    face([...ridge].reverse(), { made: COPPER, shade }, [[0, 0], [0, 0], [0, 0], [0, 0]]);
    // Dormers along the long sides, and the chimneys.
    const long = w > d, run = long ? w : d;
    for (let i = 0; i < Math.floor(run / 7.4); i++) for (const s of [-1, 1]) {
      const u = (i - (Math.floor(run / 7.4) - 1) / 2) * 7.4, off = s * ((long ? b : a) - 1.6);
      box(x + (long ? u : off), z + (long ? off : u), long ? 1.9 : 2.2, long ? 2.2 : 1.9, y0, y0 + 2.2, { made: COPPER, shade: 0.1 });
      box(x + (long ? u : off + s * 1.12), z + (long ? off + s * 1.12 : u), long ? 1.2 : 0.1, long ? 0.1 : 1.2, y0 + 0.4, y0 + 1.8, pane);
    }
    for (const s of [-1, 1]) box(x + (long ? s * w * 0.36 : 0), z + (long ? 0 : s * d * 0.36), 2, 2, y0, y1 + 2.4, { made: BRICK, shade });
  }
  /** Uris, behind Low, and the taller ones north of it: there, but not what one looks at. */
  for (const [x, z, w, d, h] of [[0, 132, 62, 40, 20], [-98, 230, 60, 22, 25], [98, 236, 60, 24, 24]] as const) {
    box(x, z, w, d, -1, h, { made: HALL, shade: R() }, { lid: { made: GRANITE } });
    box(x, z, w + 1, d + 1, h, h + 0.8, stain);
    box(x, z, w * 0.5, d * 0.5, h, h + 3.4, { made: GRANITE, shade: 0.4 });
  }
  /** Brick with a low tiled dome: Earl Hall in the west, St Paul's in the east with its lantern. */
  const domed = (x: number, z: number, w: number, d: number, h: number, r: number, drumTall: number, lantern: boolean) => {
    box(x, z, w, d, -1, h, { made: HALL, shade: 0.3 }, { lid: { made: COPPER, shade: 0.2 } });
    box(x, z, w + 1.4, d + 1.4, h, h + 0.7, stone);
    lathe(x, z, [[r, h + 0.7], [r, h + drumTall]], 24, { made: BRICK, shade: 0.35 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      if (lantern) box(x + (r + 0.02) * Math.cos(a), z + (r + 0.02) * Math.sin(a), 0.3, 1.5, h + 2, h + drumTall - 1.6, pane, { turn: a });
      box(x + r * Math.cos(a + 0.196), z + r * Math.sin(a + 0.196), 0.5, 0.6, h + 0.7, h + drumTall, stone, { turn: a + 0.196 });
    }
    lathe(x, z, [[r + 0.7, h + drumTall], [r + 0.7, h + drumTall + 0.6]], 32, stone);
    const y = h + drumTall + 0.6, bow: [number, number][] = Array.from({ length: 12 }, (_, i) => [(r + 0.4) * Math.cos((i / 11) * 1.45), y + r * 0.6 * Math.sin((i / 11) * 1.45)]);
    if (!lantern) bow.push([0, bow.at(-1)![1]]);
    lathe(x, z, bow, 40, { made: lantern ? COPPER : STONE, shade: 0.25 });
    if (lantern) lathe(x, z, [[1.2, y + r * 0.58], [1.1, y + r * 0.58 + 2], [1.4, y + r * 0.58 + 2.1], [0, y + r * 0.58 + 3.8]], 12, { made: COPPER, shade: 0.3 });
  };
  domed(-72, 34, 24, 30, 13, 8, 2.5, false);
  domed(74, 66, 21, 26, 15, 8.6, 8.8, true);

  /* ── Trees: leaves in clumps along the ends of their boughs, so sky shows between them ── */
  const tree = (x: number, z: number, size: number, y: number, leaves: number) => {
    const shade = R(), clumps = Array.from({ length: 13 }, () => {
      const a = R() * Math.PI * 2, up = R() * 1.5 - 0.5, q = Math.sqrt(Math.max(0, 1 - up * up)) * (0.5 + 0.5 * R());
      return [q * 4 * Math.cos(a), 7.6 + up * 3.4, q * 4 * Math.sin(a), 1.2 + R()] as const;
    });
    box(x, z, 0.55 * size, 0.55 * size, y, y + 6.5 * size, { made: BRONZE, shade: 0.9 }, { taper: 0.5, lid: null });
    for (let i = 0; i < leaves; i++) {
      const [cx, cy, cz, r] = clumps[Math.floor(R() * clumps.length)]!, a = R() * Math.PI * 2, t = R() * 2 - 1, q = Math.sqrt(1 - t * t), out = r * Math.sqrt(0.3 + 0.7 * R());
      const n: P = [q * Math.cos(a), t, q * Math.sin(a)], c: P = [x + (cx + n[0] * out) * size, y + (cy + n[1] * out * 0.85) * size, z + (cz + n[2] * out) * size];
      const w = (0.3 + 0.26 * R()) * size, b = R() * Math.PI * 2, u: P = [Math.cos(b), 0.4 * Math.sin(b * 3), Math.sin(b)], v: P = [-0.5 * Math.sin(b), 1, 0.5 * Math.cos(b)];
      const spot = (i: number, j: number): P => [c[0] + (u[0] * i + v[0] * j) * w, c[1] + (u[1] * i + v[1] * j) * w, c[2] + (u[2] * i + v[2] * j) * w];
      face([spot(-1, -0.6), spot(-0.2, 1), spot(1, 0.5), spot(0.3, -1)], { made: LEAF, shade: shade * 0.5 + R() * 0.5, shut: Math.max(0, Math.round(3 - t * 3)) }, [[-1, -0.6], [-0.2, 1], [1, 0.5], [0.3, -1]]);
    }
  };
  for (const s of [-1, 1]) {
    for (const [x, z, k] of [[33, -6, 1.2], [42, -8, 1.45], [51, -5, 1.4], [38, 6, 1.4], [60, -9, 1.6], [70, -14, 1.5]] as const) tree(s * x + R() * 2, z + R() * 2, k, 4, 1300);
    for (const [x, z, k] of [[56, -48, 1.35], [58, -62, 1.4], [60, -34, 1.4], [66, -72, 1.4], [52, -100, 1.3], [36, -102, 1.25], [68, -104, 1.3], [22, -103, 1.2]] as const) tree(s * x, z + R() * 3, k, 0, 1300);
    for (const [x, z, k] of [[44, 62, 1.3], [62, 88, 1.4], [40, 104, 1.3], [94, 40, 1.3]] as const) tree(s * x + R() * 3, z, k, 0, 700);
  }

  /* ── People, on the steps and crossing the plaza ── */
  const person = (x: number, z: number, y: number, sits: boolean) => {
    const shade = R(), tall = sits ? 0.8 : 1.62 + R() * 0.2, turn = R() * 3;
    if (!sits) box(x, z, 0.36, 0.26, y, y + 0.85, { made: CLOTH, shade: 0.05 + 0.1 * R() }, { turn, lid: null });
    else box(x, z - 0.35, 0.4, 0.6, y, y + 0.2, { made: CLOTH, shade: 0.05 + 0.1 * R() });
    box(x, z, 0.5, 0.3, y + (sits ? 0 : 0.8), y + tall - 0.28, { made: CLOTH, shade }, { turn, taper: 0.8 });
    box(x, z, 0.21, 0.23, y + tall - 0.26, y + tall, { made: BRICK, shade: R() }, { turn });
  };
  for (let i = 0; i < 26; i++) {
    const k = Math.floor(1 + R() * 14), x = (R() - 0.5) * 25;
    person(x, -9.4 + (k + 0.6) * 0.5, TERRACE + (k + 1) * (3.7 / 16), true);
  }
  for (let i = 0; i < 44; i++) {
    const k = Math.floor(R() * 7), x = (R() - 0.5) * 38;
    if (Math.abs(x) > 3) person(x, -33.5 + (k + 0.6) * 0.75, 1.6 + (k + 1) * 0.225, true);
  }
  for (let i = 0; i < 70; i++) {
    const x = (R() - 0.5) * 100, z = -44 - R() * 50;
    person(x, z, 0.05, false);
    if (R() < 0.55) person(x + 0.75, z + 0.2, 0.05, false);
  }
  return done();
}
