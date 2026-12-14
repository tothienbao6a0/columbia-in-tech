'use client';

/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD — home hero
 *
 * Read top-to-bottom. Each `at` value is ms after the font is
 * ready (glyph widths are locked then, so nothing reflows).
 * The server renders the final layout at a mid weight; this
 * plays only with JS, a visible tab, and motion allowed.
 *
 *    0ms   tagline at mid weight (the server frame)
 *  120ms   one crest of weight + roundness sweeps the sentence
 *          in reading order over 1.7s; behind it every glyph
 *          settles light and crisp
 * 1500ms   Join button fades up, y 14 → 0
 *  live    pointer: glyphs near the cursor swell heavy and round
 *          on springs; far ones stay light
 * 2000ms   touch screens only: a slow ambient crest loops
 * ───────────────────────────────────────────────────────── */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { motion } from 'motion/react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import {
  MID_INTENSITY,
  REST_EPSILON,
  ambient,
  ambientDefaults,
  axesAt,
  axesDefaults,
  axesVars,
  falloff,
  readingPosition,
  splitGlyphs,
  springDefaults,
  stepSprings,
  sweep,
  sweepDefaults,
  targetIntensity,
  type Axes,
  type Spring,
} from '@/lib/hero-type';
import { cn } from '@/lib/utils';
import styles from './HeroStage.module.css';

const TIMING = {
  sweep: 120, // the entrance crest starts crossing the sentence
  joinButton: 1500, // Join button fades up
  ambient: 2000, // touch screens: the ambient loop begins
};

/* Glyph axes and motion */
const TYPE = {
  axes: axesDefaults, // wght 320 → 740, ROND 0 → 100
  spring: springDefaults, // stiffness 170, damping 20: liquid, a whisper of overshoot
  radius: 1.9, // em: how far the cursor's swell reaches
  waveSpeed: 1, // × speed of the entrance crest and the ambient loop
};

/* Join button */
const BUTTON = {
  offsetY: 14, // px it rises from
  spring: { type: 'spring' as const, visualDuration: 0.7, bounce: 0.1 },
};

/** Values DialKit can tune in development. */
export type HeroDialValues = { axes: Axes; spring: Spring; radius: number; waveSpeed: number };

const DIAL_DEFAULTS: HeroDialValues = { axes: TYPE.axes, spring: TYPE.spring, radius: TYPE.radius, waveSpeed: TYPE.waveSpeed };

/** DialKit panel: development only, so it is never in the production bundle. */
const HeroDials =
  process.env.NODE_ENV === 'development' ? dynamic(() => import('./HeroDials'), { ssr: false }) : null;

type Props = {
  sentence: string;
  /** Character index where the muted accent phrase starts, or -1. */
  accentFrom: number;
  joinHref: string;
  joinLabel: string;
};

export default function HeroStage({ sentence, accentFrom, joinHref, joinLabel }: Props) {
  const words = useMemo(() => splitGlyphs(sentence, accentFrom), [sentence, accentFrom]);
  const titleRef = useRef<HTMLHeadingElement>(null);
  // false until hydration decides to play; the button remounts on arming so it
  // starts from `initial` instead of animating out of the server frame.
  const [armed, setArmed] = useState(false);
  const [showButton, setShowButton] = useState(true);
  const [replayTrigger, setReplayTrigger] = useState(0);
  const [dials, setDials] = useState(DIAL_DEFAULTS);
  const dialsRef = useRef(dials);
  dialsRef.current = dials;

  useLayoutEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const arm = () => {
      setArmed(true);
      setShowButton(false);
    };
    // Hidden tabs get no animation frames; wait until the visitor looks.
    if (document.visibilityState === 'visible') return arm();
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', onVisible);
      arm();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  useEffect(() => {
    if (!armed) return;
    const title = titleRef.current!;
    const glyphs = Array.from(title.querySelectorAll<HTMLElement>('[data-g]'));
    const n = glyphs.length;
    const cx = new Float32Array(n);
    const cy = new Float32Array(n);
    const x = new Float32Array(n).fill(MID_INTENSITY);
    const v = new Float32Array(n);
    const target = new Float32Array(n);
    const written = new Int16Array(n * 2).fill(-1);
    const touch = window.matchMedia('(hover: none)').matches;

    let cancelled = false;
    let raf = 0;
    let t0 = 0;
    let last = 0;
    let fontSize = 16;
    let onScreen = true;
    let pointerX = 0;
    let pointerY = 0;
    let pointerIn = false;
    let lastMove = -Infinity;
    const timers: ReturnType<typeof setTimeout>[] = [];

    const measureCenters = () => {
      fontSize = parseFloat(getComputedStyle(title).fontSize) || 16;
      const origin = title.getBoundingClientRect();
      for (let i = 0; i < n; i++) {
        const r = glyphs[i].getBoundingClientRect();
        cx[i] = (r.left + r.width / 2 - origin.left) / fontSize;
        cy[i] = (r.top + r.height / 2 - origin.top) / fontSize;
      }
    };

    const frame = (now: number) => {
      raf = 0;
      if (cancelled) return;
      const dt = (now - last) / 1000;
      last = now;
      const t = (now - t0) / 1000;
      const { axes, spring, radius, waveSpeed } = dialsRef.current;
      const sweepOpts = { ...sweepDefaults, duration: sweepDefaults.duration / waveSpeed };
      const sweepT = t - TIMING.sweep / 1000;
      const sweeping = sweepT <= sweepOpts.duration;
      const ambientT = t - TIMING.ambient / 1000;
      const ambientOn = touch && ambientT > 0;
      const ambientOpts = { ...ambientDefaults, period: ambientDefaults.period / waveSpeed };
      // Fade the ambient loop in over its first second so it never pops.
      const ambientGain = ambientOn ? Math.min(1, ambientT) : 0;

      let px = 0;
      let py = 0;
      if (pointerIn) {
        const rect = title.getBoundingClientRect();
        px = (pointerX - rect.left) / fontSize;
        py = (pointerY - rect.top) / fontSize;
      }
      for (let i = 0; i < n; i++) {
        const s = readingPosition(i, n);
        const p = pointerIn ? falloff(px - cx[i], py - cy[i], radius) : 0;
        const a = ambientOn ? ambient(s, ambientT, ambientOpts) * ambientGain : 0;
        target[i] = targetIntensity(p, sweeping ? sweep(s, sweepT, sweepOpts) : 0, a);
      }
      const residual = stepSprings(x, v, target, dt, spring);

      for (let i = 0; i < n; i++) {
        const { wght, rond } = axesAt(x[i], axes);
        if (written[i * 2] !== wght) {
          glyphs[i].style.setProperty('--w', String(wght));
          written[i * 2] = wght;
        }
        if (written[i * 2 + 1] !== rond) {
          glyphs[i].style.setProperty('--r', String(rond));
          written[i * 2 + 1] = rond;
        }
      }

      // Rest when nothing is moving: no crest, no loop, a still pointer, settled springs.
      const busy = sweeping || ambientOn || now - lastMove < 120 || residual > REST_EPSILON;
      if (busy) raf = requestAnimationFrame(frame);
    };

    const wake = () => {
      if (raf || cancelled || !t0 || !onScreen || document.visibilityState !== 'visible') return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const sleep = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      pointerX = e.clientX;
      pointerY = e.clientY;
      pointerIn = true;
      lastMove = performance.now();
      wake();
    };
    const onLeave = () => {
      pointerIn = false;
      lastMove = performance.now();
      wake();
    };
    const onVisibility = () => (document.visibilityState === 'visible' ? wake() : sleep());

    const ro = new ResizeObserver(() => {
      measureCenters();
      wake();
    });
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) wake();
      else sleep();
    });

    // Lock each glyph's width at the mid weight it was laid out in, once the
    // real font is in, then start the clock.
    document.fonts.ready.then(() => {
      if (cancelled) return;
      fontSize = parseFloat(getComputedStyle(title).fontSize) || 16;
      const widths = glyphs.map((g) => g.getBoundingClientRect().width / fontSize);
      glyphs.forEach((g, i) => (g.style.width = `${widths[i].toFixed(4)}em`));
      measureCenters();
      ro.observe(title);
      io.observe(title);
      t0 = performance.now();
      timers.push(setTimeout(() => setShowButton(true), TIMING.joinButton));
      wake();
    });

    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      sleep();
      timers.forEach(clearTimeout);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      for (const g of glyphs) {
        g.style.removeProperty('--w');
        g.style.removeProperty('--r');
        g.style.removeProperty('width');
      }
    };
  }, [armed, replayTrigger]);

  const replay = useCallback(() => {
    setShowButton(false);
    setReplayTrigger((r) => r + 1);
  }, []);

  return (
    <>
      <h1
        ref={titleRef}
        id="hero-title"
        className={cn('display max-w-[17ch] text-center', styles.title)}
        style={axesVars(MID_INTENSITY, dials.axes) as CSSProperties}
      >
        <span className="sr-only">{sentence}</span>
        <span aria-hidden="true">
          {words.map((word, wi) => (
            <span key={wi}>
              <span className={styles.word}>
                {word.map((g) => (
                  <span key={g.index} data-g="" className={cn(styles.glyph, g.accent && 'accent')}>
                    {g.char}
                  </span>
                ))}
              </span>
              {wi < words.length - 1 && ' '}
            </span>
          ))}
        </span>
      </h1>

      <motion.div
        key={armed ? `b-${replayTrigger}` : 'b-server'}
        className="mt-12 sm:mt-14"
        initial={armed ? { opacity: 0, y: BUTTON.offsetY } : false}
        animate={{ opacity: showButton ? 1 : 0, y: showButton ? 0 : BUTTON.offsetY }}
        transition={BUTTON.spring}
      >
        <Link
          href={joinHref}
          className={cn(
            buttonVariants({ size: 'lg' }),
            'h-12 rounded-full px-7 text-[0.95rem] shadow-[var(--shadow-soft)] transition-[transform,background-color] duration-200 ease-[var(--ease-out-soft)] hover:bg-primary/90 active:scale-[0.97]',
          )}
        >
          {joinLabel}
        </Link>
      </motion.div>

      {HeroDials && <HeroDials defaults={DIAL_DEFAULTS} onChange={setDials} onReplay={replay} />}
    </>
  );
}
