import { cn } from '@/lib/utils';

/*
 * The mark is ∈, "is an element of": Columbia in Tech, said in one glyph.
 * Its curve is the C of Columbia; the bar through it, in Columbia blue, is
 * the "in". Drawn on a 24 grid with round caps to match Allo's terminals.
 */
export const MARK_CURVE = 'M18.25 5.75H12a6.25 6.25 0 0 0 0 12.5h6.25';
export const MARK_BAR = 'M5.75 12h12.5';

/** `weight` is the stroke on the 16-unit box: match it to the type beside the mark. */
export function Mark({ className, weight = 1.9 }: { className?: string; weight?: number }) {
  return (
    <svg viewBox="4 4 16 16" className={cn('size-[1.15em] shrink-0', className)} fill="none" aria-hidden="true">
      <path d={MARK_CURVE} stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" />
      <path
        d={MARK_BAR}
        className="mark-bar"
        style={{ stroke: 'var(--columbia-bright)' }}
        strokeWidth={weight}
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Mark and wordmark. "in" takes the accent, as it does in the mark. */
export default function Logo({ showText = true, className }: { showText?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-heading', className)}>
      <Mark className="size-[1.35rem]" />
      {showText && (
        <span className="text-[0.975rem] leading-none tracking-[-0.025em]">
          Columbia <span className="accent">in</span> Tech
        </span>
      )}
    </span>
  );
}
