import type { Metadata } from 'next';
import Inside from '@/components/demo2/Inside';
import { about, companyLogos, council, fellowship, memberCompanies, membership, nav, pages, pastSpeakers, portraits, site } from '@/data/site';
import { firstSentence } from '@/lib/home-copy';
import { room } from '@/lib/people';

export const metadata: Metadata = {
  title: 'Demo 2',
  description: site.description,
  robots: { index: false, follow: false },
};

export default function DemoTwo() {
  return (
    <Inside
      line={site.tagline}
      people={room([council.members, pastSpeakers, fellowship.mentors], portraits).map(({ name, role, org }) => ({ name, role, org }))}
      peopleLabel={pages.home.roomNote}
      companies={memberCompanies.map((name) => ({ name, logo: companyLogos[name] }))}
      companiesLabel={pages.home.companiesLabel}
      origin={firstSentence(about.origin)[0]}
      ask={membership.note}
      nav={nav}
      email={site.email}
      disclaimer={site.disclaimer}
    />
  );
}
