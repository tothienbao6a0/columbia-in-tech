import type { Metadata } from 'next';
import { More } from '@/components/Doc';
import Gathering, { type Guest } from '@/components/gathering/Gathering';
import Companies from '@/components/home/Companies';
import Stats from '@/components/home/Stats';
import JoinForm from '@/components/membership/JoinForm';
import Part, { Cutout, Parts } from '@/components/site/Part';
import { companyLogos, council, cuts, fellowship, landing, memberCompanies, pastSpeakers, portraits, signup, site, stats } from '@/data/site';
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
      <Parts>
        {memberCompanies.length > 0 && (
          <Part
            label={landing.companiesLabel}
            line={landing.companiesLine}
            note={<><p>{landing.companiesNote}</p><p className="mt-5"><More href="/about">{landing.storyLink}</More></p></>}
          >
            <Companies names={memberCompanies} logos={companyLogos} />
          </Part>
        )}
        {stats.length > 0 && (
          <Part line={landing.glanceLabel}>
            <Cutout cut={cuts.planet} sizes="25rem" className="mb-12 max-w-[25rem]" />
            <Stats quiet stats={withShortLabels(stats, landing.statLabels)} />
          </Part>
        )}
        <Part id="join" label={landing.joinLabel} line={landing.joinTitle} note={landing.joinNote} cut={cuts.come}>
          <JoinForm quiet action={signup.action} email={site.email} schools={signup.schools} cities={signup.cities} />
        </Part>
      </Parts>
    </>
  );
}
