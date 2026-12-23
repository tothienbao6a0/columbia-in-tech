'use client';

/*
 * Demo 4. One long table in morning light, seen from above. The page is the
 * table: it scrolls like any page, and every word is printed on something that
 * lies on it. CSS lays everything out; this file measures where it landed and
 * has paint.ts draw the linen, the light and the things around the words.
 * Without WebGL2 the same page stands on still pictures of the same table.
 */
import Link from 'next/link';
import { type CSSProperties, Fragment, useEffect, useRef } from 'react';
import Logo from '@/components/Logo';
import { type Logo as CompanyLogo, logoSize } from '@/lib/logos';
import cardShape from './art/card-shape.webp';
import cardSky from './art/card-sky.webp';
import cardSun from './art/card-sun.webp';
import cloth from './art/cloth.webp';
import cupShape from './art/cup-shape.webp';
import cupSky from './art/cup-sky.webp';
import cupStill from './art/cup-still.webp';
import cupSun from './art/cup-sun.webp';
import endShape from './art/end-shape.webp';
import endSky from './art/end-sky.webp';
import endStill from './art/end-still.webp';
import endSun from './art/end-sun.webp';
import glassShape from './art/glass-shape.webp';
import glassSky from './art/glass-sky.webp';
import glassStill from './art/glass-still.webp';
import glassSun from './art/glass-sun.webp';
import openShape from './art/open-shape.webp';
import openSky from './art/open-sky.webp';
import openStill from './art/open-still.webp';
import openSun from './art/open-sun.webp';
import { type Band, bandFor, light, place, reach, sharpness, sweep } from './layout';
import { CARD, type Scene, type Still, createTable } from './paint';
import styles from './Table.module.css';

type Person = { name: string; org?: string; href?: string };
type Props = {
  name: string;
  /** The headline, in the lines it is set in. */
  line: string[];
  people: Person[];
  peopleLabel: string;
  companies: { name: string; logo?: CompanyLogo }[];
  companiesLabel: string;
  origin: string;
  ask: string;
  join: string;
  nav: { label: string; href: string }[];
  email: string;
  disclaimer: string;
};

/** In the order they lie on the page; the cards are always last. */
const STILLS = { open: openStill, cup: cupStill, glass: glassStill, end: endStill };
type Name = keyof typeof STILLS;
const SETS: Record<Name | 'card', Still> = {
  open: { sky: openSky.src, sun: openSun.src, shape: openShape.src },
  cup: { sky: cupSky.src, sun: cupSun.src, shape: cupShape.src },
  glass: { sky: glassSky.src, sun: glassSun.src, shape: glassShape.src },
  end: { sky: endSky.src, sun: endSun.src, shape: endShape.src },
  card: { sky: cardSky.src, sun: cardSun.src, shape: cardShape.src },
};
const ORDER = Object.keys(STILLS) as Name[];

function StillLife({ name, className }: { name: Name; className: string }) {
  const { src, width, height } = STILLS[name];
  // Shown until its place on the table is painted, and where it cannot be; next/image would only re-encode it.
  // eslint-disable-next-line @next/next/no-img-element
  return <img data-still={name} className={className} src={src} alt="" width={width} height={height} fetchPriority={name === 'open' ? 'high' : 'low'} />;
}

export default function Table({ name, line, people, peopleLabel, companies, companiesLabel, origin, ask, join, nav, email, disclaimer }: Props) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const page = root.current!, canvas = page.querySelector('canvas')!;
    const part = (key: string) => page.querySelector<HTMLElement>(`[data-part="${key}"]`);
    const stills = ORDER.map((key) => page.querySelector<HTMLElement>(`[data-still="${key}"]`));
    const cards = [...page.querySelectorAll<HTMLElement>('[data-card]')];
    const motion = matchMedia('(prefers-reduced-motion: reduce)');

    let table: ReturnType<typeof createTable> = null;
    let scene: Scene | undefined, sweeps: [number, number][] = [], cm = 24, band: Band | undefined, stale = true;
    let raf = 0, last = 0, time = 40, frames = 0, spent = 0, sharp = 1, drawn = 0;

    /* ── Where everything landed, in cm ── */
    const settle = () => {
      const origin = page.getBoundingClientRect();
      const box = (el: HTMLElement | null) => {
        const r = el?.getBoundingClientRect();
        return r?.width ? { x: (r.left - origin.left) / cm, y: (r.top - origin.top) / cm, w: r.width / cm, h: r.height / cm } : null;
      };
      cm = stills[0]!.offsetWidth / 61;
      const lie = stills.map(box), [open, cup] = lie;
      const span = (key: string) => { const b = box(part(key)); return b ? { top: b.y, height: b.h } : undefined; };
      const range = document.createRange();
      const words = (key: string) => {
        const boxes = [...(part(key)?.querySelectorAll('h1 b, h2 span, p, li img, a') ?? [])].flatMap((el) => {
          range.selectNodeContents(el);
          return el instanceof HTMLImageElement || el.matches('[data-part="end"] a') ? [el.getBoundingClientRect()] : [...range.getClientRects()];
        });
        return boxes.length ? reach(boxes.map((r) => ({ x: (r.left - origin.left) / cm, y: (r.top - origin.top) / cm, w: r.width / cm, h: r.height / cm }))) : undefined;
      };
      const data = new Float32Array(cards.length * CARD);
      cards.forEach((el, i) => {
        // A turned card's rectangle is too big for it, but has the same middle.
        const b = box(el)!, { tilt, kind } = place(i);
        data.set([b.x + b.w / 2, b.y + b.h / 2, el.offsetWidth / 2 / cm, el.offsetHeight / 2 / cm, (tilt * Math.PI) / 180, kind], i * CARD);
      });
      const at = { width: page.clientWidth / cm, plate: { x: open!.x + 45, y: open!.y + 16 }, all: span('all'), cup: !!cup, origin: span('origin')!, words: { headline: words('open')!, work: words('work'), story: words('origin')!, ask: words('end')! } };
      scene = { ...light(at), stills: lie, cards: data };
      sweeps = scene.branches.map(sweep);
      stale = true;
      ask();
    };

    /* ── Drawing: when something moved, and not otherwise ── */
    const frame = (now: number) => {
      raf = 0;
      if (!table || !scene || document.hidden) return;
      const dt = last ? now - last : 0;
      const down = -page.getBoundingClientRect().top;
      const next = bandFor(down, innerHeight, page.offsetHeight, band);
      const moving = !motion.matches && sweeps.some(([top, bottom]) => bottom * cm > down && top * cm < down + innerHeight);
      if (moving && dt) {
        time += Math.min(50, dt) / 1000;
        spent += dt;
        if (++frames === 40) {
          const was = sharp;
          sharp = sharpness(sharp, spent / frames);
          stale ||= was !== sharp;
          frames = spent = 0;
        }
      }
      last = moving ? now : 0;
      if (next !== band || stale || moving) {
        try {
          if (next !== band) Object.assign(canvas.style, { top: `${next.top}px`, height: `${next.height}px` });
          band = next;
          if (table.draw(scene, { bandTop: band.top, bandHeight: band.height, width: page.clientWidth, cm, time, ratio: Math.min(devicePixelRatio, 2) * sharp })) {
            page.dataset.lit = [...painted].join(' ');
            stale = false;
            drawn++;
          }
        } catch (error) {
          return plain(error);
        }
      }
      if (moving) ask();
    };
    const ask = () => { raf ||= requestAnimationFrame(frame); };

    /* ── The table comes and goes; the page does not ── */
    // Each thing keeps its still picture until its own renders are painted, and those are fetched as it comes near.
    const painted = new Set<Name | 'card'>(), asked = new Set<Name | 'card'>(), near = new Set<Name | 'card'>();
    const plain = (error?: unknown) => {
      if (error) console.error(error);
      table?.dispose();
      table = null;
      painted.clear();
      asked.clear();
      delete page.dataset.lit;
    };
    const fetchSet = async (key: Name | 'card') => {
      const mine = table;
      if (!mine || asked.has(key)) return;
      asked.add(key);
      try {
        await mine.loadSet(key === 'card' ? ORDER.length : ORDER.indexOf(key), SETS[key]);
        if (table !== mine) return;
        painted.add(key);
        stale = true;
        ask();
      } catch (error) {
        // Without this one the rest of the table still stands; without the first there is none.
        if (table === mine) key === 'open' ? plain(error) : console.error(error);
      }
    };
    const begin = () => {
      try {
        table = createTable(canvas);
      } catch (error) {
        return plain(error);
      }
      const mine = table;
      if (!mine) return;
      // What is on the first screen first.
      Promise.all([mine.loadCloth(cloth.src), fetchSet('open')])
        .then(() => { if (table === mine) { stale = true; ask(); near.forEach(fetchSet); } }, (error) => { if (table === mine) plain(error); });
    };
    const approach = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        const key = ((target as HTMLElement).dataset.still ?? 'card') as Name | 'card';
        near.add(key);
        if (painted.has('open')) fetchSet(key);
        approach.unobserve(target);
      }
    }, { rootMargin: '75% 0px' });
    const lost = (e: Event) => { e.preventDefault(); plain(); };
    const again = () => { last = 0; ask(); };

    settle();
    begin();
    for (const el of [...stills.slice(1), part('all')]) if (el) approach.observe(el);
    const size = new ResizeObserver(settle);
    for (const el of [page, ...stills, ...cards]) if (el) size.observe(el);
    addEventListener('resize', settle); // a new pixel ratio changes no element's size
    addEventListener('scroll', ask, { passive: true });
    document.addEventListener('visibilitychange', again);
    motion.addEventListener('change', again);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', begin);
    if (process.env.NODE_ENV === 'development') Object.assign(window, { __table: { get drawn() { return drawn; }, get sharp() { return sharp; }, get scene() { return scene; }, get cm() { return cm; } } });
    return () => {
      cancelAnimationFrame(raf);
      size.disconnect();
      approach.disconnect();
      removeEventListener('resize', settle);
      removeEventListener('scroll', ask);
      document.removeEventListener('visibilitychange', again);
      motion.removeEventListener('change', again);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', begin);
      plain();
    };
  }, [people.length, companies.length]);

  return (
    <div ref={root} className={styles.page}>
      <canvas className={styles.table} aria-hidden="true" />
      <StillLife name="open" className={styles.plate} />
      <header className={styles.bar}>
        <Link href="/" aria-label={name}><Logo /></Link>
        <Link href="/membership#join">{join}</Link>
      </header>

      <section data-part="open" className={styles.open}>
        {/* A line that has to break breaks before "to", never inside a place. */}
        <h1>{line.map((part) => <span key={part}>{part.split(/ (?=to )/).map((words) => <Fragment key={words}><b>{words}</b> </Fragment>)}</span>)}</h1>
      </section>

      {people.length > 0 && (
        <section data-part="all" className={styles.all}>
          <StillLife name="cup" className={styles.cup} />
          <h2>{peopleLabel}</h2>
          <ul>
            {people.map((p, i) => {
              const at = place(i);
              return (
                <li key={p.name} data-card style={{ '--turn': `${at.tilt}deg`, '--x': at.x, '--y': at.y } as CSSProperties}>
                  {p.href ? <a href={p.href}>{p.name}</a> : <span>{p.name}</span>}
                  {p.org && <span className={styles.org}><i>, </i>{p.org}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {companies.length > 0 && (
        <section data-part="work" className={styles.work}>
          <StillLife name="glass" className={styles.glass} />
          <h2>{companiesLabel}</h2>
          <ul>
            {companies.map(({ name: company, logo }) => {
              // Equal area, in em: the list's font size scales the whole set.
              const size = logo && logoSize(logo, 8, 1.8);
              return (
                <li key={company}>
                  {logo && size ? (
                    // A small static SVG: next/image has nothing to optimise.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logo.src} alt={company} width={logo.width} height={logo.height} decoding="async" style={{ width: `${size.width}em`, height: `${size.height}em` }} />
                  ) : company}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section data-part="origin" className={styles.origin}><p>{origin}</p></section>

      <section data-part="end" className={styles.end}>
        <StillLife name="end" className={styles.setting} />
        <div>
          <h2>{ask.split(/(?<=[.,]) /).map((words) => <span key={words}>{words} </span>)}</h2>
          <Link href="/membership#join" className={styles.join}>{join}</Link>
        </div>
      </section>
      <footer className={styles.foot}>
        <nav aria-label="Pages">
          {nav.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}
          <a href={`mailto:${email}`}>{email}</a>
        </nav>
        <p>{disclaimer}</p>
      </footer>
    </div>
  );
}
