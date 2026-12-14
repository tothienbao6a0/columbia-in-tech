/**
 * Small warm details for "Morning on Morningside": the things that make a
 * street look lived in. Parked cars at the kerb (one yellow cab), traffic
 * cones and a sawhorse by a sidewalk shed, a laundry line across a gap
 * between two buildings, puddles left on the asphalt, boats out on the
 * Hudson. Plain data in metres,
 * fronts facing −z (see ../kit.ts); a car's nose points +x, along the road.
 */
import { type Part, type Prop, type Tone, box, cone, cylinder, mulberry32, torus, wedge } from '../kit';
import { PROUD, type SignSpot, type SignedProp } from '../signs-atlas';

/** Muted paints for parked cars (never brick or brownstone: those tones draw masonry courses). */
export const CAR_PAINTS: readonly Tone[] = ['slate', 'copper', 'columbia', 'bronze', 'granite'];

/** A car's dimensions, metres: length, width, wheel diameter, the body's sill and shoulder heights, the roof. */
export const CAR = { L: 4.5, W: 1.76, wheel: 0.64, sill: 0.28, shoulder: 0.88, roof: 1.46 } as const;

/** A wheel: a cylinder lying along z, centred at (x, y, z). */
const wheel = (x: number, y: number, z: number, dia: number, width: number, tone: Tone): Part => ({ shape: 'cylinder', at: [x, y, z - width / 2], size: [dia, width, dia], rot: [Math.PI / 2, 0, 0], tone });

/**
 * A parked car, toy-like and cel-shaded: wheels standing a touch proud of
 * the body, a glass band round the cabin with three pillars, bumpers,
 * headlamps, tail lamps and plates, mirrors. `cab` makes a New York yellow
 * cab: the roof light, and the yellow livery with its checker band painted
 * on as signs (signs.ts) over a cream body.
 */
export function parkedCar(opts: { paint?: number; cab?: boolean } = {}): SignedProp {
  const { L, W, wheel: wd, sill, shoulder, roof } = CAR;
  const cab = !!opts.cab;
  const paint: Tone = cab ? 'cream' : CAR_PAINTS[(((opts.paint ?? 0) % CAR_PAINTS.length) + CAR_PAINTS.length) % CAR_PAINTS.length]!;
  const parts: Part[] = [];
  const ax = 1.38, wz = W / 2 - 0.08, cx = -0.2, cl = 2.3;

  for (const x of [-ax, ax])
    for (const s of [-1, 1]) {
      parts.push(wheel(x, wd / 2, s * wz, wd, 0.2, 'asphalt'));
      parts.push(wheel(x, wd / 2, s * (wz + 0.012), wd * 0.46, 0.2, 'granite'));
    }
  parts.push(box(0, sill, 0, L, shoulder - sill, W, paint));
  // Cabin: the body colour, a glass band standing 2 cm proud all round, three pillars over it, a roof.
  parts.push(box(cx, shoulder, 0, cl, roof - 0.04 - shoulder, W - 0.16, paint));
  parts.push(box(cx, shoulder + 0.06, 0, cl + 0.04, 0.4, W - 0.12, 'glass'));
  for (const px of [cx - cl / 2 + 0.06, cx + 0.05, cx + cl / 2 - 0.06]) parts.push(box(px, shoulder, 0, 0.12, roof - 0.04 - shoulder, W - 0.1, paint));
  parts.push(box(cx, roof - 0.06, 0, cl - 0.1, 0.08, W - 0.2, paint));
  // Ends: bumpers, grille, lamps, plates.
  for (const s of [-1, 1]) parts.push(box(s * (L / 2 - 0.03), 0.26, 0, 0.14, 0.18, W + 0.04, 'granite'));
  parts.push(box(L / 2 + 0.01, 0.5, 0, 0.03, 0.12, 0.7, 'iron'));
  for (const s of [-1, 1]) {
    parts.push(box(L / 2 + 0.01, 0.64, s * 0.6, 0.03, 0.12, 0.3, 'cream'));
    parts.push(box(-L / 2 - 0.01, 0.64, s * 0.62, 0.03, 0.12, 0.24, 'red'));
    parts.push(box(0.92, shoulder + 0.1, s * (W / 2 + 0.05), 0.12, 0.1, 0.1, paint)); // mirrors
  }
  for (const s of [-1, 1]) parts.push(box(s * (L / 2 + 0.03), 0.3, 0, 0.02, 0.12, 0.34, 'cream'));
  if (cab) parts.push(box(cx, roof - 0.02, 0, 0.24, 0.2, 0.72, 'cream')); // the roof light

  const signs: SignSpot[] = [];
  if (cab) {
    const mid = (sill + shoulder) / 2, h = shoulder - sill - 0.04;
    for (const f of ['+z', '-z'] as const) signs.push({ cell: 'cab:side', at: [0, mid, (f === '+z' ? 1 : -1) * (W / 2 + PROUD)], size: [L - 0.12, h], facing: f });
    for (const f of ['+x', '-x'] as const) signs.push({ cell: 'cab:top', at: [(f === '+x' ? 1 : -1) * (L / 2 + PROUD), mid, 0], size: [W - 0.06, h], facing: f });
    const hoodFrom = cx + cl / 2, trunkTo = cx - cl / 2;
    signs.push({ cell: 'cab:top', at: [(hoodFrom + L / 2) / 2, shoulder + PROUD, 0], size: [L / 2 - hoodFrom - 0.04, W - 0.06], facing: '+y' });
    signs.push({ cell: 'cab:top', at: [(trunkTo - L / 2) / 2, shoulder + PROUD, 0], size: [trunkTo + L / 2 - 0.04, W - 0.06], facing: '+y' });
    signs.push({ cell: 'cab:top', at: [cx, roof + 0.02 + PROUD, 0], size: [cl - 0.16, W - 0.26], facing: '+y' });
  }
  return { name: cab ? 'yellow-cab' : 'parked-car', parts, footprint: [L / 2 + 0.1, W / 2 + 0.1], signs };
}

/** A traffic cone, ~0.72 m: a black base, an orange-red cone with two reflective cream bands. */
export function trafficCone(): Prop {
  const H = 0.68, D = 0.32;
  const band = (y: number) => cylinder(0, y, 0, D * (1 - (y + 0.04) / H) + 0.018, 0.07, 'cream');
  return {
    name: 'traffic-cone',
    parts: [box(0, 0, 0, 0.42, 0.04, 0.42, 'iron'), cone(0, 0.04, 0, D, H, 'red'), band(0.24), band(0.4), cylinder(0, 0.04 + H - 0.06, 0, 0.05, 0.05, 'red')],
    footprint: [0.25, 0.25],
  };
}

/** A sawhorse barricade, 1.5 m: a top board striped red and cream, a lower rail, two splayed A-frame legs at each end. */
export function sawhorse(): Prop {
  const parts: Part[] = [];
  const Lb = 1.5, y = 0.82;
  for (let i = 0; i < 6; i++) parts.push(box(-Lb / 2 + Lb / 12 + (i * Lb) / 6, y, 0, Lb / 6, 0.2, 0.04, i % 2 ? 'cream' : 'red'));
  parts.push(box(0, 0.42, 0, Lb - 0.2, 0.12, 0.035, 'cream'));
  const splay = 0.24;
  for (const sx of [-0.62, 0.62])
    for (const sz of [-1, 1]) parts.push({ shape: 'box', at: [sx, 0, sz * 0.2], size: [0.06, 1.0 / Math.cos(splay), 0.05], rot: [sz * -splay, 0, 0], tone: 'bark' });
  for (const sx of [-0.62, 0.62]) parts.push(box(sx, 0.78, 0, 0.08, 0.06, 0.12, 'iron'));
  return { name: 'sawhorse', parts, footprint: [0.85, 0.5] };
}

/**
 * A pulley laundry line strung `length` metres across a gap between two
 * buildings, `height` metres up, along x: an iron bracket and pulley at each
 * end, two strands (the loaded one sagging), and the morning's wash pegged
 * on it: shirts, towels, a sheet, a pair of socks.
 */
export function laundryLine(length: number, height: number, seed = 1): Prop {
  const rnd = mulberry32(seed * 7907 + 3);
  const half = length / 2, sag = Math.min(0.45, length * 0.05);
  const parts: Part[] = [];
  /** Height of the loaded strand at x: a shallow parabola. */
  const lineY = (x: number) => height - sag * (1 - (x / half) ** 2);
  for (const s of [-1, 1]) {
    parts.push(box(s * (half - 0.08), height - 0.25, 0, 0.16, 0.5, 0.08, 'iron'));
    parts.push({ ...torus(s * (half - 0.2), height, 0, 0.22, 0.04, 'iron'), rot: [Math.PI / 2, 0, 0] });
  }
  // The strands as straight runs between knots on the curve.
  const knots = 6;
  for (const [dy, dz, k] of [[0, 0, 1], [0.32, 0.06, 0.35]] as const)
    for (let i = 0; i < knots; i++) {
      const x0 = -half + 0.2 + ((length - 0.4) * i) / knots, x1 = -half + 0.2 + ((length - 0.4) * (i + 1)) / knots;
      const y0 = height + dy - (height - lineY(x0)) * k, y1 = height + dy - (height - lineY(x1)) * k;
      parts.push({ shape: 'box', at: [(x0 + x1) / 2, (y0 + y1) / 2 - 0.008, dz], size: [Math.hypot(x1 - x0, y1 - y0), 0.016, 0.016], rot: [0, 0, Math.atan2(y1 - y0, x1 - x0)], tone: 'iron' });
    }
  // The wash: shirts, towels and a sheet, left to right, hanging from the loaded strand.
  const tones: Tone[] = ['cream', 'columbia', 'red', 'limestone', 'cream', 'copper'];
  const kinds = ['shirt', 'towel', 'socks', 'sheet', 'shirt', 'towel'] as const;
  let x = -half + 0.6;
  for (let i = 0; x < half - 0.6; i++) {
    const kind = kinds[(i + Math.floor(rnd() * 2)) % kinds.length]!;
    const tone = tones[(i * 5 + Math.floor(rnd() * 3)) % tones.length]!;
    const w = kind === 'sheet' ? 1.2 : kind === 'towel' ? 0.55 : kind === 'socks' ? 0.3 : 0.62;
    if (x + w > half - 0.5) break;
    const cxw = x + w / 2, top = lineY(cxw);
    if (kind === 'shirt') {
      parts.push(box(cxw, top - 0.68, 0, w * 0.7, 0.68, 0.02, tone));
      parts.push({ shape: 'box', at: [cxw - w * 0.38, top - 0.3, 0], size: [w * 0.3, 0.22, 0.02], rot: [0, 0, -0.5], tone });
      parts.push({ shape: 'box', at: [cxw + w * 0.38, top - 0.3, 0], size: [w * 0.3, 0.22, 0.02], rot: [0, 0, 0.5], tone });
    } else if (kind === 'socks') {
      for (const dx of [-0.07, 0.07]) parts.push(box(cxw + dx, top - 0.3, 0, 0.09, 0.3, 0.02, tone), box(cxw + dx + 0.04, top - 0.34, 0, 0.12, 0.06, 0.02, tone));
    } else {
      const h = kind === 'sheet' ? 1.1 : 0.8;
      parts.push(box(cxw, top - h, 0, w, h, 0.015, tone));
      if (kind === 'towel') parts.push(box(cxw, top - h + 0.1, 0, w, 0.06, 0.02, tone === 'cream' ? 'columbia' : 'cream'));
    }
    for (const dx of [-w / 2 + 0.06, w / 2 - 0.06]) parts.push(box(cxw + dx, lineY(cxw + dx) - 0.06, 0, 0.025, 0.08, 0.03, 'bark')); // pegs
    x += w + 0.15 + rnd() * 0.2;
  }
  return { name: 'laundry-line', parts, footprint: [half, 0.3] };
}

/**
 * A puddle left on the asphalt: overlapping flat pools of glass tone, so the
 * renderer's glass reflects the sky in them, on a darker wet rim.
 */
export function puddle(seed = 1): Prop {
  const rnd = mulberry32(seed * 2971 + 41);
  const parts: Part[] = [];
  const pools: [number, number, number, number][] = [[0, 0, 1.3, 0.8]];
  for (let i = 0; i < 2; i++) pools.push([(rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.4, 0.5 + rnd() * 0.5, 0.35 + rnd() * 0.3]);
  for (const [x, z, dx, dz] of pools) parts.push({ shape: 'cylinder', at: [x, 0.002, z], size: [dx + 0.14, 0.006, dz + 0.12], tone: 'iron' });
  for (const [x, z, dx, dz] of pools) parts.push({ shape: 'cylinder', at: [x, 0.004, z], size: [dx, 0.008, dz], tone: 'glass' });
  return { name: 'puddle', parts, footprint: [1.0, 0.6] };
}

/**
 * A sloop riding at anchor on the Hudson, bow toward +x: a white hull with a coloured sheer stripe sunk
 * to its waterline, a low cabin, an 11 m mast, and two sails, the main aft of the mast and the jib before
 * it. From Riverside's promenade the river itself sinks behind the wall and the curve of the planet;
 * the sails are what stand over the railing and say "river".
 */
/** The Hudson's surface along the promenade, metres below the walk (riversideEdge's water, props/broadway.ts). */
export const WATERLINE = -0.5;
export const SLOOP = { L: 7.6, W: 2.4, mast: 11, deck: 0.75 } as const;
export function sloop(seed = 1): Prop {
  const r = mulberry32(seed * 7717 + 3);
  const { L, W, mast, deck } = SLOOP;
  const stripe: Tone = (['columbia', 'red', 'slate'] as const)[Math.floor(r() * 3) % 3]!;
  const sail: Tone = r() < 0.75 ? 'cream' : 'columbia';
  const mx = 0.7, y0 = WATERLINE;
  const parts: Part[] = [
    box(-0.3, y0 - 0.35, 0, L - 0.6, deck + 0.35, W, 'cream'),
    // The bow: a wedge rising to the stem, its slope toward the stern.
    wedge(L / 2 - 0.3, y0 - 0.35, 0, W * 0.92, deck + 0.35, 1.1, 'cream', Math.PI / 2),
    box(-0.3, y0 + deck - 0.22, 0, L - 0.5, 0.14, W + 0.04, stripe),
    box(-1.2, y0 + deck, 0, 2.4, 0.55, W - 0.7, 'cream'),
    box(-1.2, y0 + deck + 0.18, 0, 2.44, 0.2, W - 0.66, 'glass'),
    cylinder(mx, y0 + deck, 0, 0.14, mast, 'cream'),
    box(mx - 1.6, y0 + deck + 1.0, 0, 3.4, 0.1, 0.1, 'iron'), // the boom
    // Main aft of the mast (vertical edge at the mast), jib before it.
    wedge(mx - 1.65, y0 + deck + 1.05, 0, 0.06, mast - 1.4, 3.2, sail, Math.PI / 2),
    wedge(mx + 1.25, y0 + deck + 0.4, 0, 0.06, mast * 0.78, 2.4, sail, -Math.PI / 2),
  ];
  return { name: 'sloop', parts, footprint: [L / 2 + 0.3, W / 2 + 0.1] };
}

/**
 * A harbour tug, bow toward +x: a red hull with a black rubbing strake, a cream deckhouse and a taller
 * wheelhouse glazed all round, a black-topped stack, tyre fenders along its sides.
 */
export function tugboat(): Prop {
  const L = 8.6, W = 3.2, deck = 1.1 + WATERLINE, keel = WATERLINE - 0.4;
  const parts: Part[] = [
    box(0, keel, 0, L - 1.2, deck - keel, W, 'red'),
    wedge(L / 2 - 0.6, keel, 0, W * 0.9, deck - keel, 1.2, 'red', Math.PI / 2),
    box(-0.2, deck - 0.3, 0, L - 1.0, 0.22, W + 0.08, 'iron'),
    box(-0.8, deck, 0, 4.0, 1.8, 2.3, 'cream'),
    box(0.6, deck + 1.8, 0, 1.8, 1.5, 2.0, 'cream'),
    box(0.6, deck + 2.3, 0, 1.84, 0.7, 2.04, 'glass'),
    box(0.6, deck + 3.3, 0, 2.1, 0.12, 2.3, 'iron'),
    cylinder(-1.8, deck + 1.8, 0, 0.7, 1.6, 'red'),
    cylinder(-1.8, deck + 3.4, 0, 0.74, 0.35, 'iron'),
  ];
  for (const x of [-2.6, -0.8, 1.0]) for (const z of [-1, 1]) parts.push(torus(x, deck - 0.1, z * (W / 2 + 0.1), 0.55, 0.12, 'iron'));
  return { name: 'tugboat', parts, footprint: [L / 2 + 0.1, W / 2 + 0.3] };
}
