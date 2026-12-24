import type { Metadata } from 'next';
import { preload } from 'react-dom';
import Plaza from '@/components/demo5/Plaza';
import { about, companyLogos, council, fellowship, memberCompanies, membership, demoNav, pages, pastSpeakers, portraits, site } from '@/data/site';
import { firstSentence, splitAccent } from '@/lib/home-copy';
import { room } from '@/lib/people';

export const metadata: Metadata = {
  title: 'Demo 5',
  description: site.description,
  robots: { index: false, follow: false },
};

export default function DemoFive() {
  // The people themselves: asked for with the page, so they are there when the words are.
  preload('/demo-5/figures/figures.bin', { as: 'fetch', crossOrigin: 'anonymous' });
  const people = room([council.members, pastSpeakers, fellowship.mentors], portraits);
  return (
    <Plaza
      name={site.name}
      line={splitAccent(site.tagline, pages.home.heroAccent).filter(Boolean)}
      people={people.map(({ name, org, href }) => ({ name, org, href }))}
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
