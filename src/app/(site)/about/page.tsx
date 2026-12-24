import type { Metadata } from 'next';
import Image from 'next/image';
import { More } from '@/components/Doc';
import Journey from '@/components/journey/Journey';
import Face from '@/components/site/Face';
import Part, { Cutout, Entry, Parts } from '@/components/site/Part';
import { about, aboutPage as copy, council, eventFormats, fellowship, grants, journey, pages, pastSpeakers, photoArchive, portraits, site, stories } from '@/data/site';
import { listPhrase } from '@/lib/home-copy';
import { mailto } from '@/lib/initiatives';
import { personLine, room, unbroken } from '@/lib/people';

export const metadata: Metadata = { title: 'About', description: copy.description };

const faces = room([council.members, pastSpeakers, fellowship.mentors], portraits);
const { fellowship: young, grants: money, council: board } = pages.initiatives;

/** About is the way from campus to what is next, then who is in the room, what we do there, and who keeps it going. */
export default function AboutPage() {
  return (
    <>
      <Journey title={`About ${site.name}`} stops={journey} />
      <Parts>
        {faces.length > 0 && (
          <Part label={copy.peopleLabel} line={copy.peopleLine} note={copy.peopleNote}>
            <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
              {faces.map((p) => <Face key={p.name} person={p} />)}
            </ul>
          </Part>
        )}

        {stories.length > 0 && (
          <Part id="stories" label={copy.storiesLabel} line={stories[0]!.quote} note={<Said by={stories[0]!} />}>
            <ul className="flex flex-col gap-10">
              {stories.slice(1).map((s) => (
                <li key={s.name} className="copy max-w-[30em]">
                  <blockquote className="text-heading">{s.quote}</blockquote>
                  <Said by={s} />
                </li>
              ))}
            </ul>
          </Part>
        )}

        {photoArchive.length > 0 && (
          <Part wide id="photos" label={copy.photosLabel} line={copy.photosLine}>
            <div className="columns-1 gap-8 sm:columns-2 lg:columns-3">
              {photoArchive.map((p) => (
                <figure key={p.src} className="mb-8 break-inside-avoid">
                  <Image src={p.src} alt={p.alt} width={p.width} height={p.height} sizes="(min-width: 64rem) 33vw, (min-width: 40rem) 50vw, 100vw" className="h-auto w-full rounded-2xl" />
                  {p.caption && <figcaption className="label mt-2">{p.caption}</figcaption>}
                </figure>
              ))}
            </div>
          </Part>
        )}

        {eventFormats.length > 0 && (
          <Part wide id="programs" label={copy.programsLabel} line={copy.programsLine}>
            <ul id="events" className="grid gap-x-8 gap-y-16 sm:grid-cols-2 xl:grid-cols-4">
              {eventFormats.map((e) => <Entry key={e.name} title={e.name} detail={e.meta} above={<Cutout cut={e.cut} sizes="(min-width: 80rem) 22vw, (min-width: 40rem) 45vw, 100vw" />}>{e.body}</Entry>)}
            </ul>
          </Part>
        )}

        <Part label={copy.initiativesLabel} line={copy.initiativesLine}>
          <ul className="flex flex-col gap-10">
            <Entry id="fellowship" title={young.label} more={<More href={fellowship.interestForm} external>{young.cta}</More>}>{fellowship.summary}</Entry>
            <Entry id="grants" title={money.label} more={<More href={mailto(site.email, money.subject)}>{money.cta}</More>}>{grants.summary}</Entry>
            {council.members.length > 0 && <Entry id="council" title={board.label}>{council.summary}</Entry>}
          </ul>
        </Part>

        {about.team.length > 0 && (
          <Part id="team" label={copy.teamLabel} line={copy.teamLine}>
            <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
              {about.team.map((p) => <Entry key={p.name} title={p.name} detail={p.cls && unbroken(p.cls)}>{personLine(p)}</Entry>)}
            </ul>
            {about.partners.length > 0 && (
              <ul className="mt-24">
                <Entry id="partners" title={copy.partnersLabel} more={<More href={mailto(site.email, 'Partnering with Columbia in Tech')}>{pages.about.partnersCta}</More>}>
                  {listPhrase(about.partners.map((p) => p.name))}.
                </Entry>
              </ul>
            )}
          </Part>
        )}
      </Parts>
    </>
  );
}

const Said = ({ by }: { by: (typeof stories)[number] }) => <p className="text-muted-foreground">{by.name}, {by.role} · {by.cls}</p>;
