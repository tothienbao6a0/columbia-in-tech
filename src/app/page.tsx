import type { Metadata } from 'next';
import Accented from '@/components/Accented';
import Cta from '@/components/Cta';
import { Doc, Lit, Note, Row, Say } from '@/components/Doc';
import JoinDock from '@/components/home/JoinDock';
import Room from '@/components/home/Room';
import StatTicker from '@/components/home/StatTicker';
import TypeHero from '@/components/home/TypeHero';
import { about, council, fellowship, memberCompanies, membership, pages, pastSpeakers, portraits, site, stats } from '@/data/site';
import { firstSentence, listPhrase, withShortLabels } from '@/lib/home-copy';
import { room } from '@/lib/people';

const title = `${site.name} — ${site.tagline}`;

export const metadata: Metadata = {
  title: { absolute: title },
  // Page-level openGraph replaces the layout's, so carry its fields too.
  openGraph: { type: 'website', siteName: site.name, title, description: site.description, url: '/' },
};

const copy = pages.home;
const [who, open] = firstSentence(site.description);
const faces = room([council.members, fellowship.mentors, pastSpeakers], portraits);
const partners = about.partners.filter((p) => p.home).map((p) => p.name);
const joinHref = '/membership#join';
const joinLabel = `Join ${site.name}`;

/**
 * Below the hero the home page is a short document that makes one case and
 * asks one thing: who we are, who is in the room (since when), four numbers,
 * where members lead, who we work with, then Join. The ask never leaves the screen: the dock carries it from
 * the hero's button down to the closing row.
 */
export default function HomePage() {
  return (
    <>
      <TypeHero sentence={site.tagline} accent={copy.heroAccent} />
      <Doc className="pt-28 sm:pt-40">
        <Row label={copy.introLabel}>
          <Say>
            <Lit>{who}</Lit>{' '}
            {open && (
              <span className="text-muted-foreground">
                <Lit>{open}</Lit>
              </span>
            )}
          </Say>
        </Row>

        {faces.length > 0 && (
          <Row label={copy.roomLabel}>
            <Say className="mb-12">{copy.roomLine}</Say>
            <Room faces={faces} note={copy.roomNote} />
          </Row>
        )}

        {stats.length > 0 && (
          <Row label={copy.glanceLabel}>
            <StatTicker stats={withShortLabels(stats, copy.statLabels)} />
          </Row>
        )}

        {memberCompanies.length > 0 && (
          <Row label={copy.companiesLabel}>
            <Say>{memberCompanies.join(', ')}</Say>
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
          <Cta href={joinHref} className="mt-12">
            {joinLabel}
          </Cta>
        </Row>
      </Doc>
      <JoinDock note={membership.note} label={joinLabel} href={joinHref} />
    </>
  );
}
