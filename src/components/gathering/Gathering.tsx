'use client';

/*
 * The home page's opening: last light on a New York rooftop, from above,
 * and the people on the list at it. Each of them is a figurine made after their own
 * portrait; point at one and the portrait and the name come up. There are no
 * other words on it.
 *
 * It is a rendered picture (scripts/render/), so it costs an image and works
 * without script; event.ts knows who is where in it.
 */
import Image from 'next/image';
import { type KeyboardEvent, type PointerEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Arrow from '@/components/Arrow';
import { SCENES, TALL, onPage, whoIsAt } from './event';
import styles from './Gathering.module.css';

export type Guest = { name: string; line: string; cls?: string; photo: string; href?: string };
type Props = {
  guests: Guest[];
  /** What the list of guests is, for whoever hears the page. */
  label: string;
};

/** How long a card stays once nobody is pointed at, so that it can be reached: milliseconds. */
const STAYS = 500;
const slug = (photo: string) => photo.replace(/^.*\/|\.\w+$/g, '');
const scene = () => (matchMedia(TALL).matches ? SCENES.tall : SCENES.wide);

export default function Gathering({ guests, label }: Props) {
  const root = useRef<HTMLElement>(null), card = useRef<HTMLDivElement>(null), leaving = useRef(0);
  const [active, setActive] = useState(-1);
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
    const back = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && choose(-1);
    document.addEventListener('keydown', back);
    return () => {
      document.removeEventListener('keydown', back);
      clearTimeout(leaving.current);
    };
  }, [choose]);

  const point = (e: PointerEvent<HTMLElement>) => {
    // On the card itself: not somebody behind it.
    if (card.current?.contains(e.target as Node)) return choose(active);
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
        <source media={TALL} srcSet="/gathering/tall-800.webp 800w, /gathering/tall-1200.webp 1200w" sizes="max(100vw, 50svh)" />
        <img
          className={styles.picture}
          src="/gathering/wide-1600.webp"
          srcSet="/gathering/wide-1600.webp 1600w, /gathering/wide-2880.webp 2880w"
          sizes="max(100vw, 160svh)"
          alt=""
          width={SCENES.wide.width}
          height={SCENES.wide.height}
          fetchPriority="high"
          draggable={false}
        />
      </picture>
      <ul className="sr-only" aria-label={label} onKeyDown={step}>
        {guests.map((g, i) => (
          <li key={g.name}>
            <button type="button" tabIndex={i === Math.max(0, active) ? 0 : -1} onFocus={() => choose(i)} onBlur={leave}>{`${g.name}. ${g.line}`}</button>
          </li>
        ))}
      </ul>
      {guest && (
        <div key={guest.name} ref={card} className={styles.over}>
          <div className={styles.card}>
            <Image src={guest.photo} alt="" width={128} height={128} />
            <div>
              <p>{guest.name}</p>
              <p className="label">{guest.line}{guest.cls && <span className="block">{guest.cls}</span>}</p>
            </div>
            {guest.href && <a href={guest.href} onFocus={() => choose(active)} onBlur={leave} target="_blank" rel="noopener noreferrer" aria-label={`${guest.name} on LinkedIn (opens in a new tab)`}><Arrow dir="out" /></a>}
          </div>
        </div>
      )}
    </section>
  );
}
