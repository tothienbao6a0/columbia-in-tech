/*
 * The building as arithmetic. One function lays out the page and the wall
 * together, so words always stand on solid metal or unlit glass and never in
 * front of a lit window. Everything is in page pixels, y down, on the plane of
 * the wall.
 */
export type View = { w: number; h: number };
export type Box = { x: number; y: number; w: number; h: number };
/** `glass` is unlit panes with a company on each; `wide` one picture window; `lobby` the street door; `solid` no windows. */
export type Kind = 'crown' | 'people' | 'quiet' | 'glass' | 'wide' | 'lobby' | 'solid';

/** A storey: its windows start at `y`, and the metal under them runs to `y + h`. */
export type Band = { kind: Kind; y: number; h: number; /** Height of the windows. */ open: number; cols: number; /** Left of the first window, and the width of each. */ x: number; win: number };

export type Building = {
  view: View;
  /** Where the windows begin and end across the page, and how wide the mullions between them are. */
  left: number;
  inner: number;
  bar: number;
  roof: number;
  bands: Band[];
  /** The pavement starts here, and the page ends there. */
  ground: number;
  height: number;
  type: { line: number; name: number; org: number; say: number; ask: number };
  place: { line: Box; label: Box; names: Box[]; work: Box; logos: Box[]; origin: Box; ask: Box; foot: Box };
};

/** The rooms were made for windows of this shape (height over width); other windows show part of one. */
export const ASPECT = 4 / 3;
/** The gathering room and the lobby: width over height. */
export const WIDE = 8 / 3;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Roughly how many lines `chars` characters of the site's face take, never too few. */
export const linesFor = (chars: number, size: number, width: number) => Math.ceil((chars * size * 0.47) / width + 0.35);

export function build(view: View, people: number, logos: number, words = { line: [24, 31], origin: 125, ask: [15, 30] }): Building {
  const { w, h } = view, phone = w < 600;
  const left = Math.round(clamp(w * 0.021, 14, 44)), inner = w - 2 * left, bar = Math.round(clamp(w * 0.0075, 7, 16));
  const across = (cols: number) => (inner - (cols - 1) * bar) / cols;

  const line = clamp(Math.min(w * 0.0475, h * 0.0765), phone ? 34 : 32, 116);
  const top = clamp(h * 0.078, 58, 128);
  const lines = words.line.reduce((n, chars) => n + (w < 700 ? Math.ceil((chars * line * 0.42) / inner) : 1), 0);
  const roof = Math.round(top + line * 1.04 * lines + line * 0.56);

  const bands: Band[] = [];
  let y = roof;
  const add = (kind: Kind, open: number, solid: number, cols = 1, width = inner, x = left) => {
    const win = (width - (cols - 1) * bar) / cols;
    const band: Band = { kind, y, open, h: Math.round(open + solid), cols, x, win };
    bands.push(band);
    y += band.h;
    return band;
  };

  /* The crown: a parapet, then rows of large windows: two whole and the top of a third, so it reads as many floors. */
  const edge = Math.round(clamp(h * 0.026, 14, 36));
  add('solid', 0, edge);
  const row = (cols: number) => across(cols) * (ASPECT + 0.13);
  let cols = 2;
  while (cols < 9 && roof + edge + 2 * row(cols) > h * 0.95 && across(cols + 1) >= 140) cols++;
  for (let i = 0; i < 3; i++) add('crown', across(cols) * ASPECT, across(cols) * 0.13, cols);

  /* The people: the largest windows that let everyone be seen on one screen. */
  const nameSize = (win: number) => clamp(win * 0.118, w >= 1000 ? 15 : 13, 27);
  const orgSize = (win: number) => Math.max(nameSize(win) - 1.5, w >= 1000 ? 14 : 12.5);
  const under = (win: number) => Math.round(nameSize(win) * (0.8 + 2.36 + 1) + orgSize(win) * (phone ? 2.4 : 1.25));
  const labelHigh = clamp(h * 0.085, 60, 110);
  const can = [10, 8, 6, 5, 4].filter((n) => across(n) >= 112);
  const fits = can.filter((n) => across(n) >= 122 && Math.ceil(people / n) * (across(n) * ASPECT + under(across(n))) + labelHigh <= h);
  const pc = phone ? 3 : (fits.at(-1) ?? can[0] ?? 4), pw = across(pc), name = nameSize(pw);
  const label = add('solid', 0, labelHigh);
  const names: Box[] = [], pad = Math.max(3, bar * 0.4); // clear of the mullion, which leans over the panel's edge
  for (let r = 0; r < Math.ceil(people / pc); r++) {
    const b = add('people', pw * ASPECT, under(pw), pc);
    for (let c = 0; c < pc && names.length < people; c++)
      names.push({ x: left + pad + c * (pw + bar), y: b.y + b.open + name * 0.8, w: pw - 2 * pad, h: b.h - b.open - name * 0.8 });
  }
  const quiet = (n: number) => { for (let i = 0; i < n; i++) add('quiet', pw * ASPECT, pw * 0.2, pc); };
  quiet(1);

  /* The companies, etched on large panes with nobody home behind them. */
  const say = clamp(w * 0.034, 25, 66);
  const work = add('solid', 0, clamp(h * 0.14, 90, 170));
  const lc = phone ? 2 : w < 900 ? 3 : 6, lw = across(lc), pane = Math.round(lw * (phone ? 0.62 : 0.8)), boxes: Box[] = [];
  for (let r = 0; r < Math.ceil(logos / lc); r++) {
    const b = add('glass', pane, bar, lc);
    for (let c = 0; c < lc && boxes.length < logos; c++) boxes.push({ x: left + c * (lw + bar), y: b.y, w: lw, h: pane });
  }
  add('solid', 0, clamp(h * 0.05, 30, 60));
  quiet(1);

  /* How it started: one window right across, and the line under it. */
  add('solid', 0, clamp(h * 0.03, 18, 40));
  add('wide', clamp(inner / WIDE, Math.min(h * 0.48, inner * 1.15), h * 0.68), 0);
  const gap = clamp(h * 0.065, 36, 80);
  const origin = add('solid', 0, linesFor(words.origin, say, Math.min(inner, say * 23)) * say * 1.14 + 2 * gap);
  quiet(1);

  /* The street: the words on the wall beside the open door, or over it where there is no room beside. */
  const beside = w >= 900 && w > h * 0.9, walk = phone ? clamp(h * 0.36, 290, 340) : clamp(h * 0.29, 230, 440);
  let ask = line * (phone ? 1 : 0.94), says: Box;
  if (beside) {
    const wide = inner * 0.52, high = Math.min(h * 0.64, wide * 0.8);
    ask = Math.min(line, (inner - wide) / 10.5);
    add('solid', 0, Math.max(24, h * 0.07));
    const door = add('lobby', high, 0, 1, wide, left + inner - wide);
    says = { x: left + pad, y: door.y, w: inner - wide - pad - gap / 2, h: door.h };
  } else {
    const lines = words.ask.reduce((n, chars) => n + Math.ceil((chars * ask * 0.42) / inner), 0);
    const over = add('solid', 0, lines * ask * 1.04 + 84 + gap * 1.6);
    says = { x: left + pad, y: over.y, w: inner - 2 * pad, h: over.h };
    const high = clamp(h * 0.48, 220, 760), wide = Math.min(inner, high * WIDE);
    add('lobby', high, 0, 1, wide, (w - wide) / 2);
  }
  const ground = y;

  return {
    view, left, inner, bar, roof, bands, ground, height: Math.round(ground + walk),
    type: { line, name, org: orgSize(pw), say, ask },
    place: {
      line: { x: left, y: top, w: inner, h: roof - top },
      label: { x: left + pad, y: label.y, w: inner - pad, h: label.h },
      names,
      work: { x: left + pad, y: work.y, w: inner - pad, h: work.h },
      logos: boxes,
      origin: { x: left + pad, y: origin.y, w: inner - pad, h: origin.h },
      ask: says,
      foot: { x: left + pad, y: ground + walk * 0.5, w: inner - 2 * pad, h: walk * 0.5 },
    },
  };
}

/** Every window on the wall, for putting people in and for checking words against. */
export function openings(b: Building): (Box & { band: number; col: number })[] {
  return b.bands.flatMap((band, i) =>
    band.open === 0 ? [] : Array.from({ length: band.cols }, (_, col) => ({ band: i, col, x: band.x + col * (band.win + b.bar), y: band.y, w: band.win, h: band.open })));
}

/** Where a reader at `y` is once the building has been laid out again: at the same place between the same landmarks. */
export function follow(before: Building, after: Building, y: number): number {
  const marks = ({ place, height }: Building) => [0, place.label.y, place.work.y, place.origin.y, place.ask.y, height];
  const from = marks(before), to = marks(after), i = Math.max(0, from.findLastIndex((m) => m <= y)), j = Math.min(i, from.length - 2);
  return to[j]! + ((y - from[j]!) / (from[j + 1]! - from[j]!)) * (to[j + 1]! - to[j]!);
}
