/* What each person wears: city clothes in washed, quiet colours, chosen to go together and to suit the cut. */

export const PARTS = ['skin', 'hair', 'outer', 'inner', 'lower', 'shoes', 'bag', 'detail'] as const;

/** The same seed gives the same numbers, 0 to 1. */
const dice = (seed: number) => { let s = (seed * 2654435761 + 0x9e3779b9) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
type Pick = readonly (readonly [colour: string, weight: number])[];
const choose = (from: Pick, roll: number) => { let x = roll * from.reduce((s, [, w]) => s + w, 0); for (const [c, w] of from) { x -= w; if (x < 0) return c; } return from[0]![0]; };
const linear = (hex: string, d: number) => { const v = parseInt(hex.slice(d * 2, d * 2 + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
/** How light a colour looks, 0 to 1. */
const light = (hex: string) => Math.cbrt(0.21 * linear(hex, 0) + 0.72 * linear(hex, 1) + 0.07 * linear(hex, 2));

/* Skin light to dark, each with the hair that is usual with it. Auburn is rare, and fair hair is ash, not gold. */
const PEOPLE: readonly (readonly [skin: string, weight: number, hair: Pick])[] = [
  ['dcbba6', 3, [['43332a', 4], ['67503e', 3], ['94806a', 1.6], ['5a3527', 0.3], ['8f8c88', 0.9], ['2c2521', 1.4]]],
  ['cfa68c', 4, [['352b25', 5], ['46352b', 3], ['252120', 4], ['8a8783', 0.7]]],
  ['bb9073', 4, [['24201e', 6], ['352b25', 3], ['7f7c79', 0.6]]],
  ['99694c', 3, [['211d1b', 6], ['2f2620', 2], ['777471', 0.5]]],
  ['714b35', 2.4, [['1f1c1a', 6], ['6b6866', 0.4]]],
  ['4f3325', 1.8, [['1d1a19', 6], ['706d6a', 0.4]]],
];
const COATS: Pick = [['24262b', 3], ['2b3345', 3], ['53565a', 3], ['85868a', 2.6], ['a8997f', 2], ['cbc3b3', 2.2], ['5c5f4d', 1.6], ['6a594b', 1.6], ['9a8f80', 1.8], ['5e6c7e', 1], ['6a3532', 0.35]];
const JACKETS: Pick = [['26282c', 2.6], ['303a4d', 2.6], ['6d7075', 2.4], ['9b9c9d', 2], ['6c809a', 2.2], ['87907c', 1.8], ['5f6350', 1.8], ['b7aa94', 1.8], ['ddd7cb', 2], ['7a6757', 1.6], ['a9b4bd', 1.2], ['713a36', 0.35]];
const SHIRTS: Pick = [['eae7e0', 5], ['c6d0da', 2.6], ['d8d0c1', 1.8], ['a7adb1', 1.4], ['9aa593', 1.2], ['4a5262', 1.4], ['2e3035', 1.2], ['b9a9a0', 0.8]];
const TROUSERS: Pick = [['26272b', 3], ['2f374a', 2.4], ['48586f', 3], ['7d90a8', 2.6], ['a3b1c0', 1.2], ['66686b', 1.8], ['a89d88', 2.2], ['5b5d4b', 1.2], ['d2cbbd', 1.4], ['6d5c4e', 1]];
const SHOES: Pick = [['1b1a19', 5], ['43332a', 2.6], ['dedbd4', 3], ['77604a', 1.2], ['7d7f82', 1]];
const BAGS: Pick = [['212122', 3], ['54402f', 2.2], ['8a7050', 1.2], ['c9c1b1', 2], ['3a4454', 1.6], ['595d4b', 1.2]];
const SCARVES: Pick = [['34373d', 2], ['dcd6ca', 2], ['47536a', 1.8], ['8d8a85', 1.6], ['8e967f', 1.2], ['a08f86', 1.2], ['6f3836', 0.35]];
const HEADSCARVES: Pick = [['d5cbbb', 2.4], ['a39a90', 2], ['5e6878', 1.8], ['8f9684', 1.6], ['2c2e34', 1.4], ['b49c93', 1.4]];
const TIES: Pick = [['2a3140', 4], ['4a4d52', 2], ['5b4a45', 1.4], ['5e6b5a', 1]];
const DARK: Pick = [['1d1e21', 3], ['35373b', 1]];
const SUITS: Pick = [['2b303c', 4], ['3f4247', 3], ['6b6e73', 2], ['2a2a2d', 2], ['8a8072', 1], ['55606f', 1]];

/* By the order of bake/people.py: what is over, what is long and pale, and what the last part is. */
const OVER = [COATS, JACKETS, JACKETS, JACKETS, JACKETS, COATS, COATS, SUITS, JACKETS, JACKETS, COATS, JACKETS];
const LAST = [DARK, DARK, DARK, DARK, DARK, SCARVES, HEADSCARVES, TIES, SCARVES, DARK, DARK, DARK];
const SUIT = 7, CHAIR = 11, SHIRTED = [4, 9];

/** Eight colours, linear RGB, in the order of PARTS. The same seed always dresses the same. */
export const outfit = (seed: number, variant = 0): Float32Array => {
  const roll = dice(seed * 31 + variant * 7919), who = choose(PEOPLE.map(([s, w]) => [s, w] as const), roll()), [, , hairs] = PEOPLE.find(([s]) => s === who)!;
  const hair = choose(hairs, roll()), outer = choose(OVER[variant] ?? JACKETS, roll()), inner = variant === SUIT ? choose(SHIRTS.slice(0, 2), roll()) : choose(SHIRTS, roll()), above = SHIRTED.includes(variant) ? inner : outer;
  /* A suit matches. Anyone else's two halves are told apart, and never both pale. */
  let lower = choose(TROUSERS, roll());
  if (variant === SUIT) lower = outer;
  else for (let i = 0; i < 12 && (Math.abs(light(above) - light(lower)) < 0.14 || (light(above) > 0.72 && light(lower) > 0.72)); i++) lower = choose(TROUSERS, roll());
  const wear = [who, hair, outer, inner, lower, choose(SHOES, roll()), choose(variant === CHAIR ? DARK : BAGS, roll()), choose(LAST[variant] ?? DARK, roll())], out = new Float32Array(24), same = 0.9 + 0.2 * roll();
  wear.forEach((hex, i) => { const shade = variant === SUIT && (i === 2 || i === 4) ? same : 0.88 + 0.24 * roll(); for (let d = 0; d < 3; d++) out[i * 3 + d] = linear(hex, d) * shade; });
  return out;
};

/** Somebody's own clothes, as given. */
export const dressed = (wear: string[]): Float32Array => {
  const out = new Float32Array(24);
  wear.forEach((hex, i) => { for (let d = 0; d < 3; d++) out[i * 3 + d] = linear(hex, d); });
  return out;
};
