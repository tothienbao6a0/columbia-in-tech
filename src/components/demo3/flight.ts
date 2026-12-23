/**
 * Demo 3's arithmetic: the running order of the flight, the camera along it,
 * where the words sit, and how large the picture is drawn. Distances are in
 * screens of scroll, CSS pixels, or sky units (about 160 m). No DOM.
 */
export type Vec3 = [number, number, number];

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

type Keys<T> = readonly (readonly [at: number, value: T])[];
/** A value that eases from one key to the next and holds past the ends. */
export function key(x: number, keys: Keys<number>): number;
export function key(x: number, keys: Keys<Vec3>): Vec3;
export function key(x: number, keys: Keys<number> | Keys<Vec3>): number | Vec3 {
  let i = 0;
  while (i < keys.length - 1 && x >= keys[i + 1]![0]) i++;
  const [at, from] = keys[i]!, [next, to] = keys[Math.min(i + 1, keys.length - 1)]!;
  const t = next > at ? smooth(at, next, x) : 0;
  return typeof from === 'number' ? mix(from, to as number, t) : (from.map((v, j) => mix(v, (to as Vec3)[j]!, t)) as Vec3);
}

/* ── The running order ── */

export type Beat = {
  kind: 'people' | 'work' | 'origin' | 'end';
  /** Where it begins and how long it has, in screens of scroll. */
  at: number;
  span: number;
};
export type Flight = { beats: Beat[]; /** Screens of scroll in all. */ total: number };

/** Scrolling is flying, never turning a page: nothing takes more than about a screen to pass. */
const SPAN = { people: 1, work: 0.85, origin: 0.85, end: 0.95 };
/** The headline has the sky to itself for this long. */
const TAKEOFF = 0.7;
/** Open sky between one beat and the next. */
const BREATH = 0.1;

/**
 * The running order. `extra` is how much of the people's names does not fit
 * on a small screen, in screens: they scroll by that much, like any list.
 */
export function plan(hasPeople: boolean, hasWork: boolean, extra = 0): Flight {
  const beats: Beat[] = [];
  let at = TAKEOFF;
  for (const kind of ['people', 'work', 'origin', 'end'] as const) {
    if ((kind === 'people' && !hasPeople) || (kind === 'work' && !hasWork)) continue;
    if (beats.length) at += BREATH;
    const span = SPAN[kind] + (kind === 'people' ? extra : 0);
    beats.push({ kind, at, span });
    at += span;
  }
  return { beats, total: at };
}

const beatOf = (f: Flight, kind: Beat['kind']) => f.beats.find((b) => b.kind === kind);

/**
 * The time of day, 0 (morning over New York) to 7 (sunset at the bridge). The
 * light, the camera and the clouds are keyed to this, so the running order can
 * change without retuning the picture.
 */
export function dayAt(f: Flight, s: number): number {
  const origin = beatOf(f, 'origin')!, end = beatOf(f, 'end')!;
  const marks: [number, number][] = [[0, 0], [TAKEOFF, 1.1], [origin.at, 5.2], [origin.at + 0.3, 5.64], [end.at - 0.08, 5.8], [end.at + 0.22, 6.32], [f.total, 7]];
  let i = 0;
  while (i < marks.length - 2 && s >= marks[i + 1]![0]) i++;
  const [a, from] = marks[i]!, [b, to] = marks[i + 1]!;
  return mix(from, to, clamp((s - a) / (b - a)));
}

/** How far words are shown between two points of the scroll. */
const between = (from: number, to: number, fade: number, s: number) => smooth(from, from + fade, s) * (1 - smooth(to - fade, to, s));

/** How far each set of words is shown: each arrives whole, holds still, and leaves whole. No two are ever up together. */
export function wordsAt(f: Flight, s: number) {
  const of = (kind: Beat['kind'], late = 0, over = 0) => {
    const b = beatOf(f, kind);
    return b ? between(b.at + late, b.at + b.span + over, 0.15, s) : 0;
  };
  const end = beatOf(f, 'end')!;
  return { line: 1 - smooth(0.1, 0.32, s), people: of('people'), work: of('work'), origin: of('origin', 0.2, 0.05), end: smooth(end.at + 0.45, end.at + 0.8, s) };
}

/** How far names that do not fit have scrolled, in screens: with the page, once they are all the way in. */
export function listScroll(f: Flight, s: number, extra: number) {
  const b = beatOf(f, 'people');
  return b ? clamp(s - b.at - SPAN.people / 2, 0, extra) : 0;
}
/** Where the page goes when a link in the names takes focus, `down` (0–1) the part that scrolls. */
export const namesAt = (f: Flight, extra: number, down: number) => (beatOf(f, 'people')?.at ?? 0) + SPAN.people / 2 + extra * clamp(down);

/* ── The camera ── */

/** The moment the cloud stands all round us past the mountains: what changes unseen changes now. */
export const THROUGH = 5.46;
/** How far we fly in one step of the day. The cities stand still in the same air. */
export const PACE = 3.4;
/** And how much further while we fly out between New York's towers. */
const DASH = 12.5;
/** And inside the cloud, where the walls are close. */
const RUSH = 6;
/** The way forward since take-off, in sky units. */
export const wayAt = (day: number) => day * PACE + DASH * smooth(0.02, 1.3, day) + RUSH * smooth(5.4, 6.1, day);

export type Camera = {
  /** Height over the cloud's floor, and the way forward since take-off. */
  y: number; z: number; pitch: number;
  /** Off the straight line west, and how far the wings are tipped into a turn (radians, right wing down). */
  x: number; roll: number;
  /** Tangents of half the field of view. */
  fov: [number, number];
  /** The sun's height and bearing, in radians; bearing 0 is straight ahead. */
  sun: { height: number; bearing: number };
};

/** The horizon's height on screen: 0 is the top, 1 the bottom. */
export const horizon = (c: Pick<Camera, 'pitch' | 'fov'>) => 0.5 + (Math.tan(c.pitch) / c.fov[1]) * 0.5;

/** What the measured words ask of the camera. */
export type Look = {
  /** How far down the screen (0–1) the horizon must be while the names are up, and while the companies are; the same unless given. */
  line?: number;
  workLine?: number;
  /** Keep the sun out of the frame until the bridge: words need its place. */
  aside?: boolean;
};

/**
 * `intro` runs 0–1 as the page opens: the nose comes down out of the climb.
 * `still` keeps the camera where it is and lets only the light move; for the
 * long passages it looks up in one cut.
 */
export function cameraAt(f: Flight, s: number, view: { w: number; h: number }, { intro = 1, still = false, line = 0.62, workLine = line, aside = false }: Look & { intro?: number; still?: boolean } = {}): Camera {
  const day = dayAt(f, s), aspect = view.w / view.h;
  const half = aspect > 1 ? 0.44 : mix(0.62, 0.46, clamp((aspect - 0.46) / 0.54));
  // Over the long passages the nose lifts: more sky than cloud.
  const long = f.beats.filter((b) => b.kind === 'people' || b.kind === 'work'), first = long[0], last = long.at(-1);
  const lift = first && last ? smooth(first.at - 0.35, first.at + 0.12, s) * (1 - smooth(last.at + last.span - 0.12, last.at + last.span + 0.3, s)) : 0;
  const y = key(day, [[0, 2.45], [1.6, 1.95], [5.2, 1.95], [5.8, 1.3], [6.4, 1.6], [7, 1.8]]) + lift * 0.45;
  const work = beatOf(f, 'work'), under = work ? mix(line, workLine, smooth(work.at - 0.25, work.at, s)) : line;
  const up = Math.atan((under - 0.5) * 2 * half);
  const pitch = mix(key(day, [[0, 0.055], [1.5, 0.075], [5, 0.08], [7, 0.075]]), up, lift);
  const bearing = key(day, [[0, -1.2], [1.5, -0.75], [3.4, -0.42], [5.4, -0.2], [7, 0]]);
  return {
    y: still ? 1.95 : y - (1 - intro) * 0.75,
    z: still ? 0 : wayAt(day),
    x: still ? 0 : key(day, [[0, 0], [0.55, 0.1], [1.1, 0]]),
    // Tipped only while no words need a level horizon.
    roll: still ? 0 : key(day, [[0, 0], [0.42, 0.075], [0.8, -0.05], [1.15, 0]]),
    pitch: still ? lift > 0.5 ? up : 0.075 : pitch + (1 - intro) * 0.27,
    fov: [half * aspect, half],
    sun: {
      height: key(day, [[0, 0.17], [1.4, 0.16], [2.4, 0.104], [4.4, 0.066], [5, 0.062], [7, 0.036]]),
      // It comes round as the cloud builds up, when no words are there.
      bearing: aside ? mix(Math.min(bearing, -Math.atan(half * aspect) - 0.22), bearing, smooth(5.02, THROUGH, day)) : bearing,
    },
  };
}

/** How far down the screen the sun is while the companies are up, in CSS pixels. */
export const sunLine = (f: Flight, view: { w: number; h: number }, look: Look) => {
  const c = cameraAt(f, beatOf(f, 'origin')!.at - 0.3, view, { line: look.workLine ?? look.line });
  return view.h * (horizon(c) - Math.tan(c.sun.height) / c.fov[1] / 2);
};

/* ── Where the words sit ── */

/** Where a block of words should end, and where it must, as parts of the screen's height: lower than this there is no room left for the cloud. */
export const REACH = { good: 0.6, most: 0.85 };

/** The horizon a block of words needs, from where it ends: clear sky under it, and still some cloud. */
export const lineFor = (bottom: number, height: number) => clamp(bottom / height + 0.12, 0.64, 0.93);

/** The largest size, of whole pixels from `most` down to `least`, at which a passage fits; `least` if none does. */
export function fitType(most: number, least: number, room: number, heightAt: (size: number) => number): number {
  let low = least, high = Math.max(least, Math.floor(most));
  while (low < high) {
    const size = Math.ceil((low + high) / 2);
    if (heightAt(size) <= room) low = size;
    else high = size - 1;
  }
  return low;
}

/* ── How large the picture is ── */

/** Cloud pixels at full quality. */
const MOST_CLOUD = 1.45e6;
/** Past about four million pixels the last pass alone is the frame; a screen that large is seen from further away. */
const MOST_PIXELS = 4.2e6;

/**
 * The canvas's own pixels and the cloud's, for the box the canvas fills now.
 * Both keep that box's proportions, so nothing is stretched or left over.
 */
export function pictureSize(css: { w: number; h: number }, ratio: number, quality: number) {
  const w = Math.max(1, css.w), h = Math.max(1, css.h);
  const sharp = Math.min(ratio || 1, 1.5, Math.sqrt(MOST_PIXELS / (w * h)));
  const cloud = Math.min(1.12, Math.sqrt(MOST_CLOUD / (w * h))) * quality;
  const even = (x: number) => Math.max(2, Math.round((x * cloud) / 2) * 2);
  return { w: Math.max(1, Math.round(w * sharp)), h: Math.max(1, Math.round(h * sharp)), cloudW: even(w), cloudH: even(h) };
}

/** Where to scroll so that a window of a new height shows the same moment. */
export const scrollFor = (s: number, trackTop: number, height: number) => trackTop + s * height;
