/** Three ways in: soft filled cards, each a tonal glyph tile, a title, an arrow. */
import Link from 'next/link';
import type { CSSProperties } from 'react';
import SectionIntro from '@/components/SectionIntro';
import type { ToneName } from '@/lib/palette';
import { TileArt, type Glyph } from './tiles';

export type Way = { title: string; href: string; glyph: Glyph; tone: ToneName };

export default function Ways({ title, ways }: { title: string; ways: Way[] }) {
  return (
    <section className="shell py-24 sm:py-36" aria-labelledby="ways-title">
      <SectionIntro id="ways-title">{title}</SectionIntro>

      <ul className="grid gap-3 sm:gap-4 md:grid-cols-3">
        {ways.map((way, i) => (
          <li key={way.href} data-reveal style={{ '--reveal-delay': `${i * 90}ms` } as CSSProperties}>
            <Link
              href={way.href}
              className="group flex h-full flex-col rounded-[1.75rem] bg-surface p-7 transition-[background-color,transform] duration-500 ease-[var(--ease-out-soft)] hover:-translate-y-1 hover:bg-surface-2 sm:min-h-60 sm:p-8"
            >
              <TileArt
                tone={way.tone}
                glyph={way.glyph}
                className="size-13 transition-transform duration-500 ease-[var(--ease-out-soft)] group-hover:-rotate-6 group-hover:scale-105"
              />
              <span className="mt-auto flex items-end justify-between gap-4 pt-10 sm:pt-14">
                <h3 className="display text-[1.85rem] sm:text-[2.1rem]">{way.title}</h3>
                <span
                  className="mb-1 grid size-10 shrink-0 place-items-center rounded-full bg-background text-foreground shadow-[var(--shadow-soft)] transition-transform duration-500 ease-[var(--ease-out-soft)] group-hover:translate-x-1"
                  aria-hidden="true"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M5 12h13M13 7l5 5-5 5" />
                  </svg>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
