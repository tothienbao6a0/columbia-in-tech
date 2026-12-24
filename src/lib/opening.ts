/** The picture a page opens on, as it stands in the window. */
export type Opening = { top: number; bottom: number; tone?: string };

/** Past this the header has left the picture: its own height. */
const HEADER = 72;

/**
 * How the header stands over a page's opening picture: `over` it, so bare words, and `light` where the picture
 * is dark.
 */
export function headerOver(opening: Opening | null): { over: boolean; light: boolean } {
  if (!opening) return { over: false, light: false };
  const over = opening.bottom > HEADER;
  return { over, light: over && opening.tone === 'light' };
}
