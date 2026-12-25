'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import Logo from '@/components/Logo';
import { landing, nav, site } from '@/data/site';
import { headerOver } from '@/lib/opening';
import { cn } from '@/lib/utils';

/**
 * The mark, About, Join. Both pages open on a picture, so at the top the
 * header is bare words on it (white where the picture says it is dark); once the page is
 * under it, a soft frosted fade keeps it legible. Without script it cannot tell, and stays on the picture.
 */
export default function SiteHeader() {
  const path = usePathname();
  const [over, setOver] = useState(true);
  const [light, setLight] = useState(path === '/' || path === '/about'); // both pages' pictures are dark behind it from the start
  useEffect(() => {
    // Whatever opens the page says so; pages without a picture are never "over" one.
    const picture = document.querySelector<HTMLElement>('[data-opening]');
    const look = () => {
      const box = picture?.getBoundingClientRect();
      const at = headerOver(picture && box ? { top: box.top, bottom: box.bottom, tone: picture.dataset.tone } : null);
      setOver(at.over);
      setLight(at.light);
    };
    look();
    // A picture that turns dark says so (About's flight).
    const turns = new MutationObserver(look);
    if (picture) turns.observe(picture, { attributeFilter: ['data-tone'] });
    addEventListener('scroll', look, { passive: true });
    addEventListener('resize', look);
    return () => {
      turns.disconnect();
      removeEventListener('scroll', look);
      removeEventListener('resize', look);
    };
  }, [path]);
  return (
    <header className={cn('fixed inset-x-0 top-0 z-50 [html:not(.js)_&]:absolute [&_.accent]:transition-colors [&_.text-heading]:transition-colors', light && 'text-white [&_.accent]:text-white [&_.text-heading]:text-white')}>
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 h-24 bg-background/75 backdrop-blur-xl transition-opacity duration-300 [mask-image:linear-gradient(to_bottom,black_45%,transparent)]',
          over && 'opacity-0',
        )}
      />
      <div className="relative flex h-18 items-center justify-between px-5 pt-1 sm:px-8 lg:px-12">
        <Link href="/" className="inline-flex min-h-11 items-center rounded-xl" aria-label={`${site.name} home`}>
          <Logo />
        </Link>
        <nav aria-label="Primary" className="flex items-center gap-1 text-sm">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} aria-current={path === item.href ? 'page' : undefined} className="inline-flex h-11 items-center px-3.5 text-heading">
              <span className="link-line">{item.label}</span>
            </Link>
          ))}
          <Link href="/#join" className="-mr-3.5 inline-flex h-11 items-center px-3.5 text-heading">
            <span className="link-line">{landing.joinLabel}</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
