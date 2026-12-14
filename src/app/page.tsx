import type { Metadata } from 'next';
import Banner from '@/components/home/Banner';
import ClosingCta from '@/components/home/ClosingCta';
import TypeHero from '@/components/home/TypeHero';
import Ways, { type Way } from '@/components/home/Ways';
import { membership, site } from '@/data/site';

const title = `${site.name} — ${site.tagline}`;

export const metadata: Metadata = {
  title: { absolute: title },
  // Page-level openGraph replaces the layout's, so carry its fields too.
  openGraph: { type: 'website', siteName: site.name, title, description: site.description, url: '/' },
};

/**
 * Landing-page microcopy not yet in src/data/site.ts. Few words on purpose:
 * the home page is a tagline, four numbers, three doors and one button.
 */
const home = {
  heroAccent: "what's next.",
  // Pairs with `stats` in site.ts by position: 2–4 words each.
  statLabels: ['On the letter', 'At one reunion', 'Hsing Fellows', 'Pledged to grants'],
  waysTitle: 'Three ways in',
  ctaAccent: "you're in.",
};

const ways: Way[] = [
  { title: 'Membership', href: '/membership', glyph: 'reunions', tone: 'columbia' },
  { title: 'Initiatives', href: '/initiatives', glyph: 'fellowship', tone: 'royal' },
  { title: 'About', href: '/about', glyph: 'council', tone: 'navy' },
];

export default function HomePage() {
  return (
    <>
      <TypeHero sentence={site.tagline} accent={home.heroAccent} joinHref="/membership#join" joinLabel={`Join ${site.name}`} />
      <Banner statLabels={home.statLabels} />
      <Ways title={home.waysTitle} ways={ways} />
      <ClosingCta line={membership.note} accent={home.ctaAccent} />
    </>
  );
}
