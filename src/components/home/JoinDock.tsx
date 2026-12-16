'use client';

import { useEffect, useState } from 'react';
import Cta from '@/components/Cta';
import { cn } from '@/lib/utils';

/**
 * The way in, always in reach: once the hero's own Join button has scrolled
 * away, a frosted pill rises at the foot of the screen with the one promise
 * and the button. It steps aside again when the page's closing Join row
 * (`#join`) reaches the screen, and stays away below it, so the action is
 * never shown twice at once.
 */
export default function JoinDock({ note, label, href }: { note: string; label: string; href: string }) {
  const [past, setPast] = useState(false);
  const [atEnd, setAtEnd] = useState(false);

  useEffect(() => {
    const on = () => setPast(window.scrollY > window.innerHeight * 0.85);
    on();
    window.addEventListener('scroll', on, { passive: true });
    const end = document.getElementById('join');
    // On screen or already above it (the footer below): either way the dock is done.
    const io =
      end &&
      new IntersectionObserver(
        (es) => {
          const e = es[es.length - 1];
          setAtEnd(e.isIntersecting || e.boundingClientRect.top < 0);
        },
        { rootMargin: '0px 0px -10% 0px' },
      );
    if (end && io) io.observe(end);
    return () => {
      window.removeEventListener('scroll', on);
      io?.disconnect();
    };
  }, []);

  const shown = past && !atEnd;
  return (
    <div
      inert={!shown}
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))] transition-[opacity,transform,filter] duration-500 ease-[var(--ease-out-soft)] motion-reduce:transition-opacity',
        shown ? 'opacity-100' : 'pointer-events-none translate-y-4 opacity-0 blur-[4px] motion-reduce:translate-y-0 motion-reduce:blur-none',
      )}
    >
      <div className="flex items-center gap-5 rounded-full bg-surface/80 p-1.5 sm:pl-6 shadow-[var(--shadow-float)] backdrop-blur-xl backdrop-saturate-150">
        <p className="label hidden text-heading sm:block">{note}</p>
        <Cta href={href}>{label}</Cta>
      </div>
    </div>
  );
}
