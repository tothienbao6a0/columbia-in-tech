import type { Metadata } from 'next';
import Crossing from '@/components/demo3/Crossing';
import { about, companyLogos, council, fellowship, memberCompanies, membership, demoNav, pages, pastSpeakers, portraits, site } from '@/data/site';
import { firstSentence, splitAccent } from '@/lib/home-copy';
import { room } from '@/lib/people';

export const metadata: Metadata = {
  title: 'Demo 3',
  description: site.description,
  robots: { index: false, follow: false },
};

export default function DemoThree() {
  const people = room([council.members, pastSpeakers, fellowship.mentors], portraits);
  return (
    <Crossing
      name={site.name}
      line={splitAccent(site.tagline, pages.home.heroAccent)}
      people={people.map(({ name, org, href }) => ({ name, org, href }))}
      peopleLabel={pages.home.roomNote}
      companies={memberCompanies.map((name) => ({ name, logo: companyLogos[name] }))}
      companiesLabel={pages.home.companiesLabel}
      origin={firstSentence(about.origin)[0]}
      ask={membership.note}
      join={pages.home.joinLabel}
      nav={demoNav}
      email={site.email}
      disclaimer={site.disclaimer}
    />
  );
}
