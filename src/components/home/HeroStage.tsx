'use client';

/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD — home hero entrance
 *
 * Read top-to-bottom. Each `at` value is ms after hydration.
 * The server renders the final frame; this only plays when JS
 * runs and the visitor allows motion.
 *
 *    0ms   arc folded into the apex, headline + button hidden
 *  120ms   arc tiles spring out from the apex along the arc
 *          (apex first, then neighbours in pairs, 70ms apart)
 *          scale 0.55 → 1, opacity 0 → 1
 *  520ms   headline rises in, y 24 → 0, blur 8px → 0
 *  780ms   Join button rises in, y 16 → 0
 * 1400ms   arc starts its slow drift
 * ───────────────────────────────────────────────────────── */
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { motion } from 'motion/react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { arcDefaults, type ArcOptions } from '@/lib/home-arc';
import { cn } from '@/lib/utils';
import PantheonArc from './PantheonArc';

const TIMING = {
  tilesOut: 120, // arc tiles start fanning out from the apex
  headline: 520, // headline rises in
  joinButton: 780, // Join button rises in
  drift: 1400, // arc begins drifting along itself
};

/* Arc tiles */
const TILES = {
  stagger: 0.07, // seconds between each pair of tiles leaving the apex
  spring: { type: 'spring' as const, visualDuration: 0.7, bounce: 0.18 },
};

/* Arc geometry and drift */
const ARC = {
  radius: arcDefaults.radius, // circle radius, fraction of arc width
  speed: arcDefaults.speed, // slots travelled per second once drifting
};

/* Headline */
const HEADLINE = {
  offsetY: 24, // px it rises from
  blur: 8, // px of blur it sharpens from
  spring: { type: 'spring' as const, visualDuration: 0.8, bounce: 0.1 },
};

/* Join button */
const BUTTON = {
  offsetY: 16, // px it rises from
  spring: { type: 'spring' as const, visualDuration: 0.6, bounce: 0.15 },
};

/** The stage the server renders: everything in place. */
const FINAL_STAGE = 4;

/** Values DialKit can tune in development. Defaults are the configs above. */
export type HeroDialValues = {
  tileStagger: number;
  tileSpring: { type: 'spring'; visualDuration?: number; bounce?: number };
  arcRadius: number;
  driftSpeed: number;
  headlineDelay: number;
};

const DIAL_DEFAULTS: HeroDialValues = {
  tileStagger: TILES.stagger,
  tileSpring: TILES.spring,
  arcRadius: ARC.radius,
  driftSpeed: ARC.speed,
  headlineDelay: TIMING.headline,
};

/** DialKit panel: development only, so it is never in the production bundle. */
const HeroDials =
  process.env.NODE_ENV === 'development' ? dynamic(() => import('./HeroDials'), { ssr: false }) : null;

type Props = {
  lead: string;
  accent: string;
  joinHref: string;
  joinLabel: string;
};

export default function HeroStage({ lead, accent, joinHref, joinLabel }: Props) {
  const [stage, setStage] = useState(FINAL_STAGE);
  // false until hydration decides to play; motion elements remount on arming so
  // they start from `initial` instead of animating out of the server frame.
  const [armed, setArmed] = useState(false);
  const [replayTrigger, setReplayTrigger] = useState(0);
  const [dials, setDials] = useState(DIAL_DEFAULTS);

  const timing = { ...TIMING, headline: dials.headlineDelay };
  const joinAt = timing.headline + (TIMING.joinButton - TIMING.headline);

  // Arm before paint, so at most the first painted frame is the server frame.
  useLayoutEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Hidden tabs (background loads, prerender, link previews) get no animation
    // frames, so an entrance would stall mid-blur. Keep the final frame instead.
    if (document.visibilityState !== 'visible') return;
    setArmed(true);
    setStage(0);
  }, [replayTrigger]);

  useEffect(() => {
    if (!armed) return;
    setStage(0);
    const timers: ReturnType<typeof setTimeout>[] = [];
    timers.push(setTimeout(() => setStage(1), timing.tilesOut));
    timers.push(setTimeout(() => setStage(2), timing.headline));
    timers.push(setTimeout(() => setStage(3), joinAt));
    timers.push(setTimeout(() => setStage(4), timing.drift));
    return () => timers.forEach(clearTimeout);
    // Timing dials replay through `replayTrigger`, not on every slider tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [armed, replayTrigger]);

  const replay = useCallback(() => setReplayTrigger((r) => r + 1), []);
  const arcOptions: ArcOptions = { ...arcDefaults, radius: dials.arcRadius, speed: dials.driftSpeed };
  const playKey = armed ? `play-${replayTrigger}` : 'server';

  return (
    <>
      <PantheonArc
        options={arcOptions}
        armed={armed}
        playKey={playKey}
        tilesOut={stage >= 1}
        drifting={stage >= 4}
        stagger={dials.tileStagger}
        spring={dials.tileSpring}
      />

      <div className="shell flex flex-1 flex-col items-center justify-start pt-10 text-center sm:justify-center sm:pt-2">
        <motion.h1
          key={`h-${playKey}`}
          id="hero-title"
          className="display max-w-[16ch] text-[clamp(2.5rem,5.2vw,4.75rem)] sm:max-w-[20ch]"
          initial={armed ? { opacity: 0, y: HEADLINE.offsetY, filter: `blur(${HEADLINE.blur}px)` } : false}
          animate={{
            opacity: stage >= 2 ? 1 : 0,
            y: stage >= 2 ? 0 : HEADLINE.offsetY,
            filter: stage >= 2 ? 'blur(0px)' : `blur(${HEADLINE.blur}px)`,
          }}
          transition={HEADLINE.spring}
        >
          {lead} {accent && <span className="accent">{accent}</span>}
        </motion.h1>

        <motion.div
          key={`b-${playKey}`}
          className="mt-10"
          initial={armed ? { opacity: 0, y: BUTTON.offsetY } : false}
          animate={{ opacity: stage >= 3 ? 1 : 0, y: stage >= 3 ? 0 : BUTTON.offsetY }}
          transition={BUTTON.spring}
        >
          <Link
            href={joinHref}
            className={cn(
              buttonVariants({ size: 'lg' }),
              'h-12 rounded-full px-7 text-[0.95rem] shadow-[var(--shadow-soft)] transition-[transform,background-color] duration-200 hover:bg-primary/90 active:scale-[0.97]',
            )}
          >
            {joinLabel}
          </Link>
        </motion.div>
      </div>

      {HeroDials && <HeroDials defaults={DIAL_DEFAULTS} onChange={setDials} onReplay={replay} />}
    </>
  );
}
