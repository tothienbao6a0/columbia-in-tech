import Link from 'next/link';
import twoCities from '../../../public/art/two-cities.webp';
import Cta from '@/components/Cta';
import { Mark } from '@/components/Logo';
import FooterWorld from '@/components/walk/FooterWorld';
import { landing, nav, site } from '@/data/site';

/**
 * The close of both pages: the call, standing in the sky over the little
 * planet, where the lion goes about its morning (FooterWorld, live over a
 * still of itself); then the sign-off, "Columbia ∈ Tech", the mark standing in for "in".
 */
export default function SiteFooter() {
  return (
    <footer className="shell pb-8 pt-40 sm:pt-56">
      <div data-reveal className="relative z-10 flex flex-col items-center gap-8 text-center sm:gap-10">
        <p className="display t-close">
          {landing.closing.line} <span className="accent">{landing.closing.accent}</span>
        </p>
        <Cta href="/#join">{`${landing.joinLabel} ${site.name}`}</Cta>
      </div>

      {/* Full bleed, the sky fading up into the paper and the lawn fading down into the sign-off. */}
      <div className="relative left-1/2 mt-4 w-screen -translate-x-1/2 sm:-mt-[7vw]" data-reveal>
        <FooterWorld still={twoCities} className="[mask-image:linear-gradient(to_bottom,transparent_0%,black_38%,black_82%,transparent_100%)]" />
      </div>

      <div className="-mt-4 [container-type:inline-size] sm:-mt-10" data-reveal>
        <p
          aria-hidden="true"
          className="display flex items-baseline justify-between whitespace-nowrap text-[15.2cqi] leading-[0.8] tracking-[-0.055em]"
        >
          <span>Columbia</span>
          <Mark className="translate-y-[0.0122em]" />
          <span>Tech</span>
        </p>
      </div>

      <div className="label mt-8 flex flex-col gap-6 sm:mt-10 md:flex-row md:items-end md:justify-between md:gap-10">
        <p className="max-w-[34rem]">{site.disclaimer}</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-1">
          {[{ label: 'Home', href: '/' }, ...nav].map((l) => (
            <Link key={l.href} href={l.href} className="link-line text-heading">
              {l.label}
            </Link>
          ))}
          <a href={`mailto:${site.email}`} className="link-line text-heading">
            {site.email}
          </a>
        </nav>
      </div>
    </footer>
  );
}
