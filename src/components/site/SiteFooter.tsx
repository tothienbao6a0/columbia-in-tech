import Link from 'next/link';
import Accented from '@/components/Accented';
import Logo from '@/components/Logo';
import { nav, pages, site } from '@/data/site';

/** The close of every page, on the same axis as the page: mark, one line, the links, the fine print. */
export default function SiteFooter() {
  const links = [...nav, { label: 'Join', href: '/membership#join' }];
  return (
    <footer className="shell pb-10 pt-40 sm:pt-56">
      <div className="grid gap-y-10 md:grid-cols-12 md:gap-x-8">
        <div className="md:col-span-3">
          <Link href="/" className="inline-flex rounded-xl" aria-label={`${site.name} home`}>
            <Logo />
          </Link>
        </div>
        <div className="md:col-span-9 lg:col-span-7">
          <p className="display t-2 max-w-[14ch]">
            <Accented text={pages.footer.line} accent={pages.footer.accent} />
          </p>
          <nav aria-label="Footer" className="mt-12 flex flex-wrap gap-x-7 gap-y-3 sm:mt-16">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="link-line font-medium text-heading">
                {l.label}
              </Link>
            ))}
            <a href={`mailto:${site.email}`} className="link-line text-muted-foreground hover:text-heading">
              {site.email}
            </a>
          </nav>
          <div className="mt-20 flex flex-col gap-2 text-[0.8125rem] leading-relaxed text-muted-foreground sm:mt-28">
            <p className="max-w-[34rem]">{site.disclaimer}</p>
            <p>
              © {new Date().getFullYear()} · Est. {site.founded} ·{' '}
              <a href="/llms.txt" className="link-line hover:text-heading">
                llms.txt
              </a>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
