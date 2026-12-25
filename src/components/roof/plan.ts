/*
 * The home hero's party, as plain data: who stands where on the roof. X to the viewer's right, Z away from the viewer,
 * metres, from the middle of the deck. scripts/render/roof.py builds the roof round it and takes the picture; the page
 * finds everyone in it from here (gathering/event.ts). Move somebody and the picture has to be taken again.
 */
import { mulberry32 } from '../walk/kit';
import { type Vec, type View, seen } from './view';

/** The deck's half width and half depth, and how high it stands over the street. */
export const DECK = { x: 13.6, z: 8.6, up: 27 } as const;
/** The bar, the sofas, the long table with the food, and the tables to stand at. */
export const BAR = { x: 8.4, z: 4.9 };
export const DEN = { x: -8.1, z: 0.2 };
export const FOOD = { x: 7.2, z: -4.6 };
const TALL: [number, number][] = [[-1.6, 3.9], [2.7, 0.2], [10.9, -0.6], [-3.3, -4.1]];

export type Guest = { x: number; z: number; /** Which way they face: 0 away from the viewer, π toward. */ face: number; sit?: number; talk?: boolean; glass?: boolean; lean?: number };

/**
 * Who on the list is in the picture, in the order they were given their places. The page's names are laid over the
 * picture by this list too, so it changes only when the picture is taken again.
 */
export const CAST: readonly string[] = [
  'dmitry-shevelenko', 'satyen-sangani', 'mohit-daswani', 'sejal-patel-daswani', 'aditya-naganath', 'isaac-silverman',
  'ben-shen', 'nirav-chheda', 'grace-kim', 'mike-donohue', 'eva-sasson', 'angela-mcneal',
  'brian-wu', 'dan-schlosser', 'harry-lee', 'hyonjee-joo', 'ian-zapolsky', 'jillian-ross',
  'justin-zhao', 'keren-baruch', 'michael-retchin', 'yoon-ji-nam', 'wayne-ting', 'sean-duffy',
  'jean-denis-greze', 'shensi-ding', 'gil-feig', 'sam-aarons', 'shruti-van-dyke-gandhi',
];

const r = mulberry32(11);
// The picture was taken with this many numbers already drawn; with any other, everyone stands somewhere else.
for (let i = 0; i < 1233; i++) r();

/* Who stands with whom. */
const G: Guest[] = [];
function ring(x: number, z: number, n: number, rad: number, from = 0) {
  for (let i = 0; i < n; i++) {
    const a = from + (i / n) * 6.283 + (r() - 0.5) * 0.35, d = rad * (0.92 + r() * 0.2);
    G.push({ x: x + d * Math.sin(a), z: z + d * Math.cos(a), face: a + Math.PI + (r() - 0.5) * 0.4, talk: i % 2 === 0, glass: r() < 0.62 });
  }
}
ring(...TALL[0]!, 4, 0.86, 0.5);
ring(...TALL[1]!, 3, 0.86, 1);
ring(...TALL[2]!, 3, 0.86, 2.1);
ring(...TALL[3]!, 4, 0.86, 0.9);
ring(-2, 0.1, 4, 0.78, 0.4);
ring(5.3, 1.7, 4, 0.8, 1.1);
ring(-0.4, -6.5, 3, 0.7, 0);
ring(-8.2, -5.2, 4, 0.8, 0.3);
ring(11.2, -3.6, 3, 0.68, 0.8);
ring(-6.9, 4.9, 3, 0.7, 2);
ring(0.6, 5.9, 2, 0.55, 1.4);
ring(-11.4, -4.1, 2, 0.55, 0.6);
ring(3.6, -7.2, 2, 0.55, 1.9);
ring(-5.4, -6.9, 2, 0.55, 2.4);
// Somebody on their way over.
G.push({ x: 0.4, z: 2.4, face: 0.9, glass: true }, { x: 8.2, z: 1, face: -2.2, glass: true });
// At the bar, and behind it.
for (const [i, x] of [6, 6.9, 8.9, 10.7].entries()) G.push({ x, z: BAR.z - 0.95, face: [0.2, -0.5, 0.1, 0.35][i]!, talk: i === 1, glass: i > 1, lean: 0.08 });
G.push({ x: 7.6, z: BAR.z + 0.9, face: Math.PI, talk: true }, { x: 9.8, z: BAR.z + 0.9, face: Math.PI + 0.3 });
// On the sofas.
G.push({ x: DEN.x - 0.95, z: DEN.z + 1.82, face: Math.PI - 0.2, sit: 0.48, talk: true }, { x: DEN.x + 0.1, z: DEN.z + 1.82, face: Math.PI + 0.35, sit: 0.48, glass: true });
G.push({ x: DEN.x - 2.52, z: DEN.z + 0.5, face: Math.PI / 2, sit: 0.48, glass: true }, { x: DEN.x - 2.52, z: DEN.z - 0.6, face: Math.PI / 2 - 0.2, sit: 0.48, talk: true });
G.push({ x: DEN.x + 2.62, z: DEN.z + 0.1, face: -Math.PI / 2, sit: 0.48, talk: true });
// By the food.
G.push({ x: FOOD.x - 1.1, z: FOOD.z + 1.05, face: Math.PI, glass: true }, { x: FOOD.x + 0.7, z: FOOD.z + 1.05, face: Math.PI - 0.5, talk: true }, { x: FOOD.x + 1.4, z: FOOD.z - 1.05, face: -0.3 });
/** Round the table in the middle. */
export const MIDDLE = { x: 2.05, z: -3.45 };
for (const [i, a] of [0.35, -1.9, 2.75].entries()) {
  const x = 0.92 * Math.cos(a), z = 0.92 * Math.sin(a);
  G.push({ x: MIDDLE.x + x, z: MIDDLE.z + z, face: Math.atan2(-x, -z), talk: i === 0, glass: i === 1 });
}
export const guests: readonly Guest[] = G;

/** Eye level and the floor under someone, for pointing at them. */
export const headOf = (g: Guest): Vec => [g.x, g.sit ? 1.36 : 1.62, g.z];
export const footOf = (g: Guest): Vec => [g.x, 0.1, g.z];

/**
 * Who on the list has which place, for one of the views: the places that are well
 * inside the picture, with no other head near theirs and nobody standing in front, faces to us first.
 * The rest are other guests. The same every time.
 */
export function seat(view: View): { slug: string; at: number }[] {
  const spots = G.map((g) => ({ head: seen(headOf(g), view), foot: seen(footOf(g), view) }));
  const far = (a: readonly number[], b: readonly number[]) => Math.hypot((a[0]! - b[0]!) * view.width, (a[1]! - b[1]!) * view.height) / view.height;
  const score = G.map((g, i) => {
    const [x, y] = spots[i]!.head, foot = spots[i]!.foot, side = view.width < view.height ? 0.07 : 0.035;
    if (x < side || x > 1 - side || y < 0.15 || foot[1] > 0.97) return -1;
    if (g.z > BAR.z) return -1; // behind the bar is staff
    const near = Math.min(...spots.map((o, k) => (k === i ? 1 : Math.min(far(o.head, spots[i]!.head), far(o.head, [(x * 2 + foot[0]) / 3, (y * 2 + foot[1]) / 3])))));
    return 1 + Math.min(near, 0.05) * 60 - Math.cos(g.face);
  });
  return score
    .map((v, i) => ({ v, i }))
    .filter((c) => c.v >= 0)
    .sort((a, b) => b.v - a.v || a.i - b.i)
    .slice(0, CAST.length)
    .map(({ i }, n) => ({ slug: CAST[(n * 11) % CAST.length]!, at: i }));
}
