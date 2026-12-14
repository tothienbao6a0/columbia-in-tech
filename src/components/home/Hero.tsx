/**
 * The opener: the tagline set huge in Allo, alive on its variable axes, and one
 * Join button. Nothing else but a barely-there light on the warm ground. The
 * server renders real text at a mid weight, so the hero is complete without JS
 * or motion; HeroStage storyboards the entrance and the pointer response.
 */
import { site } from '@/data/site';
import { splitAccent } from '@/lib/home-copy';
import HeroStage from './HeroStage';
import styles from './HeroStage.module.css';

export default function Hero({ accent }: { accent: string }) {
  const sentence = site.tagline.trim();
  const [, accentText] = splitAccent(sentence, accent);
  const accentFrom = accentText ? sentence.length - accentText.length : -1;
  return (
    <section
      className="relative isolate flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-4 pb-20 pt-28 sm:px-8 sm:pb-24 sm:pt-32"
      aria-labelledby="hero-title"
    >
      <div className={styles.light} aria-hidden="true" />
      <HeroStage sentence={sentence} accentFrom={accentFrom} joinHref="/membership#join" joinLabel={`Join ${site.name}`} />
    </section>
  );
}
