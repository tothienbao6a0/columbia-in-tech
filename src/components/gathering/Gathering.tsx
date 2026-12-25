'use client';

/*
 * The home page's opening: a rooftop in New York at night, from above, and
 * the people on the list at it. Each of them is modelled after their own
 * portrait; point at one and the portrait and the name come up. There are no
 * other words on it.
 *
 * It is a picture first (public/roof/, made by scripts/render/), so it works
 * without script; a film of the same moment, which loops, plays over it.
 */
import { type KeyboardEvent, type PointerEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import PersonCard, { type Named } from '@/components/site/PersonCard';
import Pause from '../Pause';
import { TALL, onPage, sceneOf, whoIsAt } from './event';
import styles from './Gathering.module.css';

export type Guest = Named;
type Props = {
  guests: Guest[];
  /** What the list of guests is, for whoever hears the page. */
  label: string;
};

/** How long a card stays once nobody is pointed at, so that it can be reached: milliseconds. */
const STAYS = 500;
const slug = (photo: string) => photo.replace(/^.*\/|\.\w+$/g, '');

const SCENES = { wide: sceneOf('wide'), tall: sceneOf('tall') };
const scene = () => (matchMedia(TALL).matches ? SCENES.tall : SCENES.wide);

export default function Gathering({ guests, label }: Props) {
  const root = useRef<HTMLElement>(null), card = useRef<HTMLDivElement>(null), film = useRef<HTMLVideoElement>(null), names = useRef<HTMLUListElement>(null), leaving = useRef(0), held = useRef(false);
  const [active, setActive] = useState(-1), [paused, setPaused] = useState(false);
  const guest = guests[active];

  const choose = useCallback((i: number) => {
    clearTimeout(leaving.current);
    leaving.current = 0;
    setActive(i);
  }, []);
  const leave = () => {
    if (!leaving.current) leaving.current = window.setTimeout(() => choose(-1), STAYS);
  };

  // The card hangs over their head, and stays on the screen.
  useLayoutEffect(() => {
    if (!guest) return;
    const place = () => {
      const box = root.current!.getBoundingClientRect(), now = scene(), el = card.current!;
      const spot = now.spots.find((s) => s.slug === slug(guest.photo));
      const at = spot ? onPage(spot.head, now, box) : { x: box.width / 2, y: box.height / 2 };
      const half = el.offsetWidth / 2 + 12, top = el.offsetHeight + 80;
      el.style.translate = `${Math.round(Math.min(box.width - half, Math.max(half, at.x)))}px ${Math.round(Math.min(box.height - 12, Math.max(top, at.y - 14)))}px`;
    };
    place();
    addEventListener('resize', place);
    return () => removeEventListener('resize', place);
  }, [guest]);

  useEffect(() => {
    const back = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // From the card's link, back to the name it belongs to: the link is about to go.
      if (card.current?.contains(document.activeElement)) names.current!.querySelector<HTMLElement>('button[tabindex="0"]')?.focus();
      choose(-1);
    };
    document.addEventListener('keydown', back);
    return () => {
      document.removeEventListener('keydown', back);
      clearTimeout(leaving.current);
    };
  }, [choose]);

  // The film: for this shape of screen, for whoever has not asked for less motion, while it is on the screen.
  const near = useRef(true);
  const run = useCallback(() => {
    const el = film.current!;
    if (el.src && !held.current && near.current && !document.hidden) void el.play().catch(() => {}); // a phone saving its battery says no: the picture stays
    else el.pause();
  }, []);
  useEffect(() => {
    const el = film.current!, shape = matchMedia(TALL), less = matchMedia('(prefers-reduced-motion: reduce)');
    const thread = () => {
      delete el.dataset.on;
      if (less.matches) el.removeAttribute('src');
      else el.src = `/roof/${shape.matches ? 'tall' : 'wide'}.mp4`;
      el.load();
      run();
    };
    const on = () => void (el.dataset.on = '');
    // The picture first: the film is not to keep it waiting.
    if (document.readyState === 'complete') thread();
    else addEventListener('load', thread, { once: true });
    const watch = new IntersectionObserver((e) => {
      near.current = e[e.length - 1]!.isIntersecting;
      run();
    });
    watch.observe(el);
    el.addEventListener('playing', on);
    for (const q of [shape, less]) q.addEventListener('change', thread);
    document.addEventListener('visibilitychange', run);
    return () => {
      removeEventListener('load', thread);
      watch.disconnect();
      el.removeEventListener('playing', on);
      for (const q of [shape, less]) q.removeEventListener('change', thread);
      document.removeEventListener('visibilitychange', run);
    };
  }, [run]);
  const pause = (on: boolean) => {
    held.current = on;
    setPaused(on);
    run();
  };

  const point = (e: PointerEvent<HTMLElement>) => {
    // On the card itself: not somebody behind it.
    if (card.current?.contains(e.target as Node)) return choose(active);
    if ((e.target as Element).closest('button')) return;
    const box = e.currentTarget.getBoundingClientRect();
    const who = whoIsAt(e.clientX - box.left, e.clientY - box.top, scene(), box);
    const i = who ? guests.findIndex((g) => slug(g.photo) === who) : -1;
    e.currentTarget.style.cursor = i >= 0 ? 'pointer' : '';
    if (i >= 0) choose(i);
    else if (active >= 0) leave();
  };

  /** The guests are one stop for the keyboard; the arrows go from one to the next. */
  const step = (e: KeyboardEvent<HTMLUListElement>) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const list = [...e.currentTarget.querySelectorAll('button')], next = (list.indexOf(e.target as HTMLButtonElement) + by + list.length) % list.length;
    list[next]!.focus();
  };
  return (
    <section
      ref={root}
      className={styles.hero}
      data-opening
      data-tone="light"
      onPointerMove={(e) => e.pointerType !== 'touch' && point(e)}
      onPointerUp={(e) => e.pointerType === 'touch' && point(e)}
      onPointerLeave={(e) => e.pointerType !== 'touch' && active >= 0 && leave()}
    >
      <picture>
        <source media={TALL} srcSet="/roof/tall-800.webp 800w, /roof/tall-1200.webp 1200w" sizes="max(100vw, 50svh)" />
        <img
          className={styles.picture}
          src="/roof/wide-1600.webp"
          srcSet="/roof/wide-1600.webp 1600w, /roof/wide-2880.webp 2880w"
          sizes="max(100vw, 160svh)"
          alt=""
          width={SCENES.wide.width}
          height={SCENES.wide.height}
          fetchPriority="high"
          draggable={false}
        />
      </picture>
      <video ref={film} className={styles.film} muted loop playsInline aria-hidden="true" />
      <ul ref={names} className="sr-only" aria-label={label} onKeyDown={step}>
        {guests.map((g, i) => (
          <li key={g.name}>
            <button type="button" tabIndex={i === Math.max(0, active) ? 0 : -1} onFocus={() => choose(i)} onBlur={leave}>{`${g.name}. ${g.line}`}</button>
          </li>
        ))}
      </ul>
      {guest && (
        <div key={guest.name} ref={card} className={styles.over}>
          <PersonCard person={guest} onFocus={() => choose(active)} onBlur={leave} />
        </div>
      )}
      <Pause paused={paused} onChange={pause} />
    </section>
  );
}
