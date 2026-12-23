/*
 * Demo 4 below the first screen: where they work, how it started, and
 * everyone again, close up and side by side.
 */
import type { CSSProperties } from 'react';
import Link from 'next/link';
import { logoSize, type Logo } from '@/lib/logos';
import Cutout from './Cutout';
import styles from './Rest.module.css';

type A = { label: string; href: string };
type Props = {
  companies: { label: string; list: { name: string; logo?: Logo }[] };
  origin: string[];
  ask: string[];
  photos: string[];
  join: A;
  nav: A[];
  email: string;
  disclaimer: string;
};

export default function Rest({ companies, origin, ask, photos, join, nav, email, disclaimer }: Props) {
  return (
    <div className={styles.rest}>
      {companies.list.length > 0 && (
        <section className={styles.work}>
          <h2>{companies.label}</h2>
          <ul role="list">
            {companies.list.map(({ name, logo }) => {
              if (!logo) return <li key={name}>{name}</li>;
              const { width, height } = logoSize(logo, 8, 1.9);
              return (
                <li key={name}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={logo.src} alt={name} loading="lazy" style={{ '--w': width, aspectRatio: width / height } as CSSProperties} />
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <section>
        <p className={styles.say}>{origin.map((s) => <span key={s}>{s} </span>)}</p>
      </section>
      <section className={styles.ask}>
        <h2>{ask.map((s) => <span key={s}>{s} </span>)}</h2>
        <Link href={join.href}>{join.label}</Link>
        <div className={styles.line} aria-hidden="true">
          <div style={{ '--n': photos.length } as CSSProperties}>
            {photos.map((photo) => <span key={photo}><Cutout photo={photo} lazy /></span>)}
          </div>
        </div>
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
