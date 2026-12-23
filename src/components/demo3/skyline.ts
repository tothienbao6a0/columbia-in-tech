/**
 * New York as it stands out of a low cloud, seen from the east: the tops of
 * Midtown's towers and, further off, Downtown's. Plain data turned into one
 * mesh. Positions and heights are the buildings' own, in metres (x north from
 * 34th Street, z west from Fifth Avenue), drawn in along x so that both ends
 * of the island fit in one view.
 */
export const METRE = 1 / 150;
/** Where a building is drawn: distances are drawn in, and Downtown comes north and stands further back. */
const drawn = (x: number, z: number): [number, number] => (x < -3000 ? [(x + 2600) * 0.62, z * 0.8 + 900] : [x * 0.56, z * 0.7]);
/** Heights are drawn a little taller, as a long lens has them (the bridge is too). */
const TALLER = 1.22;

/** What a building is made of; the shader draws each one's windows. */
export const STONE = 0, GLASS = 1, GRID = 2, STEEL = 3, DARK = 4, CROWN = 5, WOOD = 6;

type Tier = { /** Width (north–south) and depth. */ w: number; d: number; /** Bottom and top. */ y0: number; y1: number; /** The top's size against the bottom's. */ taper?: number; made?: number; /** Off the building's own centre. */ dx?: number; dz?: number; /** How much lower the south edge of the top is. */ slant?: number };
type Tank = { dx: number; dz: number; y: number; r: number };
export type Building = { name: string; x: number; z: number; made: number; tiers: Tier[]; /** Water tanks on the roof. */ tanks?: Tank[] };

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
    // Seven arches, each standing behind and above the last.
    ...[1, 0.95, 0.87, 0.76, 0.62, 0.46, 0.3].map((k, i, all): Tier => ({ w: 31 * k, d: 31 * k, y0: 236 + i * 7, y1: 250 + i * 7, taper: ((all[i + 1] ?? 0.14) / k) * 1.02, made: CROWN })),
    needle(4.6, 288, 319),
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
      const tiers: Tier[] = [{ w, d, y0: 0, y1: h }], kind = random();
      const plant = (y: number, k: number): Tier => ({ w: w * k * (0.4 + random() * 0.3), d: d * k * 0.5, y0: y, y1: y + 5 + random() * 6, dx: (random() - 0.5) * w * k * 0.35, made: DARK });
      if (made === STONE && kind < 0.6) {
        // Stone towers of the twenties step back as they rise, no two alike.
        let k = 1, y = h;
        for (let step = 0, steps = 1 + Math.floor(random() * 3); step < steps; step++) {
          k *= 0.62 + random() * 0.24;
          const up = 7 + random() * 22;
          tiers.push({ w: w * k, d: d * k, y0: y, y1: y + up });
          y += up;
        }
        if (kind < 0.13) tiers.push({ w: w * k * 0.8, d: w * k * 0.8, y0: y, y1: y + 20, taper: 0.1, made: STEEL });
        else tiers.push(plant(y, k));
      } else if (kind < 0.8) {
        tiers.push(plant(h, 1), plant(h, 0.7));
      } else {
        // A slab with a lower wing.
        tiers.push({ w: w * 1.5, d: d * 0.8, y0: 0, y1: h * 0.82 }, plant(h, 1));
      }
      // What a New York roof has on it: stair heads, cooling plant, and a wooden water tank or two.
      const roof = tiers.reduce((a, b) => (b.w > 11 && b.d > 11 && b.y1 > a.y1 ? b : a)), tanks: Tank[] = [];
      const flat = tiers.every((t) => (t.taper ?? 1) > 0.9); // nothing stands on a spire
      const spot = (across: number) => ({ dx: (roof.dx ?? 0) + (random() - 0.5) * (roof.w - across), dz: (random() - 0.5) * (roof.d - across) });
      for (let n = 1 + Math.floor(random() * 4); flat && n > 0; n--) {
        const across = 3 + random() * 6;
        tiers.push({ w: across, d: across * (0.5 + random()), y0: roof.y1, y1: roof.y1 + 2 + random() * 4, made: random() < 0.5 ? DARK : STEEL, ...spot(across * 1.5) });
      }
      if (flat && made !== GLASS) for (let n = Math.floor(random() * 3); n > 0; n--) tanks.push({ y: roof.y1 + 3, r: 2 + random() * 1.1, ...spot(7) });
      out.push({ ...tower('', x, z, made, tiers), tanks });
    }
  };
  spread(420, 1950, -430, 900, 210, 128, 236);
  spread(-900, 420, -260, 1100, 76, 122, 180);
  spread(-4900, -4100, -500, 300, 64, 130, 232);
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
    const low = ring(1, t.y0, 0), high = ring(k, t.y1, s), arch = made === CROWN;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, side = i % 2 ? t.d : t.w;
      face([low[i]!, high[i]!, high[j]!, low[j]!], made, shade, arch ? [[-1, 0], [-1, 1], [1, 1], [1, 0]] : [[0, t.y0], [0, t.y1], [side, t.y1], [side, t.y0]]);
    }
    face([high[0]!, high[3]!, high[2]!, high[1]!], made, shade, [[0, -1], [0, -1], [0, -1], [0, -1]]);
  };
  const drum = (x: number, z: number, { dx, dz, y, r }: Tank) => {
    const [px, pz] = drawn(x, z), SIDES = 8, tall = r * 2.1;
    const rim = (i: number, at: number): P => [px + dx + r * Math.cos((i / SIDES) * Math.PI * 2), at, pz + dz + r * Math.sin((i / SIDES) * Math.PI * 2)];
    const flat: [number, number][] = [[0, -1], [0, -1], [0, -1], [0, -1]];
    for (let i = 0; i < SIDES; i++) {
      face([rim(i, y), rim(i, y + tall), rim(i + 1, y + tall), rim(i + 1, y)], WOOD, 1, flat);
      face([rim(i, y + tall), [px + dx, y + tall + r * 0.9, pz + dz], rim(i + 1, y + tall)], WOOD, 1, flat);
    }
    block(x, z, { w: r, d: r, y0: y - 4, y1: y, dx, dz }, DARK, 1); // the legs, as one
  };
  [...LANDMARKS, ...shoulders()].forEach((b, i) => {
    const shade = 0.5 + 0.5 * Math.sin(i * 12.9898);
    // The whole part of the shade says who it is: 0 a landmark, 1 one of the many between them.
    const who = b.name ? shade * 0.999 : 1 + shade * 0.999;
    for (const t of b.tiers) block(b.x, b.z, t, t.made ?? b.made, who);
    for (const t of b.tanks ?? []) drum(b.x, b.z, t);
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

/**
 * The sun's own view of the city, for the shadows its towers throw on each
 * other: a turn (columns: across, up, towards the sun) and what to add and
 * multiply so that everything lands between -1 and 1.
 */
export function shadowView(mesh: Float32Array, [x, y, z]: readonly [number, number, number]) {
  const flat = Math.hypot(x, z), across = [z / flat, 0, -x / flat], up = [(-y * x) / flat, flat, (-y * z) / flat];
  const axes = [across, up, [-x, -y, -z]], low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.length; i += STRIDE)
    axes.forEach((a, k) => {
      const at = a[0]! * mesh[i]! + a[1]! * mesh[i + 1]! + a[2]! * mesh[i + 2]!;
      low[k] = Math.min(low[k]!, at);
      high[k] = Math.max(high[k]!, at);
    });
  const scale = low.map((l, k) => 1.98 / (high[k]! - l));
  return {
    /** Column by column, as the graphics card reads it. */
    turn: [0, 1, 2].flatMap((c) => axes.map((a, k) => a[c]! * scale[k]!)),
    move: low.map((l, k) => (-(l + high[k]!) / 2) * scale[k]!),
  };
}
