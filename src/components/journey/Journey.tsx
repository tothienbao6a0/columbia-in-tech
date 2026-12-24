'use client';

/*
 * About's opening, one long scroll: the campus above the clouds, New York,
 * the country between, San Francisco, and a room still to come: the campus's
 * rotunda grown vast and dark, with everyone in its one shaft of light. Each stop says one thing.
 *
 * The two ends are rendered pictures (scripts/render/), the flight between
 * them is demo 3's sky.ts; route.ts computes; this file listens to the page.
 * Without WebGL2 or script it is the same words, in order, under the campus.
 */
import Image from 'next/image';
import { type CSSProperties, useEffect, useRef } from 'react';
import type { Stop } from '@/data/site';
import { cameraAt, clamp, scrollFor } from '../demo3/flight';
import { type Sky, createSky } from '../demo3/sky';
import { type End, FLIGHT, TOTAL, dayOf, heldAt, placeOf, sceneAt, toneAt, wordAt } from './route';
import styles from './Journey.module.css';

export default function Journey({ title, stops }: { title: string; stops: Stop[] }) {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const page = root.current!, stage = page.firstElementChild as HTMLElement;
    const skyCanvas = page.querySelector('canvas')!;
    const ends = (['campus', 'future'] as const).map((name) => {
      const el = page.querySelector<HTMLElement>(`[data-end='${name}']`)!;
      return { name, el, cloud: el.querySelector<HTMLElement>('[data-cloud]')!, picture: el.querySelector('img')! };
    });
    const words = [...page.querySelectorAll<HTMLElement>('[data-stop]')];
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let sky: Sky | null = null;

    let view = { w: 1, h: 1 }, bottoms: number[] = [], stale = false, near = true;
    let raf = 0, last = 0, time = 0, s = -1, warm = false;
    const lean: [number, number] = [0, 0], want: [number, number] = [0, 0];

    const plain = () => {
      cancelAnimationFrame(raf);
      delete page.dataset.flying;
      delete page.dataset.up;
      delete page.dataset.tone;
      page.dataset.plain = '';
      page.dataset.opening = 'screen'; // only the campus is a picture now; the header (lib/opening.ts) goes by it
      for (const el of [...words, skyCanvas, ...ends.flatMap((e) => [e.el, e.cloud, e.picture])]) el.removeAttribute('style');
    };
    const settle = () => {
      if (page.dataset.flying === undefined) return;
      const before = view.h;
      view = { w: stage.clientWidth, h: stage.clientHeight };
      bottoms = words.map((el) => el.offsetTop + el.offsetHeight);
      // The scroll is counted in screens: when a screen changes height, stay at the same moment.
      if (s > 0 && s < TOTAL && before !== view.h) scrollTo({ top: scrollFor(s, page.offsetTop, view.h), behavior: 'instant' });
      stale = true;
    };
    const show = (el: HTMLElement, amount: number) => {
      const value = amount < 0.004 ? '0' : amount.toFixed(3);
      if (el.style.opacity !== value) el.style.opacity = value;
    };

    /** An end's picture: how much of it shows, the veil in front, and how it is held. */
    const hold = ({ name, el, cloud, picture }: (typeof ends)[number], at: ReturnType<typeof sceneAt>[End], still: boolean) => {
      show(el, at.shown);
      el.style.visibility = at.shown > 0 ? 'visible' : 'hidden';
      if (!at.shown) return;
      show(cloud, at.cloud);
      const { scale, down } = heldAt(name, still ? (name === 'campus' ? 0 : 1) : at.way);
      picture.style.transform = `translate3d(0, ${down.toFixed(3)}%, 0) scale(${scale.toFixed(4)})`;
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0, still = motion.matches;
      last = now;
      const target = clamp((scrollY - page.offsetTop) / view.h, 0, TOTAL);
      // A little weight, so a wheel's steps become one movement; a jump is a jump.
      s = s < 0 || still || Math.abs(target - s) > 2.5 ? target : s + (target - s) * (1 - Math.exp(-dt * 7));
      if (Math.abs(target - s) < 1e-4) s = target;
      if (!still) time += dt;
      for (const i of [0, 1] as const) lean[i] += ((still ? 0 : want[i]) - lean[i]) * (1 - Math.exp(-dt * 2.5));

      const at = sceneAt(s), shown = words.map((_, i) => wordAt(i, s));
      words.forEach((el, i) => show(el, shown[i]!));
      const tone = toneAt(s);
      if (page.dataset.tone !== tone) page.dataset.tone = tone;
      for (const end of ends) hold(end, at[end.name], still);
      if (stale) {
        // Only now, just before drawing: a canvas that changes size is blank until it is drawn again.
        sky?.resize();
      }
      stale = false;
      try {
        let up = page.dataset.up !== undefined;
        // Its shaders build while the campus is up; until it is ready it only gets ready.
        if (at.flight || !warm) {
          const day = dayOf(s), intro = still ? 1 : at.intro;
          const over = bottoms.map((bottom, i) => ({ bottom, shown: shown[i]! })).filter((w) => w.shown > 0);
          warm = !!sky?.draw({ day, intro, time, still, camera: cameraAt(FLIGHT, placeOf(day), view, { intro, still }), lean, foot: 1e5, words: [{ bottom: 60, shown: 1 }, ...over] });
        }
        show(skyCanvas, at.flight ? 1 : 0);
        if (warm) up = true;
        if (up) page.dataset.up = '';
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
    const open = () => {
      sky = createSky(skyCanvas);
      warm = false;
      if (!sky) return plain();
      delete page.dataset.plain;
      page.dataset.flying = '';
      page.dataset.opening = '';
      settle();
      start();
    };

    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      want[0] = ((e.clientX / innerWidth) * 2 - 1) * 0.1;
      want[1] = (0.5 - e.clientY / innerHeight) * 0.07;
    };
    const lost = (e: Event) => {
      e.preventDefault();
      plain();
    };
    open();
    const size = new ResizeObserver(settle);
    for (const el of [stage, ...words]) size.observe(el);
    const watch = new IntersectionObserver(([e]) => {
      near = e!.isIntersecting;
      start();
    });
    watch.observe(page);
    document.addEventListener('visibilitychange', start);
    addEventListener('pointermove', move, { passive: true });
    skyCanvas.addEventListener('webglcontextlost', lost);
    skyCanvas.addEventListener('webglcontextrestored', open);
    return () => {
      size.disconnect();
      watch.disconnect();
      document.removeEventListener('visibilitychange', start);
      removeEventListener('pointermove', move);
      skyCanvas.removeEventListener('webglcontextlost', lost);
      skyCanvas.removeEventListener('webglcontextrestored', open);
      sky?.dispose();
      plain();
    };
  }, []);

  return (
    <section ref={root} className={styles.journey} data-opening="screen" style={{ '--screens': TOTAL } as CSSProperties}>
      <div className={styles.stage}>
        <canvas className={styles.picture} aria-hidden="true" />
        <div data-end="campus" className={styles.end} aria-hidden="true">
          <Picture file="campus" first />
          <div data-cloud className={styles.cloud} />
        </div>
        <div data-end="future" className={styles.end} aria-hidden="true">
          <Picture file="rotunda" />
          <div data-cloud className={styles.cloud} />
        </div>
        <h1 className="sr-only">{title}</h1>
        {stops.map((stop, i) => (
          <div key={stop.place} data-stop={i} className={styles.stop}>
            <p>{stop.place}</p>
            <h2>{stop.line}</h2>
            <p>{stop.note}</p>
            {stop.photo && <Image src={stop.photo.src} alt={stop.photo.alt} width={stop.photo.width} height={stop.photo.height} sizes="20rem" />}
          </div>
        ))}
      </div>
    </section>
  );
}

/** A rendered picture, wide or tall as the screen is. */
function Picture({ file, first }: { file: string; first?: boolean }) {
  const at = (size: string) => `/journey/${file}-${size}.webp`;
  return (
    <picture>
      <source media="(max-aspect-ratio: 4/5)" srcSet={at('tall')} />
      <img src={at('wide')} alt="" draggable={false} {...(first ? { fetchPriority: 'high' as const } : { loading: 'lazy' as const })} />
    </picture>
  );
}
