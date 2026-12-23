'use client';

/*
 * Demo 5. Sheets of silk, one on another, with the words printed on them; scrolling draws each away from the next.
 *
 * cloth.ts holds the recorded cloth and the arithmetic of the scroll, silk.ts draws, print.ts puts the page's own
 * words on the sheets. The words stay in the page, laid exactly under their printed selves, for selecting,
 * following and reading aloud. Without WebGL2 they are simply the page.
 */
import Link from 'next/link';
import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react';
import Logo from '@/components/Logo';
import { type Logo as CompanyLogo, logoSize } from '@/lib/logos';
import { type Cloth, clamp, decode, momentAt, restOf, smooth, totalFor } from './cloth';
import { SHEETS, linear } from './dye';
import { LEVELS, pace, steady } from './pace';
import { printSheet } from './print';
import { type Silk as Cloths, createSilk } from './silk';
import { feel, untouched } from './touch';
import { tableAt } from './view';
import styles from './Unveiling.module.css';

type Props = {
  name: string;
  /** The headline, in the lines it is set in. */
  line: string[];
  people: { name: string; org?: string; href?: string }[];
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

/** How long the cloth goes on breathing when nobody does anything, in milliseconds. */
const BREATH = 6000;

/** Both are of one cloth: drawn away by its far edge, and thrown over from a corner. */
const DRAWN = () => load(new URL('./silk.bin', import.meta.url)), THROWN = () => load(new URL('./throw.bin', import.meta.url));
const load = async (from: URL): Promise<Cloth> => {
  const file = await fetch(from);
  if (!file.ok || !file.body) throw new Error('No cloth');
  return decode(await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
};

export default function Unveiling({ name, line, people, peopleLabel, companies, companiesLabel, origin, ask, join, nav, email, disclaimer }: Props) {
  const root = useRef<HTMLDivElement>(null);
  /** Every line break is chosen: "from New York" and "to San Francisco." stay whole. */
  const lines = line.flatMap((part) => part.split(/ (?=to )/)).filter(Boolean), count = 3 + (people.length ? 1 : 0) + (companies.length ? 1 : 0);

  useEffect(() => {
    const page = root.current!, find = (part: string) => page.querySelector<HTMLElement>(`[data-part="${part}"]`)!;
    const track = find('track'), stage = find('stage'), canvas = find('silk') as HTMLCanvasElement, bar = find('bar');
    const words = [...page.querySelectorAll<HTMLElement>('[data-sheet]')], motion = matchMedia('(prefers-reduced-motion: reduce)');
    const paper = find('paper') as HTMLCanvasElement, total = totalFor(words.length), dyes = words.map((_, i) => SHEETS[i % SHEETS.length]!);
    let silk: Cloths | null = null, cloth: Cloth | null = null, thrown: Cloth | null = null, gone = false, raf = 0, last = 0, s = -1, time = 0, up = false, idle = 1, stirred = 0, stale = true, lay = false, rate = steady(), frames = 0, tall = 0;
    const printed = new Set<number>(), hand = { x: 0, y: 0, on: 0, at: 0, slick: false };
    let touch = untouched();

    const plain = () => { cancelAnimationFrame(raf); delete page.dataset.up; page.dataset.plain = ''; };
    const print = (i: number) => {
      if (!silk || i >= words.length || printed.has(i)) return;
      printed.add(i);
      const quiet = printSheet(paper, [bar, words[i]!], stage, Math.min(Math.max(2, devicePixelRatio), 4096 / Math.max(stage.clientWidth, stage.clientHeight)));
      silk.print(i, paper, quiet);
      stale = true;
    };
    const settle = () => {
      // Turned or resized, the screen keeps the sheet it was on.
      if (tall && tall !== stage.clientHeight && s > 0 && scrollY < track.offsetTop + total * tall) scrollTo({ top: track.offsetTop + s * stage.clientHeight, behavior: 'instant' });
      tall = stage.clientHeight;
      silk?.resize(stage.clientWidth, stage.clientHeight, Math.min(devicePixelRatio, 2));
      printed.clear();
      stale = true;
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0, still = motion.matches, ease = (rate: number) => 1 - Math.exp(-dt * rate);
      if (last) rate = lay ? rate : pace(rate, now - last);
      last = now;
      const target = clamp((scrollY - track.offsetTop) / stage.clientHeight, 0, total);
      const from = s;
      s = s < 0 || still || Math.abs(target - s) > 2 ? target : s + (target - s) * ease(8);
      if (Math.abs(target - s) < 2e-4) s = target;
      const moving = s !== from;
      if (moving || hand.at > stirred) stirred = now;
      // Left alone it breathes for a while, settles, and then nothing is drawn until someone touches it.
      idle += ((still || now - stirred > BREATH ? 0 : 1) - idle) * ease(now - stirred > BREATH ? 1.4 : 2);
      if (still || idle < 0.01) idle = 0;
      time += dt * idle;
      const { top, drawn } = momentAt(s, words.length);
      const [x, y] = tableAt(hand.x, hand.y, stage.clientWidth / stage.clientHeight), since = now - hand.at;
      touch = feel(touch, { x, y, weight: still || !hand.on ? 0 : since < 700 ? hand.on : since < BREATH ? 0.35 : 0, slick: hand.slick }, dt);
      const here = drawn < 0.5 ? top : top + 1, calm = 1 - smooth(0, 0.16, drawn);
      words.forEach((w, i) => w.toggleAttribute('data-here', i === here));
      try {
        print(top); print(top + 1);
        const alive = moving || idle > 0 || touch.press > 0;
        if (!alive && lay && !stale) return;
        // At rest, in full; on the move, as finely as this machine manages.
        const level = moving ? LEVELS[rate.level]! : LEVELS[Math.max(0, rate.level - 2)]!, fine = alive ? level : LEVELS[0];
        lay = !alive; stale = false;
        if (silk?.draw({ ...fine, top, drawn, calm, above: 1 - smooth(0.6, 1, drawn), time, idle, touch }) && !up) { up = true; page.dataset.up = ''; }
        frames++;
      } catch (error) { console.error(error); plain(); }
    };
    const cut = () => {
      silk = createSilk(canvas, cloth!, dyes.map((d) => ({ dye: linear(d.dye), ink: linear(d.ink), by: d.by, flip: d.flip, hush: d.hush, sheen: d.sheen })));
      if (thrown) silk?.also(1, thrown);
      return silk;
    };
    /** The graphics card can take the picture away at any time: the page's own words stand in for it until it is back. */
    const lost = (e: Event) => { e.preventDefault(); silk = null; up = false; delete page.dataset.up; page.dataset.lost = ''; };
    const found = () => { try { if (gone || !cut()) return; delete page.dataset.lost; settle(); } catch (error) { console.error(error); plain(); } };
    const start = () => { cancelAnimationFrame(raf); last = 0; if (cloth && !document.hidden && page.dataset.plain === undefined) raf = requestAnimationFrame(frame); };
    const move = (e: PointerEvent) => { hand.x = e.clientX / stage.clientWidth; hand.y = e.clientY / stage.clientHeight; hand.on = e.buttons ? 2 : e.pointerType === 'mouse' ? 1 : 0; hand.at = performance.now(); hand.slick = e.target instanceof Element && !!e.target.closest('ul, a, footer'); };
    const leave = () => { hand.on = 0; };
    const reach = (e: FocusEvent) => {
      const i = words.findIndex((w) => w.contains(e.target as Node));
      if (i >= 0 && up) requestAnimationFrame(() => scrollTo({ top: track.offsetTop + Math.min(restOf(i), total) * stage.clientHeight, behavior: 'instant' }));
    };
    delete page.dataset.plain;
    const size = new ResizeObserver(settle);
    Promise.all([DRAWN(), document.fonts.ready]).then(([c]) => {
      if (gone) return;
      cloth = c;
      if (!cut()) return plain();
      settle(); size.observe(stage); start();
      // The other way to leave is not needed until the second sheet; without it, that one leaves like the first.
      return THROWN().then((t) => { thrown = t; if (!gone) silk?.also(1, t); }, (error) => console.error(error));
    }).catch((error) => { console.error(error); if (!gone) plain(); });
    for (const img of page.querySelectorAll('img')) img.addEventListener('load', () => { printed.clear(); stale = true; });
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', found);
    document.addEventListener('visibilitychange', start);
    for (const kind of ['pointermove', 'pointerdown', 'pointerup'] as const) addEventListener(kind, move, { passive: true });
    addEventListener('pointercancel', leave);
    document.addEventListener('pointerleave', leave);
    page.addEventListener('focusin', reach);
    if (process.env.NODE_ENV === 'development') Object.assign(window, { __silk: { hold: (at: number) => { s = at; }, get s() { return s; }, get up() { return up; }, get level() { return rate.level; }, get frames() { return frames; }, dye: (i: number, dye: string, ink: string) => silk?.dye(i, linear(dye), linear(ink)) } });
    return () => {
      gone = true; cancelAnimationFrame(raf); size.disconnect(); delete page.dataset.lost;
      canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', found);
      document.removeEventListener('visibilitychange', start); for (const kind of ['pointermove', 'pointerdown', 'pointerup'] as const) removeEventListener(kind, move);
      removeEventListener('pointercancel', leave); document.removeEventListener('pointerleave', leave); page.removeEventListener('focusin', reach);
      delete page.dataset.up;
    };
  }, [count]);

  const foot = (
    <footer className={styles.foot} data-quiet>
      <nav aria-label="Pages">
        {nav.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}
        <a href={`mailto:${email}`}>{email}</a>
      </nav>
      {/* A hyphened word stays in one piece. */}
      <p>{disclaimer.split(/(\S+-\S+)/).map((part, i) => (i % 2 ? <span key={i}>{part}</span> : part))}</p>
    </footer>
  );
  const sheets: { key: string; as: ReactNode }[] = [
    { key: 'line', as: <h1 data-quiet>{lines.map((part) => <span key={part}>{part} </span>)}</h1> },
    ...(people.length ? [{ key: 'people', as: (
      <>
        <h2 data-quiet>{peopleLabel}</h2>
        <ul data-quiet>
          {people.map((p) => <li key={p.name}>{p.href ? <a href={p.href}>{p.name}</a> : p.name}{p.org && <span><i>, </i>{p.org}</span>}</li>)}
        </ul>
      </>
    ) }] : []),
    ...(companies.length ? [{ key: 'work', as: (
      <>
        <h2 data-quiet>{companiesLabel}</h2>
        <ul data-quiet>
          {companies.map(({ name: company, logo }) => {
            const size = logo && logoSize(logo, 8, 1.8);
            return (
              <li key={company}>
                {logo && size ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logo.src} alt={company} width={logo.width} height={logo.height} style={{ width: `${size.width}em`, height: `${size.height}em` }} />
                ) : company}
              </li>
            );
          })}
        </ul>
      </>
    ) }] : []),
    { key: 'origin', as: <p data-quiet>{origin}</p> },
    { key: 'end', as: <><h2 data-quiet>{ask.split(/(?<=[.,]) /).map((part) => <span key={part}>{part} </span>)}</h2><Link href="/membership#join" className={styles.join} data-solid data-quiet>{join}</Link>{foot}</> },
  ];

  return (
    <div ref={root} className={styles.page} style={{ '--screens': totalFor(count) } as CSSProperties}>
      <div data-part="track" className={styles.track}>
        <div data-part="stage" className={styles.stage}>
          <canvas data-part="silk" className={styles.silk} aria-hidden="true" />
          {/* Where the words are drawn before they go on the cloth. In the page, unseen, so that its letters get the page's own weight. */}
          <canvas data-part="paper" className={styles.paper} aria-hidden="true" />
          <header data-part="bar" className={styles.bar}>
            <Link href="/" aria-label={name} data-quiet><Logo /></Link>
            <Link href="/membership#join" data-quiet>{join}</Link>
          </header>
          {sheets.map(({ key, as }, i) => (
            <section key={key} data-sheet={key} className={`${styles.sheet} ${styles[key] ?? ''}`} style={{ '--dye': SHEETS[i % SHEETS.length]!.dye, '--ink': SHEETS[i % SHEETS.length]!.ink } as CSSProperties}>{as}</section>
          ))}
        </div>
      </div>
    </div>
  );
}
