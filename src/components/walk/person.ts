/**
 * A person on these streets, after Messenger's townsfolk: small, stylised and
 * individually readable. They are working adults, late twenties to late
 * fifties, some of them greying: this is an alumni community, not a campus.
 * The head is a sixth and a half of the height; it has a nose, ears, dark
 * dot eyes, brows and a hairstyle (or a hat). The torso tapers from the
 * shoulders to the waist under a clothing layer (a coat, to the hip or the
 * knee, a blazer over a tee, a sweater, a button shirt, a dress). Arms bend
 * at the elbow and end in hands; legs bend at the knee and end in shoes with
 * soles. On top of that, what they carry: satchels, totes, coffee, a glass,
 * phones, umbrellas, scarves, glasses. The hoodie, the sweatshirt, shorts,
 * the book and the brimmed hat are drawn only for a character authored with
 * them (soul.ts); nobody is dealt one.
 *
 * Two halves. The pure half (no three.js at run time) picks appearances,
 * holds the proportions, and turns intentions (sip, check the phone, take a
 * call, push a stroller, hold a lead, talk, shift weight) into joint angles; it is tested beside
 * this file. The rig half (createRig) only turns a look and a pose into
 * instance matrices, through the `emit` it is given, so life.ts and soul.ts
 * each draw their people into their own instanced meshes.
 *
 * Every part a look draws is drawn every frame, in the same order, whatever
 * the pose: the first pass counts the parts and fixes their colours.
 */
import type * as THREE_NS from 'three';
import type { Pose } from './life-motion';

type Three = typeof THREE_NS;
type M4 = THREE_NS.Matrix4;
type Color = THREE_NS.Color;

/* ── Shapes: the unit shapes every person is built from ──────────────── */

export const SPHERE = 0, CAPSULE = 1, BOX = 2, CYLINDER = 3, TAPER = 4;
/** The taper is a frustum whose top is this fraction of its base. */
export const TAPER_TOP = 0.7;
/** The unit taper (diameter 1 at the base, height 1), for the instanced mesh. */
export const taperGeometry = (THREE: Three, segments: number) => new THREE.CylinderGeometry(0.5 * TAPER_TOP, 0.5, 1, segments);

/* ── Palette: the scene's muted stone and teal, a realistic range of skin ── */

/** Skin, light to deep. */
export const SKIN = ['#f6dcc8', '#efc9ab', '#e2b38e', '#cf9e78', '#b8805b', '#9a6545', '#7a4b33', '#5b3828'];
const HAIR_DARK = ['#1d1a19', '#2a2320', '#3b2a22', '#4b3427'];
const HAIR_LIGHT = ['#cdb383', '#a8885e', '#8a4a32', '#6e4430'];
export const HAIR_GREY = ['#666a6e', '#868b90', '#aeb4b8'];
export const COATS = ['#b08a5e', '#3f4448', '#34445e', '#6f7458', '#3f6a66', '#5c6b78', '#6e3a40', '#cdbfa5'];
export const BLAZERS = ['#34445e', '#4a4f55', '#7a6a55', '#5f6d5c', '#6e3a40', '#8a8f92', '#2f3338'];
export const KNITS = ['#9aae8c', '#5e8a78', '#7fa8a0', '#bfd3cc', '#e9dfc8', '#c9a24e', '#b8674f', '#c48f86', '#a3a5a2', '#34445e', '#6c4a5a', '#d8ccb4'];
export const SHIRTS = ['#eeeae0', '#c9dbe4', '#bfd3cc', '#6d8296', '#e8d9c4', '#9fb3c8'];
export const DRESSES = ['#b8674f', '#34445e', '#7a8a6a', '#6c4a5a', '#c9a24e', '#3f6a66', '#c48f86'];
export const TROUSERS = ['#3a3d40', '#c2ae8c', '#5f634c', '#6e5b45', '#2b2a29', '#a79c88'];
export const DENIM = ['#4c607a', '#2f3a4c', '#5b7391'];
const TIGHTS = ['#2b2a29', '#3a3532', '#4a4f55'];
export const SHOES = ['#efe9dc', '#2e2c2b', '#6b4a35', '#a07850', '#2e2c2b', '#4a3628'];
/** One accent each: headwear, scarf, a hair tie, a sweater stripe, a belt. */
export const ACCENTS = ['#d9714f', '#c9a24e', '#8fc0e0', '#b5563f', '#5e8a78', '#e0b25a', '#9c5a6e', '#7fa8a0'];
export const BAGS = ['#6e5b45', '#34445e', '#7a8a6a', '#3f4448', '#b08a5e', '#5e8a78', '#e9dfc8'];
const BOOKS = ['#b8674f', '#34445e', '#9aae8c', '#c9a24e', '#7d3f45'];
export const COLUMBIA = '#8fc0e0';
const CREAM = '#f1e9d6';
const FIXED = {
  eye: '#231d1b',
  lens: '#d8e3e1',
  frame: '#3b2c24',
  cup: '#f3eee2',
  lid: '#d9d2c3',
  drink: '#c98b3f',
  sleeve: '#9c6b4a',
  phone: '#2e3336',
  screen: '#9fb8c4',
  page: '#f1e9d6',
  leather: '#4a3628',
  brass: '#c9a24e',
  wood: '#6e4a32',
  tip: '#38423f',
  button: '#2f2a27',
};

/* ── Appearance: seeded picks ─────────────────────────────────────────── */

export const HAIRSTYLES = ['crop', 'side', 'bob', 'bun', 'ponytail', 'afro', 'long', 'bald', 'cap', 'beanie', 'brim'] as const;
export type HairStyle = (typeof HAIRSTYLES)[number];
export const TOPS = ['coat', 'blazer', 'sweater', 'shirt', 'dress', 'hoodie', 'sweatshirt'] as const;
export type Top = (typeof TOPS)[number];
export const BOTTOMS = ['trousers', 'jeans', 'skirt', 'shorts'] as const;
export type Bottom = (typeof BOTTOMS)[number];

/** Everything about how someone looks, as plain data (hex colours). */
export type Appearance = {
  /** Years; it only decides how likely the hair is to have greyed. */
  age: number;
  h: number;
  build: number;
  head: number;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  beard: boolean;
  top: Top;
  topColor: string;
  /** What shows under a coat's or a blazer's lapels; a hoodie's drawstrings. */
  inner: string;
  /** A coat to the knee rather than the hip. */
  long: boolean;
  /** A stripe across a sweater's chest. */
  stripe: boolean;
  /** Shirt sleeves rolled to the elbow. */
  rolled: boolean;
  bottom: Bottom;
  bottomColor: string;
  /** Tights under a skirt or dress, or null for bare legs. */
  tights: string | null;
  shoes: string;
  accent: string;
  backpack: boolean;
  tote: boolean;
  /** A messenger bag: the strap across the chest, the bag at the left hip. */
  satchel: boolean;
  bag: string;
  coffee: boolean;
  /** A drink in a glass, in the hand that would hold a coffee. */
  glass: boolean;
  phone: boolean;
  book: boolean;
  bookColor: string;
  umbrella: boolean;
  scarf: boolean;
  glasses: boolean;
  headphones: boolean;
};

/** hands: may carry things in them; back: may wear a bag. */
export type PickOptions = { hands?: boolean; back?: boolean };

const pickOf = <T,>(list: readonly T[], r: () => number) => list[Math.floor(r() * list.length) % list.length];
/** Picks a key by weight, from one draw of r. */
function weighted<K extends string>(w: Record<K, number>, r: () => number): K {
  const keys = Object.keys(w) as K[];
  let total = 0;
  for (const k of keys) total += w[k];
  let x = r() * total;
  for (const k of keys) if ((x -= w[k]) < 0) return k;
  return keys[keys.length - 1];
}

/** How likely hair is to have greyed by an age: never before the late thirties, more often than not by the late fifties. */
export const greying = (age: number) => 0.85 * smooth(36, 62, age);

/**
 * Someone, from a seeded generator: height and build, skin and hair, a
 * hairstyle, clothes in the scene's muted palette with one accent colour,
 * and what they carry. The same generator state always gives the same
 * person, and each call draws the same number of values.
 */
export function pickAppearance(r: () => number, opts: PickOptions = {}): Appearance {
  const hands = opts.hands ?? true, back = opts.back ?? true;
  const age = 27 + Math.floor(r() * 31);
  const h = 1.56 + r() * 0.35;
  const build = 0.87 + r() * 0.35;
  const head = 0.97 + r() * 0.06;
  const skinI = Math.floor(r() * SKIN.length) % SKIN.length;
  const hr = r(), hc = r();
  const hair = hr < greying(age) ? pickOf(HAIR_GREY, () => hc) : skinI < 4 && hr > 0.6 ? pickOf(HAIR_LIGHT, () => hc) : pickOf(HAIR_DARK, () => hc);
  const hairStyle = weighted({ crop: 20, side: 16, bob: 14, bun: 11, ponytail: 6, afro: 8, long: 13, bald: 8, cap: 2, beanie: 4, brim: 0 } as Record<HairStyle, number>, r);
  const beardRoll = r();
  const beard = (hairStyle === 'bald' && beardRoll < 0.5) || ((hairStyle === 'crop' || hairStyle === 'side' || hairStyle === 'cap' || hairStyle === 'beanie') && beardRoll < 0.26);
  const top = weighted({ coat: 30, blazer: 24, sweater: 18, shirt: 14, dress: 14, hoodie: 0, sweatshirt: 0 }, r);
  const tc = r(), lr = r();
  const long = top === 'coat' && lr < 0.6;
  const topColor =
    top === 'coat' ? pickOf(COATS, () => tc) : top === 'blazer' ? pickOf(BLAZERS, () => tc) : top === 'shirt' ? pickOf(SHIRTS, () => tc) : top === 'dress' ? pickOf(DRESSES, () => tc) : pickOf(KNITS, () => tc);
  const inner = pickOf(top === 'coat' || top === 'blazer' ? [...SHIRTS, ...KNITS] : [CREAM, '#e9dfc8', '#d8ccb4'], r);
  const sr = r(), rr = r();
  const stripe = top === 'sweater' && sr < 0.45;
  const rolled = top === 'shirt' && rr < 0.6;
  const br = r(), bc = r();
  const bottom: Bottom = top === 'dress' ? 'skirt' : br < 0.56 ? 'trousers' : br < 0.85 ? 'jeans' : 'skirt';
  const bottomColor = top === 'dress' ? topColor : bottom === 'trousers' ? pickOf(TROUSERS, () => bc) : bottom === 'jeans' ? pickOf(DENIM, () => bc) : pickOf(DRESSES, () => bc);
  const tr = r();
  const tights = bottom === 'skirt' && tr < 0.55 ? pickOf(TIGHTS, () => tr / 0.55) : null;
  const shoes = pickOf(SHOES, r);
  const accent = pickOf(ACCENTS, r);
  const bagRoll = r();
  const satchel = back && bagRoll < 0.24;
  const tote = back && !satchel && bagRoll < 0.46;
  const backpack = back && !satchel && !tote && bagRoll < 0.51;
  const bag = pickOf(BAGS, r);
  const handR = r(), handL = r();
  const coffee = hands && handR < 0.3;
  const phone = hands && handL < 0.3;
  const umbrella = hands && !phone && handL < 0.38;
  const bookColor = pickOf(BOOKS, r);
  const scarf = r() < 0.26;
  const glasses = r() < 0.32;
  const hp = r();
  const headphones = hp < 0.05 && hairStyle !== 'cap';
  return { age, h, build, head, skin: SKIN[skinI], hair, hairStyle, beard, top, topColor, inner, long, stripe, rolled, bottom, bottomColor, tights, shoes, accent, backpack, tote, satchel, bag, coffee, glass: false, phone, book: false, bookColor, umbrella, scarf, glasses, headphones };
}

/**
 * The regulars: people written down rather than dealt, so the mix of ages,
 * builds and clothes along the walk is a decision and not a roll. Each is
 * laid over a seeded look (which adds whatever is not said here).
 */
const PLAIN = { beard: false, stripe: false, rolled: false, scarf: false, glasses: false, headphones: false, tights: null } as const;
export const WHO = {
  camelCoat: { ...PLAIN, age: 44, h: 1.83, build: 1.04, skin: '#7a4b33', hair: '#2a2320', hairStyle: 'crop', beard: true, top: 'coat', long: true, topColor: '#b08a5e', inner: '#eeeae0', bottom: 'trousers', bottomColor: '#3a3d40', shoes: '#4a3628', satchel: true, bag: '#4a3628', coffee: true },
  navyBlazer: { ...PLAIN, age: 53, h: 1.68, build: 0.98, skin: '#efc9ab', hair: '#aeb4b8', hairStyle: 'bob', top: 'blazer', topColor: '#34445e', inner: '#eeeae0', bottom: 'trousers', bottomColor: '#c2ae8c', shoes: '#6b4a35', glasses: true, phone: true },
  greenCoat: { ...PLAIN, age: 47, h: 1.65, build: 1.0, skin: '#9a6545', hair: '#2a2320', hairStyle: 'bun', top: 'coat', long: true, topColor: '#3f6a66', inner: '#e9dfc8', bottom: 'jeans', bottomColor: '#2f3a4c', shoes: '#2e2c2b', scarf: true, accent: '#c9a24e' },
  newParent: { ...PLAIN, age: 36, h: 1.79, build: 1.06, skin: '#cf9e78', hair: '#2a2320', hairStyle: 'side', beard: true, top: 'sweater', topColor: '#d8ccb4', bottom: 'jeans', bottomColor: '#4c607a', shoes: '#efe9dc' },
  rustDress: { ...PLAIN, age: 34, h: 1.71, build: 0.94, skin: '#b8805b', hair: '#1d1a19', hairStyle: 'long', top: 'dress', topColor: '#b8674f', bottom: 'skirt', bottomColor: '#b8674f', tights: '#3a3532', shoes: '#2e2c2b', accent: '#4a3628', tote: true, bag: '#34445e' },
  greyCoat: { ...PLAIN, age: 58, h: 1.76, build: 1.12, skin: '#f6dcc8', hair: '#aeb4b8', hairStyle: 'side', top: 'coat', long: true, topColor: '#3f4448', inner: '#c9dbe4', bottom: 'trousers', bottomColor: '#3a3d40', shoes: '#2e2c2b', glasses: true, scarf: true, accent: '#9c5a6e' },
  sageBlazer: { ...PLAIN, age: 41, h: 1.7, build: 1.08, skin: '#5b3828', hair: '#1d1a19', hairStyle: 'afro', top: 'blazer', topColor: '#5f6d5c', inner: '#e9d9c0', bottom: 'jeans', bottomColor: '#2f3a4c', shoes: '#a07850', coffee: true },
  rolledShirt: { ...PLAIN, age: 31, h: 1.74, build: 0.92, skin: '#e2b38e', hair: '#1d1a19', hairStyle: 'side', top: 'shirt', topColor: '#c9dbe4', rolled: true, bottom: 'trousers', bottomColor: '#5f634c', shoes: '#efe9dc', satchel: true, bag: '#6e5b45' },
  charcoalBlazer: { ...PLAIN, age: 49, h: 1.86, build: 1.16, skin: '#7a4b33', hair: '#666a6e', hairStyle: 'bald', beard: true, top: 'blazer', topColor: '#4a4f55', inner: '#2f3338', bottom: 'trousers', bottomColor: '#a79c88', shoes: '#4a3628', glasses: true },
  plumKnit: { ...PLAIN, age: 39, h: 1.61, build: 1.18, skin: '#f6dcc8', hair: '#8a4a32', hairStyle: 'bob', top: 'sweater', topColor: '#6c4a5a', bottom: 'trousers', bottomColor: '#2b2a29', shoes: '#6b4a35', tote: true, bag: '#e9dfc8' },
  navyDress: { ...PLAIN, age: 51, h: 1.63, build: 1.1, skin: '#cf9e78', hair: '#666a6e', hairStyle: 'bun', top: 'dress', topColor: '#34445e', bottom: 'skirt', bottomColor: '#34445e', tights: '#2b2a29', shoes: '#2e2c2b', accent: '#c9a24e' },
  oliveCoat: { ...PLAIN, age: 33, h: 1.77, build: 0.98, skin: '#efc9ab', hair: '#4b3427', hairStyle: 'crop', top: 'coat', long: false, topColor: '#6f7458', inner: '#eeeae0', bottom: 'jeans', bottomColor: '#4c607a', shoes: '#a07850', satchel: true, bag: '#3f4448' },
  tealShirt: { ...PLAIN, age: 45, h: 1.81, build: 1.2, skin: '#b8805b', hair: '#3b2a22', hairStyle: 'crop', beard: true, top: 'shirt', topColor: '#6d8296', rolled: true, bottom: 'trousers', bottomColor: '#c2ae8c', shoes: '#4a3628' },
  creamKnit: { ...PLAIN, age: 38, h: 1.69, build: 0.93, skin: '#e2b38e', hair: '#1d1a19', hairStyle: 'bob', top: 'sweater', topColor: '#e9dfc8', bottom: 'trousers', bottomColor: '#3a3d40', shoes: '#2e2c2b', glasses: true },
  stoneBlazer: { ...PLAIN, age: 55, h: 1.79, build: 1.02, skin: '#e2b38e', hair: '#868b90', hairStyle: 'crop', top: 'blazer', topColor: '#7a6a55', inner: '#eeeae0', bottom: 'jeans', bottomColor: '#2f3a4c', shoes: '#4a3628' },
  wineCoat: { ...PLAIN, age: 43, h: 1.72, build: 1.06, skin: '#efc9ab', hair: '#6e4430', hairStyle: 'long', top: 'coat', long: true, topColor: '#6e3a40', inner: '#e9dfc8', bottom: 'trousers', bottomColor: '#3a3d40', shoes: '#2e2c2b' },
  slateKnit: { ...PLAIN, age: 48, h: 1.75, build: 1.14, skin: '#5b3828', hair: '#1d1a19', hairStyle: 'crop', top: 'sweater', topColor: '#7fa8a0', bottom: 'trousers', bottomColor: '#6e5b45', shoes: '#4a3628', glasses: true },
} satisfies Record<string, Partial<Appearance>>;
export type Who = keyof typeof WHO;

/** A colour lightened (f > 1, toward white) or darkened (f < 1), as hex. */
export function shade(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => {
    const x = f <= 1 ? v * f : v + (255 - v) * (f - 1);
    return Math.max(0, Math.min(255, Math.round(x)));
  };
  const r = ch((n >> 16) & 255), g = ch((n >> 8) & 255), b = ch(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

/* ── Proportions ──────────────────────────────────────────────────────── */

/** Joint heights and segment lengths as fractions of height (the legs are life-motion's, so the sitters' and cyclists' IK still fits). */
export const BODY = { hip: 0.5, thigh: 0.245, shin: 0.225, waist: 0.04, shoulder: 0.812, upperArm: 0.165, forearm: 0.145, neck: 0.03, shoulderX: 0.112 } as const;
/** Head height, chin to crown, before hair: a sixth and a half of the body (a child's head scale makes it larger). */
export const headHeight = (h: number, head = 1) => (h / 6.5) * head;
/** The shoulder line above the chest pivot (the waist), metres. */
export const chestTop = (h: number) => (BODY.shoulder - BODY.hip - BODY.waist) * h;
/** Where the arms hang from, above the chest pivot. */
export const shoulderY = (h: number) => chestTop(h) - 0.03 * h;
/** The top of the head (crown, no hair) above the feet. */
export const crown = (h: number, head = 1) => (BODY.shoulder + 0.03) * h + 0.04 * headHeight(h, head) + 0.92 * headHeight(h, head);

/**
 * Where a hand ends up, in the chest frame (x left, y up, z forward, from
 * the waist pivot), for an arm swung forward by `swing`, spread out by
 * `out`, turned in by `turn` (the forearm toward the body) and bent at the
 * elbow by `elbow`. The rig's arm, without three.js; writes into `res`.
 */
export function armReach(h: number, build: number, side: number, swing: number, out: number, elbow: number, turn = 0, res: number[] = [0, 0, 0]) {
  const U = BODY.upperArm * h, F = BODY.forearm * h + 0.022 * h;
  // forearm, in the upper arm's frame, after the elbow (Rx(−elbow))
  let x = 0, y = -U - F * Math.cos(elbow), z = F * Math.sin(elbow), t: number;
  // the shoulder: Rx(−swing) · Ry(−side · turn) · Rz(side · (0.06 + out)), as three.js composes Euler XYZ
  const a = side * (0.06 + out), ca = Math.cos(a), sa = Math.sin(a);
  t = x * ca - y * sa;
  y = x * sa + y * ca;
  x = t;
  const r = -side * turn, cr = Math.cos(r), sr = Math.sin(r);
  t = x * cr + z * sr;
  z = -x * sr + z * cr;
  x = t;
  const cs = Math.cos(-swing), sn = Math.sin(-swing);
  t = y * cs - z * sn;
  z = y * sn + z * cs;
  y = t;
  res[0] = x + side * BODY.shoulderX * h * build;
  res[1] = y + shoulderY(h);
  res[2] = z;
  return res;
}

/**
 * A point given in the root frame (y up, z forward, feet at the origin) in
 * the chest frame of a body leaning by `lean` with its hips lifted by `bob`.
 */
export function toChest(h: number, lean: number, bob: number, y: number, z: number, out: { y: number; z: number }) {
  const dy = y - (BODY.hip + BODY.waist) * h - bob, c = Math.cos(lean), s = Math.sin(lean);
  out.y = dy * c + z * s;
  out.z = -dy * s + z * c;
  return out;
}

const fk = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
/**
 * The swing, spread and elbow that put a hand on (x, y, z) in the chest
 * frame: Newton steps on the rig's own arm (armReach), starting from the
 * pose already in `out` (last frame's, or a guess), so the arm stays on the
 * same, natural branch: elbow down, the spread within reason. Out of
 * reach, the hand gets as close as it can.
 */
export function armTo(h: number, build: number, side: number, x: number, y: number, z: number, out: { arm: number; out: number; elbow: number }, turn = 0, steps = 12) {
  let q0 = out.arm, q1 = out.out, q2 = out.elbow;
  const e = 1e-4;
  for (let it = 0; it < steps; it++) {
    armReach(h, build, side, q0, q1, q2, turn, fk[0]);
    armReach(h, build, side, q0 + e, q1, q2, turn, fk[1]);
    armReach(h, build, side, q0, q1 + e, q2, turn, fk[2]);
    armReach(h, build, side, q0, q1, q2 + e, turn, fk[3]);
    const r0 = x - fk[0][0], r1 = y - fk[0][1], r2 = z - fk[0][2];
    if (r0 * r0 + r1 * r1 + r2 * r2 < 1e-8) break;
    // Jacobian columns, then solve J·d = r by Cramer's rule.
    const a = (fk[1][0] - fk[0][0]) / e, b = (fk[2][0] - fk[0][0]) / e, c = (fk[3][0] - fk[0][0]) / e;
    const d = (fk[1][1] - fk[0][1]) / e, f = (fk[2][1] - fk[0][1]) / e, g = (fk[3][1] - fk[0][1]) / e;
    const k = (fk[1][2] - fk[0][2]) / e, l = (fk[2][2] - fk[0][2]) / e, m = (fk[3][2] - fk[0][2]) / e;
    const det = a * (f * m - g * l) - b * (d * m - g * k) + c * (d * l - f * k);
    if (Math.abs(det) < 1e-9) break;
    const d0 = (r0 * (f * m - g * l) - b * (r1 * m - g * r2) + c * (r1 * l - f * r2)) / det;
    const d1 = (a * (r1 * m - g * r2) - r0 * (d * m - g * k) + c * (d * r2 - r1 * k)) / det;
    const d2 = (a * (f * r2 - r1 * l) - b * (d * r2 - r1 * k) + r0 * (d * l - f * k)) / det;
    const step = Math.min(1, 0.6 / (Math.abs(d0) + Math.abs(d1) + Math.abs(d2) + 1e-9));
    q0 = Math.min(2.6, Math.max(-1, q0 + d0 * step));
    q1 = Math.min(1.6, Math.max(-0.9, q1 + d1 * step));
    q2 = Math.min(2.6, Math.max(0, q2 + d2 * step));
  }
  out.arm = q0;
  out.out = q1;
  out.elbow = q2;
  return out;
}

/* ── Intentions → joint angles ───────────────────────────────────────── */

/** Per-frame body controls beyond the pose: torso lean, head turn, arm spread, and what the hands are doing. */
export type Body = { lean: number; headPitch: number; headYaw: number; headRoll: number; outL: number; outR: number; turnL: number; turnR: number; sip: number; read: number; /** 1 while the hat is on and the cup in hand, 0 once they have been knocked flying; and how far apart the thighs are held (astride something), radians. */ hat: number; cup: number; astride: number };
/** How far a relaxed upper arm is turned in, so the palms face the thighs and elbows bend a little across. */
export const TURN = 0.15;
export const newBody = (): Body => ({ lean: 0.02, headPitch: 0.02, headYaw: 0, headRoll: 0, outL: 0, outR: 0, turnL: TURN, turnR: TURN, sip: 0, read: 0, hat: 1, cup: 1, astride: 0 });
/** A body standing at ease. */
export function rest(b: Body) {
  b.lean = 0.02;
  b.headPitch = 0.02;
  b.headYaw = 0;
  b.headRoll = 0;
  b.outL = b.outR = 0;
  b.turnL = b.turnR = TURN;
  b.sip = b.read = b.astride = 0;
  b.hat = b.cup = 1;
  return b;
}

/** What someone is doing with their hands this frame: 0..1 each; call: the phone at the ear; push: both hands on a stroller's bar; table: a forearm along a café table; lead: the side holding a dog's lead (+1 left, −1 right, 0 none). */
export type Act = { phone: number; call: number; sip: number; read: number; push: number; table: number; lead: number };
export const newAct = (): Act => ({ phone: 0, call: 0, sip: 0, read: 0, push: 0, table: 0, lead: 0 });

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** An arm pose (upper arm turned in by `turn`) that puts the hand at (x, y, z) in the chest frame of someone 1 m tall; angles do not change with height. */
const solve = (side: number, x: number, y: number, z: number, turn: number, from = { arm: 0.4, out: 0, elbow: 1.4 }) => ({ ...armTo(1, 1, side, x, y, z, { ...from }, turn, 60), turn });
/** Where a stroller's bar is, in the chest frame of someone 1 m tall: half its grip, height above the waist pivot, reach. */
export const PUSH = { x: 0.105, y: 0.05, z: 0.235 } as const;
/** Where the hands go, solved once on the rig's own arm. */
const HOLD = {
  cup: solve(-1, -0.075, 0.15, 0.16, 0.3), // a coffee before the lower chest
  sip: solve(-1, -0.03, 0.3, 0.11, 0.6), // the cup at the mouth
  phone: solve(1, 0.035, 0.2, 0.19, 0.5), // a phone held up below the face
  ear: solve(1, 0.082, 0.345, 0.045, 0.2, { arm: 0.9, out: 0.3, elbow: 2.3 }), // a phone at the ear
  push: solve(1, PUSH.x, PUSH.y, PUSH.z, 0.1), // a stroller's bar (mirrored for the right)
  table: solve(1, 0.05, 0.1, 0.2, 0.5), // a forearm along a café table
  read: solve(1, 0.06, 0.16, 0.2, 0.4), // an open book in both hands (mirrored for the right)
  hug: solve(1, 0.01, 0.12, 0.1, 0.7), // a closed book against the chest
};
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/**
 * The arms of someone carrying things, over whatever the walk cycle or
 * stance put there: coffee in the right hand (held before the chest, raised
 * to the mouth to sip), a phone in the left (swinging, held up to read, or at
 * the ear), a stroller's bar in both,
 * a book (against the chest, or open in both hands), an umbrella tucked
 * under the left arm, a tote's strap held on the right shoulder, a lead.
 * Free arms keep their swing. Also tips the head down to a phone or book.
 */
export function holdArms(a: Appearance, p: Pose, b: Body, act: Act) {
  const cup = a.coffee || a.glass;
  b.sip = cup ? act.sip : 0;
  b.read = a.book ? act.read : 0;
  // Left hand.
  if (act.lead > 0) {
    p.armL = 0.32;
    p.elbowL = 0.5;
    b.outL = 0.05;
  } else if (act.push > 0) {
    p.armL = mix(p.armL, HOLD.push.arm, act.push);
    p.elbowL = mix(p.elbowL, HOLD.push.elbow, act.push);
    b.outL = mix(b.outL, HOLD.push.out, act.push);
    b.turnL = mix(b.turnL, HOLD.push.turn, act.push);
  } else if (act.table > 0) {
    p.armL = mix(p.armL, HOLD.table.arm, act.table);
    p.elbowL = mix(p.elbowL, HOLD.table.elbow, act.table);
    b.outL = mix(b.outL, HOLD.table.out, act.table);
    b.turnL = mix(b.turnL, HOLD.table.turn, act.table);
  } else if (a.phone) {
    const t = act.phone;
    p.armL = mix(p.armL, HOLD.phone.arm, t);
    p.elbowL = mix(p.elbowL, HOLD.phone.elbow, t);
    b.outL = mix(b.outL, HOLD.phone.out, t);
    b.turnL = mix(b.turnL, HOLD.phone.turn, t);
    b.headPitch += 0.5 * t;
    const c = act.call;
    p.armL = mix(p.armL, HOLD.ear.arm, c);
    p.elbowL = mix(p.elbowL, HOLD.ear.elbow, c);
    b.outL = mix(b.outL, HOLD.ear.out, c);
    b.turnL = mix(b.turnL, HOLD.ear.turn, c);
    b.headRoll -= 0.08 * c;
  } else if (a.book) {
    const t = act.read;
    p.armL = mix(HOLD.hug.arm, HOLD.read.arm, t);
    p.elbowL = mix(HOLD.hug.elbow, HOLD.read.elbow, t);
    b.outL = mix(HOLD.hug.out, HOLD.read.out, t);
    b.turnL = mix(HOLD.hug.turn, HOLD.read.turn, t);
    b.headPitch += 0.45 * t;
  } else if (a.umbrella) {
    p.armL = 0.04 + 0.2 * p.armL;
    p.elbowL = 0.55;
    b.outL = 0.02;
  }
  // Right hand.
  if (act.lead < 0) {
    p.armR = 0.32;
    p.elbowR = 0.5;
    b.outR = 0.05;
  } else if (act.push > 0) {
    p.armR = mix(p.armR, HOLD.push.arm, act.push);
    p.elbowR = mix(p.elbowR, HOLD.push.elbow, act.push);
    b.outR = mix(b.outR, HOLD.push.out, act.push);
    b.turnR = mix(b.turnR, HOLD.push.turn, act.push);
  } else if (cup) {
    const t = act.sip;
    p.armR = mix(HOLD.cup.arm, HOLD.sip.arm, t);
    p.elbowR = mix(HOLD.cup.elbow, HOLD.sip.elbow, t);
    b.outR = mix(HOLD.cup.out, HOLD.sip.out, t);
    b.turnR = mix(HOLD.cup.turn, HOLD.sip.turn, t);
    b.headPitch -= 0.12 * t;
  } else if (a.book && act.read > 0) {
    const t = act.read;
    p.armR = mix(p.armR, HOLD.read.arm, t);
    p.elbowR = mix(p.elbowR, HOLD.read.elbow, t);
    b.outR = mix(b.outR, HOLD.read.out, t);
    b.turnR = mix(b.turnR, HOLD.read.turn, t);
  } else if (a.tote) {
    p.armR = 0.05 + 0.15 * p.armR;
    p.elbowR = 1.65;
    b.outR = -0.02;
  }
  return p;
}

/**
 * Standing about: the weight rests on one leg and moves to the other every
 * twenty seconds or so; the hip shifts over the standing leg and rises on
 * its side, the free knee softens, the shoulders turn a little, the arms
 * hang with soft elbows.
 */
export function stance(t: number, seed: number, out: Pose): Pose {
  const w = Math.tanh(2.5 * Math.sin(t * 0.21 + seed * 1.7)); // +1: weight on the left, −1: on the right
  const freeL = Math.max(0, -w), freeR = Math.max(0, w);
  out.shift = 0.028 * w;
  out.sway = 0.07 * w;
  out.hipL = 0.03 + 0.1 * freeL;
  out.hipR = 0.03 + 0.1 * freeR;
  out.kneeL = 0.03 + 0.22 * freeL;
  out.kneeR = 0.03 + 0.22 * freeR;
  out.twist = 0.06 * Math.sin(t * 0.13 + seed * 3);
  out.armL = 0.04 + 0.03 * Math.sin(t * 0.8 + seed);
  out.armR = 0.05 + 0.03 * Math.sin(t * 0.7 + seed * 2);
  out.elbowL = 0.16 + 0.04 * Math.sin(t * 0.6 + seed);
  out.elbowR = 0.16 + 0.04 * Math.sin(t * 0.5 + seed * 2);
  out.bob = -0.004 * (freeL + freeR);
  return out;
}

/**
 * A talking arm's gesture at strength `talk` (0..1): the forearm comes up
 * and opens, beating with the words. Writes that side's arm and elbow into
 * the pose and its spread into the body.
 */
export function gesture(t: number, seed: number, talk: number, side: number, p: Pose, b: Body) {
  const arm = 0.18 + talk * (0.32 + 0.14 * Math.sin(t * 1.7 + seed));
  const elbow = 0.3 + talk * (0.95 + 0.3 * Math.sin(t * 3.1 + seed * 2));
  const out = 0.04 + talk * 0.18 * (0.5 + 0.5 * Math.sin(t * 1.3 + seed));
  if (side > 0) {
    p.armL = Math.max(p.armL, arm);
    p.elbowL = Math.max(p.elbowL, elbow);
    b.outL = out;
  } else {
    p.armR = Math.max(p.armR, arm);
    p.elbowR = Math.max(p.elbowR, elbow);
    b.outR = out;
  }
}

/** A smooth on/off rhythm (0..1): on for about `duty` of every `period` seconds, offset by seed. */
export function beat(t: number, seed: number, period: number, duty: number) {
  const u = (((t / period + seed * 0.618) % 1) + 1) % 1;
  const edge = Math.min(0.12, duty / 2, (1 - duty) / 2);
  return smooth(0, edge, u) * (1 - smooth(duty, duty + edge, u));
}

/* ── The rig: a look and a pose → instance matrices ─────────────────── */

/** An appearance resolved to colours, with the shades its details use. */
export type Look = {
  a: Appearance;
  h: number;
  skin: Color;
  hair: Color;
  brow: Color;
  eye: Color;
  top: Color;
  topDark: Color;
  topLight: Color;
  inner: Color;
  sleeve: Color;
  forearm: Color;
  cuff: Color;
  seat: Color;
  thighs: Color;
  shins: Color;
  hem: Color;
  skirt: Color;
  shoes: Color;
  sole: Color;
  accent: Color;
  accentDark: Color;
  hat: Color;
  bag: Color;
  bagDark: Color;
  button: Color;
  crest: Color;
  belt: Color;
  brass: Color;
  lens: Color;
  frame: Color;
  cup: Color;
  lid: Color;
  drink: Color;
  cupSleeve: Color;
  phone: Color;
  screen: Color;
  book: Color;
  page: Color;
  wood: Color;
  tip: Color;
};

export type Emit = (shape: number, color: Color, m: M4) => void;

export function createRig(THREE: Three, emit: Emit) {
  const colors = new Map<string, Color>();
  const col = (hex: string) => {
    let c = colors.get(hex);
    if (!c) colors.set(hex, (c = new THREE.Color(hex)));
    return c;
  };

  function dress(a: Appearance): Look {
    const trousers = a.bottom === 'trousers' || a.bottom === 'jeans';
    const bare = a.tights ?? a.skin;
    const tailored = a.top === 'coat' || a.top === 'blazer';
    const crestOnBlue = a.topColor === COLUMBIA;
    const hatHex = a.hairStyle === 'brim' || a.hairStyle === 'cap' || a.hairStyle === 'beanie' ? a.accent : a.hair;
    return {
      a,
      h: a.h,
      skin: col(a.skin),
      hair: col(a.hair),
      brow: col(a.hairStyle === 'bald' || HAIR_GREY.includes(a.hair) ? shade(a.hair, 0.78) : a.hair),
      eye: col(FIXED.eye),
      top: col(a.topColor),
      topDark: col(shade(a.topColor, 0.82)),
      topLight: col(shade(a.topColor, 1.12)),
      inner: col(a.inner),
      sleeve: col(a.topColor),
      forearm: col(a.rolled ? a.skin : a.topColor),
      cuff: col(tailored ? shade(a.topColor, 0.82) : a.rolled ? a.topColor : shade(a.topColor, 0.9)),
      seat: col(a.bottomColor),
      thighs: col(trousers ? a.bottomColor : bare),
      shins: col(trousers ? a.bottomColor : bare),
      hem: col(trousers ? shade(a.bottomColor, a.bottom === 'jeans' ? 1.18 : 0.85) : a.bottom === 'shorts' ? a.bottomColor : a.tights ? a.tights : CREAM),
      skirt: col(a.bottomColor),
      shoes: col(a.shoes),
      sole: col(a.shoes === '#efe9dc' ? '#d9d2c3' : a.shoes === '#2e2c2b' ? '#efe9dc' : shade(a.shoes, 0.7)),
      accent: col(a.accent),
      accentDark: col(shade(a.accent, 0.78)),
      hat: col(hatHex),
      bag: col(a.bag),
      bagDark: col(shade(a.bag, 0.8)),
      button: col(tailored ? FIXED.button : CREAM),
      crest: col(crestOnBlue ? CREAM : COLUMBIA),
      belt: col(a.top === 'dress' ? a.accent : FIXED.leather),
      brass: col(FIXED.brass),
      lens: col(FIXED.lens),
      frame: col(FIXED.frame),
      cup: col(FIXED.cup),
      lid: col(FIXED.lid),
      drink: col(FIXED.drink),
      cupSleeve: col(FIXED.sleeve),
      phone: col(FIXED.phone),
      screen: col(FIXED.screen),
      book: col(a.bookColor),
      page: col(FIXED.page),
      wood: col(FIXED.wood),
      tip: col(FIXED.tip),
    };
  }

  const tq = new THREE.Quaternion(), te = new THREE.Euler(), tp = new THREE.Vector3(), ts = new THREE.Vector3(), tl = new THREE.Matrix4(), tm = new THREE.Matrix4();
  /** out = parent · T(x, y, z) · R(rx, ry, rz): a joint. */
  function joint(parent: M4, x: number, y: number, z: number, rx: number, ry: number, rz: number, out: M4) {
    te.set(rx, ry, rz);
    tq.setFromEuler(te);
    tp.set(x, y, z);
    ts.set(1, 1, 1);
    tl.compose(tp, tq, ts);
    return out.multiplyMatrices(parent, tl);
  }
  /** One part: a unit shape at (x, y, z) in the parent, turned, sized (sx, sy, sz) metres (a capsule's sy is its full length). */
  function part(shape: number, color: Color, parent: M4, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) {
    te.set(rx, ry, rz);
    tq.setFromEuler(te);
    tp.set(x, y, z);
    ts.set(sx, shape === CAPSULE ? sy / 4 : sy, sz);
    tl.compose(tp, tq, ts);
    emit(shape, color, tm.multiplyMatrices(parent, tl));
  }

  const J = {
    hip: new THREE.Matrix4(),
    knee: new THREE.Matrix4(),
    foot: new THREE.Matrix4(),
    pelvis: new THREE.Matrix4(),
    skirt: new THREE.Matrix4(),
    chest: new THREE.Matrix4(),
    head: new THREE.Matrix4(),
    tail: new THREE.Matrix4(),
    sh: new THREE.Matrix4(),
    el: new THREE.Matrix4(),
    cup: new THREE.Matrix4(),
  };
  const cupAt = new THREE.Vector3();
  /** After draw(): each hand's frame (palm at the origin, fingers down −y) and centre, left then right. */
  const handMat = [new THREE.Matrix4(), new THREE.Matrix4()];
  const hand = [new THREE.Vector3(), new THREE.Vector3()];

  /**
   * One person from their root (feet on the ground at y = 0, x their left,
   * z forward). Legs hang from the root at the hips; the pelvis carries the
   * hip sway and turn, the chest counter-turns over it and leans, the head
   * steadies itself on top. Leaves the hands in handMat / hand, the chest
   * in J.chest and the head in J.head.
   */
  function draw(L: Look, root: M4, p: Pose, b: Body) {
    const a = L.a, H = a.h, k = a.build, hh = headHeight(H, a.head);
    const limb = 0.9 + 0.1 * k;
    const hipY = BODY.hip * H + p.bob, thigh = BODY.thigh * H, shin = BODY.shin * H;
    const hw = 0.056 * H * limb;
    const ct = Math.cos(p.twist), st = Math.sin(p.twist);
    const legRoll = -p.shift / (0.47 * H);
    const trousers = a.bottom === 'trousers' || a.bottom === 'jeans';

    // ── Legs: thigh, a hem (shorts leg, trouser cuff or sock), shin, shoe and sole.
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      const hip = side > 0 ? p.hipL : p.hipR, knee = side > 0 ? p.kneeL : p.kneeR;
      joint(root, side * hw * ct + p.shift, hipY, -side * hw * st, -hip, p.twist, legRoll + side * b.astride, J.hip);
      part(CAPSULE, L.thighs, J.hip, 0, -thigh / 2, 0, 0.09 * H * limb, thigh + 0.05 * H, 0.096 * H * limb);
      if (a.bottom === 'shorts') part(TAPER, L.hem, J.hip, 0, -0.065 * H, 0, 0.12 * H * limb, 0.14 * H, 0.125 * H * limb);
      joint(J.hip, 0, -thigh, 0, knee, 0, 0, J.knee);
      part(CAPSULE, L.shins, J.knee, 0, -shin / 2, 0, 0.072 * H * limb, shin + 0.03 * H, 0.078 * H * limb);
      if (trousers) part(CYLINDER, L.hem, J.knee, 0, -shin + 0.016 * H, 0, 0.084 * H * limb, 0.026 * H, 0.09 * H * limb);
      else if (a.bottom !== 'shorts') part(CYLINDER, L.hem, J.knee, 0, -shin + 0.014 * H, 0, 0.075 * H * limb, 0.03 * H, 0.081 * H * limb);
      joint(J.knee, 0, -shin, 0, hip - knee + 0.35 * Math.max(0, -hip), 0, 0, J.foot); // the foot stays level, the heel lifts as the leg trails
      part(SPHERE, L.shoes, J.foot, 0, -0.004 * H, 0.03 * H, 0.072 * H, 0.06 * H, 0.165 * H);
      part(CYLINDER, L.sole, J.foot, 0, -0.027 * H, 0.03 * H, 0.068 * H, 0.012 * H, 0.152 * H);
    }

    // ── Pelvis, and what hangs from the waist: a skirt or a coat's tails, following the thighs when they come up together.
    joint(root, p.shift, hipY, 0, 0, p.twist, p.sway, J.pelvis);
    part(SPHERE, a.bottom === 'skirt' ? L.skirt : L.seat, J.pelvis, 0, 0.004 * H, 0, 0.205 * H * k, 0.13 * H, 0.14 * H);
    const fold = Math.max(0, (p.hipL + p.hipR) / 2);
    joint(J.pelvis, 0, 0.05 * H, 0, -0.85 * fold, 0, 0, J.skirt);
    // Cloth to the knee opens fore and aft with the stride, so the leading leg does not come through it.
    const stride = 0.2 * H * Math.min(0.5, Math.abs(p.hipL - p.hipR) / 2);
    if (a.bottom === 'skirt') {
      const len = a.top === 'dress' ? 0.32 * H : 0.25 * H;
      part(TAPER, L.skirt, J.skirt, 0, -len / 2, 0.004 * H, 0.28 * H * k, len, 0.22 * H + stride);
    }
    if (a.top === 'coat') {
      const len = (a.long ? 0.34 : 0.24) * H;
      part(TAPER, L.top, J.skirt, 0, -len / 2 + 0.01 * H, 0, 0.3 * H * k, len, a.long ? 0.23 * H + stride : 0.21 * H);
      for (let s = -1; s <= 1; s += 2) part(BOX, L.topDark, J.skirt, s * 0.075 * H * k, -0.1 * H, 0.083 * H, 0.065 * H, 0.016 * H, 0.012 * H, -0.12);
    }

    if (a.top === 'blazer') {
      // Cut to the hip.
      part(TAPER, L.top, J.skirt, 0, -0.045 * H, -0.006 * H, 0.265 * H * k, 0.12 * H, 0.19 * H + stride);
      for (let s = -1; s <= 1; s += 2) part(BOX, L.topDark, J.skirt, s * 0.075 * H * k, -0.045 * H, 0.066 * H, 0.055 * H, 0.013 * H, 0.012 * H, -0.12, s * 0.35);
    }

    // ── Chest: the torso tapers from the shoulders to the waist; shoulders, neck.
    joint(J.pelvis, 0, BODY.waist * H, 0, b.lean, -1.8 * p.twist, -0.75 * p.sway, J.chest);
    const T = chestTop(H), y0 = -0.03 * H;
    const front = (y: number) => 0.0525 * H + 0.0225 * H * ((y - y0) / (T - y0)); // the torso's front, z at height y
    const wide = (y: number) => (0.084 * H + 0.036 * H * ((y - y0) / (T - y0))) * k; // its half-width
    const slope = -0.075;
    part(TAPER, L.top, J.chest, 0, (T - 0.02 * H + y0) / 2, 0, 0.24 * H * k, T - 0.02 * H - y0, 0.15 * H, Math.PI);
    part(CAPSULE, L.top, J.chest, 0, T - 0.042 * H, -0.004 * H, 0.1 * H, 0.24 * H * k, 0.14 * H, 0, 0, Math.PI / 2);
    part(CYLINDER, L.skin, J.chest, 0, T + 0.014 * H, 0.004 * H, 0.062 * H, 0.06 * H, 0.062 * H);

    // ── The clothing layer.
    const band = (y: number, color: Color, tall: number) => part(CYLINDER, color, J.chest, 0, y, 0, 2 * wide(y) + 0.012 * H, tall, 2 * front(y) + 0.012 * H);
    const onFront = (shape: number, color: Color, x: number, y: number, sx: number, sy: number, sz: number, rz = 0, lift = 0.003 * H) => part(shape, color, J.chest, x, y, front(y) + lift, sx, sy, sz, slope, 0, rz);
    switch (a.top) {
      case 'coat':
        onFront(BOX, L.inner, 0, T - 0.06 * H, 0.05 * H, 0.09 * H, 0.01 * H, 0, 0.001 * H);
        for (let s = -1; s <= 1; s += 2) onFront(BOX, L.topDark, s * 0.03 * H, T - 0.075 * H, 0.04 * H, 0.125 * H, 0.012 * H, -s * 0.32, 0.005 * H);
        onFront(SPHERE, L.button, 0, T - 0.16 * H, 0.017 * H, 0.017 * H, 0.012 * H);
        onFront(SPHERE, L.button, 0, T - 0.215 * H, 0.017 * H, 0.017 * H, 0.012 * H);
        break;
      case 'blazer':
        onFront(BOX, L.inner, 0, T - 0.1 * H, 0.06 * H, 0.17 * H, 0.01 * H, 0, 0.001 * H);
        part(CYLINDER, L.inner, J.chest, 0, T + 0.001 * H, 0.003 * H, 0.076 * H, 0.016 * H, 0.074 * H);
        for (let s = -1; s <= 1; s += 2) onFront(BOX, L.topDark, s * 0.036 * H, T - 0.095 * H, 0.032 * H, 0.17 * H, 0.012 * H, -s * 0.2, 0.005 * H);
        onFront(SPHERE, L.button, 0.022 * H, T - 0.215 * H, 0.015 * H, 0.015 * H, 0.012 * H);
        break;
      case 'hoodie':
        part(SPHERE, L.top, J.chest, 0, T + 0.004 * H, -0.06 * H, 0.165 * H, 0.085 * H, 0.105 * H, 0.2);
        onFront(BOX, L.topDark, 0, 0.085 * H, 0.13 * H, 0.07 * H, 0.012 * H);
        for (let s = -1; s <= 1; s += 2) onFront(CYLINDER, L.inner, s * 0.022 * H, T - 0.05 * H, 0.008 * H, 0.075 * H, 0.008 * H, 0, 0.007 * H);
        band(-0.005 * H, L.topDark, 0.035 * H);
        break;
      case 'sweater':
        part(CYLINDER, L.topDark, J.chest, 0, T + 0.002 * H, 0.002 * H, 0.082 * H, 0.022 * H, 0.08 * H);
        band(-0.005 * H, L.topDark, 0.035 * H);
        if (a.stripe) band(T - 0.1 * H, L.accent, 0.028 * H);
        break;
      case 'shirt':
        for (let s = -1; s <= 1; s += 2) part(BOX, L.topLight, J.chest, s * 0.026 * H, T + 0.004 * H, front(T) - 0.006 * H, 0.046 * H, 0.028 * H, 0.036 * H, -0.3, s * 0.3, -s * 0.5);
        onFront(BOX, L.topDark, 0, T - 0.12 * H, 0.018 * H, 0.22 * H, 0.008 * H);
        for (let j = 0; j < 3; j++) onFront(SPHERE, L.button, 0, T - (0.06 + 0.06 * j) * H, 0.012 * H, 0.012 * H, 0.01 * H, 0, 0.007 * H);
        band(-0.008 * H, L.belt, 0.026 * H);
        onFront(BOX, L.brass, 0, -0.008 * H, 0.028 * H, 0.024 * H, 0.01 * H, 0, 0.008 * H);
        break;
      case 'dress':
        band(0.0, L.belt, 0.026 * H);
        onFront(BOX, L.skin, 0, T - 0.012 * H, 0.05 * H, 0.05 * H, 0.006 * H, Math.PI / 4, 0.001 * H);
        break;
      case 'sweatshirt':
        part(CYLINDER, L.topDark, J.chest, 0, T + 0.002 * H, 0.002 * H, 0.082 * H, 0.022 * H, 0.08 * H);
        band(-0.005 * H, L.topDark, 0.035 * H);
        onFront(BOX, L.crest, 0, T - 0.11 * H, 0.12 * H, 0.032 * H, 0.008 * H);
        onFront(BOX, L.crest, 0, T - 0.142 * H, 0.07 * H, 0.009 * H, 0.006 * H);
        break;
    }
    if (a.scarf) {
      part(CYLINDER, L.accent, J.chest, 0, T + 0.01 * H, 0.004 * H, 0.105 * H, 0.04 * H, 0.1 * H);
      onFront(BOX, L.accent, 0.028 * H, T - 0.07 * H, 0.042 * H, 0.13 * H, 0.014 * H, 0.05, 0.012 * H);
      onFront(BOX, L.accentDark, -0.004 * H, T - 0.05 * H, 0.04 * H, 0.09 * H, 0.014 * H, -0.15, 0.02 * H);
    }
    if (a.backpack) {
      part(CAPSULE, L.bag, J.chest, 0, T - 0.13 * H, -front(T - 0.13 * H) - 0.04 * H, 0.19 * H * k, 0.23 * H, 0.085 * H);
      part(BOX, L.bagDark, J.chest, 0, T - 0.19 * H, -front(T - 0.19 * H) - 0.085 * H, 0.13 * H, 0.08 * H, 0.03 * H);
      for (let s = -1; s <= 1; s += 2) onFront(BOX, L.bagDark, s * 0.062 * H * k, T - 0.07 * H, 0.022 * H, 0.12 * H, 0.01 * H, 0, 0.006 * H);
    }
    if (a.tote) {
      part(BOX, L.bag, J.chest, -0.13 * H * k, -0.035 * H, -0.035 * H, 0.03 * H, 0.16 * H, 0.13 * H, 0, 0, 0.05);
      part(BOX, L.bag, J.chest, -0.112 * H * k, 0.15 * H, -0.03 * H, 0.012 * H, 0.21 * H, 0.022 * H, 0, 0, -0.12);
    }

    if (a.satchel) {
      // The strap over the right shoulder, front and back, to a bag at the left hip.
      onFront(BOX, L.bagDark, 0.012 * H, 0.13 * H, 0.02 * H, 0.28 * H, 0.012 * H, 0.6, 0.01 * H);
      part(BOX, L.bagDark, J.chest, 0.012 * H, 0.13 * H, -front(0.13 * H) - 0.008 * H, 0.02 * H, 0.31 * H, 0.012 * H, -slope, 0, 0.6);
      part(BOX, L.bag, J.chest, 0.128 * H * k, -0.055 * H, -0.03 * H, 0.045 * H, 0.125 * H, 0.18 * H, 0, 0, -0.06);
      part(BOX, L.bagDark, J.chest, 0.137 * H * k, -0.028 * H, -0.03 * H, 0.045 * H, 0.075 * H, 0.184 * H, 0, 0, -0.06);
    }

    // ── Head: it keeps facing where the body is going while the shoulders counter-turn and roll.
    joint(J.chest, 0, T + 0.03 * H, 0.006 * H, b.headPitch, b.headYaw + 0.8 * p.twist, b.headRoll - 0.25 * p.sway, J.head);
    head(L, hh, p, b);

    // ── Arms: upper arm, forearm, cuff, hand and thumb; what the hands hold.
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      const swing = side > 0 ? p.armL : p.armR, el = side > 0 ? p.elbowL : p.elbowR, out = side > 0 ? b.outL : b.outR, turn = side > 0 ? b.turnL : b.turnR;
      const U = BODY.upperArm * H, F = BODY.forearm * H;
      joint(J.chest, side * BODY.shoulderX * H * k, shoulderY(H), 0, -swing, -side * turn, side * (0.06 + out), J.sh);
      part(CAPSULE, L.sleeve, J.sh, 0, -U / 2, 0, 0.068 * H * limb, U + 0.05 * H, 0.072 * H * limb);
      joint(J.sh, 0, -U, 0, -el, 0, 0, J.el);
      part(CAPSULE, L.forearm, J.el, 0, -F / 2, 0, 0.057 * H * limb, F + 0.04 * H, 0.061 * H * limb);
      part(CYLINDER, L.cuff, J.el, 0, a.rolled ? -0.012 * H : -F + 0.012 * H, 0, 0.065 * H * limb, a.rolled ? 0.03 * H : 0.026 * H, 0.069 * H * limb);
      const hm = handMat[i];
      joint(J.el, 0, -F - 0.022 * H, 0, 0, 0, 0, hm);
      part(SPHERE, L.skin, hm, 0, 0, 0, 0.032 * H, 0.066 * H, 0.05 * H);
      part(SPHERE, L.skin, hm, -side * 0.01 * H, 0.008 * H, 0.024 * H, 0.022 * H, 0.034 * H, 0.022 * H);
      hand[i].setFromMatrixPosition(hm);
      if (side < 0 && a.coffee) {
        // In the palm, but upright in the world (the root's frame), tipping toward the mouth to sip.
        cupAt.set(-side * 0.024 * H, -0.02 * H, 0.012 * H).applyMatrix4(hm);
        J.cup.copy(root).setPosition(cupAt);
        const tilt = -0.75 * b.sip, c = Math.cos(tilt), s = Math.sin(tilt);
        const cup = b.cup;
        part(TAPER, L.cup, J.cup, 0, 0, 0, 0.046 * H * cup, 0.075 * H * cup, 0.046 * H * cup, tilt, 0, Math.PI);
        part(CYLINDER, L.lid, J.cup, 0, 0.04 * H * c, 0.04 * H * s, 0.05 * H * cup, 0.012 * H * cup, 0.05 * H * cup, tilt);
        part(CYLINDER, L.cupSleeve, J.cup, 0, 0, 0, 0.049 * H * cup, 0.028 * H * cup, 0.049 * H * cup, tilt);
      }
      if (side < 0 && a.glass && !a.coffee) {
        // A tumbler, held like the cup: the drink in it stays below the rim.
        cupAt.set(-side * 0.024 * H, -0.02 * H, 0.012 * H).applyMatrix4(hm);
        J.cup.copy(root).setPosition(cupAt);
        const tilt = -0.75 * b.sip, c = Math.cos(tilt), s = Math.sin(tilt);
        part(CYLINDER, L.drink, J.cup, 0, -0.012 * H * c, -0.012 * H * s, 0.045 * H, 0.038 * H, 0.045 * H, tilt);
        part(CYLINDER, L.lens, J.cup, 0, 0.022 * H * c, 0.022 * H * s, 0.047 * H, 0.03 * H, 0.047 * H, tilt);
      }
      if (side > 0 && a.phone) {
        part(BOX, L.phone, hm, 0, -0.035 * H, 0.02 * H, 0.038 * H, 0.072 * H, 0.007 * H);
        part(BOX, L.screen, hm, 0, -0.035 * H, 0.0238 * H, 0.031 * H, 0.062 * H, 0.002 * H);
      }
      if (side > 0 && a.book) {
        const open = b.read;
        part(BOX, L.book, hm, -0.02 * H * open, -0.045 * H, 0.022 * H, 0.11 * H * (1 + open), 0.15 * H, 0.022 * H);
        part(BOX, L.page, hm, -0.02 * H * open, -0.045 * H, 0.034 * H, 0.2 * H * open, 0.135 * H * open, 0.006 * H);
      }
      if (side > 0 && a.umbrella) {
        // Furled, tucked under the arm: the handle up behind the armpit, the tip forward and down.
        const th = 2.09, dy = Math.cos(th), dz = Math.sin(th);
        part(TAPER, L.accentDark, hm, -0.015 * H, -0.025 * H * dy, -0.025 * H * dz, 0.05 * H, 0.36 * H, 0.05 * H, th);
        part(CYLINDER, L.tip, hm, -0.015 * H, 0.19 * H * dy, 0.19 * H * dz, 0.012 * H, 0.08 * H, 0.012 * H, th);
        part(CYLINDER, L.wood, hm, -0.015 * H, -0.23 * H * dy, -0.23 * H * dz, 0.026 * H, 0.06 * H, 0.026 * H, th + 0.6);
      }
    }
  }

  /** The head, in J.head (the neck joint at the origin, face toward +z), hh metres chin to crown. */
  function head(L: Look, hh: number, p: Pose, b: Body) {
    const a = L.a, J_ = J.head;
    part(SPHERE, L.skin, J_, 0, 0.5 * hh, 0.01 * hh, 0.78 * hh, 0.92 * hh, 0.85 * hh);
    part(SPHERE, L.skin, J_, 0, 0.43 * hh, 0.43 * hh, 0.1 * hh, 0.13 * hh, 0.12 * hh);
    const eyeZ = a.glasses ? 0.41 * hh : 0.385 * hh;
    for (let s = -1; s <= 1; s += 2) {
      part(SPHERE, L.skin, J_, s * 0.38 * hh, 0.48 * hh, 0, 0.07 * hh, 0.16 * hh, 0.1 * hh);
      part(SPHERE, L.eye, J_, s * 0.145 * hh, 0.55 * hh, eyeZ, 0.075 * hh, 0.1 * hh, 0.05 * hh);
      part(BOX, L.brow, J_, s * 0.15 * hh, 0.665 * hh, 0.36 * hh, 0.14 * hh, 0.035 * hh, 0.04 * hh, -0.3, 0, -s * 0.08);
    }
    let top = 1.0;
    const on = b.hat;
    const cap = () => part(SPHERE, L.hair, J_, 0, 0.64 * hh, -0.06 * hh, 0.84 * hh, 0.74 * hh, 0.9 * hh);
    const under = () => part(SPHERE, L.hair, J_, 0, 0.52 * hh, -0.1 * hh, 0.82 * hh, 0.62 * hh, 0.82 * hh);
    switch (a.hairStyle) {
      case 'crop':
        cap();
        part(SPHERE, L.hair, J_, 0, 0.9 * hh, 0.16 * hh, 0.55 * hh, 0.22 * hh, 0.4 * hh, 0.2);
        break;
      case 'side':
        // Parted on the left, swept over to the right.
        cap();
        part(SPHERE, L.hair, J_, -0.1 * hh, 0.93 * hh, 0.14 * hh, 0.62 * hh, 0.24 * hh, 0.5 * hh, 0.2, 0, -0.22);
        break;
      case 'bob':
        // To the jaw all round, with a fringe.
        cap();
        part(SPHERE, L.hair, J_, 0.06 * hh, 0.86 * hh, 0.2 * hh, 0.62 * hh, 0.22 * hh, 0.4 * hh, 0.35, 0, 0.12);
        part(SPHERE, L.hair, J_, 0, 0.42 * hh, -0.2 * hh, 0.92 * hh, 0.66 * hh, 0.62 * hh);
        for (let s = -1; s <= 1; s += 2) part(CAPSULE, L.hair, J_, s * 0.42 * hh, 0.42 * hh, 0.12 * hh, 0.2 * hh, 0.66 * hh, 0.3 * hh, 0, 0, s * 0.05);
        break;
      case 'bun':
        cap();
        part(SPHERE, L.hair, J_, 0, 0.98 * hh, -0.25 * hh, 0.34 * hh, 0.34 * hh, 0.34 * hh);
        break;
      case 'ponytail':
        cap();
        part(SPHERE, L.accent, J_, 0, 0.7 * hh, -0.47 * hh, 0.13 * hh, 0.13 * hh, 0.13 * hh);
        // The tail hangs: it undoes the head's nod and the body's lean, and swings with the step.
        joint(J_, 0, 0.72 * hh, -0.48 * hh, 0.3 - b.headPitch - b.lean + (5 * p.bob) / a.h, 0, -2.5 * p.sway - b.headRoll, J.tail);
        part(CAPSULE, L.hair, J.tail, 0, -0.27 * hh, 0, 0.17 * hh, 0.62 * hh, 0.15 * hh);
        break;
      case 'afro':
        part(SPHERE, L.hair, J_, 0, 0.74 * hh, -0.14 * hh, 1.12 * hh, 1.0 * hh, 0.95 * hh);
        for (let s = -1; s <= 1; s += 2) {
          part(SPHERE, L.hair, J_, s * 0.46 * hh, 0.78 * hh, -0.14 * hh, 0.42 * hh, 0.42 * hh, 0.42 * hh);
          part(SPHERE, L.hair, J_, s * 0.26 * hh, 1.08 * hh, -0.22 * hh, 0.42 * hh, 0.42 * hh, 0.42 * hh);
        }
        top = 1.26;
        break;
      case 'long':
        cap();
        part(CAPSULE, L.hair, J_, 0, 0.25 * hh, -0.3 * hh, 0.74 * hh, 1.0 * hh, 0.32 * hh, 0.12);
        for (let s = -1; s <= 1; s += 2) part(CAPSULE, L.hair, J_, s * 0.36 * hh, 0.38 * hh, 0.05 * hh, 0.16 * hh, 0.75 * hh, 0.2 * hh, 0, 0, s * 0.06);
        break;
      case 'bald':
        part(SPHERE, L.hair, J_, 0, 0.42 * hh, -0.08 * hh, 0.83 * hh, 0.42 * hh, 0.8 * hh);
        top = 0.96;
        break;
      case 'cap':
        under();
        part(SPHERE, L.hat, J_, 0, 0.84 * hh, -0.02 * hh, 0.86 * hh * on, 0.5 * hh * on, 0.9 * hh * on);
        part(CYLINDER, L.hat, J_, 0, 0.74 * hh, 0.4 * hh, 0.62 * hh * on, 0.035 * hh * on, 0.5 * hh * on, 0.12);
        top = 1.09;
        break;
      case 'beanie':
        under();
        part(SPHERE, L.hat, J_, 0, 0.82 * hh, -0.03 * hh, 0.88 * hh * on, 0.7 * hh * on, 0.92 * hh * on);
        part(CYLINDER, L.accentDark, J_, 0, 0.64 * hh, -0.02 * hh, 0.9 * hh * on, 0.14 * hh * on, 0.94 * hh * on, -0.1);
        part(SPHERE, L.accentDark, J_, 0, 1.2 * hh, -0.05 * hh, 0.2 * hh * on, 0.2 * hh * on, 0.2 * hh * on);
        top = 1.17;
        break;
      case 'brim':
        under();
        part(CYLINDER, L.hat, J_, 0, 0.82 * hh, -0.01 * hh, 1.4 * hh * on, 0.035 * hh * on, 1.45 * hh * on);
        part(CYLINDER, L.hat, J_, 0, 0.98 * hh, -0.01 * hh, 0.82 * hh * on, 0.3 * hh * on, 0.86 * hh * on);
        part(CYLINDER, L.accentDark, J_, 0, 0.87 * hh, -0.01 * hh, 0.84 * hh * on, 0.07 * hh * on, 0.88 * hh * on);
        top = 1.13;
        break;
    }
    if (a.beard) {
      part(SPHERE, L.hair, J_, 0, 0.28 * hh, 0.17 * hh, 0.7 * hh, 0.5 * hh, 0.56 * hh);
      part(CAPSULE, L.hair, J_, 0, 0.33 * hh, 0.42 * hh, 0.07 * hh, 0.3 * hh, 0.07 * hh, 0, 0, Math.PI / 2);
    }
    if (a.glasses) {
      for (let s = -1; s <= 1; s += 2) part(CYLINDER, L.lens, J_, s * 0.15 * hh, 0.55 * hh, 0.405 * hh, 0.22 * hh, 0.02 * hh, 0.18 * hh, Math.PI / 2);
      part(BOX, L.frame, J_, 0, 0.58 * hh, 0.43 * hh, 0.08 * hh, 0.025 * hh, 0.025 * hh);
    }
    if (a.headphones) {
      part(CAPSULE, L.accent, J_, 0, (top + 0.02) * hh, -0.02 * hh, 0.07 * hh, 0.86 * hh, 0.09 * hh, 0, 0, Math.PI / 2);
      for (let s = -1; s <= 1; s += 2) {
        part(BOX, L.accent, J_, s * 0.42 * hh, ((top + 0.55) / 2) * hh, -0.02 * hh, 0.05 * hh, (top - 0.5) * hh, 0.07 * hh, 0, 0, s * 0.1);
        part(CYLINDER, L.accentDark, J_, s * 0.44 * hh, 0.5 * hh, 0, 0.26 * hh, 0.12 * hh, 0.3 * hh, 0, 0, Math.PI / 2);
      }
    }
  }

  return { dress, draw, handMat, hand, chest: J.chest, head: J.head };
}

export type Rig = ReturnType<typeof createRig>;
