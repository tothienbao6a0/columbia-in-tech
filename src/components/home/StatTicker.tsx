'use client';

/**
 * The four stats. The server renders the final numbers; on the client they
 * roll back and count up only when the band starts fully below the fold, so
 * anyone who can already see the real numbers never watches them flip.
 */
import { useEffect, useRef } from 'react';
import type { Stat } from '@/data/site';
import { formatStat, shouldCountUp, statBody, tickerBody } from '@/lib/count';

const DURATION = 1800;
const STAGGER = 120;

export default function StatTicker({ stats }: { stats: Stat[] }) {
  const rootRef = useRef<HTMLDListElement>(null);
  const nodes = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const root = rootRef.current;
    if (
      !root ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !('IntersectionObserver' in window) ||
      !shouldCountUp(root.getBoundingClientRect().top, window.innerHeight)
    )
      return;

    // Writes text directly: one React render per frame would be wasted work.
    const set = (t: number) =>
      nodes.current.forEach((el, i) => {
        const stat = stats[i];
        if (el && stat) el.textContent = tickerBody(stat, t - (i * STAGGER) / DURATION);
      });
    set(0);

    let frame = 0;
    const run = () => {
      const start = performance.now();
      const total = DURATION + STAGGER * (stats.length - 1);
      const step = (now: number) => {
        const elapsed = now - start;
        set(elapsed / DURATION);
        if (elapsed < total) frame = requestAnimationFrame(step);
        else set(Infinity);
      };
      frame = requestAnimationFrame(step);
    };

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          run();
        }
      },
      { threshold: 0.4 },
    );
    io.observe(root);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
      set(Infinity);
    };
  }, [stats]);

  return (
    <dl ref={rootRef} className="grid grid-cols-2 gap-x-8 gap-y-12 sm:gap-y-16">
      {stats.map((stat, i) => (
        <div key={stat.label} className="flex flex-col">
          <dt className="order-last mt-3 text-[0.95rem] text-muted-foreground">{stat.label}</dt>
          <dd className="display t-2 whitespace-nowrap tabular-nums">
            <span className="sr-only">{formatStat(stat)}</span>
            <span aria-hidden="true">
              {stat.prefix && <span className="affix">{stat.prefix}</span>}
              <span
                ref={(el) => {
                  nodes.current[i] = el;
                }}
              >
                {statBody(stat)}
              </span>
              {stat.suffix && <span className="affix">{stat.suffix}</span>}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
