'use client';

/*
 * Demo 2. The mark is ∈, "is an element of". Here it is an opening cut in a
 * white wall with light behind it: scroll and you go in through its bar, the
 * "in", and the people are on the other side. The day turns from morning to
 * evening on the way down, and the last shot is the way back out: the same
 * mark, lit, in the same wall by night. One face (Allo), one object, no scenery.
 *
 * light.ts draws; field.ts computes; this file only listens to the scroll.
 */
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import Logo, { Mark } from '@/components/Logo';
import { logoSize, type Logo as CompanyLogo } from '@/lib/logos';
import { CENTRED, type Framing, closing, leave, nameInk, smooth, wordInk } from './field';
import { createLight } from './light';
import styles from './Inside.module.css';

type Person = { name: string; role?: string; org?: string; photo: string };
type Props = {
  line: string;
  people: Person[];
  companies: { name: string; logo?: CompanyLogo }[];
  companiesLabel: string;
  origin: string;
  ask: string;
  nav: { label: string; href: string }[];
  email: string;
  disclaimer: string;
};

export default function Inside({ line, people, companies, companiesLabel, origin, ask, nav, email, disclaimer }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = root.current!, cv = canvas.current!;
    const light = createLight(cv);
    if (!light) {
      el.dataset.flat = '';
      return () => void delete el.dataset.flat;
    }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const door = el.querySelector<HTMLElement>('[data-door]')!;
    const end = el.querySelector<HTMLElement>('[data-end]')!;
    const story = el.querySelector<HTMLElement>('[data-story]')!;
    const words = Array.from(story.querySelectorAll<HTMLElement>('span'));
    const list = el.querySelector<HTMLElement>('[data-people]')!;
    const rows = Array.from(el.querySelectorAll<HTMLElement>('[data-row]'));
    const photos = Array.from(el.querySelectorAll<HTMLElement>('[data-photo]'));
    let raf = 0, last = 0, time = 0, t = -1, warm = 0, on = -1;
    let rest: Framing = CENTRED; // where the last shot frames the mark
    const born = performance.now();
    const eye: [number, number] = [0, 0], want: [number, number] = [0, 0];

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
      last = now;
      if (!still) time += dt;
      const vh = innerHeight;
      const tail = end.getBoundingClientRect();
      // It starts as the story above goes out of view, or there is a screen of nothing between them.
      const out = leave((vh * 0.5 - tail.top) / (tail.height - vh * 0.5));
      const to = out.back > 0 ? 1 - out.back : Math.min(1, Math.max(0, scrollY / (door.offsetHeight - vh)));
      const box = list.getBoundingClientRect();
      const toWarm = smooth(vh * 0.2, vh * 0.5 - box.height, box.top);
      // A little weight, so a wheel's steps become one movement.
      const k = t < 0 || still ? 1 : 1 - Math.exp(-dt * 7);
      t += (to - t) * k;
      warm += (toWarm - warm) * k;
      for (const i of [0, 1] as const) eye[i] += (want[i] - eye[i]) * (1 - Math.exp(-dt * 3));
      el.style.setProperty('--gone', smooth(0.04, 0.3, t).toFixed(3));
      const night = tail.top < vh * 0.5;
      el.toggleAttribute('data-night', night && t < 0.5);
      el.style.setProperty('--come', out.words.toFixed(3));
      end.toggleAttribute('data-ready', out.words > 0.5);
      const tale = story.getBoundingClientRect();
      if (tale.top < vh && tale.bottom > 0) {
        const read = still ? 1 : (vh * 0.78 - tale.top) / (vh * 0.42 + tale.height);
        words.forEach((x, i) => (x.style.opacity = wordInk(read, i, words.length).toFixed(3)));
      }

      let next = -1;
      if (box.top < vh && box.bottom > 0) {
        const h = box.height / rows.length;
        const mid = (vh / 2 - box.top) / h - 0.5;
        if (mid > -1.2 && mid < rows.length + 0.2) next = Math.min(rows.length - 1, Math.max(0, Math.round(mid)));
        rows.forEach((r, i) => r.style.setProperty('--ink-at', nameInk(((i - mid) * h) / vh).toFixed(3)));
      }
      if (next !== on) {
        for (const set of [rows, photos]) set[on]?.removeAttribute('data-on'), set[next]?.setAttribute('data-on', '');
        on = next;
      }
      const lit = still ? ([1, 1] as const) : ([smooth(200, 1300, now - born), smooth(900, 2700, now - born)] as const);
      const drift = still ? 0 : 0.05 * Math.sin(time * 0.4);
      light.draw({ t, warm, lit, night, frame: night ? rest : CENTRED, still, time, eye: [0.1 + eye[0] * 0.28 + drift, -0.12 + eye[1] * 0.2] });
    };
    raf = requestAnimationFrame(frame);
    const move = (e: PointerEvent) => {
      if (still || e.pointerType === 'touch') return;
      want[0] = (e.clientX / innerWidth) * 2 - 1;
      want[1] = (e.clientY / innerHeight) * 2 - 1;
    };
    // Tabbing to the last words from further up: go to where they are lit.
    // A frame later, since the browser scrolls to the focused link itself first.
    const reach = () =>
      void requestAnimationFrame(() => {
        if (!end.hasAttribute('data-ready')) scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
      });
    end.addEventListener('focusin', reach);
    const lines = end.querySelector<HTMLElement>('[data-words]')!, foot = end.querySelector<HTMLElement>('footer')!, bar = el.querySelector<HTMLElement>('header')!;
    const fit = () => {
      light.resize();
      const edge = parseFloat(getComputedStyle(foot.parentElement!).paddingLeft);
      const shot = closing({ w: cv.clientWidth, h: cv.clientHeight, words: { width: lines.offsetWidth, height: lines.offsetHeight }, bar: bar.offsetHeight, foot: foot.offsetHeight + edge, edge });
      end.toggleAttribute('data-stack', shot.stack);
      rest = shot;
    };
    const size = new ResizeObserver(fit);
    for (const x of [cv, lines, foot]) size.observe(x);
    addEventListener('pointermove', move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      size.disconnect();
      removeEventListener('pointermove', move);
      end.removeEventListener('focusin', reach);
      light.dispose();
    };
  }, []);

  return (
    <div ref={root} className={styles.page}>
      <canvas ref={canvas} className={styles.light} aria-hidden="true" />
      <header className={styles.bar}>
        <Link href="/" aria-label="Columbia in Tech home"><Logo /></Link>
        <Link href="/membership#join" className={styles.small}>Join</Link>
      </header>

      <section data-door className={styles.door}>
        <div className={styles.first}>
          <Mark className={styles.flatMark} />
          <h1>{line}</h1>
        </div>
      </section>

      <section className={styles.room} aria-label="People">
        <div className={styles.frame} aria-hidden="true">
          {people.map((p) => (
            <figure key={p.name} data-photo>
              {/* Plain img: 320px files, all needed at once, swapped by scroll. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <div><img src={p.photo} alt="" width={320} height={320} decoding="async" /></div>
              <figcaption>{[p.role, p.org].filter(Boolean).join(', ')}</figcaption>
            </figure>
          ))}
        </div>
        <ul data-people className={styles.people}>
          {people.map((p) => (
            <li key={p.name} data-row>
              <span className={styles.name}>{p.name}</span>
              <span className={styles.role}>{[p.role, p.org].filter(Boolean).join(', ')}</span>
            </li>
          ))}
        </ul>
      </section>

      {companies.length > 0 && (
        <section className={styles.work}>
          <h2>{companiesLabel}</h2>
          <ul>
            {companies.map(({ name, logo }) => {
              // Equal area, in em: the grid's font size scales the whole set.
              const size = logo && logoSize(logo, 8, 1.8);
              return (
                <li key={name}>
                  {/* A small static SVG: next/image has nothing to optimise. */}
                  {logo && size ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logo.src} alt={name} width={logo.width} height={logo.height} decoding="async" style={{ width: `${size.width}em`, height: `${size.height}em` }} />
                  ) : (
                    name
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className={styles.say}>
        <p data-story>{origin.split(' ').map((w, i) => <span key={i}>{w} </span>)}</p>
      </section>

      <section data-end className={styles.end}>
        <div className={styles.closing}>
          <div data-words className={styles.words}>
            <h2>{ask.split(/(?<=[.,]) /).map((s) => <span key={s}>{s} </span>)}</h2>
            <Link href="/membership#join" className={styles.join}>Join</Link>
          </div>
          <footer>
            <nav aria-label="Pages">
              {nav.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}
              <a href={`mailto:${email}`}>{email}</a>
            </nav>
            <p>{disclaimer}</p>
          </footer>
        </div>
      </section>
    </div>
  );
}
