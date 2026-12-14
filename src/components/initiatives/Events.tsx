/** Event formats as soft rows: palette glyph tile, name, meta badge. */
import type { CSSProperties, ReactNode } from 'react';
import SectionIntro from '@/components/SectionIntro';
import { Badge } from '@/components/ui/badge';
import { eventFormats } from '@/data/site';
import { TONES, toneBackground, type ToneName } from '@/lib/palette';

// One glyph and tone per format, in data order. Falls back to the first.
const art: { tone: ToneName; glyph: ReactNode }[] = [
  // Speaker dinners: a round table with a place setting.
  {
    tone: 'columbia',
    glyph: (
      <>
        <circle cx="12" cy="12" r="5.5" />
        <path d="M4 5v4.5a1.5 1.5 0 0 0 3 0V5M5.5 9.5V19M18.5 5c-1.4 0-2.5 1.6-2.5 4s1.1 3.5 2.5 3.5V19" />
      </>
    ),
  },
  // Reunions: a sun.
  {
    tone: 'sand',
    glyph: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
      </>
    ),
  },
  // Hike: mountains.
  {
    tone: 'navy',
    glyph: (
      <>
        <path d="m3 19 6.5-11 4 6.5 2-3L21 19z" />
        <circle cx="17" cy="6" r="1.5" />
      </>
    ),
  },
  // Talks: a microphone.
  {
    tone: 'sky',
    glyph: (
      <>
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
      </>
    ),
  },
];

export default function Events() {
  return (
    <section id="events" className="shell scroll-mt-24 py-28 sm:py-40" aria-labelledby="events-title">
      <SectionIntro id="events-title">Events</SectionIntro>

      <ul className="mx-auto grid max-w-5xl gap-3 md:grid-cols-2">
        {eventFormats.map((e, i) => {
          const a = art[i] ?? art[0];
          return (
            <li
              key={e.name}
              className="flex items-center gap-4 rounded-[1.5rem] bg-surface p-4 sm:p-5"
              data-reveal
              style={{ '--reveal-delay': `${(i % 2) * 70}ms` } as CSSProperties}
            >
              <span
                className="grid size-12 shrink-0 place-items-center rounded-2xl shadow-[var(--shadow-soft)] sm:size-14"
                style={{ background: toneBackground(a.tone), color: TONES[a.tone].fg }}
                aria-hidden="true"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="size-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {a.glyph}
                </svg>
              </span>
              <h3 className="min-w-0 flex-1 text-lg font-medium tracking-[-0.015em]">{e.name}</h3>
              <Badge variant="secondary" className="bg-background text-[0.7rem] font-normal text-muted-foreground">
                {e.meta}
              </Badge>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
