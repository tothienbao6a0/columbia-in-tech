import type { Metadata } from 'next';
import Accented from '@/components/Accented';
import { Doc, Note, Row, Say } from '@/components/Doc';
import Gathering, { type Guest } from '@/components/gathering/Gathering';
import Companies from '@/components/home/Companies';
import Stats from '@/components/home/Stats';
import JoinForm from '@/components/membership/JoinForm';
import { companyLogos, council, fellowship, landing, memberCompanies, pastSpeakers, portraits, signup, site, stats } from '@/data/site';
import { withShortLabels } from '@/lib/home-copy';
import { personLine, room } from '@/lib/people';

const title = `${site.name} — ${site.tagline}`;

export const metadata: Metadata = {
  title: { absolute: title },
  // Page-level openGraph replaces the layout's, so carry its fields too.
  openGraph: { type: 'website', siteName: site.name, title, description: site.description, url: '/' },
};

const guests: Guest[] = room([council.members, pastSpeakers, fellowship.mentors], portraits).map((p) => ({
  name: p.name, line: personLine(p), cls: p.cls, photo: p.photo, href: p.href,
}));

/** The gathering, where members work, the numbers, the form. The footer makes the call. */
export default function HomePage() {
  return (
    <>
      {/* The picture says it; the words are for whoever hears the page. */}
      <h1 className="sr-only">{site.tagline}</h1>
      <Gathering guests={guests} label={landing.peopleLabel} />
      <Doc className="pt-20 sm:pt-28">
        {memberCompanies.length > 0 && (
          <Row label={landing.companiesLabel}>
            <Companies names={memberCompanies} logos={companyLogos} />
          </Row>
        )}
        {stats.length > 0 && (
          <Row label={landing.glanceLabel}>
            <Stats stats={withShortLabels(stats, landing.statLabels)} />
          </Row>
        )}
        <Row label={landing.joinLabel} id="join">
          <Say>
            <Accented text={landing.joinTitle} accent={landing.joinAccent} />
          </Say>
          <Note>{landing.joinNote}</Note>
          <div className="mt-12">
            <JoinForm action={signup.action} email={site.email} schools={signup.schools} cities={signup.cities} />
          </div>
        </Row>
      </Doc>
    </>
  );
}
