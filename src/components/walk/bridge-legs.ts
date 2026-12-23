/*
 * The bridges' feet, carried down to the water. Each bridge is one rigid thing
 * laid flat on a small round planet, so the bay falls away under its ends and
 * the legs out there stop in the air. Nothing on the page at rest looks up at
 * them; the lion does. So these are drawn (scene.ts) only while he is played.
 */
import { box, type Part } from './kit';
import { placedProps } from './layout';
import { BRIDGE } from './props/new-york';
import { GATE } from './props/san-francisco';
import type { PlacedPart } from './render';

/** How far under the bridge's own floor each goes, its metres: past the water at that distance out. */
const DEEP = { gate: 8.5, brooklyn: 2.6 } as const;

export function bridgeLegs(): PlacedPart[] {
  const parts: Record<string, Part[]> = { goldenGate: [], brooklynTower: [] };
  // The pylons, their raised panel, and a granite fender where they meet the water, as at the tower's pier.
  for (const x of [-41, 41])
    for (const s of [-1, 1]) {
      const z = s * GATE.cableZ, y = -DEEP.gate;
      parts.goldenGate.push(box(x, y, z, 3, DEEP.gate - 1, 2.6, 'limestone'), box(x, y, z, 1.3, DEEP.gate + 1.5, 2.84, 'limestone'));
      parts.goldenGate.push(box(x, y, z, 4.3, DEEP.gate - 2.4, 3.9, 'granite'));
    }
  // The end bents' common footing. (The tower's own reaches the water.)
  for (const s of [-1, 1]) parts.brooklynTower.push(box(0, -DEEP.brooklyn, s * (BRIDGE.half - 1), 13, DEEP.brooklyn, 2.4, 'granite'));
  return placedProps().flatMap(({ pl, frame }) => (parts[pl.prop] ?? []).map((part) => ({ frame, part })));
}
