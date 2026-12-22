import type { Stat } from '@/data/site';
import { formatStat, statBody } from '@/lib/count';

/** The community's numbers, set still: each figure with its small label under it. */
export default function Stats({ stats }: { stats: Stat[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-12 sm:gap-y-16">
      {stats.map((stat) => (
        <div key={stat.label} className="flex flex-col">
          <dt className="label order-last mt-2">{stat.label}</dt>
          <dd className="display t-2 whitespace-nowrap tabular-nums">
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
