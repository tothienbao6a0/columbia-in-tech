/*
 * The home page's one Join button (home/JoinDock.tsx). It is born just under
 * the hero's planet; once the page starts to scroll it glides down to the foot
 * of the screen and grows into the dock, a frosted pill with the promise
 * beside the button. It steps aside for good when the closing Join
 * row reaches the screen, so the action is never shown twice at once.
 */

/** How far down the page (a fraction of the screen's height) the button becomes the dock. */
export const DOCK_AT = 0.12;

export type DockMode = 'hero' | 'dock';

export function dockMode(scrollY: number, viewportHeight: number): DockMode {
  return scrollY > viewportHeight * DOCK_AT ? 'dock' : 'hero';
}

/** The closing Join row is on screen, or already above it (the footer below): the dock is done. */
export function joinReached(entry: { isIntersecting: boolean; top: number }): boolean {
  return entry.isIntersecting || entry.top < 0;
}

/** The space between the planet and the Join button under it, px. */
export const HERO_GAP = 28;

/**
 * How far above its dock spot the button sits while it belongs to the hero,
 * px: just under the planet. It glides down from there into the dock as the
 * page starts to scroll. Never below the dock spot (a short screen).
 */
export function heroLift(orbBottom: number, dockTop: number, gap: number = HERO_GAP): number {
  return Math.max(0, Math.round(dockTop - orbBottom - gap));
}
