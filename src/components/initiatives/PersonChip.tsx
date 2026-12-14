/**
 * A person as a soft filled chip: initials avatar on the person's palette tone,
 * name, org, and an optional class badge. Links out (new tab) when there is an href.
 */
import type { CSSProperties } from 'react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import type { Person } from '@/data/site';
import { initials } from '@/lib/initiatives';
import { TONES, toneBackground, toneFor } from '@/lib/palette';
import { cn } from '@/lib/utils';
import ArrowGlyph from './ArrowGlyph';

export default function PersonChip({
  person,
  showClass = false,
  className,
  style,
}: {
  person: Person;
  showClass?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const tone = toneFor(person.name);
  const classes = cn(
    'group flex min-h-[4.5rem] items-center gap-3.5 rounded-[1.25rem] bg-surface p-3 pr-4 transition-[background-color,transform,box-shadow] duration-300 ease-[var(--ease-out-soft)]',
    person.href && 'hover:-translate-y-0.5 hover:bg-background hover:shadow-[var(--shadow-soft)] focus-visible:bg-background',
    className,
  );

  const body = (
    <>
      <Avatar className="size-11 after:hidden" aria-hidden="true">
        <AvatarFallback
          className="text-[0.8rem] font-medium tracking-tight"
          style={{ background: toneBackground(tone), color: TONES[tone].fg }}
        >
          {initials(person.name)}
        </AvatarFallback>
      </Avatar>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[0.95rem] font-medium tracking-[-0.01em]">{person.name}</span>
        {person.org && <span className="text-[0.8rem] leading-snug text-muted-foreground">{person.org}</span>}
      </span>
      {showClass && person.cls && (
        <Badge variant="secondary" className="shrink-0 bg-background text-[0.7rem] font-normal text-muted-foreground">
          {person.cls}
        </Badge>
      )}
      {person.href && (
        <>
          <span
            className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground transition-[color,transform] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground"
            aria-hidden="true"
          >
            <ArrowGlyph />
          </span>
          <span className="sr-only">(LinkedIn, opens in a new tab)</span>
        </>
      )}
    </>
  );

  return person.href ? (
    <a href={person.href} target="_blank" rel="noopener noreferrer" className={classes} style={style} data-reveal>
      {body}
    </a>
  ) : (
    <div className={classes} style={style} data-reveal>
      {body}
    </div>
  );
}
