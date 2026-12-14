/** Distinguished Alumni Council as person chips, then Office Hours and Q&As, one line each. */
import type { CSSProperties, ReactNode } from 'react';
import SectionIntro from '@/components/SectionIntro';
import { council, otherInitiatives } from '@/data/site';
import { TONES, toneBackground, type ToneName } from '@/lib/palette';
import PersonChip from './PersonChip';

// One short line, tone and glyph per item in otherInitiatives, in data order.
const extras: { line: string; tone: ToneName; glyph: ReactNode }[] = [
  {
    line: '1:1 time with alumni, run with CORE.',
    tone: 'mist',
    // Two seats facing.
    glyph: (
      <>
        <circle cx="8" cy="9" r="2.5" />
        <circle cx="16" cy="9" r="2.5" />
        <path d="M4 18c0-2.2 1.8-4 4-4s4 1.8 4 4M12 18c0-2.2 1.8-4 4-4s4 1.8 4 4" />
      </>
    ),
  },
  {
    line: 'Frontier builders, in the monthly letter.',
    tone: 'royal',
    // A speech bubble.
    glyph: <path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v6a2.5 2.5 0 0 1-2.5 2.5H11l-4 3.5V15h0A2 2 0 0 1 5 13z" />,
  },
];

const delay = (ms: number) => ({ '--reveal-delay': `${ms}ms` }) as CSSProperties;

export default function Council() {
  return (
    <section id="council" className="scroll-mt-24 py-28 sm:py-40" aria-labelledby="council-title">
      <div className="shell">
        <SectionIntro id="council-title">
          Alumni <span className="accent">Council</span>
        </SectionIntro>

        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {council.members.map((m, i) => (
            <li key={m.name}>
              <PersonChip person={m} showClass style={delay((i % 3) * 60)} />
            </li>
          ))}
        </ul>

        <ul className="mx-auto mt-16 grid max-w-5xl gap-3 sm:mt-20 md:grid-cols-2">
          {otherInitiatives.map((item, i) => {
            const x = extras[i] ?? extras[0];
            return (
              <li
                key={item.name}
                className="flex items-center gap-4 rounded-[1.5rem] bg-surface p-4 sm:p-5"
                data-reveal
                style={delay(i * 80)}
              >
                <span
                  className="grid size-12 shrink-0 place-items-center rounded-2xl"
                  style={{ background: toneBackground(x.tone), color: TONES[x.tone].fg }}
                  aria-hidden="true"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {x.glyph}
                  </svg>
                </span>
                <p className="min-w-0">
                  <span className="font-medium">{item.name}</span>
                  <span className="block text-[0.95rem] text-muted-foreground">{x.line}</span>
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
