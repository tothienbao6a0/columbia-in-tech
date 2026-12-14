import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Centered section opener: optional small label, a display title (wrap the
 * accent phrase in <span className="accent">), optional lede. No rules.
 */
export default function SectionIntro({
  label,
  id,
  align = 'center',
  className,
  lede,
  children,
}: {
  label?: string;
  id?: string;
  align?: 'center' | 'left';
  className?: string;
  lede?: ReactNode;
  children: ReactNode;
}) {
  const centered = align === 'center';
  return (
    <header
      className={cn('mb-14 flex flex-col gap-5 sm:mb-20', centered ? 'items-center text-center' : 'items-start', className)}
      data-reveal
    >
      {label && <p className="label">{label}</p>}
      <h2 id={id} className={cn('display text-4xl sm:text-6xl', centered && 'max-w-3xl')}>
        {children}
      </h2>
      {lede && (
        <p className={cn('max-w-xl text-lg leading-relaxed text-muted-foreground', centered && 'mx-auto')}>{lede}</p>
      )}
    </header>
  );
}
