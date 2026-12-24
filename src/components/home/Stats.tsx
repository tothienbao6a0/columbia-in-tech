import type { Stat } from '@/data/site';
import { formatStat, statBody } from '@/lib/count';
import { cn } from '@/lib/utils';

/** The community's numbers, set still: each figure with its small label under it. */
/** `quiet`: beside a line of its own (Home), they stand under it in size. */
export default function Stats({ stats, quiet }: { stats: Stat[]; quiet?: boolean }) {
  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-12 sm:gap-y-16">
      {stats.map((stat) => (
        <div key={stat.label} className="flex flex-col">
          <dt className={cn('order-last mt-2', quiet ? 'copy text-muted-foreground' : 'label')}>{stat.label}</dt>
          <dd className={cn('display t-2 whitespace-nowrap tabular-nums', quiet && 'text-[clamp(1.75rem,1.45rem+1.2vw,2.5rem)]')}>
            <span className="sr-only">{formatStat(stat)}</span>
            <span aria-hidden="true">
              {stat.prefix && <span className="affix">{stat.prefix}</span>}
              {statBody(stat)}
              {stat.suffix && <span className="affix">{stat.suffix}</span>}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
