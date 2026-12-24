import Image from 'next/image';
import Arrow from '@/components/Arrow';
import { cn } from '@/lib/utils';

export type Named = { name: string; line: string; cls?: string; photo: string; href?: string };
type Props = { person: Named; className?: string; onFocus?: () => void; onBlur?: () => void };

/** How a person is named wherever they are pointed at: a small lit card with their photograph, over their head. */
export default function PersonCard({ person, className, onFocus, onBlur }: Props) {
  return (
    <div className={cn('flex w-max max-w-[min(21rem,calc(100vw-2rem))] items-center gap-3.5 rounded-[1.25rem] bg-popover p-2 pr-4 text-left text-base leading-[1.35] tracking-normal shadow-[var(--shadow-float)]', className)}>
      <Image src={person.photo} alt="" width={128} height={128} className="size-16 rounded-[0.875rem] object-cover" />
      <div>
        <p className="text-heading">{person.name}</p>
        <p className="label leading-[1.35]">{person.line}{person.cls && <span className="block">{person.cls}</span>}</p>
      </div>
      {person.href && (
        <a href={person.href} onFocus={onFocus} onBlur={onBlur} target="_blank" rel="noopener noreferrer" aria-label={`${person.name} on LinkedIn (opens in a new tab)`} className="-mr-2 grid size-11 flex-none place-items-center rounded-full text-heading hover:bg-surface-2">
          <Arrow dir="out" />
        </a>
      )}
    </div>
  );
}
