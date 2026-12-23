'use client';

/*
 * Demo 5. A stone square from high above, in low sun, and everybody on the
 * list walking about on it. The words lie on the ground; people go round them.
 *
 * plan.ts and crowd.ts decide where everyone is, picture.ts draws them; this
 * file measures the words and listens to the page. Without WebGL2 it is the
 * same words on the same stone.
 */
import Link from 'next/link';
import { Fragment, useEffect, useRef } from 'react';
import Logo from '@/components/Logo';
import { type Logo as CompanyLogo, logoSize } from '@/lib/logos';
import { Crowd, STEP } from './crowd';
import { type Figures, loadFigures } from './figures/figures';
import { type Picture, createPicture } from './picture';
import { type Page, plan } from './plan';
import type { Lie } from './random';
import { Thrift } from './thrift';
import { type Point, SIN, toGround } from './view';
import styles from './Plaza.module.css';

type Props = {
  name: string;
  /** The headline, in the lines it is set in. */
  line: string[];
  people: { name: string; org?: string; href?: string }[];
  peopleLabel: string;
  companies: { name: string; logo?: CompanyLogo }[];
  companiesLabel: string;
  origin: string;
  ask: string[];
  join: string;
  nav: { label: string; href: string }[];
  email: string;
  disclaimer: string;
};

/** Drawn past the top and bottom of the screen, so a quick scroll does not outrun the picture. */
const SPARE = 90;
/** The most pixels to draw, whatever the screen. */
const PIXELS = 6.5e6;

/** A picture taken earlier, for when none can be taken now. It is fetched only then. */
function Still({ of }: { of: 'crowd' | 'twelve' }) {
  const picture = (shown: string) => <div aria-hidden="true" className={`${styles.still} ${styles[of]} ${shown}`} />;
  return <>{picture('')}<noscript>{picture(styles.shown!)}</noscript></>;
}

export default function Plaza({ name, line, people, peopleLabel, companies, companiesLabel, origin, ask, join, nav, email, disclaimer }: Props) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const page = root.current!, canvas = page.querySelector('canvas')!;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let figures: Figures | null = null, picture: Picture | null = null, crowd: Crowd | null = null;
    let gone = false, raf = 0, last = 0, owed = 0, drawn = '', bare = false, measured = '';
    const thrift = new Thrift();

    /** Where the words are, on the page. */
    const measure = (): Page => {
      const box = page.getBoundingClientRect();
      const on = (r: DOMRect) => ({ left: r.left - box.left, top: r.top - box.top, right: r.right - box.left, bottom: r.bottom - box.top });
      const rect = (el: Element) => on(el.getBoundingClientRect());
      const part = (id: string) => {
        const el = page.querySelector(`[data-part="${id}"]`);
        return el ? rect(el) : undefined;
      };
      const words = [...page.querySelectorAll<HTMLElement>('[data-words]')].flatMap((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        // Type is measured line by line: a short line leaves more ground. A button or a logo is what it is.
        const boxes = el.children.length || !el.textContent || el.tagName === 'A' ? [el.getBoundingClientRect()] : [...range.getClientRects()];
        return boxes.filter((r) => r.width > 1).map((r) => ({ ...on(r), air: Number(el.dataset.words) }));
      });
      const friends = part('friends'), through = (id: string, density: number, standing: number, lie: Lie, past = 0) => {
        const r = part(id);
        return r ? [{ top: r.top, bottom: r.bottom + past, density, standing, lie }] : [];
      };
      return {
        width: box.width,
        height: box.height,
        words,
        streams: [
          ...through('hero', box.width < 700 ? 0.36 : 0.37, 0.18, 'thin', 60),
          ...through('many', 0.42, 0.14, 'grow'),
          ...through('people', 0.034, 0, 'even'),
          ...through('work', 0.013, 0, 'even'),
        ],
        friends: friends && { x: friends.left, y: friends.top },
        gather: part('gather'),
      };
    };
    const settle = () => {
      const now = measure(), key = JSON.stringify(now);
      if (key === measured) return;
      measured = key;
      const square = plan(now);
      if (crowd) crowd.resize(square);
      else {
        crowd = new Crowd(square);
        // A few steps before anyone looks, so nobody starts in step.
        for (let i = 0; i < 12; i++) crowd.step(-9, innerHeight / (square.scale * SIN) + 6);
      }
      drawn = '';
    };

    /* ── Each frame ── */
    const pointer = { x: 0, y: 0, until: 0, over: false };
    /** The ground gives a little room where the hand is, and closes up when it goes. */
    const visit = (crowd: Crowd, box: DOMRect, now: number, dt: number) => {
      const v = crowd.visitor, here = pointer.over || now < pointer.until;
      if (here) {
        // What is pointed at is a person's middle; their feet are a little further down the page.
        const g = toGround(pointer.x - box.left, pointer.y - box.top + 14, crowd.square.scale), k = v.room > 0.05 ? 1 - Math.exp(-dt * 5) : 1;
        v.x += (g.x - v.x) * k;
        v.z += (g.z - v.z) * k;
      }
      v.room += ((here ? 1.6 : 0) - v.room) * (1 - Math.exp(-dt * (here ? 2.2 : 1.1)));
      if (!here && v.room < 0.02) v.room = 0;
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!crowd || !picture) return;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0, moving = !calm.matches;
      last = now;
      const { scale } = crowd.square, box = page.getBoundingClientRect(), sharp = devicePixelRatio || 1;
      const top = Math.round(Math.max(0, -box.top - SPARE) * sharp) / sharp;
      const height = Math.min(innerHeight + SPARE * 2, box.height - top);
      if (moving) thrift.feed(dt);
      const ratio = Math.min(2, sharp, Math.sqrt(PIXELS / (box.width * height))) * thrift.level;
      if (moving) {
        visit(crowd, box, now, dt);
        const near = innerHeight * 0.4, deep = scale * SIN;
        owed += dt;
        for (let i = 0; i < 4 && owed >= STEP; i++, owed -= STEP) crowd.step((-box.top - near) / deep, (innerHeight - box.top + near) / deep);
        if (owed > STEP) owed = 0;
      }
      const key = `${top},${height},${box.width},${ratio}`;
      // Nothing has moved, or there is nobody here to move.
      if ((!moving || bare) && key === drawn) return;
      drawn = key;
      canvas.style.width = `${box.width}px`;
      canvas.style.height = `${height}px`;
      canvas.style.transform = `translateY(${top}px)`;
      try {
        const shown = picture.draw(crowd.people, { left: 0, top, width: box.width, height, ratio, scale }, owed / STEP, crowd.time + owed);
        bare = !shown;
        page.dataset.up = '';
      } catch (error) {
        console.error(error);
        stop();
      }
    };
    const start = () => {
      cancelAnimationFrame(raf);
      last = 0;
      if (!document.hidden && picture) raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      picture = null;
      delete page.dataset.up;
      page.dataset.down = '';
    };
    const open = () => {
      if (gone || !figures) return;
      try {
        picture = createPicture(canvas, figures);
      } catch (error) {
        // A graphics driver that will not build a shader: the words must not depend on it.
        console.error(error);
      }
      if (!picture) return stop();
      delete page.dataset.down;
      drawn = '';
      start();
    };

    /* ── The page's own events ── */
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') Object.assign(pointer, { x: e.clientX, y: e.clientY, over: true });
    };
    const leave = () => (pointer.over = false);
    const tap = (e: PointerEvent) => {
      if (e.pointerType === 'touch') Object.assign(pointer, { x: e.clientX, y: e.clientY, until: performance.now() + 2600 });
    };
    /** Pointed at or tabbed to: somebody near the name waves back. */
    const call = (e: Event) => {
      const name = (e.target as Element).closest?.('[data-name]');
      if (!crowd || calm.matches || !name || name.contains((e as PointerEvent | FocusEvent).relatedTarget as Node | null)) return;
      const box = page.getBoundingClientRect(), r = name.getBoundingClientRect(), { scale } = crowd.square;
      const [at, top, end] = [[(r.left + r.right) / 2 - box.left, r.bottom], [0, 70], [0, innerHeight - 10]].map(([x, y]) => toGround(x!, y! - box.top, scale)) as [Point, Point, Point];
      crowd.hail(at, top.z, end.z);
    };
    const lost = (e: Event) => {
      e.preventDefault();
      stop();
    };
    Promise.all([loadFigures(), document.fonts.ready])
      .then(([loaded]) => {
        if (gone) return;
        figures = loaded;
        settle();
        open();
      })
      .catch((error) => {
        console.error(error);
        stop();
      });
    const size = new ResizeObserver(() => crowd && settle());
    for (const el of [page, ...page.querySelectorAll('[data-words]')]) size.observe(el);
    const doc = document.documentElement;
    document.addEventListener('visibilitychange', start);
    addEventListener('pointermove', move, { passive: true });
    addEventListener('pointerdown', tap, { passive: true });
    doc.addEventListener('pointerleave', leave);
    page.addEventListener('pointerover', call);
    page.addEventListener('focusin', call);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', open);
    if (process.env.NODE_ENV === 'development') Object.assign(window, { __plaza: { thrift, get crowd() { return crowd; } } });
    return () => {
      gone = true;
      picture?.dispose();
      stop();
      size.disconnect();
      document.removeEventListener('visibilitychange', start);
      removeEventListener('pointermove', move);
      removeEventListener('pointerdown', tap);
      doc.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', open);
    };
  }, []);

  const lines = (parts: string[], air: number) => parts.map((part) => <Fragment key={part}><span data-words={air}>{part}</span> </Fragment>);
  return (
    <div ref={root} className={styles.page}>
      <canvas className={styles.picture} aria-hidden="true" />
      <header className={styles.bar}>
        <Link href="/" aria-label={name}><span data-words="30"><Logo /></span></Link>
        <Link href="/membership#join"><span data-words="30">{join}</span></Link>
      </header>

      <section data-part="hero" className={styles.hero}>
        <Still of="crowd" />
        <h1>{lines(line, 16)}</h1>
      </section>

      <section className={styles.origin}>
        <p data-words="20">{origin}</p>
        <div data-part="friends" aria-hidden="true"><Still of="twelve" /></div>
      </section>

      {/* Nothing to read here: people arrive, until there are many. */}
      <div data-part="many" className={styles.many} aria-hidden="true" />

      {people.length > 0 && (
        <section data-part="people" className={styles.people}>
          <h2 data-words="10">{peopleLabel}</h2>
          <ul role="list">
            {people.map((p) => (
              <li key={p.name}>
                <div data-name data-words="12">
                  {p.href ? <a href={p.href}>{p.name}</a> : p.name}
                  {p.org && <span>{p.org}</span>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {companies.length > 0 && (
        <section data-part="work" className={styles.work}>
          <h2 data-words="12">{companiesLabel}</h2>
          <ul role="list">
            {companies.map(({ name: company, logo }) => {
              const size = logo && logoSize(logo, 8, 1.8);
              return (
                <li key={company}>
                  {logo && size ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img data-words="10" src={logo.src} alt={company} width={logo.width} height={logo.height} decoding="async" style={{ width: `${size.width}em`, height: `${size.height}em` }} />
                  ) : company}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section data-part="gather" className={styles.ask}>
        <h2>{lines(ask, 18)}</h2>
        <Link href="/membership#join" data-words="18">{join}</Link>
      </section>

      <footer className={styles.foot}>
        <nav aria-label="Footer">
          {nav.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}
          <a href={`mailto:${email}`}>{email}</a>
        </nav>
        <p>{disclaimer}</p>
      </footer>
    </div>
  );
}
