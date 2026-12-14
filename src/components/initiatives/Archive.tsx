/**
 * The archive. Dated events (newest first) once they are collected; until then,
 * the speakers who have been at the table. Name and org, held together by space.
 */
import type { CSSProperties } from 'react';
import SectionIntro from '@/components/SectionIntro';
import { pastEvents, pastSpeakers } from '@/data/site';
import { formatEventDate, sortEventsNewestFirst } from '@/lib/initiatives';

const events = sortEventsNewestFirst(pastEvents);
const rows =
  events.length > 0
    ? events.map((e) => ({ title: e.name, meta: formatEventDate(e.date) }))
    : pastSpeakers.map((p) => ({ title: p.name, meta: p.org ?? '' }));

export default function Archive() {
  return (
    <section id="archive" className="shell scroll-mt-24 py-28 sm:py-40" aria-labelledby="archive-title">
      <SectionIntro id="archive-title">
        At the <span className="accent">table</span>
      </SectionIntro>

      <ul className="mx-auto grid max-w-5xl gap-x-16 gap-y-8 sm:gap-y-10 md:grid-cols-2">
        {rows.map((r, i) => (
          <li
            key={`${r.title}-${i}`}
            className="flex flex-col gap-1.5 text-center md:text-left"
            data-reveal
            style={{ '--reveal-delay': `${(i % 2) * 70}ms` } as CSSProperties}
          >
            <p className="display text-2xl sm:text-[2rem]">{r.title}</p>
            {r.meta && <p className="text-muted-foreground">{r.meta}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
