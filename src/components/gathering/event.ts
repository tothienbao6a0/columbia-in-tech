/*
 * Where everyone is in the picture of the party (roof/plan.ts, through
 * roof/view.ts), once for a wide screen and once for a tall one.
 * Pure: the page asks here who is pointed at.
 */
import { footOf, guests, headOf, seat } from '../roof/plan';
import { VIEWS, type Shape, seen } from '../roof/view';

/** As fractions of the picture, from its top left corner. */
export type Spot = { slug: string; head: number[]; foot: number[] };
export type Scene = { width: number; height: number; spots: Spot[] };
export type Box = { width: number; height: number };

/** The picture for a shape of screen, with everyone on the list in their place. */
export function sceneOf(slugs: readonly string[], shape: Shape): Scene {
  const view = VIEWS[shape];
  return { width: view.width, height: view.height, spots: seat(slugs, view).map(({ slug, at }) => ({ slug, head: seen(headOf(guests[at]!), view), foot: seen(footOf(guests[at]!), view) })) };
}
/** When the tall picture is the one shown: the same words in the page's <source> and in its script. */
export const TALL = '(max-aspect-ratio: 4/5)';

/** A point of the picture, on the page: the picture covers `box` from its middle, as `object-fit: cover` lays it. */
export function onPage(at: number[], scene: Scene, box: Box) {
  const scale = Math.max(box.width / scene.width, box.height / scene.height);
  return {
    x: box.width / 2 + (at[0]! - 0.5) * scene.width * scale,
    y: box.height / 2 + (at[1]! - 0.5) * scene.height * scale,
  };
}

/** Who is at x, y on the page, by slug: the nearest body, `reach` pixels away at most. */
export function whoIsAt(x: number, y: number, scene: Scene, box: Box, reach = 24): string | undefined {
  let best = reach, who: string | undefined;
  for (const spot of scene.spots) {
    const head = onPage(spot.head, scene, box), foot = onPage(spot.foot, scene, box);
    const dx = foot.x - head.x, dy = foot.y - head.y, along = Math.min(1, Math.max(0, ((x - head.x) * dx + (y - head.y) * dy) / (dx * dx + dy * dy)));
    const d = Math.hypot(x - head.x - along * dx, y - head.y - along * dy);
    if (d < best) [best, who] = [d, spot.slug];
  }
  return who;
}
