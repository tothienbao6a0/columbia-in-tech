'use client';

/**
 * The hero object: an arc of glyph tiles that unfolds from the apex, slowly
 * drifts along itself, leans gently toward the pointer, and names each tile on
 * hover. The layout math lives in src/lib/home-arc.ts; HeroStage owns the
 * storyboard and passes when to unfold and drift. This file only writes poses
 * to the DOM. The server renders the resting t = 0 frame, so no-JS and
 * reduced-motion visitors get a complete, still arc.
 */
import { useEffect, useLayoutEffect, useRef } from 'react';
import { animate, type AnimationPlaybackControls } from 'motion/react';
import Link from 'next/link';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  approach,
  arcHeight,
  entranceRank,
  arcTile,
  parallax,
  pointerToUnit,
  poseTransform,
  type ArcOptions,
  type TilePose,
} from '@/lib/home-arc';
import { arcTiles, TileArt } from './tiles';

const n = arcTiles.length;

function poseStyle(pose: TilePose) {
  return {
    transform: poseTransform(pose),
    opacity: Number(pose.opacity.toFixed(3)),
    zIndex: pose.z,
    pointerEvents: pose.opacity < 0.6 ? ('none' as const) : undefined,
  };
}

type Props = {
  options: ArcOptions;
  /** Hydrated and allowed to move: the entrance will play. */
  armed: boolean;
  /** Changes on every (re)play; folding the tiles keys off it. */
  playKey: string;
  /** Stage reached: tiles spring out of the apex. */
  tilesOut: boolean;
  /** Stage reached: the arc drifts. */
  drifting: boolean;
  /** Seconds between each pair of tiles leaving the apex. */
  stagger: number;
  spring: { type: 'spring'; visualDuration?: number; bounce?: number };
};

export default function PantheonArc({ options, armed, playKey, tilesOut, drifting, stagger, spring }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const tileRefs = useRef<(HTMLDivElement | null)[]>([]);
  const hovering = useRef(false);
  const spreads = useRef<number[]>(Array.from({ length: n }, () => 1));
  const slots = useRef(0);
  const live = useRef({ options, drifting });
  live.current = { options, drifting };

  const paint = () => {
    // Drift is integrated in slots, so changing speed never jumps the arc.
    const o = { ...live.current.options, speed: 1 };
    tileRefs.current.forEach((el, i) => {
      if (!el) return;
      const s = poseStyle(arcTile(i, n, slots.current, o, spreads.current[i]));
      el.style.transform = s.transform;
      el.style.opacity = String(s.opacity);
      el.style.zIndex = String(s.zIndex);
      el.style.pointerEvents = s.pointerEvents ?? '';
    });
  };

  // Fold every tile into the apex before the browser paints the armed frame.
  useLayoutEffect(() => {
    if (!armed) return;
    spreads.current.fill(0);
    slots.current = 0;
    paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [armed, playKey]);

  // Spring each tile out of the apex, apex first, then pairs outward.
  useEffect(() => {
    if (!armed || !tilesOut) return;
    const controls: AnimationPlaybackControls[] = arcTiles.map((_, i) =>
      animate(spreads.current[i] ?? 0, 1, {
        ...spring,
        delay: entranceRank(i, n) * stagger,
        onUpdate: (v) => {
          spreads.current[i] = v;
        },
      }),
    );
    return () => controls.forEach((c) => c.stop());
    // Tuning dials apply on the next replay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [armed, tilesOut, playKey]);

  useEffect(() => {
    const root = rootRef.current;
    const group = groupRef.current;
    if (!root || !group) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let raf = 0;
    let last = 0;
    let speed = 1;
    let running = false;
    const target = { x: 0, y: 0 };
    const tilt = { x: 0, y: 0 };

    const frame = (now: number) => {
      const dt = last ? Math.min(0.064, (now - last) / 1000) : 0;
      last = now;
      speed = approach(speed, hovering.current || !live.current.drifting ? 0 : 1, dt, 5);
      slots.current += dt * speed * live.current.options.speed;
      paint();
      tilt.x = approach(tilt.x, target.x, dt, 3);
      tilt.y = approach(tilt.y, target.y, dt, 3);
      const p = parallax(tilt);
      group.style.transform = `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px, 0) rotate(${p.rotate.toFixed(3)}deg)`;
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (running) return;
      running = true;
      last = 0;
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    const io = new IntersectionObserver(([entry]) => (entry?.isIntersecting ? start() : stop()));
    io.observe(root);

    const fine = window.matchMedia('(pointer: fine)').matches;
    const onPointer = (e: PointerEvent) => {
      const rect = root.getBoundingClientRect();
      // Measure against a wider, taller field than the arc so the lean stays soft.
      const u = pointerToUnit(e.clientX, e.clientY, {
        left: rect.left - rect.width * 0.25,
        top: rect.top - rect.height * 0.5,
        width: rect.width * 1.5,
        height: rect.height * 3,
      });
      target.x = u.x;
      target.y = u.y;
    };
    const onLeave = () => {
      target.x = 0;
      target.y = 0;
    };
    if (fine) {
      window.addEventListener('pointermove', onPointer, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeave);
    }

    return () => {
      stop();
      io.disconnect();
      window.removeEventListener('pointermove', onPointer);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <TooltipProvider delayDuration={60} skipDelayDuration={200}>
      <div
        ref={rootRef}
        aria-hidden="true"
        className="relative left-1/2 -translate-x-1/2 select-none [container-type:inline-size]"
        style={{
          width: 'clamp(660px, min(100vw, 112svh), 1080px)',
          aspectRatio: `1 / ${arcHeight(options).toFixed(4)}`,
        }}
      >
        <div ref={groupRef} className="absolute inset-0 will-change-transform">
          {arcTiles.map((tile, i) => (
            <div
              key={tile.id}
              ref={(el) => {
                tileRefs.current[i] = el;
              }}
              className="absolute top-0 will-change-transform"
              style={{
                width: `${options.tile * 100}cqw`,
                left: `calc(50% - ${(options.tile * 50).toFixed(3)}cqw)`,
                marginTop: `${(-options.tile * 50).toFixed(3)}cqw`,
                ...poseStyle(arcTile(i, n, 0, options)),
              }}
            >
              <div>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link
                      href={tile.href}
                      tabIndex={-1}
                      className="block rounded-[28%] transition-transform duration-500 ease-[var(--ease-out-soft)] hover:-translate-y-1.5 hover:scale-[1.06] active:scale-[0.98]"
                      onPointerEnter={() => {
                        hovering.current = true;
                      }}
                      onPointerLeave={() => {
                        hovering.current = false;
                      }}
                    >
                      <TileArt tone={tile.tone} glyph={tile.glyph} float className="w-full" />
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent
                    side="bottom"
                    sideOffset={14}
                    updatePositionStrategy="always"
                    className="rounded-full px-3.5 py-1.5 text-[0.8rem] font-medium tracking-[-0.01em] shadow-[var(--shadow-soft)]"
                  >
                    {tile.name}
                  </TooltipContent>
                </Tooltip>
              </div>
            </div>
          ))}
        </div>
      </div>
    </TooltipProvider>
  );
}
