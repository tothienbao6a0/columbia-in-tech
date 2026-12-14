'use client';

/**
 * The four stats. The server renders the final numbers; on the client they
 * roll back and count up only when the band starts fully below the fold, so
 * anyone who can already see the real numbers never watches them flip.
 */
import { useEffect, useRef, type CSSProperties } from 'react';
import type { Stat } from '@/data/site';
import { formatStat, shouldCountUp, tickerFrame } from '@/lib/count';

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
        if (el && stat) el.textContent = tickerFrame(stat, t - (i * STAGGER) / DURATION);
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
    <dl ref={rootRef} className="mx-auto grid max-w-xs gap-y-12 sm:max-w-none sm:grid-cols-2 sm:gap-x-6 lg:grid-cols-4">
      {stats.map((stat, i) => (
        <div
          key={stat.label}
          className="flex flex-col items-center text-center [container-type:inline-size]"
          data-reveal
          style={{ '--reveal-delay': `${i * 80}ms` } as CSSProperties}
        >
          <dt className="order-last mt-2 text-sm text-muted-foreground">{stat.label}</dt>
          <dd className="display whitespace-nowrap text-[clamp(1.75rem,18cqi,4.25rem)] tabular-nums">
            <span className="sr-only">{formatStat(stat)}</span>
            <span
              aria-hidden="true"
              ref={(el) => {
                nodes.current[i] = el;
              }}
            >
              {formatStat(stat)}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
