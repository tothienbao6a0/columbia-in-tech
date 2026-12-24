import type { Metadata } from 'next';
import Accented from '@/components/Accented';
import Cta from '@/components/Cta';
import { Doc, Lit, More, Note, Row, Say } from '@/components/Doc';
import Companies from '@/components/home/Companies';
import JoinDock from '@/components/demo1/JoinDock';
import Room from '@/components/demo1/Room';
import Stats from '@/components/home/Stats';
import TypeHero from '@/components/demo1/TypeHero';
import { about, companyLogos, council, fellowship, memberCompanies, membership, pages, pastSpeakers, portraits, site, stats } from '@/data/site';
import { firstSentence, listPhrase, withShortLabels } from '@/lib/home-copy';
import { namesByOrg, room } from '@/lib/people';

const title = `${site.name} — ${site.tagline}`;

export const metadata: Metadata = {
  title: { absolute: title },
  // Page-level openGraph replaces the layout's, so carry its fields too.
  openGraph: { type: 'website', siteName: site.name, title, description: site.description, url: '/demo-1' },
  robots: { index: false, follow: false },
};

const copy = pages.home;
const [who, open] = firstSentence(site.description);
const faces = room([council.members, fellowship.mentors, pastSpeakers], portraits);
const [origin] = firstSentence(about.origin);
const speakers = namesByOrg(pastSpeakers);
const partners = about.partners.filter((p) => p.home).map((p) => p.name);
const joinHref = '/demo-1/membership#join';
const joinLabel = `Join ${site.name}`;

/**
 * Below the hero the home page is a short document that shows who is here
 * before it says anything else: the people, where they work, how it started,
 * what an evening is like, four numbers, who we work with, then Join and who
 * can. The ask never leaves the screen: the dock carries it from the hero's
 * button down to the closing row.
 */
export default function HomePage() {
  return (
    <>
      <TypeHero sentence={site.tagline} accent={copy.heroAccent} />
      <Doc className="pt-28 sm:pt-40">
        <Row label={copy.roomLabel}>
          <Say>
            <Lit>{who}</Lit>
          </Say>
          {faces.length > 0 && (
            <div className="mt-12">
              <Room faces={faces} note={copy.roomNote} />
            </div>
          )}
        </Row>

        {memberCompanies.length > 0 && (
          <Row label={copy.companiesLabel}>
            <Companies names={memberCompanies} logos={companyLogos} />
          </Row>
        )}

        <Row label={copy.originLabel}>
          <Say>
            <Lit>{origin}</Lit>
          </Say>
        </Row>

        <Row label={copy.dinnerLabel}>
          <Say>
            <Lit>{copy.dinner}</Lit>
          </Say>
          {speakers && (
            <Note>
              {copy.speakersLead} {speakers}.
            </Note>
          )}
          <p className="mt-12">
            <More href="/demo-1/initiatives#events">{copy.eventsLink}</More>
          </p>
        </Row>

        {stats.length > 0 && (
          <Row label={copy.glanceLabel}>
            <Stats stats={withShortLabels(stats, copy.statLabels)} />
          </Row>
        )}

        {partners.length > 0 && (
          <Row label={copy.partnersLabel}>
            <Note>{listPhrase(partners)}.</Note>
          </Row>
        )}

        <Row label={copy.joinLabel} id="join">
          <Say>
            <Accented text={membership.note} accent={copy.joinAccent} />
          </Say>
          {open && <Note>{open}</Note>}
          <Cta href={joinHref} className="mt-12">
            {joinLabel}
          </Cta>
        </Row>
      </Doc>
      <JoinDock note={membership.note} label={joinLabel} href={joinHref} />
    </>
  );
}
