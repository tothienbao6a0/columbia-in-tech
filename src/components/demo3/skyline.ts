/**
 * New York as it stands out of a low cloud, seen from the east: the tops of
 * Midtown's towers and, further off, Downtown's. Plain data turned into one
 * mesh. Positions and heights are the buildings' own, in metres (x north from
 * 34th Street, z west from Fifth Avenue), drawn in along x so that both ends
 * of the island fit in one view.
 */
export const METRE = 1 / 150;
/** Where a building is drawn: north–south distances are drawn in, and Downtown comes north and stands further back. */
const drawn = (x: number, z: number): [number, number] => (x < -3000 ? [(x + 2350) * 0.62, z + 850] : [x * 0.56, z]);
/** Heights are drawn a little taller, as a long lens has them (the bridge is too). */
const TALLER = 1.22;

/** What a building is made of; the shader draws each one's windows. */
export const STONE = 0, GLASS = 1, GRID = 2, STEEL = 3, DARK = 4;

type Tier = { /** Width (north–south) and depth. */ w: number; d: number; /** Bottom and top. */ y0: number; y1: number; /** The top's size against the bottom's. */ taper?: number; made?: number; /** Off the building's own centre. */ dx?: number; dz?: number; /** How much lower the south edge of the top is. */ slant?: number };
export type Building = { name: string; x: number; z: number; made: number; tiers: Tier[] };

const tower = (name: string, x: number, z: number, made: number, tiers: Tier[]): Building => ({ name, x, z, made, tiers });
const needle = (w: number, y0: number, y1: number): Tier => ({ w, d: w, y0, y1, taper: 0.25, made: STEEL });

export const LANDMARKS: Building[] = [
  tower('Empire State Building', 0, 0, STONE, [
    { w: 60, d: 129, y0: 0, y1: 90 },
    { w: 50, d: 74, y0: 0, y1: 265 },
    { w: 41, d: 57, y0: 0, y1: 306 },
    { w: 33, d: 44, y0: 0, y1: 320 },
    { w: 20, d: 24, y0: 320, y1: 331 },
    { w: 11, d: 11, y0: 331, y1: 368, taper: 0.86, made: STEEL },
    { w: 9.5, d: 9.5, y0: 368, y1: 381, taper: 0.35, made: STEEL },
    needle(4, 378, 443),
  ]),
  tower('Chrysler Building', 640, -450, STONE, [
    { w: 40, d: 44, y0: 0, y1: 205 },
    { w: 33, d: 33, y0: 0, y1: 236 },
    ...[1, 0.93, 0.82, 0.68, 0.51, 0.33].map((k, i, all): Tier => ({ w: 30 * k, d: 30 * k, y0: 236 + i * 8, y1: 244 + i * 8, taper: (all[i + 1] ?? 0.16) / k, made: STEEL })),
    needle(4.4, 282, 319),
  ]),
  tower('One Vanderbilt', 660, -150, GLASS, [
    { w: 58, d: 56, y0: 0, y1: 215, taper: 0.86 },
    { w: 46, d: 46, y0: 215, y1: 300, taper: 0.84, slant: 10 },
    { w: 34, d: 34, y0: 296, y1: 362, taper: 0.72, slant: 16 },
    { w: 20, d: 20, y0: 350, y1: 397, taper: 0.5, slant: 10 },
    needle(3.4, 385, 427),
  ]),
  tower('MetLife Building', 860, -290, GRID, [
    { w: 34, d: 94, y0: 0, y1: 246 },
    { w: 41, d: 58, y0: 0, y1: 246 },
  ]),
  tower('Bank of America Tower', 640, 190, GLASS, [
    { w: 58, d: 50, y0: 0, y1: 255, taper: 0.82, slant: 30 },
    { w: 34, d: 38, y0: 200, y1: 288, taper: 0.8, dx: 8, slant: 18 },
    needle(4, 270, 366),
  ]),
  tower('The New York Times Building', 560, 720, GRID, [
    { w: 46, d: 60, y0: 0, y1: 228 },
    needle(3.4, 228, 319),
  ]),
  tower('30 Rockefeller Plaza', 1250, 150, STONE, [
    { w: 32, d: 100, y0: 0, y1: 222 },
    { w: 28, d: 82, y0: 0, y1: 244 },
    { w: 24, d: 62, y0: 0, y1: 259 },
  ]),
  tower('432 Park Avenue', 1720, -260, GRID, [{ w: 28.5, d: 28.5, y0: 0, y1: 426 }]),
  tower('111 West 57th Street', 1840, 330, STONE, [
    ...[0, 1, 2, 3, 4, 5].map((i): Tier => ({ w: 24 - i * 3.6, d: 18, y0: 0, y1: 300 + i * 24, dx: i * 1.8 })),
    { w: 4, d: 16, y0: 410, y1: 435, dx: 9.4, made: STEEL },
  ]),
  tower('Central Park Tower', 1850, 640, GLASS, [
    { w: 36, d: 44, y0: 0, y1: 440 },
    { w: 29, d: 34, y0: 0, y1: 472 },
  ]),
  tower('One57', 1850, 440, GLASS, [
    { w: 34, d: 38, y0: 0, y1: 268 },
    { w: 26, d: 34, y0: 250, y1: 306, slant: 12 },
  ]),
  tower('53 West 53rd', 1500, 330, DARK, [{ w: 38, d: 34, y0: 0, y1: 320, taper: 0.3 }]),
  tower('30 Hudson Yards', -60, 1420, GLASS, [
    { w: 56, d: 52, y0: 0, y1: 330, taper: 0.8 },
    { w: 45, d: 42, y0: 330, y1: 387, taper: 0.7, slant: 34 },
  ]),
  tower('One Penn Plaza', 40, 620, DARK, [{ w: 36, d: 96, y0: 0, y1: 229 }]),
  tower('70 Pine Street', -4720, -420, STONE, [
    { w: 34, d: 34, y0: 0, y1: 215 },
    { w: 22, d: 22, y0: 0, y1: 255, taper: 0.75 },
    needle(9, 252, 290),
  ]),
  tower('40 Wall Street', -4680, -160, STONE, [
    { w: 36, d: 38, y0: 0, y1: 210 },
    { w: 24, d: 24, y0: 210, y1: 256, taper: 0.35, made: STEEL },
    needle(5, 250, 283),
  ]),
  tower('8 Spruce Street', -4260, -140, STEEL, [{ w: 34, d: 40, y0: 0, y1: 265 }]),
  tower('Woolworth Building', -4210, 40, STONE, [
    { w: 27, d: 27, y0: 0, y1: 205 },
    { w: 21, d: 21, y0: 205, y1: 241, taper: 0.12, made: STEEL },
  ]),
  tower('28 Liberty Street', -4600, -120, DARK, [{ w: 34, d: 86, y0: 0, y1: 248 }]),
  tower('3 World Trade Center', -4420, 190, GLASS, [{ w: 50, d: 40, y0: 0, y1: 329 }]),
  tower('4 World Trade Center', -4500, 180, GLASS, [{ w: 48, d: 38, y0: 0, y1: 298 }]),
];
/** Square at its foot, square at its roof, and the one is turned an eighth against the other. */
export const ONE_WTC = { x: -4360, z: 330, foot: 62, roof: 44, y0: 56, y1: 417, spire: 541 };

/** Everything between: roofs at and just over the cloud, thinning out away from the two centres. */
export function shoulders(): Building[] {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out: Building[] = [];
  const spread = (x0: number, x1: number, z0: number, z1: number, count: number, low: number, high: number) => {
    for (let i = 0; i < count; i++) {
      const x = x0 + random() * (x1 - x0), z = z0 + random() * (z1 - z0), h = low + (high - low) * random() ** 1.7;
      const w = 26 + random() * 24, d = 26 + random() * 34, made = [STONE, GLASS, GRID, STONE, DARK][Math.floor(random() * 5)]!;
      const crowded = LANDMARKS.some((b) => Math.abs(b.x - x) < 62 && Math.abs(b.z - z) < 90);
      if (crowded) continue;
      const tiers: Tier[] = [{ w, d, y0: 0, y1: h }];
      // Stone towers of the twenties step back as they rise.
      if (made === STONE) tiers.push({ w: w * 0.72, d: d * 0.72, y0: h, y1: h + 14 }, { w: w * 0.42, d: w * 0.42, y0: h + 14, y1: h + 24, taper: 0.5 });
      else tiers.push({ w: w * 0.55, d: d * 0.5, y0: h, y1: h + 6 });
      out.push(tower('', x, z, made, tiers));
    }
  };
  spread(420, 1950, -430, 900, 150, 128, 236);
  spread(-500, 420, -260, 900, 40, 122, 186);
  spread(-4900, -4100, -500, 300, 46, 130, 232);
  return out;
}

/** Ten numbers a vertex: position, normal, metres along the face and up it, material, and the building's own shade. */
export const STRIDE = 10;

/** The whole city as triangles, in sky units, centred on the Empire State Building's foot. */
export function cityMesh(): Float32Array {
  const out: number[] = [];
  type P = [number, number, number];
  const face = (corners: P[], made: number, shade: number, along: [number, number][]) => {
    const [a, b, c] = corners as [P, P, P];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const n: P = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...n) || 1;
    for (let i = 1; i + 1 < corners.length; i++)
      for (const j of [0, i, i + 1]) {
        const p = corners[j]!;
        out.push(p[0] * METRE, p[1] * METRE * TALLER, p[2] * METRE, n[0] / size, n[1] / size, n[2] / size, along[j]![0], along[j]![1], made, shade);
      }
  };
  const block = (x: number, z: number, t: Tier, made: number, shade: number) => {
    const [px, pz] = drawn(x, z), k = t.taper ?? 1, cx = px + (t.dx ?? 0), cz = pz + (t.dz ?? 0), s = t.slant ?? 0;
    const [w, d] = [t.w / 2, t.d / 2];
    // Clockwise from the south-east corner, seen from above; the near (east) side first.
    const ring = (f: number, y: number, drop: number): P[] => [[cx - w * f, y - drop, cz - d * f], [cx + w * f, y, cz - d * f], [cx + w * f, y, cz + d * f], [cx - w * f, y - drop, cz + d * f]];
    const low = ring(1, t.y0, 0), high = ring(k, t.y1, s);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, side = i % 2 ? t.d : t.w;
      face([low[i]!, high[i]!, high[j]!, low[j]!], made, shade, [[0, t.y0], [0, t.y1], [side, t.y1], [side, t.y0]]);
    }
    face([high[0]!, high[3]!, high[2]!, high[1]!], made, shade, [[0, -1], [0, -1], [0, -1], [0, -1]]);
  };
  [...LANDMARKS, ...shoulders()].forEach((b, i) => {
    const shade = 0.5 + 0.5 * Math.sin(i * 12.9898);
    for (const t of b.tiers) block(b.x, b.z, t, t.made ?? b.made, shade);
  });
  const { x, z, foot, roof, y0, y1, spire } = ONE_WTC, [cx, cz] = drawn(x, z);
  block(x, z, { w: foot, d: foot, y0: 0, y1: y0 }, GLASS, 0.5);
  const base: P[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [cx + (a! * foot) / 2, y0, cz + (b! * foot) / 2]);
  const top: P[] = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([a, b]) => [cx + (a! * roof) / Math.SQRT2, y1, cz + (b! * roof) / Math.SQRT2]);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    face([base[i]!, top[i]!, base[j]!], GLASS, 0.5, [[0, y0], [foot / 2, y1], [foot, y0]]);
    face([base[j]!, top[i]!, top[j]!], GLASS, 0.5, [[roof / 2, y0], [0, y1], [roof, y1]]);
  }
  face([top[0]!, top[3]!, top[2]!, top[1]!], GLASS, 0.5, [[0, -1], [0, -1], [0, -1], [0, -1]]);
  block(x, z, { w: 34, d: 34, y0: y1, y1: y1 + 8 }, STEEL, 0.5);
  block(x, z, needle(6, y1 + 8, spire), STEEL, 0.5);
  return new Float32Array(out);
}
