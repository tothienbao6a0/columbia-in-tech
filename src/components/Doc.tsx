import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Person } from '@/data/site';
import { personLine, unbroken } from '@/lib/people';
import { cn } from '@/lib/utils';
import Arrow from './Arrow';

/*
 * The site's one layout. Every page below the home hero is a document: a
 * narrow column of small labels on the left, the text on the right, and a
 * lot of space between. One vertical axis for every page, so the site reads
 * as one voice. No cards, no grids of tiles.
 */

const GRID = 'grid gap-y-5 md:grid-cols-12 md:gap-x-8';
const LABEL = 'label md:col-span-3';
const BODY = 'min-w-0 md:col-span-9 lg:col-span-8';

/** The page: rows held apart by space. */
export function Doc({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('shell flex flex-col gap-24 pb-8 sm:gap-36', className)}>{children}</div>;
}

/** The page's opening: its name as the label, the headline (rising word by word: pass <Accented> or <Words>), one line under it. */
export function Title({ label, title, lede }: { label: string; title: ReactNode; lede?: ReactNode }) {
  return (
    <header className={cn(GRID, 'row pt-36 sm:pt-48 lg:pt-56')}>
      <p className={cn(LABEL, 'row-label relative animate-rise md:pt-[0.9em]')}>{label}</p>
      <div className={BODY}>
        <h1 id="page-title" className="display t-1 title-words max-w-[14ch]">
          {title}
        </h1>
        {lede && <div className="mt-8 animate-rise [animation-delay:140ms] sm:mt-10">{lede}</div>}
      </div>
    </header>
  );
}

/** One idea: a small label and the text. Without a label the text keeps its column. */
export function Row({ label, id, children }: { label?: string; id?: string; children: ReactNode }) {
  const headingId = id && label ? `${id}-label` : undefined;
  return (
    <section id={id} aria-labelledby={headingId} className={cn(GRID, 'row scroll-mt-28')} data-reveal>
      {label ? (
        <h2 id={headingId} className={cn(LABEL, 'row-label md:sticky md:top-28 md:self-start md:pt-[0.5em]')}>
          {label}
        </h2>
      ) : (
        <div className="hidden md:col-span-3 md:block" />
      )}
      <div className={BODY}>{children}</div>
    </section>
  );
}

/**
 * Text that lights up as it is read: each word brightens as it rises past
 * the lower third of the screen, so a paragraph fills in line by line. CSS
 * scroll timelines only; without them (or with reduced motion) it is plain text.
 */
export function Lit({ children }: { children: string }) {
  return (
    <>
      {children.split(/(\s+)/).map((part, i) =>
        /^\s+$/.test(part) || !part ? (
          part
        ) : (
          <span key={i} className="lit">
            {part}
          </span>
        ),
      )}
    </>
  );
}

/*
 * Copy is one size. Say is copy in the heading ink (what matters); Note is
 * the same copy, muted (what supports it). Colour is the only difference.
 */
export function Say({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('copy text-heading', className)}>{children}</p>;
}

export function Note({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('copy text-muted-foreground', className)}>{children}</p>;
}

/** A plain text link with an arrow that leans the way it goes. Site paths use client navigation. */
export function More({ href, children, external }: { href: string; children: ReactNode; external?: boolean }) {
  const className = 'copy group inline-flex items-center gap-2 text-heading';
  const body = (
    <>
      <span className="link-line">{children}</span>
      <Arrow
        dir={external ? 'out' : href.startsWith('#') ? 'down' : 'right'}
        className="transition-transform duration-300 ease-[var(--ease-out-soft)] group-hover:translate-x-0.5"
      />
      {external && <span className="sr-only">(opens in a new tab)</span>}
    </>
  );
  if (external)
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
        {body}
      </a>
    );
  if (href.startsWith('/'))
    return (
      <Link href={href} className={className}>
        {body}
      </Link>
    );
  return (
    <a href={href} className={className}>
      {body}
    </a>
  );
}

/** Short items: a name in ink and its line muted under it, two columns from tablet up. */
export function Items({ items, className }: { items: { title: ReactNode; body?: ReactNode; key: string }[]; className?: string }) {
  return (
    <dl className={cn('grid gap-x-10 gap-y-9 sm:grid-cols-2', className)}>
      {items.map((item) => (
        <div key={item.key}>
          <dt className="copy text-heading">{item.title}</dt>
          {item.body && <dd className="copy text-muted-foreground">{item.body}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** People as a quiet list, two lines each: the name (and class, muted), then what they do and where. */
export function People({ people, showClass = true, className }: { people: Person[]; showClass?: boolean; className?: string }) {
  return (
    <ul className={cn('grid gap-x-10 gap-y-6 sm:grid-cols-2', className)}>
      {people.map((p) => {
        const line = personLine(p);
        const cls = showClass && p.cls ? unbroken(p.cls) : '';
        return (
          <li key={p.name} className="copy">
            <span className="block">
              {p.href ? (
                <a
                  href={p.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-center gap-1.5 text-heading"
                >
                  <span className="link-line">{p.name}</span>
                  <Arrow
                    dir="out"
                    className="size-3 text-muted-foreground transition-[color,transform] duration-300 group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-heading"
                  />
                  <span className="sr-only">(LinkedIn, opens in a new tab)</span>
                </a>
              ) : (
                <span className="text-heading">{p.name}</span>
              )}
              {cls && <span className="text-muted-foreground">{` ${cls}`}</span>}
            </span>
            {line && <span className="block text-muted-foreground">{line}</span>}
          </li>
        );
      })}
    </ul>
  );
}
