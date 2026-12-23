/*
 * How much trouble he is in, pure: what he does adds up, and they send what
 * that is worth. Get away from them (over the roofs, across the bay, far
 * enough down the street) and it cools. Nothing says so but what turns up.
 */
import type { FoeKind } from './foes';

export const HEAT = {
  most: 5,
  /** What each thing is worth. */
  hit: 0.05,
  burst: 0.36,
  car: 0.18,
  thing: 0.06,
  hydrant: 0.12,
  person: 0.06,
  /** Per second: out of their sight for `away` seconds; and with no trouble for `quiet`. */
  lose: 0.3,
  away: 3,
  drift: 0.06,
  quiet: 9,
  /** Seconds of play before the first one wanders up. */
  first: 9,
  /** Between one arrival and the next. */
  gap: 1.5,
} as const;

export type Heat = { k: number; /** Seconds since he made any, since one of them last had sight of him, of play, and until the next is sent. */ since: number; unseen: number; played: number; next: number; /** Has the big one been, this time up? */ big: boolean };
export const createHeat = (): Heat => ({ k: 0, since: 99, unseen: 0, played: 0, next: 0, big: false });
export function stir(h: Heat, by: number) {
  h.k = Math.min(HEAT.most, h.k + by);
  h.since = 0;
  h.next = Math.min(h.next, HEAT.gap); // trouble does not wait for the next curious one
}
export const levelOf = (h: Heat) => (h.k < 0.3 ? 0 : h.k < 1.4 ? 1 : h.k < 2.6 ? 2 : h.k < 4 ? 3 : 4);
/** Who should be out at each level; the last brings the big one (hauler.ts). */
export const ORDER: readonly Record<FoeKind, number>[] = [{ scout: 1, flyer: 0, heavy: 0 }, { scout: 3, flyer: 0, heavy: 0 }, { scout: 3, flyer: 1, heavy: 0 }, { scout: 2, flyer: 2, heavy: 1 }, { scout: 2, flyer: 1, heavy: 0 }];
/** How many may go for him at once. */
export const turns = (h: Heat) => (levelOf(h) >= 3 ? 2 : 1);

/** One frame. `out`: how many of each are on him now; `watched`: can any of them see him? Says who to send, if anyone. */
export function stepHeat(h: Heat, out: Record<FoeKind, number>, watched: boolean, dt: number): FoeKind | 'big' | null {
  h.played += dt;
  h.since += dt;
  h.next -= dt;
  h.unseen = watched ? 0 : h.unseen + dt;
  if (h.k > 0 && h.unseen > HEAT.away) h.k -= HEAT.lose * dt;
  else if (h.k > 0 && h.since > HEAT.quiet) h.k -= HEAT.drift * dt;
  if (h.k < 0) h.k = 0;
  if (h.k < 3) h.big = false;
  if (h.next > 0) return null;
  const level = levelOf(h);
  if (level === 0 && (h.played < HEAT.first || out.scout + out.flyer + out.heavy > 0)) return null;
  if (level === 4 && !h.big) return (h.big = true), (h.next = 4), 'big';
  for (const kind of ['heavy', 'flyer', 'scout'] as const)
    if (out[kind] < ORDER[level][kind]) {
      h.next = level ? HEAT.gap : 26; // the curious come one at a time, and not often
      return kind;
    }
  return null;
}
