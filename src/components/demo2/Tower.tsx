'use client';

/*
 * Demo 2, the building. The page is the face of a tower at night, and
 * scrolling goes down it. building.ts says where the metal, the windows and
 * the words are, lights.ts who is in, facade.ts draws the wall; this file puts
 * them together and listens. Without WebGL2 the same words stand on the dark,
 * in order, over one still picture.
 */
import Link from 'next/link';
import { type CSSProperties, useEffect, useRef } from 'react';
import Logo from '@/components/Logo';
import { type Logo as CompanyLogo, logoSize } from '@/lib/logos';
import { type Box, build, follow, openings } from './building';
import { type Facade, createFacade } from './facade';
import { ONCE, SUBJECT, lampsAt, tenants } from './lights';
import { HEROES, ROOMS, SINGLES, WIDE } from './rooms/rooms';
import styles from './Tower.module.css';

type Person = { name: string; org?: string; href?: string };
type Props = {
  name: string;
  line: string[];
  people: Person[];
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

const ROOMSET = {
  heroes: HEROES,
  all: SINGLES,
  busy: ROOMS.filter((r) => r.people).map((r) => r.id),
  once: ROOMS.filter((r) => ONCE.includes(r.file)).map((r) => r.id),
  subject: ROOMS.map((r) => SUBJECT[r.file] ?? ([0, 2.4] as const)),
  ...WIDE,
};
/** A room's lamp comes up over this long once its picture is here, in milliseconds. */
const RISE = 500;
/** Milliseconds between frames when only the building itself is alive. */
const IDLE = 80;

export default function Tower({ name, line, people, peopleLabel, companies, companiesLabel, origin, ask, join, nav, email, disclaimer }: Props) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const page = root.current!, tall = page.querySelector<HTMLElement>('[data-tall]')!;
    const parts = (part: string) => [...page.querySelectorAll<HTMLElement>(`[data-part="${part}"]`)];
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const words = { line: line.map((s) => s.length), origin: origin.length, ask: ask.map((s) => s.length) };

    let canvas: HTMLCanvasElement, facade: Facade = null;
    let raf = 0, dirty = true, rescue = 0;
    const wake = () => { dirty = true; };

    /* ── Where everything is ── */
    let b = build({ w: 1440, h: 900 }, people.length, companies.length, words), who = tenants(b, people.length, ROOMSET);
    let own: number[] = [];
    const settle = () => {
      const view = { w: page.clientWidth, h: tall.offsetHeight };
      if (!facade || !view.w || !view.h) return;
      const before = b, from = scrollY, was = page.dataset.built !== undefined;
      b = build(view, people.length, companies.length, words);
      who = tenants(b, people.length, ROOMSET);
      own = who.map(() => 0);
      page.dataset.built = '';
      const { type, place } = b;
      for (const [k, v] of Object.entries({ height: b.height, left: b.left, ...type })) page.style.setProperty(`--${k}`, `${v}px`);
      const put = (el: HTMLElement | undefined, box: Box) => {
        if (el) Object.assign(el.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
      };
      for (const part of ['line', 'label', 'work', 'origin', 'ask', 'foot'] as const) put(parts(part)[0], place[part]);
      const holes = openings(b).filter((o) => b.bands[o.band]!.kind === 'people');
      parts('name').forEach((el, i) => {
        put(el, place.names[i]!);
        el.style.setProperty('--up', `${place.names[i]!.y - holes[i]!.y}px`); // the window above belongs to the name
      });
      parts('logo').forEach((el, i) => put(el, place.logos[i]!));
      facade.set(b, who);
      dirty = true;
      if (was && before.height !== b.height && from > before.view.h * 0.5) scrollTo({ top: follow(before, b, from), behavior: 'instant' });
    };

    /* ── Each frame ── */
    const began = performance.now(), late = scrollY > innerHeight * 0.4;
    const want: [number, number] = [0, 0], lean: [number, number] = [0, 0];
    let picked = -1, drawn = -1, last = 0, painted = 0, speed = 0, seen = scrollY, quality = 1, slow = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const still = motion.matches, gone = now - last, dt = Math.min(0.05, gone / 1000), t = (late ? 3 : 0) + (now - began) / 1000;
      last = now;
      speed += (scrollY - seen - speed) * 0.4;
      seen = scrollY;
      let moving = scrollY !== drawn || t < 1.5;
      for (const i of [0, 1] as const) {
        const step = ((still ? 0 : want[i]) - lean[i]) * (1 - Math.exp(-dt * 3));
        lean[i] += step;
        if (Math.abs(step) > 0.02) moving = true;
      }
      const evening = lampsAt(who, t);
      const lamps = who.map((w, i) => {
        // Pointing at somebody raises their lamp and lowers the neighbours'.
        const to = picked < 0 || w.person < 0 ? 0 : w.person === picked ? 0.5 : -0.4;
        const step = (to - own[i]!) * (still ? 1 : 1 - Math.exp(-dt * 9));
        if (Math.abs(step) > 0.002) moving = true;
        own[i]! += step;
        const here = facade!.arrived[w.room] ?? 0, since = here ? now - here : 0;
        if (here && since < RISE + 100) moving = true;
        const up = still && here ? 1 : Math.min(1, since / RISE);
        return (still ? w.lamp : evening[i]!) * (1 + own[i]!) * up * (2 - up);
      });
      if (!still && now - painted > IDLE) moving = true;
      if (!moving && !dirty) return;
      // A slow machine draws fewer pixels, never fewer words.
      if (now - painted < 100 && gone < 100) slow += (gone > 24 ? 1 : -0.5);
      slow = Math.max(0, slow);
      if (slow > 24 && quality > 0.5) { quality -= 0.25; slow = 0; }

      const { w, h } = b.view, over = Math.round(h * 0.16), dpr = Math.min(devicePixelRatio || 1, 2), scale = Math.min(dpr < 1.5 ? dpr * 2 : dpr, 3840 / w) * quality;
      const high = Math.min(b.height, h + 2 * over), ahead = Math.max(-over, Math.min(over, speed * 2));
      const top = Math.max(0, Math.min(b.height - high, Math.round(scrollY - over + ahead)));
      facade!.size(Math.round(w * scale), Math.round(high * scale));
      try {
        // The eye never sinks to the pavement, however short the screen.
        if (!facade!.draw({ top, eye: [w / 2 + lean[0], Math.min(scrollY + h / 2, b.ground - h * 0.2) + lean[1], h * 1.6], time: still ? 0 : now / 1000, lamps }, scale)) return;
      } catch (error) {
        console.error(error);
        return plain();
      }
      canvas.style.transform = `translateY(${top}px)`;
      canvas.style.height = `${high}px`;
      page.dataset.up = '';
      drawn = scrollY;
      painted = now;
      dirty = false;
    };
    const start = () => {
      cancelAnimationFrame(raf);
      last = performance.now();
      dirty = true;
      if (!document.hidden && facade) raf = requestAnimationFrame(frame);
    };

    /* ── With and without a wall ── */
    const plain = () => {
      cancelAnimationFrame(raf);
      facade = null;
      delete page.dataset.built;
      delete page.dataset.up;
      page.dataset.plain = '';
      page.removeAttribute('style');
      for (const el of page.querySelectorAll<HTMLElement>('[data-part]')) el.removeAttribute('style');
    };
    const raise = () => {
      canvas = document.createElement('canvas'); // made here: one whose context was let go cannot be used again
      canvas.className = styles.wall;
      canvas.ariaHidden = 'true';
      tall.after(canvas);
      canvas.addEventListener('webglcontextlost', lost);
      try {
        facade = createFacade(canvas, wake, { first: ROOMSET.heroes, small: innerWidth < 600 });
      } catch (error) {
        console.error(error); // a driver that will not build the shader
      }
      if (!facade) return plain();
      delete page.dataset.plain;
      settle();
      start();
    };
    const lower = () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('webglcontextlost', lost);
      facade?.dispose();
      facade = null;
      canvas.remove();
    };
    const lost = () => {
      // The words keep their places on the dark; a new wall goes up behind them.
      lower();
      delete page.dataset.up;
      rescue = window.setTimeout(raise, 600);
    };

    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      want[0] = (e.clientX / innerWidth - 0.5) * 150;
      want[1] = (e.clientY / innerHeight - 0.5) * 90;
    };
    const pick = (e: Event) => {
      const el = (e.target as Element | null)?.closest?.<HTMLElement>('[data-part="name"]');
      picked = el && e.type !== 'focusout' && e.type !== 'pointerleave' ? parts('name').indexOf(el) : -1;
    };
    const picks = ['pointerover', 'pointerleave', 'focusin', 'focusout'];
    raise();
    const size = new ResizeObserver(settle);
    size.observe(page);
    size.observe(tall);
    document.addEventListener('visibilitychange', start);
    addEventListener('pointermove', move, { passive: true });
    addEventListener('resize', wake); // a new pixel ratio changes no element's size
    motion.addEventListener('change', wake);
    for (const e of picks) page.addEventListener(e, pick);
    if (process.env.NODE_ENV === 'development') Object.assign(window, { __tower: { get building() { return b; }, get who() { return who; }, get quality() { return quality; }, get canvas() { return canvas; } } });
    return () => {
      clearTimeout(rescue);
      size.disconnect();
      document.removeEventListener('visibilitychange', start);
      removeEventListener('pointermove', move);
      removeEventListener('resize', wake);
      motion.removeEventListener('change', wake);
      for (const e of picks) page.removeEventListener(e, pick);
      lower();
      plain();
    };
  }, [line, people, companies, origin, ask]);

  return (
    <div ref={root} className={styles.page}>
      <div data-tall className={styles.tall} aria-hidden="true" />
      <header className={styles.bar}>
        <Link href="/" aria-label={name}><Logo /></Link>
        <Link href="/membership#join">{join}</Link>
      </header>
      <h1 data-part="line" className={styles.line}>{line.map((s) => <span key={s}>{s} </span>)}</h1>

      <section aria-labelledby="who">
        <h2 id="who" data-part="label" className={styles.label}>{peopleLabel}</h2>
        <ul role="list" className={styles.people}>
          {people.map((p) => (
            <li key={p.name} data-part="name" className={styles.name}>
              {p.href ? <a href={p.href}>{p.name}</a> : <b>{p.name}</b>}
              {p.org && <span>{p.org}</span>}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="work">
        <h2 id="work" data-part="work" className={styles.work}>{companiesLabel}</h2>
        <ul role="list" className={styles.logos}>
          {companies.map(({ name: company, logo }) => {
            const s = logo && logoSize(logo, 9, 2);
            return (
              <li key={company} data-part="logo">
                {logo && s ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logo.src} alt={company} width={logo.width} height={logo.height} style={{ '--w': s.width, '--h': s.height } as CSSProperties} />
                ) : company}
              </li>
            );
          })}
        </ul>
      </section>

      <p data-part="origin" className={styles.origin}><span>{origin}</span></p>

      <section data-part="ask" className={styles.ask}>
        <h2>{ask.map((s) => <span key={s}>{s} </span>)}</h2>
        <Link href="/membership#join">{join}</Link>
      </section>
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
