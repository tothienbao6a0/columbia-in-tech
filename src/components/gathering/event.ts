/*
 * Where everyone is in the picture of the event. The picture is rendered
 * (scripts/render/event.py), once for a wide screen and once for a tall one,
 * and the renderer writes down where each guest's head and feet came out.
 * Pure: the page asks here who is pointed at.
 */
import tall from './tall.json';
import wide from './wide.json';

/** As fractions of the picture, from its top left corner. */
export type Spot = { slug: string; head: number[]; foot: number[] };
export type Scene = { width: number; height: number; spots: Spot[] };
export type Box = { width: number; height: number };

export const SCENES: { wide: Scene; tall: Scene } = {
  wide: { width: 2880, height: 1800, spots: wide },
  tall: { width: 1200, height: 2400, spots: tall },
};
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
