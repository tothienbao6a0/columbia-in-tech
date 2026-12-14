'use client';

/**
 * Member companies as a slow, edge-faded marquee. Hover and focus pause it in
 * CSS; the button pauses it for good. Reduced motion gets a static, centered
 * wrap and no button; without JS the button is hidden.
 */
import { useState, type CSSProperties } from 'react';
import styles from './CompanyMarquee.module.css';

const ITEM =
  'whitespace-nowrap px-[clamp(1.1rem,2.4vw,2.25rem)] text-[clamp(1.35rem,2.6vw,2rem)] font-medium tracking-[-0.035em] text-foreground/70';

export default function CompanyMarquee({ companies, duration }: { companies: string[]; duration: number }) {
  const [paused, setPaused] = useState(false);
  return (
    <div className="mt-16 sm:mt-24" data-reveal>
      <div
        className={`${styles.marquee} -mx-6 overflow-hidden sm:-mx-14`}
        data-paused={paused || undefined}
        style={{ '--duration': `${duration}s` } as CSSProperties}
      >
        <div className={`${styles.track} flex w-max`}>
          <ul className={`${styles.group} flex shrink-0`} aria-label="Where members lead">
            {companies.map((name) => (
              <li key={name} className={ITEM}>
                {name}
              </li>
            ))}
          </ul>
          <ul className={`${styles.group} flex shrink-0`} aria-hidden="true">
            {companies.map((name) => (
              <li key={name} className={ITEM}>
                {name}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mt-4 flex justify-center">
        <button
          type="button"
          className={`${styles.toggle} -my-3 inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground`}
          aria-label={paused ? 'Play the company list' : 'Pause the company list'}
          onClick={() => setPaused((p) => !p)}
        >
          <svg viewBox="0 0 16 16" className="size-3.5" fill="currentColor" aria-hidden="true">
            {paused ? (
              <path d="M5 3.6v8.8c0 .6.65.95 1.15.62l6.6-4.4a.75.75 0 0 0 0-1.24l-6.6-4.4A.75.75 0 0 0 5 3.6Z" />
            ) : (
              <g>
                <rect x="4" y="3" width="2.6" height="10" rx="1" />
                <rect x="9.4" y="3" width="2.6" height="10" rx="1" />
              </g>
            )}
          </svg>
        </button>
      </div>
    </div>
  );
}
