import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Partner wall: soft rounded tiles carrying only the short name (the full
 * name is kept for screen readers), then one quiet "Partner with us" mailto.
 */
interface Props {
  partners: { name: string; short: string }[];
  email: string;
}

export default function Partners({ partners, email }: Props) {
  const mailto = `mailto:${email}?subject=${encodeURIComponent('Partnering with Columbia in Tech')}`;
  return (
    <div className="flex flex-col items-center gap-14 sm:gap-16">
      {/* Flex-wrap, not grid, so an odd last row centers instead of hanging left. */}
      <ul className="flex w-full flex-wrap justify-center gap-3 sm:gap-4" data-reveal>
        {partners.map((p) => (
          <li
            key={p.name}
            className="flex aspect-[5/3] basis-[calc(50%-0.375rem)] items-center justify-center rounded-[1.75rem] bg-surface px-4 text-center sm:basis-[calc(33.333%-0.667rem)] lg:basis-[calc(20%-0.8rem)]"
          >
            <span className="display text-3xl sm:text-4xl" aria-hidden={p.short !== p.name ? true : undefined}>
              {p.short}
            </span>
            {p.short !== p.name && <span className="sr-only">{p.name}</span>}
          </li>
        ))}
      </ul>
      <a
        href={mailto}
        className={cn(
          buttonVariants(),
          'h-12 rounded-full px-6 text-[0.95rem] shadow-[var(--shadow-soft)] transition-transform duration-150 active:scale-[0.97]',
        )}
      >
        Partner with us
      </a>
    </div>
  );
}
