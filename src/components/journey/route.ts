/*
 * About's arithmetic: where the scroll is on the way from the campus to New
 * York, San Francisco and the room at the end. Distances are in screens of scroll. The
 * flight between the coasts is demo 3's, keyed to its own time of day. No DOM.
 */
import { type Flight, clamp, dayAt, mix, smooth } from '../demo3/flight';

/** Screens of scroll in all. */
export const TOTAL = 5.9;

/** When each stop's words come and go, in the order of `journey`. The first are up from the start, the last stay. */
export const WORDS: readonly (readonly [from: number, to: number])[] = [[-1, 0.6], [1.2, 2.1], [2.35, 3.25], [3.85, 4.75], [5.3, Infinity]];
const FADE = 0.16;
/** How far a stop's words are shown. No two are ever up together. */
export function wordAt(stop: number, s: number): number {
  const [from, to] = WORDS[stop]!;
  return smooth(from, from + FADE, s) * (to === Infinity ? 1 : 1 - smooth(to - FADE, to, s));
}

const DAYS: readonly (readonly [number, number])[] = [[0.8, 0], [2.1, 0.95], [2.35, 1.4], [3.3, 5.2], [3.6, 5.7], [3.9, 6.35], [5, 7]];
/** The time of day over the flight, 0 (morning over New York) to 7 (sunset at the bridge). */
export function dayOf(s: number): number {
  let i = 0;
  while (i < DAYS.length - 2 && s >= DAYS[i + 1]![0]) i++;
  const [a, from] = DAYS[i]!, [b, to] = DAYS[i + 1]!;
  return mix(from, to, clamp((s - a) / (b - a)));
}

/** The flight with nothing to read on the way, and time for the mountains: the camera is asked for by the time of day alone. */
export const FLIGHT: Flight = { beats: [{ kind: 'origin', at: 1.7, span: 0.85 }, { kind: 'end', at: 2.65, span: 0.95 }], total: 3.6 };
/** The place in that flight where it is this time of day. */
export function placeOf(day: number): number {
  let low = 0, high = FLIGHT.total;
  for (let i = 0; i < 32; i++) {
    const mid = (low + high) / 2;
    if (dayAt(FLIGHT, mid) < day) low = mid;
    else high = mid;
  }
  return high;
}

/** What is drawn at a point of the scroll. The flight is under the two ends, and each end has a cloud of its own to go through. */
export function sceneAt(s: number) {
  return {
    /** How far the campus covers the flight, and how thick the cloud in front of it is. */
    campus: { shown: 1 - smooth(0.82, 0.98, s), cloud: smooth(0.5, 0.84, s), way: clamp(s / 0.98) },
    /** The same for the rotunda at the end, but its veil is the dark: that comes first, and it is what clears. */
    future: { shown: smooth(4.8, 5.02, s), cloud: 1 - smooth(5.02, 5.45, s), way: clamp((s - 5) / 0.8) },
    /** The flight coming down out of the first cloud. */
    intro: smooth(0.8, 1.45, s),
    /** Whether there is any of the flight to see. */
    flight: s > 0.8 && s < 5.02,
  };
}
export type End = 'campus' | 'future';

/** What the words and the header stand on: the pale campus and its cloud, or the flight and the dark room after it. */
export function toneAt(s: number): 'dark' | 'light' {
  return s < 1.1 ? 'dark' : 'light';
}

/**
 * How an end's picture is held, `way` along (0–1): how large, and how far down
 * in hundredths of its height. We rise from the campus and go in; at the end
 * we step back until the whole room is there.
 */
export function heldAt(end: End, way: number): { scale: number; down: number } {
  if (end === 'future') return { scale: 1 + 0.14 * (1 - way) ** 3, down: 0 };
  const t = way * way * (3 - 2 * way);
  return { scale: mix(1, 1.2, t), down: mix(0, 9, t) };
}
