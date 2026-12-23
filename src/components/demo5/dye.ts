/* The five cloths. Each is chosen against the one beneath it: both are in view while one leaves.
   `by` is the recording it leaves by, 0 drawn off by its far edge and 1 thrown over from a near corner; `flip` turns that
   left to right, or upside down, so that no two leave alike.
   `hush` is how calm it lies under its words: small type needs more than large. `sheen` is how white its shine is,
   and how strong: a deep green would shine like mint if its shine kept all of the green. */
export const SHEETS: { dye: string; ink: string; by: number; flip: [1 | -1, 1 | -1]; hush: number; sheen: [number, number] }[] = [
  { dye: '#7d2d06', ink: '#fff6ec', by: 0, flip: [1, 1], hush: 0.7, sheen: [0.22, 1] }, // burnt sienna
  { dye: '#a6cde8', ink: '#0b1d31', by: 1, flip: [-1, 1], hush: 0.4, sheen: [0.22, 1] }, // Columbia's own blue
  { dye: '#4a0b0a', ink: '#fdeeea', by: 0, flip: [1, -1], hush: 0.45, sheen: [0.22, 1] }, // oxblood
  { dye: '#e9dabf', ink: '#16241d', by: 0, flip: [-1, 1], hush: 0.45, sheen: [0.22, 1] }, // ivory
  { dye: '#0c3a27', ink: '#f6f1e4', by: 0, flip: [1, 1], hush: 0.65, sheen: [0.3, 0.24] }, // bottle green
];

/** '#rrggbb' as light. */
export const linear = (hex: string) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
