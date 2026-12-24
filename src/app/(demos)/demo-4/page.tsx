import type { Metadata } from 'next';
import Link from 'next/link';
import People from '@/components/demo4/People';
import styles from '@/components/demo4/People.module.css';
import Rest from '@/components/demo4/Rest';
import Logo from '@/components/Logo';
import { about, companyLogos, council, fellowship, memberCompanies, membership, demoNav, pages, pastSpeakers, portraits, site } from '@/data/site';
import { firstSentence, splitAccent } from '@/lib/home-copy';
import { room } from '@/lib/people';

export const metadata: Metadata = {
  title: 'Demo 4',
  description: site.description,
  robots: { index: false, follow: false },
};

export default function DemoFour() {
  const people = room([council.members, pastSpeakers, fellowship.mentors], portraits);
  const join = { label: pages.home.joinLabel, href: '/#join' };
  return (
    <>
      <People
        people={people}
        label={pages.home.roomNote}
        line={splitAccent(site.tagline, pages.home.heroAccent).filter(Boolean)}
        join={join}
      >
        <header className={styles.bar}>
          <Link href="/" aria-label="Columbia in Tech home"><Logo /></Link>
          <nav aria-label="Main">
            {demoNav.map((l) => <Link key={l.href} href={l.href} className={styles.far}>{l.label}</Link>)}
            <Link href={join.href}>{join.label}</Link>
          </nav>
        </header>
      </People>
      <Rest
        companies={{ label: pages.home.companiesLabel, list: memberCompanies.map((name) => ({ name, logo: companyLogos[name] })) }}
        origin={firstSentence(about.origin).filter(Boolean)}
        ask={firstSentence(membership.note).filter(Boolean)}
        photos={people.map((p) => p.photo)}
        join={join}
        nav={demoNav}
        email={site.email}
        disclaimer={site.disclaimer}
      />
    </>
  );
}
