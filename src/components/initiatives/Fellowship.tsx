/**
 * The showpiece and the page's one dark card: name, one sentence, Cohort 0 in
 * numerals, the year as four short steps, who it's for, the button. Mentors
 * follow on the light ground.
 *
 * Short copy lives here rather than in site.ts because the long versions there
 * still feed other surfaces; this page shows the trimmed cut.
 */
import type { CSSProperties } from 'react';
import SectionIntro from '@/components/SectionIntro';
import { buttonVariants } from '@/components/ui/button';
import { fellowship } from '@/data/site';
import { cn } from '@/lib/utils';
import ArrowGlyph from './ArrowGlyph';
import PersonChip from './PersonChip';

const { cohort0 } = fellowship;
const numbers = [
  { value: cohort0.fellows, label: 'Fellows' },
  { value: cohort0.speakers, label: 'Speakers' },
  { value: cohort0.dinners, label: 'Dinners' },
];
const sentence = 'A year with senior alumni for your first three years in tech.';
const steps = ['Community Day', 'Four alumni dinners', 'Casual gatherings', 'Commencement Day'];
const eligibility = 'Within four years of graduating. New York or San Francisco.';
const lead = fellowship.name.replace(/\s*Fellowship$/, '');

export default function Fellowship() {
  return (
    <section id="fellowship" className="shell scroll-mt-24 pt-16 sm:pt-24" aria-labelledby="fellowship-title">
      <div
        className="relative isolate overflow-hidden rounded-[2rem] bg-columbia-ink px-6 py-12 text-white shadow-[var(--shadow-float)] sm:rounded-[2.5rem] sm:px-12 sm:py-16 lg:px-16 lg:py-20"
        data-reveal
      >
        <div
          className="pointer-events-none absolute -right-40 -top-48 -z-10 size-[36rem] rounded-full opacity-60 blur-3xl"
          style={{ background: 'radial-gradient(closest-side, oklch(0.5 0.1 245 / 0.55), transparent)' }}
          aria-hidden="true"
        />

        <div className="grid gap-12 lg:grid-cols-[1.3fr_1fr] lg:gap-20">
          <div className="flex flex-col gap-6">
            <h2 id="fellowship-title" className="display text-5xl sm:text-7xl">
              {lead} <span className="text-columbia">Fellowship</span>
            </h2>
            <p className="max-w-md text-lg leading-relaxed text-white/72">{sentence}</p>
          </div>

          <dl className="grid grid-cols-3 gap-4 self-end" aria-label={`Cohort 0, ${cohort0.years}`}>
            {numbers.map((n) => (
              <div key={n.label} className="flex flex-col-reverse gap-1.5">
                <dt className="text-sm text-white/60">{n.label}</dt>
                <dd className="display text-5xl tabular-nums sm:text-6xl">{n.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <ol className="mt-14 grid grid-cols-2 gap-3 sm:mt-16 lg:grid-cols-4">
          {steps.map((step) => (
            <li
              key={step}
              className="flex min-h-20 items-end rounded-[1.25rem] bg-white/[0.07] p-5 text-[0.95rem] leading-snug text-white/90 sm:min-h-28"
            >
              {step}
            </li>
          ))}
        </ol>

        <div className="mt-12 flex flex-col gap-6 sm:mt-14 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-white/72">{eligibility}</p>
          <a
            href={fellowship.interestForm}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              buttonVariants(),
              'h-12 w-fit shrink-0 gap-2 rounded-full bg-white px-6 text-[0.95rem] text-columbia-ink hover:bg-white/90 active:scale-[0.98]',
            )}
          >
            Express interest
            <ArrowGlyph />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>
      </div>

      <div className="mt-24 sm:mt-32">
        <SectionIntro id="mentors-title">Mentors</SectionIntro>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-labelledby="mentors-title">
          {fellowship.mentors.map((m, i) => (
            <li key={m.name}>
              <PersonChip person={m} style={{ '--reveal-delay': `${(i % 3) * 60}ms` } as CSSProperties} />
            </li>
          ))}
        </ul>
        <p className="mt-12 text-center text-sm text-muted-foreground" data-reveal>
          In memory of{' '}
          <a
            href={fellowship.namesake.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-foreground underline decoration-columbia decoration-2 underline-offset-4 transition-colors hover:text-columbia-deep"
          >
            {fellowship.namesake.name}
          </a>
          , {fellowship.namesake.cls}
        </p>
      </div>
    </section>
  );
}
