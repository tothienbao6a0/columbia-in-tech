/** The close: one short line as display type, and the one button. */
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { site } from '@/data/site';
import { splitAccent } from '@/lib/home-copy';
import { cn } from '@/lib/utils';

export default function ClosingCta({ line, accent }: { line: string; accent: string }) {
  const [lead, accentText] = splitAccent(line, accent);
  return (
    <section className="shell flex flex-col items-center py-28 text-center sm:py-44" aria-labelledby="cta-title">
      <h2 id="cta-title" className="display max-w-[16ch] text-[clamp(2.5rem,6vw,5rem)]" data-reveal>
        {lead} {accentText && <span className="accent">{accentText}</span>}
      </h2>
      <div className="mt-10" data-reveal style={{ '--reveal-delay': '80ms' } as CSSProperties}>
        <Link
          href="/membership#join"
          className={cn(
            buttonVariants({ size: 'lg' }),
            'h-12 rounded-full px-7 text-[0.95rem] shadow-[var(--shadow-soft)] transition-[transform,background-color] duration-200 hover:bg-primary/90 active:scale-[0.97]',
          )}
        >
          Join {site.name}
        </Link>
      </div>
    </section>
  );
}
