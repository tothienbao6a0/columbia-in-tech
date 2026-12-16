'use client';

import { useEffect, useRef, useState } from 'react';
import Cta from '@/components/Cta';
import { CONVERGE_EVENT } from '@/components/walk/Walk';
import { dockMode, heroLift, joinReached, type DockMode } from '@/lib/dock';
import { cn } from '@/lib/utils';

/**
 * The home page's one Join button (rules in src/lib/dock.ts). It rises just
 * under the planet when the hero's line lands; as the page starts to scroll it
 * glides down to the foot of the screen, a frosted pill fills in around it and
 * the promise opens out beside it. It steps aside at the closing Join row and
 * while you walk the world. Visibility lives in global.css ([data-dock]), so
 * without JS the button simply shows.
 */
export default function JoinDock({ note, label, href }: { note: string; label: string; href: string }) {
  const [landed, setLanded] = useState(false);
  const [mode, setMode] = useState<DockMode>('hero');
  const [done, setDone] = useState(false);
  const [lift, setLift] = useState(0);
  const pill = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // The hero marks itself once its line has landed; until then, wait for it.
    const hero = document.querySelector('[data-intro]');
    const land = () => setLanded(true);
    if (!hero || hero.hasAttribute('data-converged')) land();
    else window.addEventListener(CONVERGE_EVENT, land, { once: true });

    const on = () => setMode(dockMode(window.scrollY, window.innerHeight));
    on();
    window.addEventListener('scroll', on, { passive: true });

    // Where the planet ends (as at the top of the page) and where the dock sits.
    const measure = () => {
      const orb = document.querySelector('[data-orb]');
      const el = pill.current;
      if (!orb || !el?.offsetParent) return setLift(0);
      // Layout only (it is fixed to the bottom), so its own rise-in offset does not count.
      const dockTop = window.innerHeight - (el.offsetParent as HTMLElement).offsetHeight + el.offsetTop;
      setLift(heroLift(orb.getBoundingClientRect().bottom + window.scrollY, dockTop));
    };
    measure();
    document.fonts?.ready.then(measure);
    window.addEventListener('resize', measure);

    const end = document.getElementById('join');
    const io =
      end &&
      new IntersectionObserver(
        (es) => {
          const e = es[es.length - 1];
          setDone(joinReached({ isIntersecting: e.isIntersecting, top: e.boundingClientRect.top }));
        },
        { rootMargin: '0px 0px -10% 0px' },
      );
    if (end && io) io.observe(end);
    return () => {
      window.removeEventListener(CONVERGE_EVENT, land);
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', measure);
      io?.disconnect();
    };
  }, []);

  const docked = mode === 'dock';
  return (
    <div
      data-dock
      data-pending={landed ? undefined : ''}
      data-done={done ? '' : undefined}
      inert={!landed || done}
      className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    >
      <div
        ref={pill}
        style={{ translate: docked ? undefined : `0 ${-lift}px` }}
        className={cn(
          'flex items-center rounded-full p-1.5 transition-[translate,background-color,box-shadow,backdrop-filter] duration-700 ease-[var(--ease-out-soft)] motion-reduce:transition-none',
          docked ? 'bg-surface/80 shadow-[var(--shadow-soft)] backdrop-blur-xl backdrop-saturate-150' : 'bg-transparent',
        )}
      >
        {/* The promise opens out beside the button (0fr → 1fr), so the pill grows instead of popping. */}
        <div
          aria-hidden={!docked}
          className={cn(
            'hidden transition-[grid-template-columns,opacity] duration-500 ease-[var(--ease-out-soft)] sm:grid',
            docked ? 'grid-cols-[1fr] opacity-100' : 'grid-cols-[0fr] opacity-0',
          )}
        >
          <p className="label min-w-0 overflow-hidden whitespace-nowrap text-heading">
            <span className="block pl-4.5 pr-5">{note}</span>
          </p>
        </div>
        <Cta href={href}>{label}</Cta>
      </div>
    </div>
  );
}
