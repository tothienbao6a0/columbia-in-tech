/**
 * The one tile palette. Every glyph tile, avatar tint and icon chip on the site
 * draws from these tones so the site reads as one kit, not several. Tonal, led
 * by Columbia blue: light blue → navy, plus a warm neutral and a deep ink.
 * Each tone is a two-stop gradient (top → bottom) and the glyph color on it.
 */
export type Tone = { from: string; to: string; fg: string };

export const TONES = {
  mist: { from: 'oklch(0.95 0.025 230)', to: 'oklch(0.88 0.045 232)', fg: 'oklch(0.32 0.07 252)' },
  columbia: { from: 'oklch(0.88 0.05 230)', to: 'oklch(0.78 0.075 236)', fg: 'oklch(0.26 0.07 252)' },
  sky: { from: 'oklch(0.76 0.09 240)', to: 'oklch(0.62 0.12 248)', fg: 'oklch(0.98 0.01 240)' },
  royal: { from: 'oklch(0.56 0.13 254)', to: 'oklch(0.42 0.13 258)', fg: 'oklch(0.97 0.015 240)' },
  navy: { from: 'oklch(0.36 0.08 256)', to: 'oklch(0.24 0.06 258)', fg: 'oklch(0.9 0.04 232)' },
  sand: { from: 'oklch(0.96 0.012 85)', to: 'oklch(0.9 0.02 80)', fg: 'oklch(0.35 0.03 70)' },
} satisfies Record<string, Tone>;

export type ToneName = keyof typeof TONES;

/** Fixed order for cycling through tones (e.g. a list of people or tiles). */
export const TONE_ORDER: ToneName[] = ['columbia', 'royal', 'mist', 'navy', 'sky', 'sand'];

/** Stable tone for a string (a name), so reordering a list never reshuffles colors. */
export function toneFor(key: string): ToneName {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return TONE_ORDER[h % TONE_ORDER.length];
}

/** CSS background for a tone. */
export function toneBackground(name: ToneName): string {
  const t = TONES[name];
  return `linear-gradient(180deg, ${t.from}, ${t.to})`;
}
