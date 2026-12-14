'use client';

/*
 * The home hero: the sentence and one Join button, with the planet below it.
 *
 * The intro (storyboard and numbers in src/lib/intro.ts): the words cut in
 * one at a time, whole, each in a burst of visual glitch (torn red and cyan
 * ghosts, a jitter, a flicker), landing loose; then the line converges into
 * place at once and takes a last hit of glitch on impact; the Join button
 * rises and the planet springs in (Walk listens for CONVERGE_EVENT).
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
import { INTRO, beat, easeOutQuint, introEnd, joinAt, wordFrame } from '@/lib/intro';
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

    const n = wordEls.length;
    const join = joinAt(n);
    const end = introEnd(n);

    /* One clock draws every word; any t gives the same frame. */
    const draw = (t: number) => {
      wordEls.forEach((w, i) => {
        const f = wordFrame(t, i, n);
        const s = w.style;
        s.opacity = String(f.opacity);
        s.transform = `translateX(${(f.x + f.dx).toFixed(3)}em)`;
        s.setProperty('--ghost', f.ghost.toFixed(3));
        s.setProperty('--red-x', `${f.redX.toFixed(3)}em`);
        s.setProperty('--cyan-x', `${f.cyanX.toFixed(3)}em`);
        s.setProperty('--red-band', `inset(${f.redBand[0].toFixed(1)}% -0.2em ${f.redBand[1].toFixed(1)}% -0.2em)`);
        s.setProperty('--cyan-band', `inset(${f.cyanBand[0].toFixed(1)}% -0.2em ${f.cyanBand[1].toFixed(1)}% -0.2em)`);
        // A corrupted block: a bar of ink across part of the word, which swallows the letters it covers.
        s.backgroundImage = f.block
          ? `linear-gradient(to bottom, transparent ${f.block[0].toFixed(1)}%, currentColor ${f.block[0].toFixed(1)}%, currentColor ${(100 - f.block[1]).toFixed(1)}%, transparent ${(100 - f.block[1]).toFixed(1)}%)`
          : '';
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

    // The words are measured by the font; never wait long for it.
    Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]).then(start);
    return finish;
  }, [words]);

  return (
    <section ref={heroRef} className={styles.hero} data-intro="pending" aria-labelledby="hero-title">
      <Walk className={styles.globe} />
      <h1 id="hero-title" className={styles.title} aria-label={sentence}>
        {words.map((w, i) => (
          <span key={i} aria-hidden="true">
            <span data-w data-text={w} className={cn(styles.word, i >= accentFrom && styles.accent)}>
              {w}
            </span>
            {i < words.length - 1 ? ' ' : null}
          </span>
        ))}
      </h1>
      <div data-footer className={styles.footer}>
        <Link href={joinHref} className={cn(buttonVariants({ size: 'lg' }), 'h-12 rounded-full px-7 text-base')}>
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
