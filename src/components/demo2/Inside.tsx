'use client';

/*
 * Demo 2. The mark is ∈, "is an element of": an opening cut in a thick white
 * wall, with a sunlit room behind it. The page opens on it in the morning and
 * closes on it by night; between the two still pictures, everything is plain
 * type on white. It scrolls as any page does: nothing here listens to the
 * scroll. One face (Allo).
 *
 * light.ts draws; field.ts and room.ts compute; this file hangs the pictures.
 */
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import Logo, { Mark } from '@/components/Logo';
import { logoSize, type Logo as CompanyLogo } from '@/lib/logos';
import { CENTRED, type Framing, closing, outside, smooth } from './field';
import { type Light, type View, createLight, unpack } from './light';
import styles from './Inside.module.css';

type Person = { name: string; role?: string; org?: string };
type Props = {
  line: string;
  people: Person[];
  peopleLabel: string;
  companies: { name: string; logo?: CompanyLogo }[];
  companiesLabel: string;
  origin: string;
  ask: string;
  nav: { label: string; href: string }[];
  email: string;
  disclaimer: string;
};

/** The baked light (bake/bake.ts), unzipped. */
const room = async () => {
  const file = await fetch(new URL('./room.bin', import.meta.url));
  if (!file.ok || !file.body) throw new Error('No room');
  return unpack(await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
};

type Picture = 'wall' | 'night';
/** How long the wall takes to light up, ms. */
const DAWN = 2700;

/** Hangs the pictures: each is drawn once, as it comes near, and again only for a new size, the mouse, or the opening's lights coming on. */
function hang(el: HTMLElement, source: HTMLCanvasElement, light: Light): () => void {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const find = (part: string) => el.querySelector<HTMLElement>(`[data-${part}]`)!;
  const first = find('first'), end = find('end'), lines = find('words'), head = el.querySelector<HTMLElement>('header')!, foot = end.querySelector<HTMLElement>('footer')!;
  const frames = Array.from(el.querySelectorAll<HTMLCanvasElement>('[data-picture]'), (cv) => ({ cv, kind: cv.dataset.picture as Picture, near: false, seen: false, stale: true }));
  let front: Framing = CENTRED, rest: Framing = CENTRED; // where the two pictures of the wall put the mark
  let raf = 0, last = 0, count = 0, slow = 0;
  const born = performance.now(), eye = [0, 0] as [number, number], want = [0, 0] as [number, number];

  const view = (kind: Picture, w: number, h: number, now: number): View => {
    const age = still ? DAWN : now - born, day = { lit: [1, 1], night: false, shade: -0.62, lamps: 1, cloud: 0 } as const;
    const shot = outside(w, h, kind === 'wall' ? front : rest), lean = [0.1 + eye[0] * 0.28, -0.1 + eye[1] * 0.2] as const;
    // The eye leans with the mouse; the lens slides the other way, so the mark stays where it is.
    shot.x -= lean[0] * shot.z;
    shot.y -= lean[1] * shot.z;
    shot.shift[0] += lean[0];
    shot.shift[1] += lean[1];
    return kind === 'wall'
      ? { ...day, shot, warm: 0, sun: [0, 1], lit: [smooth(200, 1300, age), smooth(700, 2300, age)], shade: -0.62 + 0.5 * (1 - smooth(0, 2600, age)) }
      : { ...day, shot, warm: 1, sun: [1, 0], lamps: 2.35, cloud: 1, night: true };
  };

  const frame = (now: number) => {
    raf = 0;
    const gap = last ? now - last : 0, k = 1 - Math.exp(-Math.min(0.05, (gap || 16) / 1000) * 3), waking = !still && now - born < DAWN;
    last = now;
    let leaning = false;
    for (const i of [0, 1] as const) {
      const off = want[i] - eye[i];
      if (Math.abs(off) < 1e-3) continue;
      eye[i] += off * k;
      leaning = true;
    }
    for (const f of frames) {
      if ((f.kind === 'wall' && waking) || leaning) f.stale = true;
      if (!f.near || !f.stale || !f.cv.clientWidth || (f.cv.dataset.up !== undefined && leaning && !f.seen)) continue;
      const [w, h] = [f.cv.clientWidth, f.cv.clientHeight];
      light.draw(view(f.kind, w, h, now), w, h);
      if (f.cv.width !== source.width || f.cv.height !== source.height) [f.cv.width, f.cv.height] = [source.width, source.height];
      f.cv.getContext('2d')!.drawImage(source, 0, 0);
      f.cv.dataset.up = '';
      f.stale = false;
    }
    // A machine that cannot keep up gets a softer picture rather than a slower one.
    if (gap > 0 && gap < 250) {
      count++;
      if (gap > 24) slow++;
      if (count >= 30) {
        if (slow > 15) light.ease();
        count = slow = 0;
      }
    }
    if ((waking && frames.some((f) => f.kind === 'wall' && f.near)) || leaning) wake();
    else last = 0;
  };
  const wake = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };

  const fit = () => {
    const edge = parseFloat(getComputedStyle(end).paddingLeft), bar = head.offsetHeight;
    const place = (kind: Picture, words: HTMLElement, below: number, most?: number) => {
      const { cv } = frames.find((f) => f.kind === kind)!;
      const shot = closing({ w: cv.clientWidth, h: cv.clientHeight, bar, edge, words: { width: words.offsetWidth, height: words.offsetHeight }, foot: below, most });
      cv.parentElement!.toggleAttribute('data-stack', shot.stack);
      return shot;
    };
    front = place('wall', first, edge, 0.74);
    rest = place('night', lines, foot.offsetHeight + edge);
    for (const f of frames) f.stale = true;
    wake();
  };
  const size = new ResizeObserver(fit);
  for (const x of [...frames.map((f) => f.cv), lines, foot, first]) size.observe(x);
  const watch = (margin: string, key: 'near' | 'seen') => {
    const eyes = new IntersectionObserver((all) => {
      for (const { target, isIntersecting } of all) frames.find((f) => f.cv === target)![key] = isIntersecting;
      wake();
    }, { rootMargin: margin });
    for (const f of frames) eyes.observe(f.cv);
    return eyes;
  };
  const eyes = [watch('100% 0px', 'near'), watch('0px', 'seen')];
  fit();

  const move = (e: PointerEvent) => {
    if (still || e.pointerType === 'touch') return;
    want[0] = (e.clientX / innerWidth) * 2 - 1;
    want[1] = (e.clientY / innerHeight) * 2 - 1;
    if (frames.some((f) => f.seen)) wake();
  };
  addEventListener('pointermove', move, { passive: true });
  return () => {
    cancelAnimationFrame(raf);
    size.disconnect();
    for (const x of eyes) x.disconnect();
    removeEventListener('pointermove', move);
    light.dispose();
  };
}

export default function Inside({ line, people, peopleLabel, companies, companiesLabel, origin, ask, nav, email, disclaimer }: Props) {
  const root = useRef<HTMLDivElement>(null);
  /** Counts the times the browser has taken the drawing away and given it back. */
  const [life, setLife] = useState(0);

  useEffect(() => {
    const el = root.current!, source = document.createElement('canvas');
    let stop = () => {}, over = false;
    const flat = () => void (el.dataset.flat = '');
    // What is hung already stays; it is drawn afresh when the browser allows.
    const lost = (e: Event) => e.preventDefault();
    const back = () => setLife((n) => n + 1);
    source.addEventListener('webglcontextlost', lost);
    source.addEventListener('webglcontextrestored', back);
    room()
      .then((baked) => {
        if (over) return;
        const light = createLight(source, baked);
        if (light) stop = hang(el, source, light);
        else flat();
      })
      .catch(() => over || flat());
    return () => {
      over = true;
      source.removeEventListener('webglcontextlost', lost);
      source.removeEventListener('webglcontextrestored', back);
      stop();
      delete el.dataset.flat;
    };
  }, [life]);

  const picture = (kind: Picture) => <canvas data-picture={kind} className={styles.picture} aria-hidden="true" />;

  return (
    <div ref={root} className={styles.page}>
      <header className={styles.bar}>
        <Link href="/" aria-label="Columbia in Tech home"><Logo /></Link>
        <Link href="/membership#join" className={styles.small}>Join</Link>
      </header>

      <section className={styles.wall}>
        {picture('wall')}
        <Mark className={styles.flatMark} />
        <h1 data-first>{line}</h1>
      </section>

      <section className={styles.people} aria-label={peopleLabel}>
        <ul role="list">
          {/* The label takes the first of thirty places, so the names fill the rest. */}
          <li aria-hidden="true" className={styles.role}>{peopleLabel}</li>
          {people.map((p) => (
            <li key={p.name}>
              <span className={styles.name}>{p.name}</span>
              <span className={styles.role}>{p.role && <span className="sr-only">{p.role}{p.org && ', '}</span>}{p.org}</span>
            </li>
          ))}
        </ul>
      </section>

      {companies.length > 0 && (
        <section className={styles.work}>
          <h2 className={styles.role}>{companiesLabel}</h2>
          <ul role="list">
            {companies.map(({ name, logo }) => {
              // Equal area, in em: the grid's font size scales the whole set.
              const size = logo && logoSize(logo, 7.4, 1.9);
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
        <p>{origin}</p>
      </section>

      <section data-end className={styles.end}>
        {picture('night')}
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
      </section>
    </div>
  );
}
