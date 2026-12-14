import Link from 'next/link';
import Logo from '@/components/Logo';
import { site } from '@/data/site';

const groups = [
  {
    label: 'Community',
    links: [
      { label: 'Membership', href: '/membership' },
      { label: 'Join', href: '/membership#join' },
      { label: 'About', href: '/about' },
    ],
  },
  {
    label: 'Initiatives',
    links: [
      { label: 'Hsing Fellowship', href: '/initiatives#fellowship' },
      { label: 'CIT Grants', href: '/initiatives#grants' },
      { label: 'Events', href: '/initiatives#events' },
    ],
  },
];

export default function SiteFooter() {
  return (
    <footer className="shell pb-6 pt-24 sm:pt-32">
      <div className="surface px-6 py-12 sm:px-12 sm:py-16">
        <div className="grid gap-12 md:grid-cols-[1.2fr_1fr]">
          <div className="flex flex-col gap-5">
            <Logo />
            <p className="display max-w-md text-3xl sm:text-4xl">
              Where Columbia builds <span className="accent">what&apos;s next.</span>
            </p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-8 text-sm sm:grid-cols-3">
            {groups.map((g) => (
              <div key={g.label} className="flex flex-col gap-3">
                <p className="label">{g.label}</p>
                {g.links.map((l) => (
                  <Link key={l.href} href={l.href} className="w-fit hover:text-columbia-deep">
                    {l.label}
                  </Link>
                ))}
              </div>
            ))}
            <div className="flex flex-col gap-3">
              <p className="label">Contact</p>
              <a href={`mailto:${site.email}`} className="w-fit break-all hover:text-columbia-deep">
                {site.email}
              </a>
              <a href="/llms.txt" className="w-fit text-xs hover:text-columbia-deep">
                llms.txt
              </a>
            </div>
          </nav>
        </div>
      </div>
      <div className="flex flex-col gap-2 px-2 pt-6 text-xs text-muted-foreground sm:flex-row sm:justify-between">
        <p className="max-w-xl">{site.disclaimer}</p>
        <p>
          © {new Date().getFullYear()} · Est. {site.founded}
        </p>
      </div>
    </footer>
  );
}
