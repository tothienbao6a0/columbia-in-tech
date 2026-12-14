/** CIT Grants: the pledge as one huge figure, one line, areas as pills, the button. */
import type { CSSProperties } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { grants, site } from '@/data/site';
import { mailto, splitPledge } from '@/lib/initiatives';
import { cn } from '@/lib/utils';

const { figure, rest } = splitPledge(grants.pledge);
const delay = (ms: number) => ({ '--reveal-delay': `${ms}ms` }) as CSSProperties;

export default function Grants() {
  return (
    <section id="grants" className="shell scroll-mt-24 py-28 sm:py-40" aria-labelledby="grants-title">
      <div className="flex flex-col items-center text-center" data-reveal>
        <h2 id="grants-title" className="flex flex-col items-center">
          <span className="sr-only">CIT Grants:</span>
          <span className="display text-[3.75rem] tabular-nums min-[400px]:text-[4.5rem] sm:text-[9rem] lg:text-[11rem]">
            {figure}
          </span>
        </h2>
        <p className="mt-4 text-lg text-muted-foreground sm:text-2xl">
          In CIT Grants {rest}, for student- and alumni-led projects.
        </p>
      </div>

      <ul className="mx-auto mt-14 flex max-w-3xl flex-wrap justify-center gap-2.5 sm:mt-16" data-reveal style={delay(80)}>
        {grants.areas.map((area) => (
          <li
            key={area}
            className="inline-flex h-10 items-center rounded-full bg-surface px-4 text-sm sm:h-11 sm:px-5 sm:text-[0.95rem]"
          >
            {area}
          </li>
        ))}
      </ul>

      <div className="mt-12 flex justify-center" data-reveal style={delay(120)}>
        <a
          href={mailto(site.email, 'CIT Grant proposal')}
          className={cn(buttonVariants(), 'h-12 w-fit rounded-full px-6 text-[0.95rem] active:scale-[0.98]')}
        >
          Send a proposal
        </a>
      </div>
    </section>
  );
}
