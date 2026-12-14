import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import Arrow from './Arrow';

/**
 * The site's one call-to-action shape: a pill with an arrow that leans the way
 * it goes. `solid` is the primary action; `quiet` is a filled secondary. External links open in a new tab and say so.
 */
type Props = {
  href: string;
  children: ReactNode;
  variant?: 'solid' | 'quiet';
  arrow?: 'right' | 'down' | 'out';
  className?: string;
};

const nudge = {
  right: 'group-hover:translate-x-0.5',
  down: 'group-hover:translate-y-0.5',
  out: 'group-hover:-translate-y-0.5 group-hover:translate-x-0.5',
};

export default function Cta({ href, children, variant = 'solid', arrow = 'right', className }: Props) {
  const external = arrow === 'out';
  const classes = cn(
    'group inline-flex h-12 w-fit shrink-0 items-center gap-2.5 rounded-full pl-6 pr-5 text-[0.95rem] font-medium tracking-[-0.01em] transition-[background-color,transform,box-shadow] duration-300 ease-[var(--ease-out-soft)] active:scale-[0.97]',
    variant === 'solid'
      ? 'bg-primary text-primary-foreground shadow-[var(--shadow-soft)] hover:bg-primary/88'
      : 'bg-surface text-foreground hover:bg-surface-2',
    className,
  );
  const body = (
    <>
      {children}
      <Arrow dir={arrow} className={cn('transition-transform duration-300 ease-[var(--ease-out-soft)]', nudge[arrow])} />
      {external && <span className="sr-only">(opens in a new tab)</span>}
    </>
  );
  if (external)
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={classes}>
        {body}
      </a>
    );
  // In-page anchors and mailto: keep native behaviour with a plain <a>.
  if (href.startsWith('#') || href.startsWith('mailto:'))
    return (
      <a href={href} className={classes}>
        {body}
      </a>
    );
  return (
    <Link href={href} className={classes}>
      {body}
    </Link>
  );
}
