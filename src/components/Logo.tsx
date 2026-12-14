import { cn } from '@/lib/utils';

/**
 * Provisional mark: a rounded navy tile holding three column shafts, beside the
 * wordmark. The logo redo is an open item; swap this one component when it lands.
 */
export default function Logo({ showText = true, className }: { showText?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <span
        className="grid size-8 place-items-center rounded-[0.65rem] bg-columbia-ink text-columbia shadow-[var(--shadow-soft)]"
        aria-hidden="true"
      >
        <svg viewBox="0 0 16 16" className="size-4" fill="currentColor">
          <rect x="2" y="2" width="12" height="1.6" rx="0.8" />
          <rect x="3.2" y="4.6" width="2" height="8" rx="1" />
          <rect x="7" y="4.6" width="2" height="8" rx="1" />
          <rect x="10.8" y="4.6" width="2" height="8" rx="1" />
          <rect x="2" y="13" width="12" height="1.4" rx="0.7" />
        </svg>
      </span>
      {showText && (
        <span className="text-[0.95rem] font-medium leading-none tracking-[-0.02em]">
          Columbia <span className="accent">in</span> Tech
        </span>
      )}
    </span>
  );
}
