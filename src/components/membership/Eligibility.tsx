/** The four schools as filled tiles from the one palette: code over full name. */
import type { CSSProperties } from 'react';
import { membership, site } from '@/data/site';
import { TONES, toneBackground, type ToneName } from '@/lib/palette';

const gradHref = `mailto:${site.email}?subject=${encodeURIComponent('Graduate alumni membership')}`;
const tones: ToneName[] = ['mist', 'columbia', 'sky', 'navy'];

export default function Eligibility() {
  return (
    <section className="shell py-20 sm:py-28" aria-labelledby="eligible-title">
      <h2 id="eligible-title" className="sr-only">
        Eligible schools
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" role="list">
        {membership.eligible.map((s, i) => {
          const tone = tones[i % tones.length];
          const style = {
            '--reveal-delay': `${i * 80}ms`,
            background: toneBackground(tone),
            color: TONES[tone].fg,
          } as CSSProperties;
          return (
            <li
              key={s.code}
              data-reveal
              style={style}
              className="flex aspect-[4/5] flex-col justify-end gap-2 rounded-[1.75rem] p-5 transition-transform duration-500 ease-[var(--ease-out-soft)] hover:-translate-y-1 sm:aspect-square sm:gap-3 sm:p-7"
            >
              <span className="display text-5xl sm:text-6xl lg:text-7xl" aria-hidden="true">
                {s.code}
              </span>
              <span className="min-h-[2.5rem] text-sm leading-snug opacity-80">{s.school}</span>
            </li>
          );
        })}
      </ul>

      <p className="mt-10 text-center text-muted-foreground" data-reveal>
        Graduate alumni?{' '}
        <a
          href={gradHref}
          className="font-medium text-foreground underline-offset-4 hover:text-columbia-deep hover:underline"
        >
          Write to us
        </a>
      </p>
    </section>
  );
}
