import type { CSSProperties } from 'react';
import type { Metadata } from 'next';
import SectionIntro from '@/components/SectionIntro';
import GeoMap from '@/components/about/GeoMap';
import Partners from '@/components/about/Partners';
import TeamMember from '@/components/about/TeamMember';
import { splitAccent } from '@/components/about/initials';
import { about, cities, site, stories } from '@/data/site';

/** Photos drop in here by name until site.ts carries a `photo` field. */
type Organizer = (typeof about.team)[number] & { photo?: string };
const team: Organizer[] = about.team;

/*
 * Short copy, local until site.ts is trimmed to match. The client asked for far
 * fewer words: one headline, at most one sentence, per section.
 */
const copy = {
  mission: 'A community of Columbia founders, operators, and investors.',
  vision: 'A world that sees Columbia at the forefront of technology.',
  origin: 'Started as a brunch of a dozen friends.',
};

// Accent phrases set in a quieter color.
const mission = splitAccent(about.mission.headline, 'not built in isolation.');
const vision = splitAccent(copy.vision, 'forefront of technology.');
const geo = splitAccent(about.geography.headline, 'San Francisco.');

export const metadata: Metadata = {
  title: 'About',
  description: `${about.mission.headline} ${copy.mission}`,
};

const delay = (ms: number) => ({ '--reveal-delay': `${ms}ms` }) as CSSProperties;

export default function AboutPage() {
  return (
    <>
      {/* Mission */}
      <section className="shell pb-28 pt-40 sm:pb-40 sm:pt-56" aria-labelledby="mission-title">
        <div className="flex flex-col items-center text-center">
          <h1 id="mission-title" className="display max-w-5xl animate-rise text-[2.9rem] sm:text-7xl lg:text-[6.25rem]">
            {mission.lead}
            {mission.accent && <span className="accent">{mission.accent}</span>}
            {mission.tail}
          </h1>
          <p className="mt-10 max-w-xl animate-rise text-lg leading-relaxed text-muted-foreground [animation-delay:120ms]">
            {copy.mission}
          </p>
        </div>
      </section>

      {/* Vision: the page's one dark moment */}
      <section className="shell" aria-label="Vision">
        <div
          className="relative isolate overflow-hidden rounded-[2.25rem] bg-columbia-ink px-7 py-20 text-center sm:rounded-[2.75rem] sm:px-16 sm:py-32"
          data-reveal
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-1/2 left-1/2 -z-10 size-[44rem] -translate-x-1/2 rounded-full bg-columbia/10 blur-3xl"
          />
          <p className="display mx-auto max-w-3xl text-[1.9rem] leading-[1.1] text-white/95 sm:text-5xl lg:text-[3.5rem]">
            {vision.lead}
            {vision.accent && <span className="accent !text-columbia">{vision.accent}</span>}
            {vision.tail}
          </p>
        </div>
      </section>

      {/* Origin */}
      <section className="shell py-28 sm:py-40" aria-labelledby="origin-title">
        <div className="flex flex-col items-center gap-6 text-center" data-reveal>
          <h2 id="origin-title" className="display flex items-baseline gap-3 text-[5.5rem] leading-[0.85] sm:text-[9rem]">
            <span className="accent text-[0.4em]">Est.</span>
            <span>{site.founded}</span>
          </h2>
          <p className="text-lg text-muted-foreground">{copy.origin}</p>
        </div>
      </section>

      {/* Organizing team */}
      {team.length > 0 && (
        <section className="shell py-28 sm:py-40" aria-labelledby="team-title">
          <SectionIntro id="team-title">
            Run by <span className="accent">volunteers.</span>
          </SectionIntro>
          <ul className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4" data-reveal>
            {team.map((m) => (
              <TeamMember key={m.name} name={m.name} org={m.org} href={m.href} photo={m.photo} />
            ))}
          </ul>
        </section>
      )}

      {/* Partners */}
      {about.partners.length > 0 && (
        <section className="shell py-28 sm:py-40" aria-labelledby="partners-title">
          <SectionIntro id="partners-title">
            In good <span className="accent">company.</span>
          </SectionIntro>
          <Partners partners={about.partners} email={site.email} />
        </section>
      )}

      {/* Geography */}
      <section id="geography" className="shell scroll-mt-24 pt-28 sm:pt-40" aria-labelledby="geography-title">
        <div className="surface px-4 pb-10 pt-20 sm:rounded-[2.75rem] sm:px-12 sm:pb-14 sm:pt-28">
          <SectionIntro id="geography-title">
            {geo.lead}
            {geo.accent && <span className="accent">{geo.accent}</span>}
            {geo.tail}
          </SectionIntro>
          <div data-reveal style={delay(120)}>
            <GeoMap cities={cities} caption="Member heatmap coming soon" />
          </div>
        </div>
      </section>

      {/* Stories: hidden until real ones are collected */}
      {stories.length > 0 && (
        <section className="shell pt-28 sm:pt-40" aria-labelledby="stories-title">
          <SectionIntro id="stories-title">
            In their <span className="accent">words.</span>
          </SectionIntro>
          <ul className="grid gap-4 md:grid-cols-2">
            {stories.map((s, i) => (
              <li key={s.name} className="surface p-8 sm:p-10" data-reveal style={delay(i * 80)}>
                <figure className="flex h-full flex-col justify-between gap-10">
                  <blockquote className="text-2xl leading-snug tracking-[-0.02em]">
                    <p>{s.quote}</p>
                  </blockquote>
                  <figcaption className="flex flex-col gap-1 text-sm">
                    <span className="font-medium">{s.name}</span>
                    <span className="text-muted-foreground">
                      {s.role} · {s.cls}
                    </span>
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
