import Image from 'next/image';
import type { Face as Person } from '@/lib/people';
import { personLine, unbroken } from '@/lib/people';

/** Somebody, as they look and by name: their photograph in colour, and the same two lines as everyone else on the page. */
export default function Face({ person }: { person: Person }) {
  const { name, cls, href, photo } = person;
  return (
    <li className="flex items-center gap-4">
      <Image src={photo} alt="" width={144} height={144} className="size-18 flex-none rounded-2xl object-cover" />
      <div className="min-w-0">
        <p className="copy leading-snug text-heading">
          {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="link-line" aria-label={`${name} on LinkedIn (opens in a new tab)`}>{name}</a> : name}
          {cls && <span className="text-muted-foreground"> {unbroken(cls)}</span>}
        </p>
        <p className="label mt-0.5 text-balance">{personLine(person)}</p>
      </div>
    </li>
  );
}
