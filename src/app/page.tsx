import type { Metadata } from 'next';
import Accented from '@/components/Accented';
import Cta from '@/components/Cta';
import { Doc, Lit, Row, Say } from '@/components/Doc';
import StatTicker from '@/components/home/StatTicker';
import TypeHero from '@/components/home/TypeHero';
import { memberCompanies, membership, pages, site, stats } from '@/data/site';
import { firstSentence, withShortLabels } from '@/lib/home-copy';

const title = `${site.name} — ${site.tagline}`;

export const metadata: Metadata = {
  title: { absolute: title },
  // Page-level openGraph replaces the layout's, so carry its fields too.
  openGraph: { type: 'website', siteName: site.name, title, description: site.description, url: '/' },
};

const copy = pages.home;
const [who, open] = firstSentence(site.description);

/**
 * Below the hero the home page is a short document: who we are, four numbers,
 * where members lead, and the one button. Every other door is in the header.
 */
export default function HomePage() {
  return (
    <>
      <TypeHero sentence={site.tagline} accent={copy.heroAccent} joinHref="/membership#join" joinLabel={`Join ${site.name}`} />
      <Doc className="pt-28 sm:pt-40">
        <Row label={copy.introLabel}>
          <Say>
            <Lit>{who}</Lit>{' '}
            {open && (
              <span className="accent">
                <Lit>{open}</Lit>
              </span>
            )}
          </Say>
        </Row>

        {stats.length > 0 && (
          <Row label={copy.glanceLabel}>
            <StatTicker stats={withShortLabels(stats, copy.statLabels)} />
          </Row>
        )}

        {memberCompanies.length > 0 && (
          <Row label={copy.companiesLabel}>
            <p className="say">
              {memberCompanies.map((name, i) => (
                <span key={name}>
                  {name}
                  {i < memberCompanies.length - 1 && <span className="text-muted-foreground/60">, </span>}
                </span>
              ))}
            </p>
          </Row>
        )}

        <Row label={copy.joinLabel}>
          <Say>
            <Accented text={membership.note} accent={copy.joinAccent} />
          </Say>
          <Cta href="/membership#join" className="mt-10">
            Join {site.name}
          </Cta>
        </Row>
      </Doc>
    </>
  );
}
