'use client';

/*
 * About's opening, one long scroll over the planet the footer's lion lives on:
 * Low Library, brunch on Broadway, both coasts at once, the bay, and a ship
 * being built over all of it. Each stop says one thing. It is one shot: the
 * scroll moves the camera (flight.ts) through a living world (world.ts).
 *
 * Every stop has a picture of itself, taken from that world. Without script
 * they stand one under the other with their words; before the world is up,
 * without WebGL and with reduced motion, one gives way to the next.
 */
import Image from 'next/image';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import type { Stop } from '@/data/site';
import Pause from '../Pause';
import { TALL } from '../gathering/event';
import { REST, TOTAL, clamp, stopAt, toneAt, wordAt } from './flight';
import type { Flight } from './world';
import styles from './Journey.module.css';

/** The stops' pictures, in order: public/journey/<name>-wide.webp and -tall.webp. */
const PICTURES = ['campus', 'new-york', 'between', 'san-francisco', 'ship'];

export default function Journey({ title, stops }: { title: string; stops: Stop[] }) {
  const root = useRef<HTMLElement>(null), held = useRef(false);
  const [paused, setPaused] = useState(false);
  const pause = (on: boolean) => {
    held.current = on;
    setPaused(on);
  };

  useEffect(() => {
    const page = root.current!, stage = page.firstElementChild as HTMLElement, host = page.querySelector<HTMLElement>('[data-world]')!;
    const words = [...page.querySelectorAll<HTMLElement>('[data-words]')], pictures = [...page.querySelectorAll<HTMLElement>('[data-picture]')];
    const less = matchMedia('(prefers-reduced-motion: reduce)');
    let flight: Flight | null = null, turn = 0, view = { w: 1, h: 1 }, near = true, raf = 0, last = 0, s = -1;
    const lean: [number, number] = [0, 0], want: [number, number] = [0, 0];

    const show = (el: HTMLElement, amount: number) => {
      const value = amount < 0.004 ? '0' : amount.toFixed(3);
      if (el.style.opacity === value) return;
      el.style.opacity = value;
      el.style.visibility = value === '0' ? 'hidden' : '';
    };
    const land = () => {
      turn++;
      flight?.end();
      flight = null;
      delete page.dataset.up;
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const target = clamp((scrollY - page.offsetTop) / view.h, 0, TOTAL);
      // A little weight, so a wheel's steps become one movement; a jump is a jump.
      s = s < 0 || less.matches || Math.abs(target - s) > 2.5 ? target : s + (target - s) * (1 - Math.exp(-dt * 6));
      if (Math.abs(target - s) < 1e-4) s = target;
      for (const i of [0, 1] as const) lean[i] += ((held.current ? 0 : want[i]) - lean[i]) * (1 - Math.exp(-dt * 2.5));
      words.forEach((el, i) => show(el, wordAt(i, s)));
      pictures.forEach((el, i) => el.toggleAttribute('data-on', i === stopAt(s)));
      const tone = toneAt(s);
      if (page.dataset.tone !== tone) page.dataset.tone = tone;
      if (!flight) return;
      try {
        flight.draw(s, held.current ? 0 : dt, lean);
        page.dataset.up = '';
      } catch (error) {
        console.error(error); // a graphics driver that will not have it: the pictures are still there
        land();
      }
    };
    const go = () => {
      cancelAnimationFrame(raf);
      last = 0;
      if (!document.hidden && near) raf = requestAnimationFrame(frame);
    };
    const settle = () => {
      const before = view.h;
      view = { w: stage.clientWidth, h: stage.clientHeight };
      // The scroll is counted in screens: when a screen changes height, stay at the same moment.
      if (s > 0 && s < TOTAL && before !== view.h) scrollTo({ top: page.offsetTop + s * view.h, behavior: 'instant' });
      flight?.size(view.w, view.h);
    };
    const take = () => {
      land();
      if (less.matches) return;
      const mine = turn;
      void import('./world')
        .then((m) => (mine === turn ? m.createFlight(innerWidth < 768) : null))
        .then((f) => {
          if (mine !== turn) return f?.end();
          if (!f) return;
          f.canvas.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            if (flight === f) land();
          });
          host.append(f.canvas);
          f.size(view.w, view.h);
          flight = f;
          if (process.env.NODE_ENV === 'development') Object.assign(window, { __flight: { f, rest: REST, cut: async (name: string, width: number) => (await import('./cuts')).cutOut(name, width) } });
        })
        .catch(() => {}); // the pictures stay
    };
    const point = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      want[0] = ((e.clientX / innerWidth) * 2 - 1) * 0.035;
      want[1] = (0.5 - e.clientY / innerHeight) * 0.025;
    };

    page.dataset.flying = '';
    settle();
    take();
    go();
    const size = new ResizeObserver(settle);
    size.observe(stage);
    const watch = new IntersectionObserver((e) => {
      near = e[e.length - 1]!.isIntersecting;
      go();
    });
    watch.observe(page);
    less.addEventListener('change', take);
    document.addEventListener('visibilitychange', go);
    addEventListener('pointermove', point, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      size.disconnect();
      watch.disconnect();
      less.removeEventListener('change', take);
      document.removeEventListener('visibilitychange', go);
      removeEventListener('pointermove', point);
      land();
      delete page.dataset.flying;
      for (const el of words) el.removeAttribute('style');
    };
  }, []);

  return (
    <section ref={root} className={styles.journey} data-opening data-tone="dark" style={{ '--screens': TOTAL } as CSSProperties}>
      <div className={styles.stage}>
        <h1 className="sr-only">{title}</h1>
        {stops.map((stop, i) => (
          <div key={stop.place} className={styles.stop} data-last={i === stops.length - 1 || undefined}>
            <picture data-picture data-on={i === 0 || undefined} className={styles.picture}>
              <source media={TALL} srcSet={`/journey/${PICTURES[i]}-tall.webp`} />
              <img src={`/journey/${PICTURES[i]}-wide.webp`} alt="" draggable={false} {...(i ? { loading: 'lazy' as const } : { fetchPriority: 'high' as const })} />
            </picture>
            <div data-words className={`${styles.words} axis`}>
              <p className="label">{stop.place}</p>
              <h2 className="line mt-3">{stop.line}</h2>
              <p className="copy mt-5 max-w-[24em]">{stop.note}</p>
              {stop.photo && <Image src={stop.photo.src} alt={stop.photo.alt} width={stop.photo.width} height={stop.photo.height} sizes="20rem" />}
            </div>
          </div>
        ))}
        <div data-world className={styles.world} aria-hidden="true" />
        <div className={styles.pause}><Pause paused={paused} onChange={pause} /></div>
      </div>
    </section>
  );
}
