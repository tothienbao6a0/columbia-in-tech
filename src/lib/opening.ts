/** The picture a page opens on, as it stands in the window. */
export type Opening = { top: number; bottom: number; tone?: string; screenOnly: boolean };

/** Past this the header has left the picture: its own height. */
const HEADER = 72;

/**
 * How the header stands over a page's opening picture: `over` it, so bare words, and `light` where the picture
 * is dark. With `screenOnly` only the first screen is picture (About without its flight): below it the
 * page's words scroll under the header, so it needs its paper.
 */
export function headerOver(opening: Opening | null, screen: number): { over: boolean; light: boolean } {
  if (!opening) return { over: false, light: false };
  const bottom = opening.screenOnly ? Math.min(opening.bottom, opening.top + screen) : opening.bottom;
  const over = bottom > HEADER;
  return { over, light: over && opening.tone === 'light' };
}
