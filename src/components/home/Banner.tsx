/**
 * The banner: four numbers with a few words each, then the member companies
 * as a slow, edge-faded marquee of wordmarks. No titles: the numbers speak.
 * Final numbers are in the HTML; they count up only when the band starts
 * fully below the fold (StatTicker).
 */
import { memberCompanies, stats as allStats } from '@/data/site';
import { withShortLabels } from '@/lib/home-copy';
import CompanyMarquee from './CompanyMarquee';
import StatTicker from './StatTicker';

const SECONDS_PER_ITEM = 3.4;

export default function Banner({ statLabels }: { statLabels: string[] }) {
  const stats = withShortLabels(allStats, statLabels);
  return (
    <section className="shell py-24 sm:py-36" aria-label="Community at a glance">
      <div className="surface relative overflow-hidden px-6 pb-10 pt-14 sm:rounded-[2.5rem] sm:px-14 sm:pb-12 sm:pt-20">
        <StatTicker stats={stats} />
        {memberCompanies.length > 0 && (
          <CompanyMarquee companies={memberCompanies} duration={memberCompanies.length * SECONDS_PER_ITEM} />
        )}
      </div>
    </section>
  );
}
