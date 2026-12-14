/**
 * Full-viewport opener: the arc floating in space, the tagline beneath it,
 * one Join button. Nothing else. HeroStage storyboards the entrance; the
 * server renders its final frame, so the hero is complete without JS.
 */
import { site } from '@/data/site';
import { splitAccent } from '@/lib/home-copy';
import HeroStage from './HeroStage';

export default function Hero({ accent }: { accent: string }) {
  const [lead, accentText] = splitAccent(site.tagline, accent);
  return (
    <section className="relative flex min-h-[78svh] flex-col sm:min-h-dvh overflow-x-clip pb-20 pt-24 sm:pt-28" aria-labelledby="hero-title">
      <HeroStage lead={lead} accent={accentText} joinHref="/membership#join" joinLabel={`Join ${site.name}`} />
    </section>
  );
}
