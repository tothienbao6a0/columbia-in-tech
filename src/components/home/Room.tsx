'use client';

import Image from 'next/image';
import { useState } from 'react';
import { personLine, unbroken, type Face } from '@/lib/people';

/**
 * Who is in the room: the people's faces, small and quiet, set in the ink of
 * the hero's world (warm grey) until you reach one. Then it comes to colour
 * and the line under the faces says who they are. With no pointer or JS, every
 * face still carries its name, and the line rests on the group's note.
 */
export default function Room({ faces, note }: { faces: Face[]; note: string }) {
  const [at, setAt] = useState<number | null>(null);
  const face = at === null ? null : faces[at];

  return (
    <div onMouseLeave={() => setAt(null)}>
      <ul className="flex flex-wrap gap-2.5 sm:gap-3">
        {faces.map((f, i) => {
          const body = (
            <Image
              src={f.photo}
              alt={`${f.name}${personLine(f) ? `, ${personLine(f)}` : ''}`}
              width={64}
              height={64}
              sizes="64px"
              className="size-12 rounded-full bg-surface object-cover [filter:grayscale(1)_sepia(0.12)_contrast(0.94)] opacity-85 transition-[filter,opacity,transform] duration-500 ease-[var(--ease-out-soft)] group-hover:scale-[1.06] group-hover:opacity-100 group-hover:[filter:none] group-focus-visible:opacity-100 group-focus-visible:[filter:none] sm:size-16"
            />
          );
          const events = { onMouseEnter: () => setAt(i), onFocus: () => setAt(i), onBlur: () => setAt(null) };
          return (
            <li key={f.name}>
              {f.href ? (
                <a href={f.href} target="_blank" rel="noopener noreferrer" className="group block rounded-full" {...events}>
                  {body}
                  <span className="sr-only">(LinkedIn, opens in a new tab)</span>
                </a>
              ) : (
                <span tabIndex={0} className="group block rounded-full" {...events}>
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="copy mt-12 min-h-[3lh] sm:min-h-[2lh]">
        {face ? (
          <>
            <span className="text-heading">{face.name}</span>
            {face.cls && <span className="text-muted-foreground">{` ${unbroken(face.cls)}`}</span>}
            {personLine(face) && <span className="block text-muted-foreground">{personLine(face)}</span>}
          </>
        ) : (
          <span className="text-muted-foreground">{note}</span>
        )}
      </p>
    </div>
  );
}
