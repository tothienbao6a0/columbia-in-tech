/*
 * Getting the world on screen: handing the main thread back between the
 * steps of the build (scene.ts), the entrance's own clock, and the climbing
 * heights (terrain.ts) built a slice at a time once the planet is up.
 */
import type { Solid, Span } from './terrain';

/** The most one frame can move the entrance, seconds. */
const ENTRANCE_STEP = 0.5;

/**
 * Seconds of the planet's entrance played so far, one frame of `ms` later (`prev` < 0: this is its first frame).
 * Real time, not the game's: the game's step is capped at 50 ms, and on it a page drawing 2 frames a second
 * took 9 s to show the planet, a background tab for ever.
 */
export const entranceStep = (prev: number, ms: number): number => (prev < 0 ? 0 : prev + Math.min(ENTRANCE_STEP, Math.max(0, ms / 1000)));

/** Let the browser paint and take input before going on. (Not setTimeout: background tabs hold those for a second.) */
export function turn(): Promise<void> {
  const s = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (s?.yield) return s.yield();
  return new Promise((resolve) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => {
      c.port1.close();
      resolve();
    };
    c.port2.postMessage(0);
  });
}

/** Cut a list into slices of at most `size`. */
export function slices<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Terrains of different parts, answering as one. `list` may still be growing. */
export function joinTerrains(list: readonly Solid[]): Solid {
  const out: Span[] = [];
  return {
    get count() {
      return list.reduce((n, t) => n + t.count, 0);
    },
    spansAt(dir, margin) {
      out.length = 0;
      for (const t of list) out.push(...t.spansAt(dir, margin));
      return out;
    },
    sight: (a, b) => list.reduce((first, t) => Math.min(first, t.sight(a, b)), 1),
    take: (p, away) => list.reduce((found, t) => t.take(p, away) || found, false),
  };
}
