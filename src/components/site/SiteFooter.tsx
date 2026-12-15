import Link from 'next/link';
import morningside from '../../../public/art/morningside.webp';
import { Mark } from '@/components/Logo';
import FooterWorld from '@/components/walk/FooterWorld';
import { nav, site } from '@/data/site';

/**
 * The close of every page. The links on the page's own axis; then the world
 * from the home hero, large: Low Library on the crest of the little planet,
 * live (FooterWorld: the hero's own world from a held camera pose, its
 * people and its lion going about their morning, over a still of the same
 * view), its sky dissolving into the paper; then the sign-off across the
 * full width: "Columbia ∈ Tech", the mark standing in for "in".
 */
export default function SiteFooter() {
  const links = [...nav, { label: 'Join', href: '/membership#join' }];
  return (
    <footer className="shell pb-8 pt-40 sm:pt-56">
      <div className="grid gap-y-10 md:grid-cols-12 md:gap-x-8">
        <div className="md:col-[4/span_9] lg:col-[4/span_8]">
          <nav aria-label="Footer" className="copy flex flex-wrap gap-x-7 gap-y-2">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="link-line text-heading">
                {l.label}
              </Link>
            ))}
            <a href={`mailto:${site.email}`} className="link-line text-muted-foreground hover:text-heading">
              {site.email}
            </a>
          </nav>
        </div>
      </div>

      {/* Full bleed, the sky fading up into the paper and the lawn fading down into the sign-off. */}
      <div className="relative left-1/2 mt-20 w-screen -translate-x-1/2 sm:mt-28" data-reveal>
        <FooterWorld still={morningside} className="[mask-image:linear-gradient(to_bottom,transparent_0%,black_38%,black_82%,transparent_100%)]" />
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

      <div className="label mt-8 flex flex-col gap-2 sm:mt-10 sm:flex-row sm:justify-between sm:gap-10">
        <p className="max-w-[34rem]">{site.disclaimer}</p>
        <p className="shrink-0">
          © {new Date().getFullYear()} · Est. {site.founded} ·{' '}
          <a href="/llms.txt" className="link-line hover:text-heading">
            llms.txt
          </a>
        </p>
      </div>
    </footer>
  );
}
