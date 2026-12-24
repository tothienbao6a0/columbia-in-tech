'use client';

/*
 * The faces behind Columbia in Tech: everyone cut out in black and white, the
 * same size, shoulder to shoulder. Point at someone and the line under the
 * label says who they are; a finger's first tap does too.
 */
import { type CSSProperties, useState } from 'react';
import { type Face, personLine } from '@/lib/people';
import Cutout from '../demo4/Cutout';
import styles from './Wall.module.css';

export default function Wall({ people, label }: { people: Face[]; label: string }) {
  const [on, setOn] = useState(-1);
  const person = people[on];
  return (
    <section className={styles.wall} aria-labelledby="people-label" data-picked={person ? '' : undefined}>
      <h2 id="people-label">
        <span data-away={person ? '' : undefined}>{label}</span>
        {person && <span key={person.name} aria-hidden="true">{person.name}<br /><i>{personLine(person)}</i></span>}
      </h2>
      <ul role="list" onPointerLeave={(e) => e.pointerType === 'mouse' && setOn(-1)}>
        {people.map((p, i) => {
          const said = [p.name, personLine(p)].filter(Boolean).join(', ');
          return (
            <li
              key={p.name}
              data-on={i === on || undefined}
              style={{ '--i': i } as CSSProperties}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setOn(i)}
              onClick={(e) => {
                if (i === on) return; // whoever is already up: their link opens
                e.preventDefault();
                setOn(i);
              }}
            >
              {p.href ? (
                <a href={p.href} target="_blank" rel="noopener noreferrer" aria-label={`${said} (LinkedIn, opens in a new tab)`} draggable={false} onFocus={(e) => e.currentTarget.matches(':focus-visible') && setOn(i)} onBlur={() => setOn(-1)}>
                  <Cutout photo={p.photo} lazy />
                </a>
              ) : (
                <span role="img" aria-label={said}><Cutout photo={p.photo} lazy /></span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
