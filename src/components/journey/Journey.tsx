'use client';

/*
 * About's opening: one flight, drawn live by demo 3's engine. Morningside
 * Heights, New York, the mountains between, the Golden Gate, and up until the
 * Earth is round. Scrolling is flying; each stop says one thing on the way past.
 *
 * world.ts and flight.ts compute, demo3/sky.ts draws, this file listens to the
 * page and puts the words up. Without script or WebGL2 it is a plain page: the
 * same words, in order, on a painted sky.
 */
import Image from 'next/image';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import type { Stop } from '@/data/site';
import Pause from '../Pause';
import { clamp, scrollFor } from '../demo3/flight';
import { type Sky, createSky } from '../demo3/sky';
import { STILLS, TOTAL, cameraAt, dayAt, lineFor, stopAt, wordAt } from './flight';
import { JOURNEY, prepare } from './world';
import styles from './Journey.module.css';

/** How long the opening takes to settle, in milliseconds. The words are up before it starts. */
const INTRO = 4200;
/** The site's header is words over the sky too: where it ends, in CSS pixels. */
const HEADER = 56;

export default function Journey({ title, stops }: { title: string; stops: Stop[] }) {
  const root = useRef<HTMLElement>(null), held = useRef(false);
  const [paused, setPaused] = useState(false);
  const pause = (on: boolean) => {
    held.current = on;
    setPaused(on);
  };

  useEffect(() => {
    const page = root.current!, stage = page.firstElementChild as HTMLElement, canvas = page.querySelector('canvas')!;
    const words = [...page.querySelectorAll<HTMLElement>('[data-words]')], less = matchMedia('(prefers-reduced-motion: reduce)');
    let sky: Sky | null = createSky(canvas, JOURNEY);
    if (!sky) {
      page.dataset.plain = '';
      return;
    }
    prepare();

    /* ── Sizes: measured here, and again whenever anything changes size ── */
    let view = { w: 1, h: 1 }, bottoms: number[] = [], lines: number[] = [], stale = false;
    let s = -1; // where we are, in screens
    const settle = () => {
      if (page.dataset.flying === undefined) return; // the plain page lays itself out
      const before = view.h;
      view = { w: stage.clientWidth, h: stage.clientHeight };
      bottoms = words.map((el) => el.offsetTop + el.offsetHeight);
      lines = bottoms.map((bottom) => lineFor(bottom, view.h));
      // The scroll is counted in screens: when a screen changes height, stay at the same moment.
      if (s > 0 && s < TOTAL && before !== view.h) scrollTo({ top: scrollFor(s, page.offsetTop, view.h), behavior: 'instant' });
      stale = true;
    };

    /* ── Each frame ── */
    let raf = 0, last = 0, time = 0, near = true, intro = scrollY > innerHeight * 0.3 ? 1 : 0, up = false;
    const lean: [number, number] = [0, 0], want: [number, number] = [0, 0];
    const show = (el: HTMLElement, amount: number) => {
      const value = amount < 0.004 ? '0' : amount.toFixed(3);
      if (el.style.opacity === value) return;
      el.style.opacity = value;
      el.style.visibility = value === '0' ? 'hidden' : '';
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0, still = less.matches;
      last = now;
      const target = clamp((scrollY - page.offsetTop) / view.h, 0, TOTAL);
      // A little weight, so a wheel's steps become one movement; a jump to a link is a jump.
      s = s < 0 || still || Math.abs(target - s) > 2.5 ? target : s + (target - s) * (1 - Math.exp(-dt * 7));
      if (Math.abs(target - s) < 1e-4) s = target;
      if (!still && !held.current) time += dt;
      if (still || s > 0.8) intro = 1;
      else if (up) intro = Math.min(1, intro + (dt * 1000) / INTRO);
      for (const i of [0, 1] as const) lean[i] += ((still ? 0 : want[i]) - lean[i]) * (1 - Math.exp(-dt * 2.5));

      const shown = words.map((_, i) => wordAt(i, s)), at = still ? STILLS[stopAt(s)]! : s, eased = 1 - (1 - intro) ** 2.2;
      words.forEach((el, i) => show(el, shown[i]!));
      const over = shown.map((amount, i) => ({ bottom: bottoms[i]!, shown: amount })).filter((w) => w.shown > 0);
      // Only now, just before drawing: a canvas that changes size is blank until it is drawn again.
      if (stale) sky?.resize();
      stale = false;
      try {
        const camera = cameraAt(at, view, { intro: eased, lines });
        if (sky?.draw({ day: dayAt(at), intro: eased, time, still, camera, lean, foot: 1e6, words: [...over, { bottom: HEADER, shown: 1 }] }) && !up) {
          up = true;
          page.dataset.up = '';
        }
      } catch (error) {
        // A graphics driver that will not build a shader: the words must not depend on it.
        console.error(error);
        plain();
      }
    };
    const start = () => {
      cancelAnimationFrame(raf);
      last = 0;
      if (!document.hidden && near && page.dataset.flying !== undefined) raf = requestAnimationFrame(frame);
    };

    /* ── The page's own events ── */
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      want[0] = ((e.clientX / innerWidth) * 2 - 1) * 0.1;
      want[1] = (0.5 - e.clientY / innerHeight) * 0.07;
    };
    let rescue = 0;
    const land = () => {
      cancelAnimationFrame(raf);
      delete page.dataset.flying;
      delete page.dataset.up;
      for (const el of words) el.removeAttribute('style');
    };
    const plain = () => {
      land();
      page.dataset.plain = '';
    };
    const fly = () => {
      delete page.dataset.plain;
      page.dataset.flying = '';
      settle();
      start();
    };
    const lost = (e: Event) => {
      e.preventDefault();
      sky = null;
      up = false;
      delete page.dataset.up;
      // If it is not coming back, the plain page has everything in it.
      rescue = window.setTimeout(plain, 4000);
    };
    const restored = () => {
      clearTimeout(rescue);
      sky = createSky(canvas, JOURNEY);
      if (sky) fly();
      else plain();
    };
    fly();
    const size = new ResizeObserver(settle);
    for (const el of [stage, ...words]) size.observe(el);
    const watch = new IntersectionObserver((seen) => {
      near = seen[seen.length - 1]!.isIntersecting;
      start();
    });
    watch.observe(page);
    addEventListener('resize', settle); // a new pixel ratio changes no element's size
    document.addEventListener('visibilitychange', start);
    addEventListener('pointermove', move, { passive: true });
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    if (process.env.NODE_ENV === 'development') {
      Object.assign(window, { __flight: { get s() { return s; }, get quality() { return sky?.quality; }, get up() { return up; } } });
    }
    return () => {
      clearTimeout(rescue);
      size.disconnect();
      watch.disconnect();
      removeEventListener('resize', settle);
      document.removeEventListener('visibilitychange', start);
      removeEventListener('pointermove', move);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      sky?.dispose();
      land();
    };
  }, []);

  return (
    <section ref={root} className={styles.journey} data-opening data-tone="light" style={{ '--screens': TOTAL } as CSSProperties}>
      <div className={styles.stage}>
        <canvas className={styles.sky} aria-hidden="true" />
        <h1 className="sr-only">{title}</h1>
        {stops.map((stop) => (
          <div key={stop.place} data-words className={styles.words}>
            <p className="label">{stop.place}</p>
            <h2 className={styles.line}>{stop.line}</h2>
            <p className={`${styles.note} copy`}>{stop.note}</p>
            {stop.photo && <Image src={stop.photo.src} alt={stop.photo.alt} width={stop.photo.width} height={stop.photo.height} sizes="20rem" />}
          </div>
        ))}
        <div className={styles.pause}><Pause paused={paused} onChange={pause} /></div>
      </div>
    </section>
  );
}
