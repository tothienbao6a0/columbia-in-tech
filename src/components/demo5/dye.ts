/* The five cloths. Each is chosen against the one beneath it: both are in view while one leaves.
   `hush` is how calm it lies under its words: small type needs more than large. `sheen` is how white its shine is,
   and how strong: a deep green would shine like mint if its shine kept all of the green. */
export const SHEETS: { dye: string; ink: string; flip: boolean; hush: number; sheen: [number, number] }[] = [
  { dye: '#7d2d06', ink: '#fff6ec', flip: false, hush: 0.85, sheen: [0.22, 1] }, // burnt sienna
  { dye: '#a6cde8', ink: '#0b1d31', flip: true, hush: 0.8, sheen: [0.22, 1] }, // Columbia's own blue
  { dye: '#4a0b0a', ink: '#fdeeea', flip: false, hush: 0.7, sheen: [0.22, 1] }, // oxblood
  { dye: '#e9dabf', ink: '#16241d', flip: true, hush: 0.65, sheen: [0.22, 1] }, // ivory
  { dye: '#0c3a27', ink: '#f6f1e4', flip: false, hush: 0.65, sheen: [0.66, 0.38] }, // bottle green
];

/** '#rrggbb' as light. */
export const linear = (hex: string) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
