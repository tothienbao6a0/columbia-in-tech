'use client';

/*
 * Demo 3. New York to San Francisco above the clouds, flying west with the
 * sun: out between Midtown's towers, over the Rockies, down a hollow in the
 * cloud and out at the Golden Gate. On the way: who is in it, where they work,
 * how it started.
 *
 * sky.ts draws; flight.ts and light.ts compute; this file listens to the page
 * and puts the words where the arithmetic says. Without WebGL2 it is a plain
 * page: the same words, in order, on a painted sky.
 */
import Link from 'next/link';
import { type CSSProperties, useEffect, useRef } from 'react';
import Logo from '@/components/Logo';
import { type Logo as CompanyLogo, logoSize } from '@/lib/logos';
import { type Look, REACH, cameraAt, clamp, dayAt, fitType, lineFor, listScroll, namesAt, plan, scrollFor, sunLine, wordsAt } from './flight';
import { type Sky, createSky } from './sky';
import styles from './Crossing.module.css';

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

/** How long the opening takes to settle, in milliseconds. The words are up before it starts. */
const INTRO = 4200;

export default function Crossing({ name, line, people, peopleLabel, companies, companiesLabel, origin, ask, join, nav, email, disclaimer }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const hasPeople = people.length > 0, hasWork = companies.length > 0, first = plan(hasPeople, hasWork);

  useEffect(() => {
    const page = root.current!;
    const find = (part: string) => page.querySelector<HTMLElement>(`[data-part="${part}"]`);
    const track = find('track')!, stage = find('stage')!, canvas = find('sky') as HTMLCanvasElement, bar = find('bar')!;
    const line = find('line')!, names = find('people'), work = find('work'), origin = find('origin')!, end = find('end')!, foot = find('foot')!;
    const asking = end.querySelector('h2')!; // the button has a ground of its own
    const logos = work?.querySelector('ul');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');

    let sky: Sky | null = createSky(canvas);
    if (!sky) {
      page.dataset.plain = '';
      return;
    }
    delete page.dataset.plain;
    page.dataset.flying = '';

    /* ── Sizes: everything is measured here, and measured again whenever anything changes size ── */
    let view = { w: 1, h: 1 }, footHeight = 0, barHeight = 0, flight = plan(hasPeople, hasWork), extra = 0, look: Look = {}, bottoms: Record<string, number> = {}, stale = false;
    let s = -1; // where we are, in screens
    const fit = (el: HTMLElement, most: number, least: number, room: number) => {
      const set = (px: number) => el.style.setProperty('--fit', `${px}px`);
      set(fitType(most, least, room, (px) => (set(px), el.offsetHeight)));
    };
    const settle = () => {
      if (page.dataset.flying === undefined) return; // the plain page lays itself out
      const before = view.h, total = flight.total;
      footHeight = foot.offsetHeight;
      barHeight = bar.offsetHeight - 12;
      page.style.setProperty('--foot', `${footHeight}px`);
      view = { w: stage.clientWidth, h: stage.clientHeight };
      if (names) {
        fit(names, Math.min(25, view.w * 0.017 + 4), 13, view.h * REACH.good - names.offsetTop);
        // On a small screen they may have most of it, and as large as that allows.
        if (names.offsetTop + names.offsetHeight > view.h * REACH.good) fit(names, 16, 13, view.h * REACH.most - names.offsetTop);
      }
      const across = logos ? getComputedStyle(logos).gridTemplateColumns.split(' ').length : 0;
      if (work) fit(work, view.w * (across > 3 ? 0.0148 : across > 2 ? 0.0285 : 0.0445), 8, view.h * (across > 2 ? REACH.good : REACH.most - 0.05) - work.offsetTop);
      const under = (el: HTMLElement | null, h = el?.offsetHeight ?? 0) => (el?.offsetTop ?? 0) + h;
      // Names that do not fit even at their smallest scroll by, like any list.
      extra = Math.max(0, under(names) / view.h - REACH.most);
      flight = plan(hasPeople, hasWork, extra);
      page.style.setProperty('--screens', `${flight.total}`);
      bottoms = { line: under(line), people: Math.min(under(names), view.h), work: under(work), origin: under(origin), end: under(end, asking.offsetHeight) };
      look = { line: lineFor(bottoms.people!, view.h), workLine: lineFor(bottoms.work! + view.h * 0.07, view.h) };
      look.aside = bottoms.work! > sunLine(flight, view, look) - 60;
      // The scroll is counted in screens: when a screen changes height, stay at the same moment.
      if (s > 0 && (before !== view.h || total !== flight.total)) scrollTo({ top: scrollFor(Math.min(s, flight.total), track.offsetTop, view.h), behavior: 'instant' });
      stale = true;
    };

    /* ── Each frame ── */
    let raf = 0, last = 0, time = 0, intro = scrollY > innerHeight * 0.3 ? 1 : 0, up = false;
    const lean: [number, number] = [0, 0], want: [number, number] = [0, 0];
    const show = (el: HTMLElement | null, amount: number) => {
      const value = amount < 0.004 ? '0' : amount.toFixed(3);
      if (!el || el.style.opacity === value) return;
      el.style.opacity = value;
      el.style.pointerEvents = amount > 0.5 ? 'auto' : 'none';
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0, still = motion.matches;
      last = now;
      const target = clamp((scrollY - track.offsetTop) / view.h, 0, flight.total);
      // A little weight, so a wheel's steps become one movement; a jump to a link is a jump.
      s = s < 0 || still || Math.abs(target - s) > 2.5 ? target : s + (target - s) * (1 - Math.exp(-dt * 7));
      if (Math.abs(target - s) < 1e-4) s = target;
      if (!still) time += dt;
      if (still || s > 0.8) intro = 1;
      else if (up) intro = Math.min(1, intro + (dt * 1000) / INTRO);
      for (const i of [0, 1] as const) lean[i] += ((still ? 0 : want[i]) - lean[i]) * (1 - Math.exp(-dt * 2.5));

      const eased = 1 - (1 - intro) ** 2.2, day = dayAt(flight, s), words = wordsAt(flight, s);
      show(line, words.line);
      show(names, words.people);
      const scrolled = listScroll(flight, s, extra);
      if (names) names.style.transform = scrolled ? `translateY(${-scrolled * view.h}px)` : '';
      show(work, words.work);
      show(origin, words.origin);
      show(end, words.end);
      const over = (['line', 'people', 'work', 'origin', 'end'] as const).map((part) => ({ bottom: bottoms[part]!, shown: words[part] }));
      over.push({ bottom: barHeight, shown: 1 }); // the header is words too, over whatever goes by
      show(bar, scrolled > 0 && words.people > 0 ? 0 : 1); // names that scroll need its place

      // Only now, just before drawing: a canvas that changes size is blank until it is drawn again.
      if (stale) sky?.resize();
      stale = false;
      try {
        if (sky?.draw({ day, intro: eased, time, still, camera: cameraAt(flight, s, view, { intro: eased, still, ...look }), lean, foot: view.h - footHeight + scrollFor(flight.total, track.offsetTop, view.h) - scrollY, words: over.filter((w) => w.shown > 0) }) && !up) {
          up = true;
          page.dataset.up = '';
        }
      } catch (error) {
        // A graphics driver that will not build a shader: the words must not depend on it.
        console.error(error);
        plain();
        page.dataset.plain = '';
      }
    };
    const start = () => {
      cancelAnimationFrame(raf);
      last = 0;
      // The plain page has no frames: one would hide its words again.
      if (!document.hidden && page.dataset.flying !== undefined) raf = requestAnimationFrame(frame);
    };

    /* ── The page's own events ── */
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      want[0] = ((e.clientX / innerWidth) * 2 - 1) * 0.1;
      want[1] = (0.5 - e.clientY / innerHeight) * 0.07;
    };
    // Tabbing goes to where the name or the button is shown. A frame later: the browser scrolls to it first.
    const reach = (e: FocusEvent) => {
      const el = e.target as HTMLElement;
      const to = names?.contains(el) ? namesAt(flight, extra, el.offsetTop / names.offsetHeight) : end.contains(el) ? flight.total : -1;
      if (to >= 0) requestAnimationFrame(() => scrollTo({ top: scrollFor(to, track.offsetTop, view.h), behavior: 'instant' }));
    };
    let rescue = 0;
    const plain = () => {
      cancelAnimationFrame(raf);
      delete page.dataset.flying;
      delete page.dataset.up;
      for (const el of [bar, line, names, work, origin, end]) el?.removeAttribute('style');
    };
    const lost = (e: Event) => {
      e.preventDefault();
      sky = null;
      up = false;
      delete page.dataset.up;
      // If it is not coming back, the plain page has everything in it.
      rescue = window.setTimeout(() => {
        plain();
        page.dataset.plain = '';
      }, 4000);
    };
    const restored = () => {
      clearTimeout(rescue);
      sky = createSky(canvas);
      delete page.dataset.plain;
      page.dataset.flying = '';
      settle();
      start();
    };
    settle();
    const size = new ResizeObserver(settle);
    for (const el of [stage, line, names, work, origin, end, foot]) if (el) size.observe(el);
    start();
    addEventListener('resize', settle); // a new pixel ratio changes no element's size
    document.addEventListener('visibilitychange', start);
    addEventListener('pointermove', move, { passive: true });
    page.addEventListener('focusin', reach);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    if (process.env.NODE_ENV === 'development') {
      Object.assign(window, { __flight: { get flight() { return flight; }, get s() { return s; }, get quality() { return sky?.quality; }, get up() { return up; } } });
    }
    return () => {
      clearTimeout(rescue);
      size.disconnect();
      removeEventListener('resize', settle);
      document.removeEventListener('visibilitychange', start);
      removeEventListener('pointermove', move);
      page.removeEventListener('focusin', reach);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      sky?.dispose();
      plain();
    };
  }, [hasPeople, hasWork]);

  return (
    <div ref={root} className={styles.page} style={{ '--screens': first.total } as CSSProperties}>
      <div data-part="track" className={styles.track}>
        <div data-part="stage" className={styles.stage}>
          <canvas data-part="sky" className={styles.sky} aria-hidden="true" />
          <header data-part="bar" className={styles.bar}>
            <Link href="/" aria-label={name}><Logo /></Link>
            <Link href="/membership#join">{join}</Link>
          </header>

          <h1 data-part="line" className={styles.line}>{line.map((part) => <span key={part}>{part} </span>)}</h1>

          {people.length > 0 && (
            <section data-part="people" className={styles.people}>
              <h2>{peopleLabel}</h2>
              <ul>
                {people.map((p) => (
                  <li key={p.name}>
                    {p.href ? <a href={p.href}>{p.name}</a> : p.name}
                    {p.org && <span><i>, </i>{p.org}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {companies.length > 0 && (
            <section data-part="work" className={styles.work}>
              <h2>{companiesLabel}</h2>
              <ul>
                {companies.map(({ name: company, logo }) => {
                  // Equal area, in em: the grid's font size scales the whole set.
                  const size = logo && logoSize(logo, 8, 1.8);
                  return (
                    <li key={company}>
                      {logo && size ? (
                        // A small static SVG: next/image has nothing to optimise.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={logo.src} alt={company} width={logo.width} height={logo.height} decoding="async" style={{ width: `${size.width}em`, height: `${size.height}em` }} />
                      ) : (
                        company
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <p data-part="origin" className={styles.origin}>{origin}</p>

          <section data-part="end" className={styles.end}>
            <h2>{ask.split(/(?<=[.,]) /).map((part) => <span key={part}>{part} </span>)}</h2>
            <Link href="/membership#join" className={styles.join}>{join}</Link>
          </section>
        </div>
      </div>

      <footer data-part="foot" className={styles.foot}>
        <nav aria-label="Pages">
          {nav.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}
          <a href={`mailto:${email}`}>{email}</a>
        </nav>
        <p>{disclaimer}</p>
      </footer>
    </div>
  );
}
