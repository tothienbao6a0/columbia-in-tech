import Link from 'next/link';
import Accented from '@/components/Accented';
import { Mark } from '@/components/Logo';
import { nav, pages, site } from '@/data/site';

/**
 * The close of every page. One line and the links on the page's own axis,
 * then the sign-off across the full width: "Columbia ∈ Tech", the name with
 * the mark standing in for "in", which is what the mark means.
 */
export default function SiteFooter() {
  const links = [...nav, { label: 'Join', href: '/membership#join' }];
  return (
    <footer className="shell pb-8 pt-40 sm:pt-56">
      <div className="grid gap-y-10 md:grid-cols-12 md:gap-x-8">
        <div className="md:col-[4/span_9] lg:col-[4/span_7]">
          <p className="display t-2 max-w-[14ch]">
            <Accented text={pages.footer.line} accent={pages.footer.accent} />
          </p>
          <nav aria-label="Footer" className="mt-12 flex flex-wrap gap-x-7 gap-y-3 sm:mt-16">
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

      <div className="mt-28 [container-type:inline-size] sm:mt-40" data-reveal>
        <p
          aria-hidden="true"
          className="display flex items-center justify-between whitespace-nowrap text-[15.2cqi] leading-[0.8] tracking-[-0.055em]"
        >
          <span>Columbia</span>
          <Mark weight={1.35} className="size-[0.72em] translate-y-[0.02em]" />
          <span>Tech</span>
        </p>
      </div>

      <div className="mt-8 flex flex-col gap-2 text-[0.8125rem] leading-relaxed text-muted-foreground sm:mt-10 sm:flex-row sm:justify-between sm:gap-10">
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
