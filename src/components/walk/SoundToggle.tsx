'use client';

/*
 * The hero's sound switch: a small frosted round button. Silent by default;
 * the AudioContext is only created inside its click. The choice is
 * remembered, and a remembered "on" waits for the visitor's first click or
 * key press anywhere (browsers allow audio only after one), never for
 * visitors who prefer reduced motion: for them it always starts off.
 */
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { Soundscape } from './sound';

const KEY = 'cit:walk-sound';

const remembered = () => {
  try {
    return window.localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
};
const remember = (on: boolean) => {
  try {
    window.localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* private mode or blocked storage: the choice lasts this visit only */
  }
};

/** Events that count as a user activation, so audio may start inside them. */
const GESTURES = ['pointerup', 'keydown', 'touchend'] as const;

export default function SoundToggle({ sound, label, className }: { sound: () => Soundscape; label: string; className?: string }) {
  const [on, setOn] = useState(false);
  const disarm = useRef<() => void>(() => {});
  /** On from memory, waiting for the first gesture: a click on the button should start it, not turn it off. */
  const pending = useRef(false);

  const play = () => {
    sound()
      .start()
      .catch(() => setOn(false));
  };

  useEffect(() => {
    if (!remembered() || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setOn(true);
    pending.current = true;
    const first = (e: Event) => {
      // This button's own click handles itself.
      if (e.target instanceof Element && e.target.closest('[data-sound-toggle]')) return;
      disarm.current();
      play();
    };
    for (const g of GESTURES) window.addEventListener(g, first, { capture: true, passive: true });
    disarm.current = () => {
      for (const g of GESTURES) window.removeEventListener(g, first, { capture: true });
      pending.current = false;
      disarm.current = () => {};
    };
    return () => disarm.current();
    // Arms once on mount; `sound` is a stable getter from the host.
  }, []);

  const toggle = () => {
    if (pending.current) {
      disarm.current();
      play();
      return;
    }
    const next = !on;
    setOn(next);
    remember(next);
    if (next) play();
    else sound().stop();
  };

  return (
    <button
      type="button"
      data-sound-toggle=""
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={toggle}
      className={cn(
        'grid size-10 cursor-pointer place-items-center rounded-full bg-white/75 text-[#13284b] shadow-[0_1px_2px_rgb(19_40_75/0.12),0_6px_20px_-8px_rgb(19_40_75/0.3)] backdrop-blur-md transition-[background-color,transform] duration-200 ease-out hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#13284b] active:scale-95 motion-reduce:transition-none',
        className,
      )}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4.5 9.5h3l4-3.5v12l-4-3.5h-3a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z" fill="currentColor" fillOpacity="0.14" />
        <g className={cn('origin-[11px_12px] transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none', on ? 'opacity-100' : 'scale-75 opacity-0')}>
          <path d="M15 9.5a3.5 3.5 0 0 1 0 5" />
          <path d="M17.5 7a7 7 0 0 1 0 10" />
        </g>
        <g className={cn('transition-opacity duration-300 ease-out motion-reduce:transition-none', on ? 'opacity-0' : 'opacity-100')}>
          <path d="m15.5 10 4 4M19.5 10l-4 4" />
        </g>
      </svg>
    </button>
  );
}
