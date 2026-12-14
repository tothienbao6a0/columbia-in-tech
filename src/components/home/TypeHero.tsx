'use client';

/*
 * The home hero: the sentence, as large as the page allows, and one Join
 * button. Its intro acts out the sentence's own verb (see src/lib/intro.ts
 * for the storyboard and every number): "converge" alone in sliced echoes
 * over flashing grounds, collapsing into one word that lands in its place
 * while the rest of the sentence converges onto it.
 *
 * The server renders the finished sentence plus a dark ground layer, so the
 * first paint is already the intro's first frame. Without scripts, a CSS
 * failsafe clears the ground; with reduced motion there is no intro at all.
 * Any key or click skips it.
 *
 * Below the line sits the orb: a round window onto the hero's world, seen
 * from orbit. Clicking it dives in (Walk.tsx and walk/stage.ts run that,
 * setting data-stage and --hero-text here); the line steps aside while you
 * play and comes back when you leave.
 */
import { useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import Walk, { CONVERGE_EVENT } from '@/components/walk/Walk';
import {
  INTRO,
  beat,
  echoRows,
  easeInOutCubic,
  easeOutQuint,
  findWord,
  flashAt,
  flip,
  introEnd,
  rowOffsetAt,
  wordStarts,
  type Rect,
  type WordStart,
} from '@/lib/intro';
import { cn } from '@/lib/utils';
import { heroGame } from '@/data/site';
import styles from './TypeHero.module.css';

const PIVOT = 'converge';
/** Stack weight runs from a hairline to the sentence's weight as the echoes collapse. */
const STACK_WEIGHT = { from: 140, to: 400 }; // lands on the site's one weight

type Props = { sentence: string; accent: string; joinHref: string; joinLabel: string };

export default function TypeHero({ sentence, accent, joinHref, joinLabel }: Props) {
  const words = useMemo(() => sentence.split(/\s+/).filter(Boolean), [sentence]);
  const accentFrom = useMemo(() => {
    const n = accent.trim().split(/\s+/).length;
    return sentence.trim().endsWith(accent.trim()) ? words.length - n : words.length;
  }, [sentence, accent, words.length]);
  const pivot = useMemo(() => findWord(words, PIVOT), [words]);
  const rows = useMemo(() => echoRows(), []);

  const heroRef = useRef<HTMLElement>(null);
  const groundRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const hero = heroRef.current!, ground = groundRef.current!, stack = stackRef.current!;
    const wordEls = Array.from(hero.querySelectorAll<HTMLElement>('[data-w]'));
    const footer = hero.querySelector<HTMLElement>('[data-footer]')!;
    const rowEls = Array.from(stack.querySelectorAll<HTMLElement>('[data-row]'));
    const centre = stack.querySelector<HTMLElement>('[data-centre]')!;
    const html = document.documentElement;
    // A previous run's cleanup (StrictMode, fast refresh) marks the hero done; start over.
    hero.dataset.intro = 'pending';
    delete hero.dataset.converged;
    ground.style.visibility = '';

    // Development only: ?intro=900 freezes the intro at 900 ms, to inspect a beat.
    const freezeAt =
      process.env.NODE_ENV === 'development' ? Number(new URLSearchParams(location.search).get('intro') ?? NaN) : NaN;
    const frozen = Number.isFinite(freezeAt);

    let raf = 0, done = false, converged = false;
    const prevOverflow = html.style.overflow;
    const clear = (el: HTMLElement) => Object.assign(el.style, { opacity: '', transform: '', clipPath: '', filter: '' });

    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      wordEls.forEach(clear);
      clear(footer);
      hero.dataset.intro = 'done';
      html.style.overflow = prevOverflow;
      window.removeEventListener('keydown', finish);
      window.removeEventListener('pointerdown', finish);
    };

    const skip =
      pivot < 0 ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      (!frozen && (document.visibilityState !== 'visible' || window.scrollY > 40));
    if (skip) {
      finish();
      return;
    }

    html.style.overflow = 'hidden';
    // The script is running the intro, so the no-JS failsafe (a CSS timer) must not fire mid-way.
    for (const el of [ground, footer, ...wordEls]) el.style.animation = 'none';
    if (!frozen) {
      window.addEventListener('keydown', finish);
      window.addEventListener('pointerdown', finish);
    }

    /* Everything the intro needs to know about the layout, measured once. */
    let flipTo = { dx: 0, dy: 0, scale: 1 };
    let starts: WordStart[] = [];
    let end = 0;
    const measure = () => {
      centre.style.transform = '';
      const em = parseFloat(getComputedStyle(wordEls[pivot]).fontSize) || 16;
      const rects: Rect[] = wordEls.map((w) => {
        const r = w.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      });
      const c = centre.getBoundingClientRect();
      flipTo = flip({ x: c.x, y: c.y, width: c.width, height: c.height }, rects[pivot]);
      starts = wordStarts(rects, pivot, em, wordEls[0].closest('h1')!.getBoundingClientRect().width);
      end = introEnd(starts.map((s) => s.delay));
    };

    /* One clock draws every element; any t gives the same frame. */
    const draw = (t: number) => {
      // The globe behind the hero rises the moment the word lands.
      if (!converged && t >= INTRO.landAt) {
        converged = true;
        // Also on the element: the globe may still be loading and miss the event.
        hero.dataset.converged = '';
        window.dispatchEvent(new Event(CONVERGE_EVENT));
      }
      const f = flashAt(t);
      ground.style.background = f.ground;
      ground.style.color = f.ink;

      if (t < INTRO.landAt) {
        const closing = easeInOutCubic(beat(t, INTRO.stackCloseAt, INTRO.collapseAt - INTRO.stackCloseAt));
        const weight = STACK_WEIGHT.from + (STACK_WEIGHT.to - STACK_WEIGHT.from) * easeInOutCubic(t / INTRO.collapseAt);
        stack.style.fontWeight = String(Math.round(weight));
        rows.forEach((r, i) => {
          if (r.index === 0) return;
          const el = rowEls[i];
          el.style.transform = `translate3d(0, ${rowOffsetAt(r.offset, t).toFixed(4)}em, 0)`;
          el.style.clipPath = `inset(${(r.clipTop * 100).toFixed(2)}% 0 ${(r.clipBottom * 100).toFixed(2)}% 0)`;
          el.style.opacity = String(r.opacity * (1 - closing));
        });
        // The collapse lands with a small swell, like the rows hitting one line.
        const hit = Math.max(0, 1 - Math.abs(t - INTRO.collapseAt) / 140);
        centre.style.transform = `scale(${(1 + 0.035 * hit).toFixed(4)})`;
      } else {
        stack.style.fontWeight = String(STACK_WEIGHT.to);
        rowEls.forEach((el) => { if (el !== centre) el.style.opacity = '0'; });
        const e = easeInOutCubic(beat(t, INTRO.landAt, INTRO.landDuration));
        const k = 1 + (flipTo.scale - 1) * e;
        centre.style.transform = `translate(${(flipTo.dx * e).toFixed(2)}px, ${(flipTo.dy * e).toFixed(2)}px) scale(${k.toFixed(4)})`;
      }
      const landed = t >= INTRO.landAt + INTRO.landDuration;
      ground.style.visibility = landed ? 'hidden' : '';
      // Explicit '1': clearing it would hand the word back to the stylesheet's hidden state.
      wordEls[pivot].style.opacity = landed ? '1' : '0';

      wordEls.forEach((w, i) => {
        if (i === pivot) return;
        const raw = beat(t, INTRO.wordsAt + starts[i].delay, INTRO.wordDuration);
        const p = easeOutQuint(raw), q = 1 - p;
        w.style.opacity = String(Math.min(1, raw * 3));
        w.style.transform = `translate(${(starts[i].dx * q).toFixed(2)}px, ${(starts[i].dy * q).toFixed(2)}px)`;
        w.style.clipPath = `inset(${(44 * q).toFixed(2)}% 0 ${(44 * q).toFixed(2)}% 0)`;
        w.style.filter = q > 0.01 ? `blur(${(10 * q).toFixed(2)}px)` : '';
      });
      const j = easeOutQuint(beat(t, INTRO.joinAt, 700));
      footer.style.opacity = String(j);
      footer.style.transform = `translateY(${(16 * (1 - j)).toFixed(2)}px)`;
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
  }, [pivot, rows]);

  return (
    <section ref={heroRef} className={styles.hero} data-intro="pending" aria-labelledby="hero-title">
      <Walk className={styles.globe} />
      <h1 id="hero-title" className={styles.title}>
        {words.map((w, i) => (
          <span key={i}>
            <span data-w className={cn(styles.word, i >= accentFrom && styles.accent)}>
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
      {/* The way in: a round window onto the planet (drawn by Walk underneath), opened by a click. */}
      <button type="button" data-orb className={styles.orb} aria-label={heroGame.enter}>
        <span className={styles.play} aria-hidden="true">
          {/* The triangle sits on its centroid (x ≈ 12.4 of 24), the optical centre of a play mark. */}
          <svg viewBox="0 0 24 24" width="22" height="22" style={{ display: 'block' }}>
            <path d="M8.5 5.6v12.8a1 1 0 0 0 1.53.85l10.1-6.4a1 1 0 0 0 0-1.7l-10.1-6.4A1 1 0 0 0 8.5 5.6z" fill="currentColor" />
          </svg>
        </span>
      </button>
      <div ref={groundRef} className={styles.ground} aria-hidden="true">
        <div ref={stackRef} className={styles.stack}>
          {rows.map((r) => (
            <span key={r.index} data-row data-centre={r.index === 0 || undefined} className={styles.row}>
              {pivot >= 0 ? words[pivot] : PIVOT}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
