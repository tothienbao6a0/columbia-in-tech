import type { Metadata } from 'next';
import Image from 'next/image';
import Cta from '@/components/Cta';
import { Doc, Items, More, Note, People, Row, Say } from '@/components/Doc';
import Journey from '@/components/journey/Journey';
import Wall from '@/components/journey/Wall';
import { about, aboutPage as copy, council, eventFormats, fellowship, grants, journey, pages, pastSpeakers, photoArchive, portraits, site, stories } from '@/data/site';
import { listPhrase } from '@/lib/home-copy';
import { mailto } from '@/lib/initiatives';
import { room } from '@/lib/people';

export const metadata: Metadata = { title: 'About', description: copy.description };

const faces = room([council.members, pastSpeakers, fellowship.mentors], portraits);

/** About is the way from campus to what is next, then the people, what they say, and what we run. */
export default function AboutPage() {
  return (
    <>
      <Journey title={`About ${site.name}`} stops={journey} />
      <Doc className="pt-24 sm:pt-36">
        {faces.length > 0 && <Wall people={faces} label={copy.peopleLabel} />}

        {stories.length > 0 && (
          <Row label={copy.storiesLabel} id="stories">
            <div className="flex flex-col gap-14">
              {stories.map((s) => (
                <figure key={s.name}>
                  <blockquote className="copy text-heading"><p>{s.quote}</p></blockquote>
                  <figcaption className="copy text-muted-foreground">{s.name}, {s.role} · {s.cls}</figcaption>
                </figure>
              ))}
            </div>
          </Row>
        )}

        {photoArchive.length > 0 && (
          <Row label={copy.photosLabel} id="photos">
            <div className="columns-1 gap-6 sm:columns-2">
              {photoArchive.map((p) => (
                <figure key={p.src} className="mb-6 break-inside-avoid">
                  <Image src={p.src} alt={p.alt} width={p.width} height={p.height} sizes="(min-width: 40rem) 30rem, 100vw" className="h-auto w-full rounded-2xl" />
                  {p.caption && <figcaption className="label mt-2">{p.caption}</figcaption>}
                </figure>
              ))}
            </div>
          </Row>
        )}

        <div id="programs" className="flex scroll-mt-28 flex-col gap-24 sm:gap-36">
          {eventFormats.length > 0 && (
            <Row label={copy.programsLabel} id="events">
              <Items items={eventFormats.map((e) => ({ key: e.name, title: e.name, body: `${e.meta}. ${e.body}` }))} />
            </Row>
          )}
          <Row label={pages.initiatives.fellowship.label} id="fellowship">
            <Say>{fellowship.summary}</Say>
            <Cta href={fellowship.interestForm} arrow="out" className="mt-10">{pages.initiatives.fellowship.cta}</Cta>
          </Row>
          <Row label={pages.initiatives.grants.label} id="grants">
            <Say>{grants.summary}</Say>
            <Note>{listPhrase(grants.areas)}.</Note>
            <p className="mt-10"><More href={mailto(site.email, pages.initiatives.grants.subject)}>{pages.initiatives.grants.cta}</More></p>
          </Row>
          {council.members.length > 0 && (
            <Row label={pages.initiatives.council.label} id="council">
              <Say>{council.summary}</Say>
            </Row>
          )}
        </div>

        {about.team.length > 0 && <Row label={copy.teamLabel} id="team"><People people={about.team} /></Row>}

        {about.partners.length > 0 && (
          <Row label={copy.partnersLabel} id="partners">
            <Say>{listPhrase(about.partners.map((p) => p.name))}.</Say>
            <p className="mt-10"><More href={mailto(site.email, 'Partnering with Columbia in Tech')}>{pages.about.partnersCta}</More></p>
          </Row>
        )}
      </Doc>
    </>
  );
}
