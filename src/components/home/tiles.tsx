/**
 * The home page's glyph tiles: soft tonal squircles, each carrying one crisp
 * glyph for something real in CIT. Colors come only from src/lib/palette.ts.
 * Used by the hero arc (as an island) and the "ways in" cards (static, zero JS).
 */
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { TONES, toneBackground, type ToneName } from '@/lib/palette';

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function Monogram({ children }: { children: string }) {
  return (
    <text
      x="12"
      y="15.6"
      textAnchor="middle"
      fill="currentColor"
      fontSize="9.6"
      fontWeight="600"
      letterSpacing="-0.4"
      style={{ fontFamily: 'var(--font-sans)' }}
    >
      {children}
    </text>
  );
}

export const glyphs = {
  council: (
    <g {...stroke}>
      <path d="M4.5 9.25 12 5l7.5 4.25" />
      <path d="M5.5 10.25h13" />
      <path d="M7.5 12.5v5M12 12.5v5M16.5 12.5v5" />
      <path d="M5 19.5h14" />
    </g>
  ),
  fellowship: (
    <g {...stroke}>
      <path d="M12 19.5v-7.5" />
      <path d="M12 13.5c-3.6 0-5.75-2.25-5.75-5.75 3.5 0 5.75 2.15 5.75 5.75Z" />
      <path d="M12 11.25c0-3.4 2.3-5.75 5.75-5.75 0 3.4-2.3 5.75-5.75 5.75Z" />
    </g>
  ),
  grants: (
    <g {...stroke}>
      <circle cx="12" cy="12" r="7.75" />
      <path d="M14.4 9.6c-.4-.85-1.3-1.35-2.4-1.35-1.45 0-2.45.75-2.45 1.85s.95 1.6 2.45 1.95 2.45.85 2.45 2-1 1.85-2.45 1.85c-1.15 0-2.05-.5-2.45-1.35M12 6.9v1.35M12 15.75v1.35" />
    </g>
  ),
  dinners: (
    <g {...stroke}>
      <path d="M8.25 4.5h7.5l-.4 4a3.4 3.4 0 0 1-6.7 0Z" />
      <path d="M12 12v7" />
      <path d="M8.75 19.5h6.5" />
    </g>
  ),
  letter: (
    <g {...stroke}>
      <rect x="3.75" y="6" width="16.5" height="12" rx="2.75" />
      <path d="m5 7.75 7 5.25 7-5.25" />
    </g>
  ),
  hours: (
    <g {...stroke}>
      <circle cx="12" cy="12" r="7.75" />
      <path d="M12 7.75V12l2.9 1.9" />
    </g>
  ),
  reunions: (
    <g {...stroke}>
      <circle cx="9.25" cy="9" r="2.6" />
      <circle cx="15.75" cy="9.75" r="2.15" />
      <path d="M4.75 18.5c.55-2.75 2.3-4.25 4.5-4.25s3.95 1.5 4.5 4.25" />
      <path d="M15 14.4c2.15-.3 3.85.95 4.35 4.1" />
    </g>
  ),
  hike: (
    <g {...stroke}>
      <path d="M3.75 18.5 9 10.75l3.4 4.75 2.35-2.85 5.5 5.85Z" />
      <circle cx="16.5" cy="7.25" r="1.75" />
    </g>
  ),
  qa: (
    <g {...stroke}>
      <path d="M6 5.75h12A2.25 2.25 0 0 1 20.25 8v6.25A2.25 2.25 0 0 1 18 16.5h-7.25L7 19.25V16.5H6a2.25 2.25 0 0 1-2.25-2.25V8A2.25 2.25 0 0 1 6 5.75Z" />
      <path d="M10.4 9.6a1.65 1.65 0 1 1 2.35 1.5c-.5.25-.75.6-.75 1.1v.3" />
      <circle cx="12" cy="14.35" r="0.35" fill="currentColor" />
    </g>
  ),
  arrow: (
    <g {...stroke}>
      <path d="M5 12h13M13 7l5 5-5 5" />
    </g>
  ),
  ny: <Monogram>NY</Monogram>,
  sf: <Monogram>SF</Monogram>,
} satisfies Record<string, ReactNode>;

export type Glyph = keyof typeof glyphs;

export type Tile = { id: string; name: string; href: string; tone: ToneName; glyph: Glyph };

/**
 * The arc, left to right at rest. One tonal ramp: navy at the apex (the
 * Council), stepping lighter outward to sand at both ends. The two ends are
 * neighbours when the drift wraps, so the ramp is seamless in motion too.
 */
export const arcTiles: Tile[] = [
  { id: 'ny', name: 'New York chapter', href: '/about', tone: 'sand', glyph: 'ny' },
  { id: 'fellowship', name: 'Hsing Fellowship', href: '/initiatives#fellowship', tone: 'mist', glyph: 'fellowship' },
  { id: 'grants', name: 'CIT Grants', href: '/initiatives#grants', tone: 'columbia', glyph: 'grants' },
  { id: 'dinners', name: 'Speaker dinners', href: '/initiatives#events', tone: 'sky', glyph: 'dinners' },
  { id: 'letter', name: 'The monthly letter', href: '/membership', tone: 'royal', glyph: 'letter' },
  { id: 'council', name: 'The Council', href: '/about', tone: 'navy', glyph: 'council' },
  { id: 'hours', name: 'Alumni office hours', href: '/initiatives', tone: 'royal', glyph: 'hours' },
  { id: 'reunions', name: 'Spring & summer reunions', href: '/initiatives#events', tone: 'sky', glyph: 'reunions' },
  { id: 'hike', name: 'Summer hike', href: '/initiatives#events', tone: 'columbia', glyph: 'hike' },
  { id: 'qa', name: 'Q&As', href: '/initiatives', tone: 'mist', glyph: 'qa' },
  { id: 'sf', name: 'San Francisco chapter', href: '/about', tone: 'sand', glyph: 'sf' },
];

type TileArtProps = {
  tone: ToneName;
  glyph: Glyph;
  /** Floating tiles get the deep shadow; inline tiles a soft one. */
  float?: boolean;
  className?: string;
  style?: CSSProperties;
};

/** One squircle: tonal fill, top sheen, inner highlight, glyph. */
export function TileArt({ tone, glyph, float = false, className, style }: TileArtProps) {
  return (
    <span
      aria-hidden="true"
      className={cn('relative isolate grid aspect-square place-items-center overflow-hidden rounded-[28%]', className)}
      style={{
        backgroundImage: toneBackground(tone),
        color: TONES[tone].fg,
        boxShadow: [
          'inset 0 1px 0.5px 0 oklch(1 0 0 / 0.55)',
          'inset 0 -0.5em 1em -0.5em oklch(0.2 0.03 260 / 0.14)',
          float ? 'var(--shadow-float)' : 'var(--shadow-soft)',
        ].join(', '),
        ...style,
      }}
    >
      <span
        className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit]"
        style={{ background: 'radial-gradient(120% 75% at 22% 0%, oklch(1 0 0 / 0.3), transparent 58%)' }}
      />
      <svg
        viewBox="0 0 24 24"
        className="size-[50%]"
      >
        {glyphs[glyph]}
      </svg>
    </span>
  );
}
