import { cn } from '@/lib/utils';
import MemberAvatar from './MemberAvatar';
import { initials } from './initials';

/**
 * One organizer: avatar, name, org. With `href` (LinkedIn) the whole card
 * becomes the link.
 */
interface Props {
  name: string;
  org?: string;
  href?: string;
  /** Path under /public or an imported image URL. Square crops work best. */
  photo?: string;
}

export default function TeamMember({ name, org, href, photo }: Props) {
  const Tag = href ? 'a' : 'div';
  const linkProps = href ? { href, target: '_blank', rel: 'noopener noreferrer' } : {};
  return (
    <li className="h-full">
      <Tag
        {...linkProps}
        className={cn(
          'flex h-full flex-col items-center gap-5 rounded-[1.75rem] bg-surface px-4 py-8 text-center transition-[transform,background-color] duration-500 ease-[var(--ease-out-soft)] sm:py-10',
          href && 'hover:-translate-y-1 hover:bg-surface-2/60',
        )}
      >
        <MemberAvatar name={name} initials={initials(name)} photo={photo} />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-base font-medium leading-tight tracking-[-0.02em]">
            {name}
            {href && <span className="sr-only"> (LinkedIn, opens in a new tab)</span>}
          </p>
          {org && <p className="text-sm leading-snug text-muted-foreground">{org}</p>}
        </div>
      </Tag>
    </li>
  );
}
