import type { Metadata } from 'next';
import Tower from '@/components/demo2/Tower';
import { about, companyLogos, council, fellowship, memberCompanies, membership, demoNav, pages, pastSpeakers, portraits, site } from '@/data/site';
import { firstSentence, splitAccent } from '@/lib/home-copy';
import { room } from '@/lib/people';

export const metadata: Metadata = {
  title: 'Demo 2',
  description: site.description,
  robots: { index: false, follow: false },
};

export default function DemoTwo() {
  return (
    <Tower
      name={site.name}
      line={splitAccent(site.tagline, pages.home.heroAccent).filter(Boolean)}
      people={room([council.members, pastSpeakers, fellowship.mentors], portraits).map(({ name, org, href }) => ({ name, org, href }))}
      peopleLabel={pages.home.roomNote}
      companies={memberCompanies.map((name) => ({ name, logo: companyLogos[name] }))}
      companiesLabel={pages.home.companiesLabel}
      origin={firstSentence(about.origin)[0]}
      ask={firstSentence(membership.note).filter(Boolean)}
      join={pages.home.joinLabel}
      nav={demoNav}
      email={site.email}
      disclaimer={site.disclaimer}
    />
  );
}
