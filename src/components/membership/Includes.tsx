/** What membership includes: a palette glyph tile and a title. Nothing else. */
import type { CSSProperties } from 'react';
import { Mail, MapPin, Sparkles, Ticket } from 'lucide-react';
import SectionIntro from '@/components/SectionIntro';
import { membership } from '@/data/site';
import { TONES, toneBackground, type ToneName } from '@/lib/palette';

const glyphs: { Icon: typeof Mail; tone: ToneName }[] = [
  { Icon: Mail, tone: 'columbia' },
  { Icon: Ticket, tone: 'royal' },
  { Icon: MapPin, tone: 'mist' },
  { Icon: Sparkles, tone: 'navy' },
];

export default function Includes() {
  return (
    <section className="shell py-20 sm:py-28" aria-labelledby="includes-title">
      <SectionIntro id="includes-title">
        What you <span className="accent">get.</span>
      </SectionIntro>

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4" role="list">
        {membership.includes.map((item, i) => {
          const { Icon, tone } = glyphs[i % glyphs.length];
          return (
            <li
              key={item.title}
              data-reveal
              style={{ '--reveal-delay': `${i * 70}ms` } as CSSProperties}
              className="surface group flex items-center gap-4 p-4 sm:flex-col sm:items-start sm:gap-8 sm:p-6"
            >
              <span
                aria-hidden="true"
                style={{ background: toneBackground(tone), color: TONES[tone].fg }}
                className="grid size-12 shrink-0 place-items-center rounded-2xl shadow-[var(--shadow-soft)] transition-transform duration-500 ease-[var(--ease-out-soft)] group-hover:-rotate-6 sm:size-14"
              >
                <Icon className="size-6" strokeWidth={1.75} />
              </span>
              <h3 className="text-lg font-medium tracking-tight">{item.title}</h3>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
