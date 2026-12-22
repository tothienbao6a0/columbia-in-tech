'use client';

import Image from 'next/image';
import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { personLine, unbroken, type Face } from '@/lib/people';
import { cn } from '@/lib/utils';

/**
 * Who is in the room: the people's faces, small and quiet, set in the ink of
 * the hero's world (warm grey) until you reach one. Then it comes to colour
 * and the line under the faces says who they are; the others step back. The
 * reached face stays lit while the pointer crosses the gaps, so the light and
 * the line always agree. With no pointer or JS, every face still carries its
 * name, and the line rests on the group's note. Seat cascade: global.css.
 */
export default function Room({ faces, note }: { faces: Face[]; note: string }) {
  const [at, setAt] = useState<number | null>(null);
  // A finger has no hover: its first tap on a linked face says who it is, the second opens the link.
  const firstTap = useRef(false);
  const face = at === null ? null : faces[at];

  return (
    <div onMouseLeave={() => setAt(null)}>
      <ul className="flex flex-wrap gap-2.5 sm:gap-3">
        {faces.map((f, i) => {
          const lit = at === i;
          const body = (
            <Image
              src={f.photo}
              alt={`${f.name}${personLine(f) ? `, ${personLine(f)}` : ''}`}
              width={64}
              height={64}
              sizes="64px"
              className={cn(
                'size-12 rounded-full bg-surface object-cover transition-[filter,opacity,transform] duration-500 ease-[var(--ease-out-soft)] sm:size-16',
                lit
                  ? 'scale-[1.06] opacity-100 [filter:none]'
                  : cn('[filter:grayscale(1)_sepia(0.12)_contrast(0.94)]', at === null ? 'opacity-85' : 'opacity-40'),
              )}
            />
          );
          const events = { onMouseEnter: () => setAt(i), onFocus: () => setAt(i), onBlur: () => setAt(null) };
          const taps = {
            onPointerDown: (e: PointerEvent) => {
              firstTap.current = e.pointerType === 'touch' && !lit;
            },
            onClick: (e: { preventDefault: () => void }) => {
              if (!firstTap.current) return;
              firstTap.current = false;
              e.preventDefault();
              setAt(i);
            },
          };
          return (
            <li key={f.name} className="room-seat" style={{ '--i': i } as CSSProperties}>
              {f.href ? (
                <a href={f.href} target="_blank" rel="noopener noreferrer" className="group block rounded-full" {...events} {...taps}>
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
          <span key={at} className="room-swap block">
            <span className="text-heading">{face.name}</span>
            {face.cls && <span className="text-muted-foreground">{` ${unbroken(face.cls)}`}</span>}
            {personLine(face) && <span className="block text-muted-foreground">{personLine(face)}</span>}
          </span>
        ) : (
          <span key="note" className="room-swap block text-muted-foreground">
            {note}
          </span>
        )}
      </p>
    </div>
  );
}
