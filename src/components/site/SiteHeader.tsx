'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Logo from '@/components/Logo';
import MobileNav from '@/components/site/MobileNav';
import { nav, site } from '@/data/site';

export default function SiteHeader() {
  const path = usePathname() || '/';
  const isActive = (href: string) => path.startsWith(href);
  // Over the home hero the painted sky shows through; the frosted fade arrives once the page scrolls.
  const home = path === '/';
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (!home) return;
    const on = () => setScrolled(window.scrollY > window.innerHeight * 0.5);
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
        <Link href="/" className="rounded-xl" aria-label={`${site.name} home`}>
          <Logo />
        </Link>

        <nav aria-label="Primary" className="absolute left-1/2 hidden -translate-x-1/2 md:block">
          <ul className="flex items-center gap-0.5 rounded-full bg-surface/80 p-1 shadow-[var(--shadow-soft)] backdrop-blur-xl backdrop-saturate-150">
            {nav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href) ? 'page' : undefined}
                  className="inline-flex h-9 items-center rounded-full px-4 text-sm text-muted-foreground transition-[color,background-color,box-shadow] duration-200 hover:text-foreground aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-[var(--shadow-soft)]"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-1">
          <Link
            href="/membership#join"
            className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground shadow-[var(--shadow-soft)] transition-transform duration-150 active:scale-[0.97]"
          >
            Join
          </Link>
          <MobileNav items={nav} current={path} />
        </div>
      </div>
    </header>
  );
}
