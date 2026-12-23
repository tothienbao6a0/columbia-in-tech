'use client';
/*
 * Demo 4. Everyone, the same size, on plain paper. Point at someone and the
 * headline says who they are.
 */
import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { personLine, type Face } from '@/lib/people';
import Cutout from './Cutout';
import styles from './People.module.css';

type Props = { people: Face[]; label: string; line: string[]; join: { label: string; href: string }; children: ReactNode };

export default function People({ people, label, line, join, children }: Props) {
  const [on, setOn] = useState<number | null>(null);
  const person = on === null ? null : people[on];

  return (
    <div className={styles.page} data-picked={person ? '' : undefined}>
      {children}
      <div className={styles.head}>
        <h1 data-away={person ? '' : undefined}>{line.map((part) => <span key={part}>{part} </span>)}</h1>
        {person && (
          <p key={person.name} aria-hidden="true">
            <span>{person.name}</span> <span>{personLine(person)}</span>
          </p>
        )}
      </div>
      <ul role="list" aria-label={label} className={styles.people} onPointerLeave={(e) => e.pointerType === 'mouse' && setOn(null)}>
        {people.map((p, i) => {
          const said = [p.name, personLine(p)].filter(Boolean).join(', ');
          const picture = <Cutout photo={p.photo} />;
          return (
            <li
              key={p.name}
              data-on={i === on || undefined}
              style={{ '--i': i } as React.CSSProperties}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setOn(i)}
              onClick={(e) => {
                if (i === on) return; // whoever is already up: their link opens
                e.preventDefault(); // a finger's first tap says who it is
                setOn(i);
              }}
            >
              {p.href ? (
                <a href={p.href} aria-label={said} draggable={false} onFocus={(e) => e.currentTarget.matches(':focus-visible') && setOn(i)} onBlur={() => setOn(null)}>
                  {picture}
                </a>
              ) : (
                <span role="img" aria-label={said}>{picture}</span>
              )}
            </li>
          );
        })}
        <li className={styles.join} style={{ '--i': people.length } as React.CSSProperties} onPointerEnter={() => setOn(null)}>
          <Link href={join.href}>{join.label}</Link>
        </li>
      </ul>
    </div>
  );
}
