export type Logo = { src: string; width: number; height: number };

/**
 * The size (rem) at which a logo carries the same weight as its neighbours.
 * Logos set to one height make long wordmarks shout and compact marks vanish;
 * giving each the same area evens them out. A squarish mark would then stand
 * over its line, so height stops at `maxHeight`.
 */
export function logoSize({ width, height }: Pick<Logo, 'width' | 'height'>, area: number, maxHeight: number) {
  const ratio = width / height;
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const tall = Math.min(Math.sqrt(area / ratio), maxHeight);
  return { width: round(tall * ratio), height: round(tall) };
}
