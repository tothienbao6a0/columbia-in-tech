'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Logo from '@/components/Logo';
import MobileNav from '@/components/demo1/MobileNav';
import { demoNav, site } from '@/data/site';

export default function SiteHeader() {
  const path = usePathname() || '/';
  const isActive = (href: string) => path.startsWith(href);
  // At the top of the home page the hero is bare paper; the frosted fade arrives as soon as the page
  // moves, so the planet never slides under bare nav links (the nav has no pill of its own).
  const home = path === '/demo-1';
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (!home) return;
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [home]);
  const wash = !home || scrolled;

  return (
    <header className="fixed inset-x-0 top-0 z-50">
      {/* Soft frosted fade so the header stays legible over any section. */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-24 bg-background/75 backdrop-blur-xl transition-opacity duration-300 [mask-image:linear-gradient(to_bottom,black_45%,transparent)] ${wash ? 'opacity-100' : 'opacity-0'}`}
      />
      <div className="shell relative flex h-18 items-center justify-between gap-4 pt-1">
        <Link href="/demo-1" className="rounded-xl" aria-label={`${site.name} home`}>
          <Logo />
        </Link>

        <nav aria-label="Primary" className="absolute left-1/2 hidden -translate-x-1/2 md:block">
          <ul className="flex items-center gap-1">
            {demoNav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href) ? 'page' : undefined}
                  className="inline-flex h-9 items-center rounded-full px-3.5 text-sm text-muted-foreground transition-[color,background-color] duration-200 hover:text-heading aria-[current=page]:bg-surface/70 aria-[current=page]:text-heading"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-1">
          <Link
            href="/demo-1/membership#join"
            className="inline-flex h-9 items-center rounded-full bg-surface/80 px-4 text-sm text-heading backdrop-blur-xl transition-[background-color,transform] duration-200 hover:bg-surface-2 active:scale-[0.97]"
          >
            Join
          </Link>
          <MobileNav items={demoNav} current={path} />
        </div>
      </div>
    </header>
  );
}
