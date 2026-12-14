'use client';

/*
 * The home hero: the sentence and one Join button, with the planet below it.
 *
 * The intro is a text animation that acts out the sentence's verb (the
 * storyboard and every number are in src/lib/intro.ts). Word by word the
 * line decodes in place: letters cycle through glyphs and lock left to
 * right while the word shivers and splits in red and blue, then settles.
 * "converge" does not decode: its letters gather from all over the page and
 * land on one frame together. Then the rest of the line, the Join button,
 * and the planet springs in (Walk listens for CONVERGE_EVENT).
 *
 * The server renders the finished sentence (letters hidden until the script
 * runs; a CSS failsafe shows them if it never does). With reduced motion
 * there is no intro. Any key or click skips it. Below the line sits the orb
 * (Walk.tsx, walk/stage.ts): click it to dive into the world; the line
 * steps aside while you play and comes back when you leave.
 */
import { useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import Walk, { CONVERGE_EVENT } from '@/components/walk/Walk';
import {
  INTRO,
  beat,
  decodeLetter,
  easeOutQuint,
  findWord,
  flightAt,
  flightStart,
  introEnd,
  joinAt,
  landAt,
  lockAt,
  wordGlitch,
  wordStarts,
  type FlightStart,
} from '@/lib/intro';
import { cn } from '@/lib/utils';
import { heroGame } from '@/data/site';
import styles from './TypeHero.module.css';

const PIVOT = 'converge';
/** The glitch's colour split: a warm and a cool ghost either side of the ink. */
const SPLIT = { warm: 'rgb(214 72 72 / 0.7)', cool: 'rgb(72 140 214 / 0.7)' };

type Props = { sentence: string; accent: string; joinHref: string; joinLabel: string };

export default function TypeHero({ sentence, accent, joinHref, joinLabel }: Props) {
  const words = useMemo(() => sentence.split(/\s+/).filter(Boolean), [sentence]);
  const accentFrom = useMemo(() => {
    const n = accent.trim().split(/\s+/).length;
    return sentence.trim().endsWith(accent.trim()) ? words.length - n : words.length;
  }, [sentence, accent, words.length]);
  const pivot = useMemo(() => findWord(words, PIVOT), [words]);
  const heroRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const hero = heroRef.current!;
    const wordEls = Array.from(hero.querySelectorAll<HTMLElement>('[data-w]'));
    const letterEls = wordEls.map((w) => Array.from(w.querySelectorAll<HTMLElement>('[data-l]')));
    const real = letterEls.map((ls) => ls.map((l) => l.textContent ?? ''));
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
      letterEls.forEach((ls, i) =>
        ls.forEach((l, k) => {
          l.textContent = real[i][k];
          l.removeAttribute('style');
        }),
      );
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
    for (const el of [footer, ...letterEls.flat()]) el.style.animation = 'none';
    if (!frozen) {
      window.addEventListener('keydown', finish);
      window.addEventListener('pointerdown', finish);
    }

    const starts = wordStarts(words.length, pivot);
    const land = landAt(starts, pivot);
    const lastLetters = real[real.length - 1]?.length ?? 0;
    const join = joinAt(starts, lastLetters);
    const end = introEnd(starts, lastLetters);
    let flights: FlightStart[] = [];
    /** Hold each letter's real width while it scrambles, so the line never reflows. */
    const measure = () => {
      letterEls.flat().forEach((l) => Object.assign(l.style, { display: '', width: '' }));
      const widths = letterEls.map((ls) => ls.map((l) => l.getBoundingClientRect().width));
      letterEls.forEach((ls, i) => ls.forEach((l, k) => (l.dataset.width = String(widths[i][k]))));
      const n = pivot >= 0 ? letterEls[pivot].length : 0;
      flights = Array.from({ length: n }, (_, k) => flightStart(k, n, window.innerWidth, window.innerHeight, 3.7));
    };

    /* One clock draws every element; any t gives the same frame. */
    const draw = (t: number) => {
      letterEls.forEach((ls, i) => {
        const w = wordEls[i];
        if (i === pivot) {
          // The verb gathers from everywhere and lands on one frame.
          ls.forEach((l, k) => {
            const f = flightAt(flights[k], k, starts[i], land, t);
            const moving = t < land + INTRO.swell;
            l.style.display = moving ? 'inline-block' : '';
            l.style.opacity = String(f.opacity);
            l.style.transform = moving ? `translate(${f.dx.toFixed(1)}px, ${f.dy.toFixed(1)}px) rotate(${f.rot.toFixed(2)}deg) scale(${f.scale.toFixed(4)})` : '';
            l.style.filter = f.blur > 0.05 ? `blur(${f.blur.toFixed(2)}px)` : '';
          });
          return;
        }
        ls.forEach((l, k) => {
          const f = decodeLetter(real[i][k], starts[i], k, t, i * 13.1 + 2);
          const scrambling = t >= starts[i] && t < lockAt(starts[i], k);
          if (l.textContent !== f.char) l.textContent = f.char;
          l.style.opacity = String(f.opacity);
          // While a glyph stands in, the letter keeps its own width; once locked it is plain text again (kerning back).
          l.style.display = scrambling ? 'inline-block' : '';
          l.style.width = scrambling ? `${l.dataset.width}px` : '';
        });
        const g = wordGlitch(starts[i], ls.length, t, i * 5.3 + 1);
        w.style.transform = g.dx || g.skew ? `translateX(${g.dx.toFixed(3)}em) skewX(${g.skew.toFixed(2)}deg)` : '';
        w.style.textShadow = g.split > 0.001 ? `${(-g.split).toFixed(3)}em 0 ${SPLIT.warm}, ${g.split.toFixed(3)}em 0 ${SPLIT.cool}` : '';
      });
      const j = easeOutQuint(beat(t, join, INTRO.join));
      footer.style.opacity = String(j);
      footer.style.transform = `translateY(${(14 * (1 - j)).toFixed(2)}px)`;
      // The planet springs in as the button rises.
      if (t >= join) converge();
    };

    const start = () => {
      if (done) return;
      measure();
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

    // Glyph widths must be final before anything is measured; never wait long.
    Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]).then(start);
    return finish;
  }, [words, pivot]);

  return (
    <section ref={heroRef} className={styles.hero} data-intro="pending" aria-labelledby="hero-title">
      <Walk className={styles.globe} />
      <h1 id="hero-title" className={styles.title} aria-label={sentence}>
        {words.map((w, i) => (
          <span key={i} aria-hidden="true">
            <span data-w className={cn(styles.word, i >= accentFrom && styles.accent)}>
              {Array.from(w).map((ch, k) => (
                <span key={k} data-l className={styles.letter}>
                  {ch}
                </span>
              ))}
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
