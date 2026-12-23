/* Where things lie. Pure arithmetic, no DOM. */
import { type Branch, LEAF, cast, chance, leaves, uncast } from './light';

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** The part of the page that is painted: the screen and some to spare each way, in CSS pixels. */
export type Band = { top: number; height: number };
const SPARE = 0.3;
/**
 * The picture scrolls with the page, so words and what they are printed on can
 * never slip apart. It only moves when the screen is about to run off it.
 */
export function bandFor(scroll: number, screen: number, page: number, now?: Band): Band {
  const height = Math.min(page, Math.ceil(screen * (1 + 2 * SPARE)));
  const spare = (height - screen) / 2, last = page - height;
  if (now && now.height === height && now.top <= last + 0.5) {
    const above = scroll - now.top, below = now.top + height - (scroll + screen);
    if ((above >= spare * 0.4 || now.top <= 0) && (below >= spare * 0.4 || now.top >= last - 0.5)) return now;
  }
  return { top: Math.round(clamp(scroll - spare, 0, Math.max(0, last))), height };
}

/** Cards are put down by hand: each a touch off square (degrees) and off its place (cm). */
export function place(index: number) {
  const near = (seed: number, most: number) => Math.round((chance(index + seed) - 0.5) * most * 1000) / 1000;
  return { tilt: near(0.5, 3), x: near(7.1, 0.6), y: near(3.3, 0.5), kind: Math.floor(chance(index + 1.9) * 4) };
}

/** What a set of words covers, seen from the sun: from and to, away from it (`a`) and across it (`b`). */
export type Reach = { a: [number, number]; b: [number, number] };
export function reach(boxes: { x: number; y: number; w: number; h: number }[]): Reach {
  const corners = boxes.flatMap(({ x, y, w, h }) => [uncast(x, y), uncast(x + w, y), uncast(x, y + h), uncast(x + w, y + h)]);
  const span = (k: 0 | 1): [number, number] => [Math.min(...corners.map((c) => c[k])), Math.max(...corners.map((c) => c[k]))];
  return { a: span(0), b: span(1) };
}

/** Where things landed, in cm: the page's width, the opening's plate, the parts the light depends on, and the words no bar may cross. */
export type Lay = {
  width: number;
  plate: { x: number; y: number };
  all?: Part;
  cup: boolean;
  origin: Part;
  words: { headline: Reach; work?: Reach; story: Reach; ask: Reach };
};
export type Part = { top: number; height: number };
export type Pane = [a: number, b: number, halfA: number, halfB: number];
/** A shadow's edge is this soft each way (shaders.ts, PANES), and a word keeps a little more than that from it. */
const CLEAR = 0.95;

/**
 * One window for the whole table. Its bars throw long straight shadows down
 * and to the left, so the light is told by where the bars are, across the sun:
 * from here to there. All between them is sun, and the words lie in it.
 */
export function light({ width: W, plate, all, cup, origin, words }: Lay): { panes: Pane[]; branches: Branch[]; late: [number, number] } {
  const across = (x: number, y: number) => uncast(x, y)[1];
  const far = 400;
  // The corner of the opening is still in shade; its sun begins just above the glass.
  const corner = across(plate.x - 19, plate.y - 4.7) + 13.5;
  const bars: [low: number, high: number][] = [[corner, corner + far]];
  // Where there is table to spare under the plate, one bar crosses it, above the headline.
  if (W < 50) {
    const low = Math.max(across(plate.x, plate.y + 14.2) - 1.9, words.headline.b[1] + CLEAR);
    bars.push([low, low + 3.8]);
  }
  // The sun has moved on by the story: one window, two rows of panes, between two bars. The sentence lies inside it,
  // the logos before it, and only the thin bar between the rows touches a word. The ask comes after it, or where the
  // page is wide starts beside it, up in the same sun, and then the second bar passes under the ask.
  const { a, b } = words.story, middle = (b[0] + b[1]) / 2, most = 16.75, beside = words.ask.b[1] + 2 * CLEAR + 1.2 > b[0];
  const before = (words.work?.b[0] ?? Infinity) - CLEAR, after = beside ? -Infinity : words.ask.b[1] + CLEAR;
  const from = Math.max(b[1] + CLEAR, Math.min(middle + most, before - 4.5)), to = Math.min((beside ? Math.min(b[0], words.ask.b[0]) : b[0]) - CLEAR, Math.max(middle - most, after + 3.4));
  bars.push([from, clamp(before, from + 1.2, from + 4.5)], [clamp(after, to - 3.4, to - 1.2), to]);

  // The sun is whatever lies between one bar and the next.
  const panes: Pane[] = [];
  let sunny = Infinity;
  for (const [low, high] of bars.sort((p, q) => q[1] - p[1])) {
    if (sunny - high > 0.5 && sunny < far) {
      if (sunny === from) {
        const thin = 0.38, middleA = (a[0] + a[1]) / 2, inside = (a[1] - a[0]) / 2 + CLEAR;
        const long = Math.max(inside, Math.min(Math.max(8, W * 0.18), beside ? words.ask.a[0] - CLEAR - 0.9 - middleA : Infinity));
        for (const [low, high] of [[middle + thin, from], [to, middle - thin]] as const)
          for (const k of [-1, 0, 1]) panes.push([middleA + k * 2 * (long + 0.45), (low + high) / 2, long, (high - low) / 2]);
      } else panes.push([0, (sunny + high) / 2, far * 2, (sunny - high) / 2]);
    }
    sunny = Math.min(sunny, low);
  }
  panes.push([0, sunny - far, far * 2, far]);

  // One sprig at the window, and only where there is nothing to read.
  const branches: Branch[] = [{ x: plate.x + 15.5, y: plate.y - 10.5, turn: 0.42, length: 15, bend: -0.5, leaves: 8, leaf: 5.4, soft: 0.85, seed: 3 }];
  if (all && cup) branches.push({ x: W + 5.5, y: all.top + all.height * 0.62, turn: 0.62, length: 7.6, bend: -0.35, leaves: 6, leaf: 5, soft: 1, seed: 11 });
  return { panes, branches, late: [origin.top + origin.height / 2, origin.height * 0.55] };
}

/** How far up and down the page a branch's shadow goes, in cm, with room for the wind. */
export function sweep(branch: Branch): [top: number, bottom: number] {
  const out = new Float32Array(LEAF * (branch.leaves * 2 + 1)), n = leaves([branch], 0, out), sway = branch.length * 0.12;
  let top = Infinity, bottom = -Infinity;
  for (let i = 0; i < n * LEAF; i += LEAF) {
    const [a, b, angle, length, width, soft] = out.subarray(i, i + LEAF) as unknown as [number, number, number, number, number, number];
    const [, y] = cast(a, b), [, dy] = cast(Math.cos(angle) * length, Math.sin(angle) * length), edge = (width + soft * 1.3) * 1.36;
    top = Math.min(top, y - Math.abs(dy) - edge);
    bottom = Math.max(bottom, y + Math.abs(dy) + edge);
  }
  return [top - sway, bottom + sway];
}

/** The sharpness to draw at after a run of frames this long (ms): a slow machine gets fewer pixels, not fewer frames. */
export function sharpness(now: number, usual: number) {
  return usual > 22 && now > 0.75 ? Math.max(0.75, now * 0.75) : now;
}
