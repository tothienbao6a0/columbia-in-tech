'use client';

/*
 * The home hero: the sentence and one Join button, with the planet below it.
 *
 * The intro (storyboard and numbers in src/lib/intro.ts) is the site's own
 * soft motion: the words rise into place one after another out of a little
 * blur, then the Join button rises and the planet springs in (Walk listens
 * for CONVERGE_EVENT).
 *
 * The server renders the finished sentence (words hidden until the script
 * runs; a CSS failsafe shows them if it never does). With reduced motion
 * there is no intro. Any key or click skips it. Below the line sits the orb
 * (Walk.tsx, walk/stage.ts): click it to dive into the world; the line
 * steps aside while you play and comes back when you leave.
 */
import { useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import Walk, { CONVERGE_EVENT } from '@/components/walk/Walk';
import { INTRO, beat, easeOutQuint, plan, wordFrame } from '@/lib/intro';
import { cn } from '@/lib/utils';
import { heroGame } from '@/data/site';
import styles from './TypeHero.module.css';


type Props = { sentence: string; accent: string; joinHref: string; joinLabel: string };

export default function TypeHero({ sentence, accent, joinHref, joinLabel }: Props) {
  const words = useMemo(() => sentence.split(/\s+/).filter(Boolean), [sentence]);
  const accentFrom = useMemo(() => {
    const n = accent.trim().split(/\s+/).length;
    return sentence.trim().endsWith(accent.trim()) ? words.length - n : words.length;
  }, [sentence, accent, words.length]);
  const heroRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const hero = heroRef.current!;
    const wordEls = Array.from(hero.querySelectorAll<HTMLElement>('[data-w]'));
    const footer = hero.querySelector<HTMLElement>('[data-footer]')!;
    // A previous run's cleanup (StrictMode, fast refresh) marks the hero done; start over.
    hero.dataset.intro = 'pending';
    delete hero.dataset.converged;

    // Development only: ?intro=900 freezes the intro at 900 ms, to inspect a beat.
    const freezeAt =
      process.env.NODE_ENV === 'development' ? Number(new URLSearchParams(location.search).get('intro') ?? NaN) : NaN;
    const frozen = Number.isFinite(freezeAt);

    let raf = 0, done = false, converged = false;
    const converge = () => {
      if (converged) return;
      converged = true;
      // Also on the element: the world may still be loading and miss the event.
      hero.dataset.converged = '';
      window.dispatchEvent(new Event(CONVERGE_EVENT));
    };

    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      wordEls.forEach((w) => w.removeAttribute('style'));
      footer.removeAttribute('style');
      hero.dataset.intro = 'done';
      converge();
      window.removeEventListener('keydown', finish);
      window.removeEventListener('pointerdown', finish);
    };

    const skip =
      words.length === 0 ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      (!frozen && (document.visibilityState !== 'visible' || window.scrollY > 40));
    if (skip) {
      finish();
      return;
    }
    // The script is running the intro, so the no-JS failsafe (a CSS timer) must not fire mid-way.
    for (const el of [footer, ...wordEls]) el.style.animation = 'none';
    if (!frozen) {
      window.addEventListener('keydown', finish);
      window.addEventListener('pointerdown', finish);
    }

    const p = plan(wordEls.length);
    const join = p.joinAt;
    const end = p.end;

    /* One clock draws every word; any t gives the same frame. */
    const draw = (t: number) => {
      wordEls.forEach((w, i) => {
        const f = wordFrame(t, i, p);
        const s = w.style;
        s.opacity = f.opacity.toFixed(3);
        s.transform = f.y ? `translateY(${f.y.toFixed(3)}em)` : '';
        s.filter = f.blur ? `blur(${f.blur.toFixed(2)}px)` : '';
      });
      const j = easeOutQuint(beat(t, join, INTRO.join));
      footer.style.opacity = String(j);
      footer.style.transform = `translateY(${(14 * (1 - j)).toFixed(2)}px)`;
      // The planet springs in as the button rises.
      if (t >= join) converge();
    };

    const start = () => {
      if (done) return;
      if (frozen) return draw(freezeAt);
      const t0 = performance.now();
      const frame = (now: number) => {
        if (done) return;
        const t = now - t0;
        if (t >= end) return finish();
        draw(t);
        raf = requestAnimationFrame(frame);
      };
      draw(0);
      raf = requestAnimationFrame(frame);
    };

    // Wait for the font so the line does not reflow mid-rise; never wait long for it.
    Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]).then(start);
    return finish;
  }, [words]);

  return (
    <section ref={heroRef} className={styles.hero} data-intro="pending" aria-labelledby="hero-title">
      <Walk className={styles.globe} />
      <h1 id="hero-title" className={styles.title} aria-label={sentence}>
        {words.map((w, i) => (
          <span key={i} aria-hidden="true">
            <span data-w className={cn(styles.word, i >= accentFrom && styles.accent)}>
              {w}
            </span>
            {i < words.length - 1 ? ' ' : null}
          </span>
        ))}
      </h1>
      <div data-footer className={styles.footer}>
        <Link href={joinHref} className={cn(buttonVariants({ size: 'lg' }), 'h-11 rounded-full px-6 text-base hover:bg-primary/85')}>
          {joinLabel}
        </Link>
      </div>
      {/* The way in: the planet itself, floating below (drawn by Walk underneath), opened by a click. */}
      <button type="button" data-orb className={styles.orb} aria-label={heroGame.enter}>
        <span className={styles.play} aria-hidden="true">
          {/* The triangle sits on its centroid (x ≈ 12.4 of 24), the optical centre of a play mark. */}
          <svg viewBox="0 0 24 24" width="22" height="22" style={{ display: 'block' }}>
            <path d="M8.5 5.6v12.8a1 1 0 0 0 1.53.85l10.1-6.4a1 1 0 0 0 0-1.7l-10.1-6.4A1 1 0 0 0 8.5 5.6z" fill="currentColor" />
          </svg>
        </span>
      </button>
    </section>
  );
}
